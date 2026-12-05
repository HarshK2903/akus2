ALTER TABLE employment_periods ADD COLUMN version integer NOT NULL DEFAULT 1;
CREATE FUNCTION version_employment_period() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.version:=OLD.version+1; RETURN NEW; END $$;
CREATE TRIGGER version_employment BEFORE UPDATE ON employment_periods FOR EACH ROW EXECUTE FUNCTION version_employment_period();
ALTER TABLE annual_obligations ADD COLUMN applicable boolean NOT NULL DEFAULT true;

-- Keep historical obligations and their evidence by ID, even if a corrected
-- interval removes the person from the latest reconciled denominator.
CREATE VIEW eligible_annual_dates AS
 WITH eligible AS (
 SELECT e.staff_id,y.id academic_year_id,
   daterange(e.joining_date,e.separation_date,'[)') * daterange(r.start_date,r.end_date,'[)') *
   daterange(d.start_date,d.end_date,'[)') * daterange(y.start_date,least(y.end_date,today()),'[]') AS span
 FROM employment_periods e JOIN role_appointments r ON r.employment_id=e.id AND r.role IN ('FACULTY','DRC_HEAD')
 JOIN department_assignments d ON d.employment_id=e.id AND d.department_id=r.department_id
 JOIN academic_years y ON y.start_date<=today() AND y.status<>'PLANNED'
 ), eligible_days AS (
 SELECT s.staff_id,s.academic_year_id,unnest(datemultirange(s.span)-coalesce(
   (SELECT range_agg(daterange(r.start_date,r.end_date,'[)')) FROM role_appointments r
    WHERE r.staff_id=s.staff_id AND r.role='HOD'),'{}'::datemultirange)) AS span FROM eligible s
 ) SELECT staff_id,academic_year_id,min(lower(span)) AS eligibility_date FROM eligible_days GROUP BY staff_id,academic_year_id;

CREATE OR REPLACE FUNCTION reconcile_obligations() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO annual_obligations(staff_id,academic_year_id,eligibility_date)
 SELECT staff_id,academic_year_id,eligibility_date FROM eligible_annual_dates
 ON CONFLICT(staff_id,academic_year_id) DO UPDATE SET applicable=true,eligibility_date=least(annual_obligations.eligibility_date,excluded.eligibility_date)
 WHERE NOT annual_obligations.applicable OR excluded.eligibility_date<annual_obligations.eligibility_date;
 INSERT INTO subject_obligations(staff_id,employment_id,subject_id,first_assignment_id,start_date)
 SELECT DISTINCT ON(t.employment_id,t.subject_id) t.staff_id,t.employment_id,t.subject_id,t.id,t.start_date FROM qualifying_teaching t ORDER BY t.employment_id,t.subject_id,t.start_date,t.id
 ON CONFLICT(employment_id,subject_id) DO UPDATE SET applicable=true,first_assignment_id=excluded.first_assignment_id,start_date=excluded.start_date
 WHERE NOT subject_obligations.applicable OR excluded.start_date<subject_obligations.start_date;
END $$;

CREATE VIEW employment_eligible_certificates AS
 SELECT c.id FROM certificate_submissions c JOIN nptel_applications a ON a.id=c.application_id
 JOIN certificate_versions v ON v.certificate_id=c.id AND v.version=c.evidence_version
 JOIN employment_periods e ON e.id=a.employment_id
 WHERE c.status='VERIFIED' AND daterange(e.joining_date,e.separation_date,'[)') @> v.actual_exam;

CREATE OR REPLACE VIEW annual_progress AS
 SELECT a.id,a.staff_id,a.academic_year_id,a.eligibility_date,a.established_at,
 CASE WHEN bool_or(c.weeks>=12) THEN 100 ELSE least(2,count(DISTINCT c.canonical_id) FILTER(WHERE c.weeks=4))*50 END::int AS percent
 FROM annual_obligations a LEFT JOIN (annual_compliance_credits c JOIN employment_eligible_certificates ec ON ec.id=c.certificate_id)
 ON c.obligation_id=a.id AND c.active WHERE a.applicable GROUP BY a.id;

CREATE OR REPLACE VIEW subject_progress AS
 SELECT s.id,s.staff_id,s.employment_id,s.subject_id,s.first_assignment_id,s.start_date,s.deadline,
 EXISTS(SELECT FROM certificate_subject_mappings m JOIN employment_eligible_certificates ec ON ec.id=m.certificate_id
 JOIN certificate_submissions c ON c.id=m.certificate_id JOIN certificate_versions v ON v.certificate_id=c.id AND v.version=c.evidence_version
 JOIN nptel_applications a ON a.id=c.application_id AND a.status IN ('APPROVED','CLOSED_SEPARATION') AND a.staff_id=s.staff_id
 WHERE m.obligation_id=s.id AND m.active AND v.score>=75 AND v.classification IN ('ELITE_SILVER','ELITE_GOLD') AND v.actual_exam<=s.deadline) satisfied
 FROM subject_obligations s WHERE s.applicable;

CREATE OR REPLACE VIEW reporting_staff_years AS
 SELECT DISTINCT ON (d.staff_id,y.id) d.staff_id,y.id academic_year_id,d.department_id,d.employment_id
 FROM department_assignments d JOIN employment_periods e ON e.id=d.employment_id
 JOIN academic_years y ON y.start_date<=today() AND
 (daterange(d.start_date,d.end_date,'[)') * daterange(e.joining_date,e.separation_date,'[)')) && daterange(y.start_date,least(today(),y.end_date),'[]')
 ORDER BY d.staff_id,y.id,d.start_date DESC,d.id;

CREATE FUNCTION correct_employment_period(p_actor uuid,p_id uuid,p_version integer,p_join date,p_end date,p_source nonempty,p_request text)
RETURNS employment_periods LANGUAGE plpgsql AS $$
DECLARE prev employment_periods; revised employment_periods; appointment uuid;
BEGIN
 SELECT id INTO appointment FROM current_authority WHERE staff_id=p_actor AND role='ADMIN' LIMIT 1;
 IF NOT FOUND THEN PERFORM fail('Current Admin authority required.','P0403'); END IF;
 SELECT * INTO prev FROM employment_periods WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Employment period unavailable.','P0404'); END IF;
 IF prev.staff_id=p_actor THEN PERFORM fail('An independent Admin must correct your employment.','P0403'); END IF;
 IF prev.version<>p_version THEN PERFORM fail('Employment changed. Refresh the period.'); END IF;
 IF (prev.separation_date IS NULL)<>(p_end IS NULL) OR p_join>today() OR p_end>today() OR p_end<p_join THEN
  PERFORM fail('Use the employment action for separation or rejoining. Correct dates within the recorded period.','P0422');
 END IF;
 IF prev.joining_date=p_join AND prev.separation_date IS NOT DISTINCT FROM p_end THEN PERFORM fail('Supply a changed effective date.','P0422'); END IF;
 UPDATE employment_periods SET joining_date=p_join,separation_date=p_end,source=p_source WHERE id=p_id RETURNING * INTO revised;
 UPDATE staff_members SET version=version+1 WHERE id=prev.staff_id;
 -- Appointments, allocations, decisions and snapshots retain their own official dates.
 PERFORM reconcile_obligations();
 UPDATE annual_obligations o SET applicable=false WHERE o.staff_id=prev.staff_id AND o.applicable AND NOT EXISTS
  (SELECT FROM eligible_annual_dates q WHERE q.staff_id=o.staff_id AND q.academic_year_id=o.academic_year_id);
 UPDATE annual_obligations o SET eligibility_date=q.eligibility_date FROM eligible_annual_dates q
 WHERE o.staff_id=prev.staff_id AND q.staff_id=o.staff_id AND q.academic_year_id=o.academic_year_id AND o.eligibility_date<>q.eligibility_date;
 UPDATE subject_obligations o SET applicable=false WHERE o.employment_id=p_id AND o.applicable AND NOT EXISTS
  (SELECT FROM qualifying_teaching q WHERE q.employment_id=o.employment_id AND q.subject_id=o.subject_id);
 UPDATE subject_obligations o SET first_assignment_id=q.id,start_date=q.start_date FROM
  (SELECT DISTINCT ON(subject_id) * FROM qualifying_teaching WHERE employment_id=p_id ORDER BY subject_id,start_date,id) q
 WHERE o.employment_id=p_id AND o.subject_id=q.subject_id AND o.first_assignment_id<>q.id;
 PERFORM record_event(p_actor,'ADMIN',appointment,NULL,'employment',p_id,'EMPLOYMENT_CORRECTED',to_jsonb(prev),to_jsonb(revised),p_source,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(prev.staff_id,p_id||':employment:'||revised.version,'Official employment dates were corrected. Review your compliance record.','/app/nptel/compliance/annual');
 RETURN revised;
END $$;
