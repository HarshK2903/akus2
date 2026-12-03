CREATE FUNCTION validate_review_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') AND NEW.status IN ('PENDING_HOD_REVIEW','APPROVED') AND NEW.status<>OLD.status THEN
  IF NOT EXISTS(SELECT FROM current_employment e WHERE e.id=NEW.employment_id) THEN PERFORM fail('Applicant employment ended. Resolve the separation chronology.'); END IF;
  IF EXISTS(SELECT FROM completion_deadlines d WHERE d.application_id=NEW.id AND d.effective_date<today()) THEN PERFORM fail('Completion deadline has passed. Review the pending application before closure.'); END IF;
  IF NOT EXISTS(SELECT FROM course_offerings o WHERE o.id=NEW.offering_id AND o.eligible AND o.weeks IS NOT NULL) THEN PERFORM fail('The offering needs a current eligibility review.'); END IF;
  IF EXISTS(SELECT FROM prior_course_outcome_reviews p WHERE p.staff_id=NEW.staff_id AND p.canonical_id=NEW.canonical_id AND p.status='VERIFIED_CERTIFICATE') THEN PERFORM fail('An earlier verified certificate conflicts with this course.'); END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_final_review BEFORE UPDATE OF status ON nptel_applications FOR EACH ROW EXECUTE FUNCTION validate_review_transition();

CREATE FUNCTION notify_reviewers(p_department uuid,p_role role_code[],p_action text,p_owner uuid,p_event text,p_message text,p_suffix text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE recipient record; count_sent integer:=0;
BEGIN
 FOR recipient IN SELECT DISTINCT s.id,r.actor_role FROM staff_members s
 CROSS JOIN LATERAL reviewer(s.id,p_department,p_role,p_action) r WHERE s.id<>p_owner AND s.provisioned LOOP
  INSERT INTO notifications(staff_id,event_key,message,path)
  VALUES(recipient.id,p_event,p_message,CASE recipient.actor_role WHEN 'HOD' THEN '/hod/' ELSE '/drc/' END||p_suffix) ON CONFLICT DO NOTHING;
  count_sent:=count_sent+1;
 END LOOP;
 IF count_sent=0 THEN
  INSERT INTO notifications(staff_id,event_key,message,path)
  SELECT a.staff_id,'authority-gap:'||p_event,'A departmental review is waiting for a conflict-free appointment.','/admin/appointments' FROM current_authority a WHERE a.role='ADMIN'
  ON CONFLICT DO NOTHING;
 END IF;
END $$;
CREATE FUNCTION queue_academic_notification() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; target role_code;
BEGIN
 IF TG_TABLE_NAME='application_review_tasks' THEN
  SELECT * INTO STRICT a FROM nptel_applications WHERE id=NEW.application_id;
  target:=NEW.required_role;
  IF NEW.closed_at IS NULL THEN
   PERFORM notify_reviewers(NEW.department_id,ARRAY[target],'APPLICATION',a.staff_id,
    CASE WHEN a.submitted_at IS NOT NULL AND NEW.required_role='DRC_HEAD' THEN a.id||':submitted' ELSE NEW.id||':review:'||NEW.department_id END,
    'An application is ready for departmental review.','applications/'||a.id);
  END IF;
 ELSIF TG_TABLE_NAME='certificate_submissions' THEN
  SELECT * INTO STRICT a FROM nptel_applications WHERE id=NEW.application_id;
  PERFORM notify_reviewers(a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE',a.staff_id,NEW.id||':uploaded','Timely certificate evidence is ready for verification.','certificates/'||NEW.id);
 ELSIF TG_TABLE_NAME='extension_requests' THEN
  SELECT * INTO STRICT a FROM nptel_applications WHERE id=NEW.application_id;
  PERFORM notify_reviewers(a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'EXTENSION',a.staff_id,NEW.id||':requested','A deadline extension needs a decision before expiry.','extensions/'||NEW.id);
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER notify_new_task AFTER INSERT OR UPDATE OF department_id ON application_review_tasks FOR EACH ROW EXECUTE FUNCTION queue_academic_notification();
CREATE TRIGGER notify_certificate_upload AFTER INSERT ON certificate_submissions FOR EACH ROW EXECUTE FUNCTION queue_academic_notification();
CREATE TRIGGER notify_extension_request AFTER INSERT ON extension_requests FOR EACH ROW EXECUTE FUNCTION queue_academic_notification();

CREATE OR REPLACE FUNCTION submit_application(p_actor uuid,p_id uuid,p_version integer,p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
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
 RETURN a;
END $$;

