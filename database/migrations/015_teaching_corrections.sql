ALTER TABLE teaching_assignments ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE subject_obligations ADD COLUMN applicable boolean NOT NULL DEFAULT true;
CREATE VIEW qualifying_teaching AS
 SELECT t.* FROM teaching_assignments t JOIN employment_periods e ON e.id=t.employment_id
 WHERE t.start_date<=today() AND daterange(e.joining_date,e.separation_date,'[)') @> t.start_date
 AND EXISTS(SELECT FROM department_assignments d WHERE d.employment_id=t.employment_id AND d.department_id=t.department_id AND daterange(d.start_date,d.end_date,'[)') @> t.start_date)
 AND EXISTS(SELECT FROM role_appointments a WHERE a.employment_id=t.employment_id AND a.role IN ('FACULTY','DRC_HEAD') AND a.department_id=t.department_id AND daterange(a.start_date,a.end_date,'[)') @> t.start_date)
 AND NOT EXISTS(SELECT FROM role_appointments a WHERE a.staff_id=t.staff_id AND a.role='HOD' AND daterange(a.start_date,a.end_date,'[)') @> t.start_date);

CREATE OR REPLACE VIEW subject_progress AS
 SELECT s.id,s.staff_id,s.employment_id,s.subject_id,s.first_assignment_id,s.start_date,s.deadline,
 EXISTS(SELECT FROM certificate_subject_mappings m JOIN certificate_submissions c ON c.id=m.certificate_id AND c.status='VERIFIED'
 JOIN certificate_versions v ON v.certificate_id=c.id AND v.version=c.evidence_version
 JOIN nptel_applications a ON a.id=c.application_id AND a.status IN ('APPROVED','CLOSED_SEPARATION') AND a.staff_id=s.staff_id
 WHERE m.obligation_id=s.id AND m.active AND v.score>=75 AND v.classification IN ('ELITE_SILVER','ELITE_GOLD') AND v.actual_exam<=s.deadline) satisfied
 FROM subject_obligations s WHERE s.applicable;

CREATE FUNCTION revise_teaching(p_actor uuid,p_id uuid,p_version integer,p_action text,p_subject uuid,p_start date,p_end date,p_source nonempty,p_request text)
RETURNS teaching_assignments LANGUAGE plpgsql AS $$
DECLARE a role_appointments; t teaching_assignments; before teaching_assignments; first_record teaching_assignments; affected uuid;
BEGIN
 SELECT * INTO a FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 IF NOT FOUND THEN PERFORM fail('Current Admin appointment required.','P0403'); END IF;
 SELECT * INTO t FROM teaching_assignments WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR t.version<>p_version THEN PERFORM fail('Refresh the teaching allocation.'); END IF;
 before:=t;
 IF p_action='END' THEN
  IF p_end IS NULL OR p_end<t.start_date OR (t.end_date IS NOT NULL AND t.end_date<=p_end) THEN PERFORM fail('Enter a valid assignment end date.','P0422'); END IF;
  UPDATE teaching_assignments SET end_date=p_end,source=p_source,version=version+1 WHERE id=p_id RETURNING * INTO t;
 ELSIF p_action='CORRECT' THEN
  IF p_subject IS NULL OR p_start IS NULL OR p_end<p_start OR NOT EXISTS(SELECT FROM canonical_subjects s WHERE s.id=p_subject AND (NOT s.archived OR s.id=t.subject_id))
  OR NOT EXISTS(SELECT FROM academic_years y WHERE y.id=t.academic_year_id AND p_start BETWEEN y.start_date AND y.end_date)
  OR NOT EXISTS(SELECT FROM employment_periods e JOIN department_assignments d ON d.employment_id=e.id WHERE e.id=t.employment_id AND d.department_id=t.department_id AND daterange(e.joining_date,e.separation_date,'[)') @> p_start AND daterange(d.start_date,d.end_date,'[)') @> p_start)
  THEN PERFORM fail('Corrected allocation must match the official subject, employment, department and academic year.','P0422'); END IF;
  UPDATE teaching_assignments SET subject_id=p_subject,start_date=p_start,end_date=p_end,source=p_source,version=version+1 WHERE id=p_id RETURNING * INTO t;
  FOREACH affected IN ARRAY ARRAY[before.subject_id,t.subject_id] LOOP
   SELECT * INTO first_record FROM qualifying_teaching q WHERE q.employment_id=t.employment_id AND q.subject_id=affected ORDER BY start_date,id LIMIT 1;
   IF FOUND THEN
    INSERT INTO subject_obligations(staff_id,employment_id,subject_id,first_assignment_id,start_date)
    VALUES(t.staff_id,t.employment_id,affected,first_record.id,first_record.start_date)
    ON CONFLICT(employment_id,subject_id) DO UPDATE SET applicable=true,first_assignment_id=excluded.first_assignment_id,start_date=excluded.start_date;
   ELSE
    UPDATE subject_obligations SET applicable=false WHERE employment_id=t.employment_id AND subject_id=affected;
   END IF;
  END LOOP;
 ELSE PERFORM fail('Unknown teaching action.','P0422'); END IF;
 PERFORM record_event(p_actor,'ADMIN',a.id,t.department_id,'teaching-assignment',t.id,p_action,to_jsonb(before),to_jsonb(t),p_source,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(t.staff_id,t.id||':'||t.version,'Your official teaching allocation changed. Review subject obligations.','/app/nptel/compliance/subjects');
 RETURN t;
END $$;

CREATE OR REPLACE FUNCTION reconcile_obligations() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 -- A dated eligible appointment creates the full annual duty on its first eligible day.
 WITH eligible AS (
   SELECT e.staff_id,y.id year_id,r.valid * daterange(y.start_date,least(y.end_date,today()),'[]') span
   FROM employment_periods e JOIN role_appointments a ON a.employment_id=e.id AND a.role IN ('FACULTY','DRC_HEAD')
   JOIN department_assignments d ON d.employment_id=e.id AND d.department_id=a.department_id
   CROSS JOIN LATERAL (SELECT daterange(e.joining_date,e.separation_date,'[)') * daterange(a.start_date,a.end_date,'[)') * daterange(d.start_date,d.end_date,'[)') valid) r
   JOIN academic_years y ON y.start_date<=today() AND y.status<>'PLANNED' AND r.valid && daterange(y.start_date,y.end_date,'[]')
 ), days AS (
   SELECT s.staff_id,s.year_id,unnest(datemultirange(s.span) - coalesce(
     (SELECT range_agg(daterange(a.start_date,a.end_date,'[)')) FROM role_appointments a WHERE a.staff_id=s.staff_id AND a.role='HOD'),
     '{}'::datemultirange)) AS eligible_range FROM eligible s
 )
 INSERT INTO annual_obligations(staff_id,academic_year_id,eligibility_date)
 SELECT staff_id,year_id,min(lower(eligible_range)) FROM days WHERE NOT isempty(eligible_range) GROUP BY staff_id,year_id
 ON CONFLICT(staff_id,academic_year_id) DO UPDATE SET eligibility_date=least(annual_obligations.eligibility_date,excluded.eligibility_date);
 INSERT INTO subject_obligations(staff_id,employment_id,subject_id,first_assignment_id,start_date)
 SELECT DISTINCT ON(t.employment_id,t.subject_id) t.staff_id,t.employment_id,t.subject_id,t.id,t.start_date FROM qualifying_teaching t ORDER BY t.employment_id,t.subject_id,t.start_date,t.id
 ON CONFLICT(employment_id,subject_id) DO UPDATE SET applicable=true,first_assignment_id=excluded.first_assignment_id,start_date=excluded.start_date
 WHERE NOT subject_obligations.applicable OR excluded.start_date<subject_obligations.start_date;
END $$;
