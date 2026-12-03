CREATE FUNCTION reconcile_obligations() RETURNS void LANGUAGE plpgsql AS $$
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
 SELECT DISTINCT ON(t.employment_id,t.subject_id) t.staff_id,t.employment_id,t.subject_id,t.id,t.start_date FROM teaching_assignments t
 JOIN employment_periods e ON e.id=t.employment_id AND daterange(e.joining_date,e.separation_date,'[)') @> t.start_date
 WHERE t.start_date<=today() AND EXISTS(SELECT FROM role_appointments a WHERE a.employment_id=t.employment_id AND a.role IN ('FACULTY','DRC_HEAD') AND a.department_id=t.department_id AND daterange(a.start_date,a.end_date,'[)') @> t.start_date)
 AND NOT EXISTS(SELECT FROM role_appointments a WHERE a.staff_id=t.staff_id AND a.role='HOD' AND daterange(a.start_date,a.end_date,'[)') @> t.start_date)
 ORDER BY t.employment_id,t.subject_id,t.start_date,t.id
 ON CONFLICT(employment_id,subject_id) DO UPDATE SET first_assignment_id=excluded.first_assignment_id,start_date=excluded.start_date
 WHERE excluded.start_date<subject_obligations.start_date;
END $$;

CREATE FUNCTION reviewer(p_actor uuid,p_dept uuid,p_roles role_code[],p_action text)
RETURNS TABLE(appointment_id uuid,actor_role role_code,delegation_id uuid) LANGUAGE sql STABLE AS $$
 SELECT a.id,a.role,NULL::uuid FROM current_authority a WHERE a.staff_id=p_actor AND a.department_id=p_dept AND a.role=ANY(p_roles)
 AND NOT EXISTS (SELECT FROM authority_delegations d JOIN current_authority h ON h.id=d.appointment_id AND h.role='HOD'
 WHERE d.revoked_at IS NULL AND daterange(d.start_date,d.end_date,'[)') @> today()
 AND ((a.role='DRC_HEAD' AND d.staff_id=a.staff_id) OR (d.appointment_id=a.id AND p_action=ANY(d.actions))))
 UNION ALL
 SELECT h.id,'HOD'::role_code,d.id FROM authority_delegations d JOIN current_authority h ON h.id=d.appointment_id AND h.role='HOD'
 JOIN current_employment e ON e.staff_id=d.staff_id JOIN department_assignments da ON da.employment_id=e.id AND da.department_id=h.department_id
 WHERE d.staff_id=p_actor AND h.department_id=p_dept AND 'HOD'=ANY(p_roles) AND p_action=ANY(d.actions) AND d.revoked_at IS NULL
 AND daterange(da.start_date,da.end_date,'[)') @> today() AND daterange(d.start_date,d.end_date,'[)') @> today()
$$;
CREATE FUNCTION fail(p_message text,p_code text DEFAULT 'P0409') RETURNS void LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION USING MESSAGE=p_message,ERRCODE=p_code; END $$;
CREATE FUNCTION record_event(p_actor uuid,p_role role_code,p_appointment uuid,p_dep uuid,p_resource text,p_id uuid,p_event text,p_old jsonb,p_new jsonb,p_reason text,p_request text) RETURNS void LANGUAGE sql AS $$
 INSERT INTO audit_events(actor_id,actor_role,appointment_id,department_id,resource,resource_id,event,previous_state,new_state,reason,request_id)
 VALUES(p_actor,p_role,p_appointment,p_dep,p_resource,p_id,p_event,p_old,p_new,p_reason,p_request)
$$;
CREATE FUNCTION submit_application(p_actor uuid,p_id uuid,p_version integer,p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; o course_offerings; q department_offering_quotas; y academic_years; role_row role_appointments; prior jsonb; stage role_code;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id AND staff_id=p_actor FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Application unavailable.','P0404'); END IF;
 IF a.status<>'DRAFT' OR a.version<>p_version THEN PERFORM fail('Refresh this draft before submitting.'); END IF;
 SELECT * INTO role_row FROM current_authority WHERE staff_id=p_actor AND employment_id=a.employment_id AND role IN ('FACULTY','DRC_HEAD') ORDER BY role DESC LIMIT 1;
 IF NOT FOUND OR EXISTS(SELECT FROM current_authority WHERE staff_id=p_actor AND role='HOD') THEN PERFORM fail('A current faculty appointment is required.','P0403'); END IF;
 SELECT * INTO y FROM academic_years WHERE id=a.academic_year_id AND status='ACTIVE' AND today() BETWEEN start_date AND end_date;
 IF NOT FOUND THEN PERFORM fail('The selected academic year is unavailable for new submissions.'); END IF;
 SELECT * INTO o FROM course_offerings WHERE id=a.offering_id FOR SHARE;
 IF NOT o.eligible OR o.weeks IS NULL OR NOT a.share_scores THEN PERFORM fail('Course eligibility, duration and score-sharing acknowledgment are required.','P0422'); END IF;
 IF EXISTS(SELECT FROM nptel_applications other LEFT JOIN certificate_submissions c ON c.application_id=other.id WHERE other.staff_id=p_actor AND other.canonical_id=a.canonical_id AND other.id<>a.id AND (c.status='VERIFIED' OR (other.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED','INTEGRITY_REVIEW') AND NOT other.attempt_closed))) THEN PERFORM fail('A certified course or unresolved attempt already exists with this title.'); END IF;
 INSERT INTO department_offering_quotas(department_id,offering_id,origin_year_id,policy_id,seat_limit)
 SELECT department_id,o.id,y.id,id,seat_limit FROM department_quota_policies WHERE department_id=role_row.department_id AND academic_year_id=y.id
 ON CONFLICT(department_id,offering_id) DO NOTHING;
 SELECT * INTO q FROM department_offering_quotas WHERE department_id=role_row.department_id AND offering_id=o.id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('The HoD must configure a departmental quota.'); END IF;
 IF (SELECT count(*) FROM quota_reservations WHERE quota_id=q.id AND state<>'RELEASED')>=q.seat_limit THEN PERFORM fail('No seats are available for this offering.'); END IF;
 stage:=CASE WHEN role_row.role='DRC_HEAD' THEN 'HOD' ELSE 'DRC_HEAD' END;
 prior:=to_jsonb(a);
 UPDATE nptel_applications SET status=CASE WHEN stage='HOD' THEN 'PENDING_HOD_REVIEW' ELSE 'PENDING_DRC_REVIEW' END,
 origin_department_id=role_row.department_id,responsible_department_id=role_row.department_id,submitted_at=clock_timestamp(),metadata_version=o.metadata_version,version=version+1 WHERE id=a.id RETURNING * INTO a;
 INSERT INTO quota_reservations(application_id,quota_id,state) VALUES(a.id,q.id,'HELD');
 INSERT INTO application_review_tasks(application_id,required_role,department_id) VALUES(a.id,stage,role_row.department_id);
 INSERT INTO completion_deadlines(application_id,original_date,effective_date)
 SELECT a.id,d,d FROM (SELECT (y.end_date+make_interval(months=>y.buffer_months))::date d) deadline;
 PERFORM record_event(p_actor,role_row.role,role_row.id,role_row.department_id,'application',a.id,'SUBMITTED',prior,to_jsonb(a),a.purpose,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) SELECT staff_id,a.id||':submitted','An application is ready for review.',
 CASE stage WHEN 'HOD' THEN '/hod/applications/' ELSE '/drc/applications/' END||a.id FROM current_authority WHERE department_id=a.responsible_department_id AND role=stage;
 RETURN a;
END $$;

CREATE FUNCTION decide_application(p_actor uuid,p_id uuid,p_version integer,p_decision text,p_reason nonempty,p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; auth record; roles role_code[]; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Application unavailable.','P0404'); END IF;
 IF a.staff_id=p_actor THEN PERFORM fail('An independent reviewer must decide your application.','P0403'); END IF;
 roles:=CASE a.status WHEN 'PENDING_DRC_REVIEW' THEN ARRAY['DRC_HEAD']::role_code[] WHEN 'PENDING_HOD_REVIEW' THEN ARRAY['HOD']::role_code[] ELSE ARRAY['HOD','DRC_HEAD']::role_code[] END;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,roles,'APPLICATION') LIMIT 1;
 IF NOT FOUND THEN PERFORM fail('You do not hold current authority for this stage.','P0403'); END IF;
 IF p_version<>a.version OR NOT (a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') OR (a.status='APPROVED' AND p_decision='REJECT')) THEN PERFORM fail('The application changed. Refresh its timeline.'); END IF;
 IF p_decision NOT IN ('APPROVE','REJECT') THEN PERFORM fail('Select a valid decision.','P0422'); END IF;
 prior:=to_jsonb(a);
 UPDATE application_review_tasks SET closed_at=clock_timestamp() WHERE application_id=p_id AND closed_at IS NULL;
 IF p_decision='REJECT' THEN
   a.status:='REJECTED';
   UPDATE quota_reservations SET state='RELEASED',changed_at=clock_timestamp() WHERE application_id=p_id;
   UPDATE annual_compliance_credits SET active=false WHERE certificate_id IN (SELECT id FROM certificate_submissions WHERE application_id=p_id);
 ELSIF a.status='PENDING_DRC_REVIEW' THEN
   a.status:='PENDING_HOD_REVIEW';
   INSERT INTO application_review_tasks(application_id,required_role,department_id) VALUES(a.id,'HOD',a.responsible_department_id);
 ELSE
   a.status:='APPROVED';
   UPDATE quota_reservations SET state='CONFIRMED',changed_at=clock_timestamp() WHERE application_id=p_id AND state='HELD';
   INSERT INTO course_participations(application_id) VALUES(p_id);
 END IF;
 UPDATE nptel_applications SET status=a.status,version=version+1 WHERE id=p_id RETURNING * INTO a;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'application',a.id,p_decision,prior,to_jsonb(a)||jsonb_build_object('delegation_id',auth.delegation_id),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,a.id||':'||a.version,'Application decision recorded: '||a.status,'/app/nptel/applications/'||a.id);
 RETURN a;
END $$;
