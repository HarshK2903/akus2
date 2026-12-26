-- Wording for notices.
CREATE FUNCTION course_title(p_application uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT c.title FROM nptel_applications a JOIN canonical_courses c ON c.id=a.canonical_id WHERE a.id=p_application
$$;
CREATE FUNCTION spoken_date(p_date date) RETURNS text LANGUAGE sql IMMUTABLE AS $$SELECT to_char(p_date,'FMDD Mon YYYY')$$;
CREATE FUNCTION due_phrase(p_date date) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE p_date-today() WHEN 0 THEN 'today' WHEN 1 THEN 'tomorrow' ELSE 'in '||(p_date-today())||' days' END||', '||spoken_date(p_date)
$$;
-- A declared enrollment decides whether a withdrawal needs the HoD. It can be corrected, never erased.
CREATE FUNCTION keep_declared_enrollment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.enrolled_on IS NOT NULL AND NEW.enrolled_on IS NULL THEN
  PERFORM fail('An enrollment date has been declared. Correct the date, or withdraw the application so the HoD can review the seat.','P0422');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keep_declared_enrollment BEFORE UPDATE OF enrolled_on ON course_participations FOR EACH ROW EXECUTE FUNCTION keep_declared_enrollment();
-- One official allocation per person, subject, department and year at any time.
CREATE FUNCTION prevent_duplicate_teaching() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT FROM teaching_assignments t WHERE t.id<>NEW.id AND t.employment_id=NEW.employment_id AND t.department_id=NEW.department_id
  AND t.subject_id=NEW.subject_id AND t.academic_year_id=NEW.academic_year_id AND daterange(t.start_date,t.end_date,'[]') && daterange(NEW.start_date,NEW.end_date,'[]')) THEN
  PERFORM fail('This teaching assignment is already recorded for the same person, subject and academic year.');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER prevent_duplicate_teaching BEFORE INSERT OR UPDATE OF subject_id,start_date,end_date ON teaching_assignments FOR EACH ROW EXECUTE FUNCTION prevent_duplicate_teaching();
-- Corrected roles or employment can remove the basis of an obligation. Established duties with an eligible day remain.
CREATE FUNCTION reassess_obligations(p_staff uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM reconcile_obligations();
 UPDATE annual_obligations o SET applicable=false WHERE o.staff_id=p_staff AND o.applicable AND NOT EXISTS
  (SELECT FROM eligible_annual_dates q WHERE q.staff_id=o.staff_id AND q.academic_year_id=o.academic_year_id);
 UPDATE annual_obligations o SET eligibility_date=q.eligibility_date FROM eligible_annual_dates q
 WHERE o.staff_id=p_staff AND q.staff_id=o.staff_id AND q.academic_year_id=o.academic_year_id AND o.eligibility_date<>q.eligibility_date;
 UPDATE subject_obligations o SET applicable=false WHERE o.staff_id=p_staff AND o.applicable AND NOT EXISTS
  (SELECT FROM qualifying_teaching q WHERE q.employment_id=o.employment_id AND q.subject_id=o.subject_id);
 UPDATE subject_obligations o SET first_assignment_id=q.id,start_date=q.start_date FROM
  (SELECT DISTINCT ON(employment_id,subject_id) * FROM qualifying_teaching WHERE staff_id=p_staff ORDER BY employment_id,subject_id,start_date,id) q
 WHERE o.employment_id=q.employment_id AND o.subject_id=q.subject_id AND o.first_assignment_id<>q.id;
END $$;
-- A DRC Head remains a faculty member, so the end of that appointment never leaves the person without a role.
CREATE FUNCTION retain_faculty_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source)
 SELECT NEW.staff_id,NEW.employment_id,'FACULTY',NEW.department_id,NEW.start_date,NEW.source
 WHERE NOT EXISTS(SELECT FROM role_appointments f WHERE f.staff_id=NEW.staff_id AND f.role='FACULTY' AND daterange(f.start_date,f.end_date,'[)') && daterange(NEW.start_date,NULL,'[)'))
  AND NOT EXISTS(SELECT FROM employment_periods e WHERE e.id=NEW.employment_id AND e.separation_date IS NOT NULL);
 RETURN NULL;
END $$;
CREATE TRIGGER retain_faculty_role AFTER INSERT ON role_appointments FOR EACH ROW WHEN (NEW.role='DRC_HEAD') EXECUTE FUNCTION retain_faculty_role();
DO $$
DECLARE head role_appointments; kept role_appointments;
BEGIN
 FOR head IN SELECT a.* FROM role_appointments a JOIN current_employment e ON e.id=a.employment_id WHERE a.role='DRC_HEAD' AND daterange(a.start_date,a.end_date,'[)') @> today()
  AND NOT EXISTS(SELECT FROM role_appointments f WHERE f.staff_id=a.staff_id AND f.role='FACULTY' AND daterange(f.start_date,f.end_date,'[)') && daterange(a.start_date,NULL,'[)')) LOOP
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(head.staff_id,head.employment_id,'FACULTY',head.department_id,head.start_date,head.source) RETURNING * INTO kept;
  PERFORM record_event(NULL,NULL,NULL,kept.department_id,'appointment',kept.id,'APPOINTED',NULL,to_jsonb(kept),'A DRC Head remains a faculty member.','migration-030');
 END LOOP;
END $$;
-- A department whose only DRC Head cannot act on a case, as acting HoD or as the applicant, sends it to the HoD.
CREATE FUNCTION drc_unavailable(p_department uuid,p_applicant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM current_authority a WHERE a.department_id=p_department AND a.role='DRC_HEAD')
 AND NOT EXISTS(SELECT FROM current_authority a CROSS JOIN LATERAL reviewer(a.staff_id,p_department,ARRAY['DRC_HEAD']::role_code[],'APPLICATION') r
  WHERE a.department_id=p_department AND a.role='DRC_HEAD' AND a.staff_id<>p_applicant)
$$;
CREATE FUNCTION route_unreviewable_applications() RETURNS void LANGUAGE plpgsql AS $$
DECLARE waiting nptel_applications; moved nptel_applications;
BEGIN
 FOR waiting IN SELECT a.* FROM nptel_applications a WHERE a.status='PENDING_DRC_REVIEW' AND drc_unavailable(a.responsible_department_id,a.staff_id) FOR UPDATE LOOP
  BEGIN
   UPDATE application_review_tasks SET closed_at=clock_timestamp() WHERE application_id=waiting.id AND closed_at IS NULL;
   UPDATE nptel_applications SET status='PENDING_HOD_REVIEW',version=version+1 WHERE id=waiting.id RETURNING * INTO moved;
   INSERT INTO application_review_tasks(application_id,required_role,department_id) VALUES(waiting.id,'HOD',waiting.responsible_department_id);
   PERFORM record_event(NULL,NULL,NULL,waiting.responsible_department_id,'application',waiting.id,'ROUTED_TO_HOD',to_jsonb(waiting),to_jsonb(moved),
    'The DRC Head cannot review this application, so it moved to the HoD.','routing');
   INSERT INTO notifications(staff_id,event_key,message,path) VALUES(waiting.staff_id,waiting.id||':'||moved.version,
    'Moved to the HoD because the DRC Head cannot review it: '||course_title(waiting.id),'/app/nptel/applications/'||waiting.id);
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; -- An expired or conflicting application keeps its current stage for manual closure.
  END;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION submit_application(p_actor uuid, p_id uuid, p_version integer, p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; o course_offerings; q department_offering_quotas; y academic_years; role_row role_appointments; prior jsonb; stage role_code;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id AND staff_id=p_actor FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Application unavailable.','P0404'); END IF;
 IF a.status<>'DRAFT' OR a.version<>p_version THEN PERFORM fail('Refresh this draft before submitting.'); END IF;
 SELECT * INTO role_row FROM current_authority WHERE staff_id=p_actor AND employment_id=a.employment_id AND role IN ('FACULTY','DRC_HEAD') ORDER BY role DESC LIMIT 1;
 IF NOT FOUND OR EXISTS(SELECT FROM current_authority WHERE staff_id=p_actor AND role='HOD') THEN PERFORM fail('A current faculty appointment is required.','P0403'); END IF;
 SELECT * INTO y FROM academic_years WHERE id=a.academic_year_id AND status='ACTIVE' AND today() BETWEEN start_date AND end_date;
 IF NOT FOUND THEN PERFORM fail('Applications can only be submitted in the active academic year.'); END IF;
 SELECT * INTO o FROM course_offerings WHERE id=a.offering_id FOR SHARE;
 IF NOT o.eligible THEN PERFORM fail('This offering is not eligible. It must be on the NPTEL platform and match its recorded title.','P0422'); END IF;
 IF o.weeks IS NULL THEN PERFORM fail('The provider has not published the course duration. Refresh the provider details, then submit.','P0422'); END IF;
 IF NOT a.share_scores THEN PERFORM fail('Confirm score sharing before submitting.','P0422'); END IF;
 IF EXISTS(SELECT FROM nptel_applications other JOIN certificate_submissions c ON c.application_id=other.id AND c.status='VERIFIED' WHERE other.staff_id=p_actor AND other.canonical_id=a.canonical_id AND other.id<>a.id) THEN PERFORM fail('You already hold a verified certificate for this course. A certified course cannot be repeated.'); END IF;
 IF EXISTS(SELECT FROM nptel_applications other WHERE other.staff_id=p_actor AND other.canonical_id=a.canonical_id AND other.id<>a.id AND other.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED','INTEGRITY_REVIEW') AND NOT other.attempt_closed) THEN PERFORM fail('You already have an open application for this course.'); END IF;
 INSERT INTO department_offering_quotas(department_id,offering_id,origin_year_id,policy_id,seat_limit)
 SELECT department_id,o.id,y.id,id,seat_limit FROM department_quota_policies WHERE department_id=role_row.department_id AND academic_year_id=y.id
 ON CONFLICT(department_id,offering_id) DO NOTHING;
 SELECT * INTO q FROM department_offering_quotas WHERE department_id=role_row.department_id AND offering_id=o.id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Your HoD has not set the departmental quota for this academic year. Submit after it is set.'); END IF;
 IF (SELECT count(*) FROM quota_reservations WHERE quota_id=q.id AND state<>'RELEASED')>=q.seat_limit THEN PERFORM fail('No seats are available for this offering in your department. Your draft is saved.'); END IF;
 stage:=CASE WHEN role_row.role='DRC_HEAD' OR drc_unavailable(role_row.department_id,p_actor) THEN 'HOD' ELSE 'DRC_HEAD' END;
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
CREATE OR REPLACE FUNCTION decide_application(p_actor uuid, p_id uuid, p_version integer, p_decision text, p_reason nonempty, p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; auth record; roles role_code[]; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Application unavailable.','P0404'); END IF;
 IF a.staff_id=p_actor THEN PERFORM fail('An independent reviewer must decide your application.','P0403'); END IF;
 roles:=CASE a.status WHEN 'PENDING_DRC_REVIEW' THEN ARRAY['DRC_HEAD']::role_code[] WHEN 'PENDING_HOD_REVIEW' THEN ARRAY['HOD']::role_code[] ELSE ARRAY['HOD','DRC_HEAD']::role_code[] END;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,roles,'APPLICATION') LIMIT 1;
 IF NOT FOUND THEN PERFORM fail('You do not hold current authority for this stage.','P0403'); END IF;
 IF p_version<>a.version OR NOT (a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') OR (a.status='APPROVED' AND p_decision='REJECT')) THEN PERFORM fail('Another action already changed this application. The latest record is shown.'); END IF;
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
   INSERT INTO course_participations(application_id) VALUES(p_id) ON CONFLICT(application_id) DO NOTHING;
 END IF;
 UPDATE nptel_applications SET status=a.status,version=version+1 WHERE id=p_id RETURNING * INTO a;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'application',a.id,p_decision,prior,to_jsonb(a)||jsonb_build_object('delegation_id',auth.delegation_id),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,a.id||':'||a.version,CASE a.status WHEN 'PENDING_HOD_REVIEW' THEN 'Recommended by the DRC Head and now with the HoD: '||course_title(a.id) WHEN 'APPROVED' THEN 'Application approved: '||course_title(a.id) ELSE 'Application rejected: '||course_title(a.id)||'. Open it to read the reason.' END,'/app/nptel/applications/'||a.id);
 RETURN a;
END $$;
CREATE OR REPLACE FUNCTION decide_certificate(p_actor uuid, p_id uuid, p_version integer, p_approve boolean, p_checks jsonb, p_mappings jsonb, p_reason nonempty, p_request text) RETURNS certificate_submissions LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; c certificate_submissions; v certificate_versions; d completion_deadlines; auth record; m record; w integer; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM certificate_submissions WHERE id=p_id) FOR UPDATE;
 SELECT * INTO c FROM certificate_submissions WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Certificate unavailable.','P0404'); END IF;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE') LIMIT 1;
 IF NOT FOUND OR a.staff_id=p_actor THEN PERFORM fail('An independent departmental verifier is required.','P0403'); END IF;
 IF c.status='VERIFIED' AND p_approve THEN PERFORM fail('This certificate is already verified.'); END IF;
 IF c.version<>p_version OR NOT(c.status='PENDING_VERIFICATION' OR (c.status='VERIFIED' AND NOT p_approve)) THEN PERFORM fail('Certificate review has already changed.'); END IF;
 prior:=to_jsonb(c);
 IF p_approve THEN
   IF a.status NOT IN ('APPROVED','CLOSED_SEPARATION') OR NOT coalesce(p_checks @> '{"authenticity":true,"name":true,"course":true,"score":true,"classification":true,"timeliness":true}',false)
   OR coalesce(p_checks->>'scoreSharing','') NOT IN ('CONFIRMED','ISSUE','UNAVAILABLE') THEN PERFORM fail('Complete the evidence checklist for an approved application.','P0422'); END IF;
   SELECT * INTO STRICT v FROM certificate_versions WHERE certificate_id=c.id AND version=c.evidence_version;
   SELECT * INTO STRICT d FROM completion_deadlines WHERE application_id=a.id;
   IF a.status='CLOSED_SEPARATION' AND NOT EXISTS(SELECT FROM employment_periods e JOIN audit_events h ON h.resource='application' AND h.resource_id=a.id AND h.event='CLOSED_SEPARATION' AND h.previous_state->>'status'='APPROVED' WHERE e.id=a.employment_id AND v.actual_exam>=e.joining_date AND v.actual_exam<e.separation_date) THEN PERFORM fail('Historical recognition requires an approved participation and a qualifying exam before separation.','P0422'); END IF;
   IF greatest(v.actual_exam,v.issued_on,(c.submitted_at AT TIME ZONE 'Asia/Kolkata')::date)>d.effective_date OR v.issued_on>today()
   OR NOT EXISTS(SELECT FROM evidence_files WHERE id=v.file_id AND staff_id=a.staff_id AND scan_status='CLEAN') THEN PERFORM fail('Timely, clean evidence belonging to this applicant is required.','P0422'); END IF;
   IF EXISTS(SELECT FROM certificate_versions v2 JOIN evidence_files f2 ON f2.id=v2.file_id
   JOIN certificate_submissions c2 ON c2.id=v2.certificate_id AND c2.evidence_version=v2.version AND c2.status='VERIFIED'
   WHERE c2.id<>c.id AND (v2.verification_url=v.verification_url OR f2.sha256=(SELECT sha256 FROM evidence_files WHERE id=v.file_id))) THEN PERFORM fail('The evidence is already linked to a verified certificate.'); END IF;
   SELECT (payload->>'durationWeeks')::integer INTO w FROM course_metadata_versions WHERE offering_id=a.offering_id AND version=a.metadata_version;
   IF w IS NULL THEN PERFORM fail('The submitted metadata needs duration review.'); END IF;
   IF NOT a.emerging OR (v.score>=75 AND v.classification IN ('ELITE_SILVER','ELITE_GOLD')) THEN
     INSERT INTO annual_compliance_credits(certificate_id,obligation_id,canonical_id,weeks)
     SELECT c.id,o.id,a.canonical_id,w FROM annual_obligations o WHERE o.staff_id=a.staff_id AND o.academic_year_id=a.academic_year_id
     ON CONFLICT(certificate_id) DO UPDATE SET active=true,weeks=excluded.weeks WHERE annual_compliance_credits.obligation_id=excluded.obligation_id;
   END IF;
   FOR m IN SELECT * FROM jsonb_to_recordset(p_mappings) AS input(obligation_id uuid,reason nonempty) LOOP
     IF v.score<75 OR v.classification NOT IN ('ELITE_SILVER','ELITE_GOLD') OR NOT EXISTS(
       SELECT FROM subject_obligations s JOIN employment_periods e ON e.id=s.employment_id WHERE s.id=m.obligation_id AND e.id=a.employment_id AND s.staff_id=a.staff_id AND v.actual_exam>=e.joining_date AND v.actual_exam<=s.deadline
     ) THEN PERFORM fail('Subject mapping requires timely Silver evidence and matching employment.','P0422'); END IF;
     INSERT INTO certificate_subject_mappings(certificate_id,obligation_id,reason,reviewed_by) VALUES(c.id,m.obligation_id,m.reason,p_actor)
     ON CONFLICT(certificate_id,obligation_id) DO UPDATE SET active=true,reason=excluded.reason,reviewed_by=p_actor;
   END LOOP;
   UPDATE nptel_applications SET attempt_closed=true,version=version+1 WHERE id=a.id;
   UPDATE quota_reservations SET state='CONSUMED',changed_at=clock_timestamp() WHERE application_id=a.id AND state='CONFIRMED';
 ELSE
   UPDATE annual_compliance_credits SET active=false WHERE certificate_id=c.id;
   UPDATE certificate_subject_mappings SET active=false WHERE certificate_id=c.id;
 END IF;
 UPDATE certificate_submissions SET status=CASE WHEN p_approve THEN 'VERIFIED' WHEN c.status='VERIFIED' THEN 'VERIFICATION_REVERSED' ELSE 'REJECTED' END,version=version+1 WHERE id=c.id RETURNING * INTO c;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'certificate',c.id,c.status,prior,to_jsonb(c)||jsonb_build_object('checks',p_checks,'mappings',p_mappings,'delegation_id',auth.delegation_id),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,c.id||':'||c.version,CASE c.status WHEN 'VERIFIED' THEN 'Certificate verified: ' WHEN 'REJECTED' THEN 'Certificate rejected. Open it to read the reason: ' ELSE 'Certificate verification reversed. Open it to read the reason: ' END||course_title(a.id),'/app/nptel/certificates/'||c.id);
 RETURN c;
END $$;
CREATE OR REPLACE FUNCTION decide_extension(p_actor uuid, p_id uuid, p_version integer, p_approve boolean, p_date date, p_reason nonempty, p_request text) RETURNS extension_requests LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; d completion_deadlines; x extension_requests; auth record; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM extension_requests WHERE id=p_id) FOR UPDATE;
 SELECT * INTO x FROM extension_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR a.status<>'APPROVED' THEN PERFORM fail('Extension unavailable.','P0404'); END IF;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'EXTENSION') LIMIT 1;
 IF NOT FOUND OR a.staff_id=p_actor THEN PERFORM fail('An authorized independent reviewer is required.','P0403'); END IF;
 SELECT * INTO STRICT d FROM completion_deadlines WHERE application_id=a.id FOR UPDATE;
 IF x.version<>p_version OR x.status<>'PENDING' OR d.effective_date<>x.previous_date THEN PERFORM fail('The extension changed. Refresh the record.'); END IF;
 IF today()>d.effective_date THEN PERFORM fail('The existing deadline expired. A late extension is unavailable.'); END IF;
 prior:=to_jsonb(x);
 IF p_approve THEN
   IF p_date IS NULL OR p_date<=d.effective_date THEN PERFORM fail('Select a later authorized date.','P0422'); END IF;
   UPDATE completion_deadlines SET effective_date=p_date,version=version+1 WHERE application_id=a.id;
 END IF;
 UPDATE extension_requests SET status=CASE WHEN p_approve THEN 'APPROVED' ELSE 'REJECTED' END,version=version+1 WHERE id=p_id RETURNING * INTO x;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'extension',x.id,x.status,prior,to_jsonb(x)||jsonb_build_object('authorized_date',CASE WHEN p_approve THEN p_date END,'delegation_id',auth.delegation_id),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,x.id||':decision',CASE WHEN p_approve THEN 'Extension approved. Your new deadline is '||spoken_date(p_date)||': ' ELSE 'Extension rejected. Your deadline is still '||spoken_date(d.effective_date)||': ' END||course_title(a.id),'/app/nptel/extensions/'||x.id);
 RETURN x;
END $$;
CREATE OR REPLACE FUNCTION resolve_withdrawal(p_actor uuid, p_case uuid, p_version integer, p_release boolean, p_start date, p_reason nonempty, p_request text) RETURNS withdrawal_reviews LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; w withdrawal_reviews; h record; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM withdrawal_reviews WHERE id=p_case) FOR UPDATE;
 SELECT * INTO w FROM withdrawal_reviews WHERE id=p_case FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Withdrawal review unavailable.','P0404'); END IF;
 SELECT * INTO h FROM reviewer(p_actor,a.responsible_department_id,ARRAY['HOD']::role_code[],'APPLICATION') LIMIT 1;
 IF NOT FOUND OR p_actor=a.staff_id THEN PERFORM fail('Independent current HoD review required.','P0403'); END IF;
 IF w.version<>p_version OR w.status<>'PENDING' OR a.status<>'WITHDRAWN' THEN PERFORM fail('Withdrawal review changed.'); END IF;
 IF p_start IS NULL OR (w.commencement_at_request IS NOT NULL AND p_start<>w.commencement_at_request) THEN PERFORM fail('Confirm the documented commencement date.','P0422'); END IF;
 IF p_release AND p_start<=w.requested_on THEN PERFORM fail('Withdrawal at or after commencement retains the seat.','P0422'); END IF;
 prior:=to_jsonb(w);
 UPDATE quota_reservations SET state=CASE WHEN p_release THEN 'RELEASED' ELSE 'CONSUMED' END,changed_at=clock_timestamp() WHERE application_id=a.id;
 UPDATE withdrawal_reviews SET status=CASE WHEN p_release THEN 'RELEASED' ELSE 'RETAINED' END, version=version+1 WHERE id=w.id RETURNING * INTO w;
 UPDATE nptel_applications SET attempt_closed=true,version=version+1 WHERE id=a.id;
 PERFORM record_event(p_actor,h.actor_role,h.appointment_id,a.responsible_department_id,'withdrawal',w.id,w.status,prior,to_jsonb(w)||jsonb_build_object('confirmed_commencement',p_start),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,w.id||':resolved',CASE WHEN p_release THEN 'Withdrawal reviewed. The seat was released: ' ELSE 'Withdrawal reviewed. The seat stays counted: ' END||course_title(a.id),'/app/nptel/applications/'||a.id);
 RETURN w;
END $$;
CREATE OR REPLACE FUNCTION resolve_integrity(p_actor uuid, p_case uuid, p_version integer, p_uphold boolean, p_basis nonempty, p_request text) RETURNS integrity_reviews LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; item integrity_reviews; h record; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM integrity_reviews WHERE id=p_case) FOR UPDATE;
 SELECT * INTO item FROM integrity_reviews WHERE id=p_case FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Integrity case unavailable.','P0404'); END IF;
 SELECT * INTO h FROM reviewer(p_actor,a.responsible_department_id,ARRAY['HOD']::role_code[],'APPLICATION') LIMIT 1;
 IF NOT FOUND OR p_actor=a.staff_id THEN PERFORM fail('An independent departmental reviewer is required.','P0403'); END IF;
 IF item.status<>'PENDING' OR item.version<>p_version OR a.status<>'INTEGRITY_REVIEW' THEN PERFORM fail('Refresh the integrity case before deciding.'); END IF;
 prior:=to_jsonb(item);
 IF p_uphold THEN
  -- A same-title collision needs an audited identity correction before newer recognition can resume.
  IF EXISTS(SELECT FROM prior_course_outcome_reviews p WHERE p.id=item.prior_review_id AND p.status='VERIFIED_CERTIFICATE' AND p.canonical_id=a.canonical_id)
  THEN PERFORM fail('The verified earlier certificate still identifies this course. Resolve the identity or prior outcome before upholding recognition.'); END IF;
  UPDATE nptel_applications SET status=item.previous_status,version=version+1 WHERE id=a.id;
  UPDATE annual_compliance_credits ac SET active=true FROM certificate_submissions c WHERE c.id=ac.certificate_id AND c.status='VERIFIED' AND ac.certificate_id=item.suspended_annual_credit;
 ELSE
  UPDATE nptel_applications SET status='REJECTED',attempt_closed=true,version=version+1 WHERE id=a.id;
  UPDATE quota_reservations SET state='RELEASED',changed_at=clock_timestamp() WHERE application_id=a.id AND state<>'RELEASED';
  UPDATE application_review_tasks SET closed_at=clock_timestamp() WHERE application_id=a.id AND closed_at IS NULL;
 END IF;
 UPDATE integrity_reviews SET status=CASE WHEN p_uphold THEN 'UPHELD' ELSE 'INVALIDATED' END,version=version+1 WHERE id=item.id RETURNING * INTO item;
 PERFORM record_event(p_actor,h.actor_role,h.appointment_id,a.responsible_department_id,'integrity',item.id,item.status,prior,to_jsonb(item),p_basis,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,item.id||':resolution',CASE WHEN p_uphold THEN 'Integrity review complete. Your application continues: ' ELSE 'Integrity review complete. This attempt repeats a certified course and is closed: ' END||course_title(a.id),'/app/nptel/applications/'||a.id);
 RETURN item;
END $$;
CREATE OR REPLACE FUNCTION decide_profile_change(p_actor uuid, p_id uuid, p_version integer, p_approve boolean, p_reason nonempty, p_request text, p_change uuid) RETURNS profile_change_requests LANGUAGE plpgsql AS $$
DECLARE r profile_change_requests; original profile_change_requests; staff staff_members; changed staff_members;
 office role_code; appointment uuid; delegation uuid; next_state text;
BEGIN
 SELECT * INTO r FROM profile_change_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR r.staff_id=p_actor THEN PERFORM fail('Independent authorized reviewer required.','P0403'); END IF;
 IF r.status='PENDING_HOD' THEN
  office:='HOD';
  SELECT appointment_id,delegation_id INTO appointment,delegation FROM reviewer(p_actor,r.department_id,ARRAY['HOD']::role_code[],'CORRECTION');
 ELSE
  office:='ADMIN';
  SELECT id INTO appointment FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 END IF;
 IF appointment IS NULL THEN PERFORM fail('Current review authority required.','P0403'); END IF;
 IF r.version<>p_version OR r.status NOT IN ('PENDING_HOD','PENDING_ADMIN') THEN PERFORM fail('Request has changed.'); END IF;
 original:=r;
 next_state:=CASE WHEN NOT p_approve THEN 'REJECTED' WHEN office='HOD' THEN 'PENDING_ADMIN' ELSE 'APPLIED' END;
 IF next_state='APPLIED' AND r.field IN ('department','teaching','employment') THEN
  IF NOT EXISTS(SELECT FROM profile_correction_events WHERE request_id=r.id AND event_id=p_change) THEN
   PERFORM fail('Select the recorded official change for this staff member and request.','P0422');
  END IF;
  IF r.effective_date>today() THEN PERFORM fail('The effective date has not been reached.'); END IF;
 ELSIF next_state='APPLIED' THEN
  SELECT * INTO STRICT staff FROM staff_members WHERE id=r.staff_id FOR UPDATE;
  IF to_jsonb(staff)->>r.field IS DISTINCT FROM r.old_value THEN PERFORM fail('The official record has changed. Review its history.'); END IF;
  IF r.effective_date>today() THEN PERFORM fail('The effective date has not been reached.'); END IF;
  UPDATE staff_members SET name=CASE WHEN r.field='name' THEN r.new_value ELSE name END,
   employee_id=CASE WHEN r.field='employee_id' THEN r.new_value ELSE employee_id END,
   designation=CASE WHEN r.field='designation' THEN r.new_value ELSE designation END,
   official_email=CASE WHEN r.field='official_email' THEN lower(r.new_value) ELSE official_email END,
   version=version+1 WHERE id=staff.id RETURNING * INTO changed;
  IF changed.official_email<>staff.official_email THEN UPDATE sessions SET revoked_at=now() WHERE staff_id=staff.id AND revoked_at IS NULL; END IF;
  PERFORM record_event(p_actor,office,appointment,r.department_id,'staff',staff.id,'OFFICIAL_RECORD_CORRECTED',
   to_jsonb(staff),to_jsonb(changed)||jsonb_build_object('profile_request',r.id,'effective_date',r.effective_date,'source',r.source),p_reason,p_request);
 END IF;
 UPDATE profile_change_requests SET status=next_state,applied_event_id=CASE WHEN next_state='APPLIED' AND r.field IN ('department','teaching','employment') THEN p_change END,version=version+1 WHERE id=r.id RETURNING * INTO r;
 PERFORM record_event(p_actor,office,appointment,r.department_id,'profile-request',r.id,r.status,to_jsonb(original),
   to_jsonb(r)||jsonb_build_object('delegation_id',delegation),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(r.staff_id,r.id||':'||r.version,CASE r.status WHEN 'PENDING_ADMIN' THEN 'Your HoD recommended your record correction. An Admin will review it next.' WHEN 'APPLIED' THEN 'Your record correction was applied.' ELSE 'Your record correction was rejected. Open it to read the reason.' END,'/app/settings/requests/'||r.id);
 RETURN r;
END $$;
-- Every case that waits for a reviewer produces a notice and is retried when a new reviewer is appointed.
CREATE OR REPLACE FUNCTION request_withdrawal(p_actor uuid, p_id uuid, p_version integer, p_reason nonempty, p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; enrollment date; start_day date; prior jsonb; case_id uuid;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE staff_id=p_actor AND id=p_id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Personal application unavailable.','P0404'); END IF;
 IF a.version<>p_version OR a.attempt_closed OR a.status NOT IN ('DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED') THEN PERFORM fail('Refresh before withdrawing.'); END IF;
 SELECT enrolled_on INTO enrollment FROM course_participations WHERE application_id=a.id;
 SELECT start_date INTO start_day FROM course_offerings WHERE id=a.offering_id;
 IF a.status='DRAFT' OR (start_day IS NOT NULL AND (start_day<=today() OR enrollment IS NULL)) THEN
  RETURN withdraw_application(p_actor,p_id,p_version,p_reason,p_request);
 END IF;
 prior:=to_jsonb(a);
 INSERT INTO withdrawal_reviews(application_id,requested_on,declared_enrollment,commencement_at_request,reason)
 VALUES(a.id,today(),enrollment,start_day,p_reason) RETURNING id INTO case_id;
 UPDATE application_review_tasks SET closed_at=now() WHERE application_id=a.id AND closed_at IS NULL;
 UPDATE nptel_applications SET status='WITHDRAWN',version=version+1 WHERE id=a.id RETURNING * INTO a;
 PERFORM record_event(p_actor,NULL,NULL,a.responsible_department_id,'application',a.id,'WITHDRAWN_PENDING_QUOTA_REVIEW',prior,to_jsonb(a)||jsonb_build_object('withdrawal_review',case_id),p_reason,p_request);
 RETURN a;
END $$;
CREATE OR REPLACE FUNCTION notify_reviewers(p_department uuid, p_role role_code[], p_action text, p_owner uuid, p_event text, p_message text, p_suffix text) RETURNS void LANGUAGE plpgsql AS $$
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
  SELECT a.staff_id,'authority-gap:'||p_event,'A review in '||(SELECT name FROM departments WHERE id=p_department)||' has no available reviewer. Check its DRC Head and HoD appointments.','/admin/appointments' FROM current_authority a WHERE a.role='ADMIN'
  ON CONFLICT DO NOTHING;
 END IF;
END $$;
CREATE VIEW waiting_reviews AS
 SELECT t.department_id,ARRAY[t.required_role] roles,'APPLICATION' AS action,a.staff_id owner_id,'Application' kind,
  CASE WHEN t.required_role='DRC_HEAD' THEN a.id||':submitted' ELSE t.id||':review:'||t.department_id END event_key,'applications/'||a.id suffix,
  a.id application_id,c.title,s.name applicant,t.opened_at,d.effective_date due
 FROM application_review_tasks t JOIN nptel_applications a ON a.id=t.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id
 LEFT JOIN completion_deadlines d ON d.application_id=a.id WHERE t.closed_at IS NULL AND a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW')
 UNION ALL SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE',a.staff_id,'Certificate',
  x.id||':uploaded'||CASE WHEN x.evidence_version>1 THEN ':'||x.evidence_version ELSE '' END,'certificates/'||x.id,a.id,c.title,s.name,x.submitted_at,NULL
 FROM certificate_submissions x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE x.status='PENDING_VERIFICATION'
 UNION ALL SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'EXTENSION',a.staff_id,'Extension',x.id||':requested','extensions/'||x.id,a.id,c.title,s.name,x.requested_at,d.effective_date
 FROM extension_requests x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id
 JOIN completion_deadlines d ON d.application_id=a.id WHERE x.status='PENDING' AND d.effective_date>=today()
 UNION ALL SELECT a.responsible_department_id,ARRAY['HOD']::role_code[],'APPLICATION',a.staff_id,'Withdrawal',x.id||':withdrawal','withdrawals/'||x.id,a.id,c.title,s.name,x.requested_on::timestamptz,NULL
 FROM withdrawal_reviews x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE x.status='PENDING'
 UNION ALL SELECT a.responsible_department_id,ARRAY['HOD']::role_code[],'APPLICATION',a.staff_id,'Course integrity',x.id||':integrity','integrity/'||x.id,a.id,c.title,s.name,
  (SELECT min(h.recorded_at) FROM audit_events h WHERE h.resource='integrity' AND h.resource_id=x.id),NULL
 FROM integrity_reviews x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE x.status='PENDING'
 UNION ALL SELECT a.responsible_department_id,ARRAY['HOD']::role_code[],'SEPARATION',a.staff_id,'Separation seat',x.id||':separation','separation-cases/'||x.id,a.id,c.title,s.name,x.separation_date::timestamptz,NULL
 FROM separation_cases x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE x.status='PENDING'
 UNION ALL SELECT x.department_id,ARRAY['HOD']::role_code[],'APPLICATION',x.staff_id,'Prior course outcome',x.id||':prior-outcome','prior-outcomes/'||x.id,x.application_id,c.title,s.name,x.created_at,NULL
 FROM prior_course_outcome_reviews x JOIN canonical_courses c ON c.id=x.canonical_id JOIN staff_members s ON s.id=x.staff_id WHERE x.status='PENDING';
CREATE OR REPLACE FUNCTION reconcile_review_notices() RETURNS void LANGUAGE plpgsql AS $$
DECLARE item waiting_reviews;
BEGIN
 FOR item IN SELECT * FROM waiting_reviews LOOP
  PERFORM notify_reviewers(item.department_id,item.roles,item.action,item.owner_id,item.event_key,item.kind||' to review: '||item.title||' · '||item.applicant,item.suffix);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION queue_academic_notification() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item waiting_reviews;
BEGIN
 FOR item IN SELECT * FROM waiting_reviews w WHERE CASE TG_TABLE_NAME WHEN 'application_review_tasks' THEN w.suffix='applications/'||(to_jsonb(NEW)->>'application_id')
  ELSE split_part(w.suffix,'/',2)=NEW.id::text END LOOP
  PERFORM notify_reviewers(item.department_id,item.roles,item.action,item.owner_id,item.event_key,item.kind||' to review: '||item.title||' · '||item.applicant,item.suffix);
 END LOOP;
 RETURN NULL;
END $$;
CREATE TRIGGER notify_withdrawal AFTER INSERT ON withdrawal_reviews FOR EACH ROW EXECUTE FUNCTION queue_academic_notification();
CREATE TRIGGER notify_integrity AFTER INSERT ON integrity_reviews FOR EACH ROW EXECUTE FUNCTION queue_academic_notification();
CREATE TRIGGER notify_separation AFTER INSERT ON separation_cases FOR EACH ROW EXECUTE FUNCTION queue_academic_notification();
CREATE TRIGGER notify_prior_outcome AFTER INSERT ON prior_course_outcome_reviews FOR EACH ROW EXECUTE FUNCTION queue_academic_notification();
CREATE OR REPLACE FUNCTION notify_profile_reviewer(r profile_change_requests) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF r.status='PENDING_HOD' THEN
  PERFORM notify_reviewers(r.department_id,ARRAY['HOD']::role_code[],'CORRECTION',r.staff_id,
   r.id||':hod','Record correction to review: '||(SELECT name FROM staff_members WHERE id=r.staff_id),'profile-requests/'||r.id);
 ELSIF r.status='PENDING_ADMIN' THEN
  INSERT INTO notifications(staff_id,event_key,message,path)
   SELECT a.staff_id,r.id||':admin','Record correction to apply: '||(SELECT name FROM staff_members WHERE id=r.staff_id),'/admin/profile-requests/'||r.id
   FROM current_authority a WHERE a.role='ADMIN' AND a.staff_id<>r.staff_id ON CONFLICT DO NOTHING;
 END IF;
END $$;
-- Applicants hear about a suspended course and the outcome of a prior attempt.
CREATE FUNCTION notify_course_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='integrity_reviews' THEN
  INSERT INTO notifications(staff_id,event_key,message,path)
  SELECT a.staff_id,NEW.id||':opened','Your application is on hold for an integrity review: '||course_title(a.id),'/app/nptel/applications/'||a.id FROM nptel_applications a WHERE a.id=NEW.application_id;
 ELSE
  INSERT INTO notifications(staff_id,event_key,message,path)
  SELECT NEW.staff_id,NEW.id||':outcome:'||NEW.version,'Prior course outcome reviewed: '||c.title||'. '||CASE NEW.status WHEN 'VERIFIED_CERTIFICATE' THEN 'An earlier certificate was confirmed, so this course cannot be repeated.'
   WHEN 'REJECTED' THEN 'The reported outcome was not accepted.' ELSE 'You may apply for this course again.' END,'/app/nptel/prior-attempts/'||NEW.id FROM canonical_courses c WHERE c.id=NEW.canonical_id;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER notify_suspended_applicant AFTER INSERT ON integrity_reviews FOR EACH ROW EXECUTE FUNCTION notify_course_history();
CREATE TRIGGER notify_prior_outcome_decision AFTER UPDATE OF status ON prior_course_outcome_reviews FOR EACH ROW WHEN (NEW.status<>OLD.status) EXECUTE FUNCTION notify_course_history();
-- People learn when they receive or lose departmental or institutional authority.
CREATE FUNCTION office_name(p_role role_code) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE p_role WHEN 'DRC_HEAD' THEN 'DRC Head' WHEN 'HOD' THEN 'HoD' WHEN 'PRINCIPAL' THEN 'Principal' WHEN 'ADMIN' THEN 'Admin' ELSE 'Faculty' END
$$;
CREATE FUNCTION notify_authority_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE office text; head role_appointments; place text;
BEGIN
 IF TG_TABLE_NAME='role_appointments' THEN
  place:=coalesce(' of '||(SELECT name FROM departments WHERE id=NEW.department_id),'');
  office:=office_name(NEW.role)||place;
  INSERT INTO notifications(staff_id,event_key,message,path) VALUES(NEW.staff_id,NEW.id||':appointed',
   'Your appointment as '||office||' was recorded from '||spoken_date(NEW.start_date)||coalesce(' until '||spoken_date(NEW.end_date),'')||'.',
   CASE WHEN NEW.start_date>today() THEN '/app/home' ELSE CASE NEW.role WHEN 'DRC_HEAD' THEN '/drc/overview' WHEN 'HOD' THEN '/hod/overview' WHEN 'PRINCIPAL' THEN '/principal/overview' ELSE '/admin/overview' END END) ON CONFLICT DO NOTHING;
 ELSE
  SELECT * INTO STRICT head FROM role_appointments WHERE id=NEW.appointment_id;
  SELECT name INTO STRICT office FROM departments WHERE id=head.department_id;
  IF TG_OP='INSERT' THEN
   INSERT INTO notifications(staff_id,event_key,message,path) VALUES
    (NEW.staff_id,NEW.id||':acting','You are acting HoD of '||office||' from '||spoken_date(NEW.start_date)||' until '||spoken_date(NEW.end_date)||'.',CASE WHEN NEW.start_date>today() THEN '/app/home' ELSE '/hod/overview' END),
    (head.staff_id,NEW.id||':delegated',(SELECT name FROM staff_members WHERE id=NEW.staff_id)||' is acting HoD of '||office||' from '||spoken_date(NEW.start_date)||' until '||spoken_date(NEW.end_date)||'.','/app/home') ON CONFLICT DO NOTHING;
  ELSE
   INSERT INTO notifications(staff_id,event_key,message,path) SELECT DISTINCT person,NEW.id||':acting-ended','The acting HoD authority for '||office||' has ended.','/app/home' FROM unnest(ARRAY[NEW.staff_id,head.staff_id]) person ON CONFLICT DO NOTHING;
  END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER notify_appointment AFTER INSERT ON role_appointments FOR EACH ROW WHEN (NEW.role<>'FACULTY') EXECUTE FUNCTION notify_authority_change();
CREATE TRIGGER notify_delegation AFTER INSERT ON authority_delegations FOR EACH ROW EXECUTE FUNCTION notify_authority_change();
CREATE TRIGGER notify_delegation_end AFTER UPDATE OF revoked_at ON authority_delegations FOR EACH ROW WHEN (OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL) EXECUTE FUNCTION notify_authority_change();
CREATE OR REPLACE FUNCTION change_appointment(p_actor uuid, p_staff uuid, p_role role_code, p_dep uuid, p_start date, p_end date, p_source nonempty, p_request text) RETURNS role_appointments LANGUAGE plpgsql AS $$
DECLARE emp employment_periods; admin_role role_appointments; a role_appointments;
BEGIN
 SELECT * INTO admin_role FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 IF NOT FOUND OR p_actor=p_staff THEN PERFORM fail('An independent Admin must appoint this staff member.','P0403'); END IF;
 SELECT * INTO emp FROM employment_periods WHERE staff_id=p_staff AND daterange(joining_date,separation_date,'[)') @> p_start;
 IF NOT FOUND OR (emp.separation_date IS NOT NULL AND (p_end IS NULL OR p_end>emp.separation_date)) THEN PERFORM fail('Appointment must fall within official employment.','P0422'); END IF;
 IF p_dep IS NOT NULL AND NOT EXISTS(SELECT FROM department_assignments d JOIN departments dep ON dep.id=d.department_id AND NOT dep.archived
 WHERE d.employment_id=emp.id AND d.department_id=p_dep AND daterange(d.start_date,d.end_date,'[)') @> p_start) THEN PERFORM fail('Department does not match the official assignment.','P0422'); END IF;
 IF p_end<=p_start THEN PERFORM fail('Exclusive end date must follow the start date.','P0422'); END IF;
 IF p_role='DRC_HEAD' AND EXISTS(SELECT FROM authority_delegations d WHERE d.staff_id=p_staff AND d.revoked_at IS NULL AND daterange(d.start_date,d.end_date,'[)') && daterange(p_start,p_end,'[)')) THEN PERFORM fail('Acting HoD authority overlaps the proposed DRC appointment.'); END IF;
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,end_date,source) VALUES(p_staff,emp.id,p_role,p_dep,p_start,p_end,p_source) RETURNING * INTO a;
 PERFORM reassess_obligations(p_staff);
 PERFORM route_unreviewable_applications();
 PERFORM record_event(p_actor,'ADMIN',admin_role.id,p_dep,'appointment',a.id,'APPOINTED',NULL,to_jsonb(a),p_source,p_request);
 RETURN a;
END $$;
CREATE OR REPLACE FUNCTION make_delegation(p_actor uuid, p_appointment uuid, p_delegate uuid, p_start date, p_end date, p_actions text[], p_reason nonempty, p_request text) RETURNS authority_delegations LANGUAGE plpgsql AS $$
DECLARE h role_appointments; admin_role role_appointments; d authority_delegations;
BEGIN
 SELECT * INTO admin_role FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 IF NOT FOUND OR p_actor=p_delegate THEN PERFORM fail('An independent Admin must record the official delegation.','P0403'); END IF;
 SELECT * INTO h FROM role_appointments WHERE id=p_appointment AND role='HOD' FOR UPDATE;
 IF h.id IS NULL OR h.staff_id=p_delegate OR NOT p_actions<@ARRAY['APPLICATION','CERTIFICATE','EXTENSION','QUOTA','CORRECTION','SEPARATION'] THEN PERFORM fail('Choose an HoD appointment, a different staff member and the authority to delegate.','P0422'); END IF;
 IF p_start<today() OR p_end<=p_start OR p_start<h.start_date OR p_end>h.end_date THEN PERFORM fail('The delegation must start today or later, end after it starts, and stay within the HoD appointment.','P0422'); END IF;
 IF NOT EXISTS(SELECT FROM department_assignments da JOIN employment_periods e ON e.id=da.employment_id WHERE da.staff_id=p_delegate AND da.department_id=h.department_id
 AND daterange(da.start_date,da.end_date,'[)') @> daterange(p_start,p_end,'[)') AND daterange(e.joining_date,e.separation_date,'[)') @> daterange(p_start,p_end,'[)')) THEN PERFORM fail('Delegate requires departmental employment throughout delegation.','P0422'); END IF;
 IF EXISTS(SELECT FROM authority_delegations x WHERE x.revoked_at IS NULL AND (x.staff_id=p_delegate OR x.appointment_id=h.id) AND daterange(x.start_date,x.end_date,'[)') && daterange(p_start,p_end,'[)') AND x.actions && p_actions) THEN PERFORM fail('Delegation overlaps an existing authority.'); END IF;
 INSERT INTO authority_delegations(appointment_id,staff_id,start_date,end_date,actions,reason) VALUES(h.id,p_delegate,p_start,p_end,p_actions,p_reason) RETURNING * INTO d;
 PERFORM record_event(p_actor,'ADMIN',admin_role.id,h.department_id,'delegation',d.id,'DELEGATED',NULL,to_jsonb(d),p_reason,p_request);
 PERFORM route_unreviewable_applications();
 RETURN d;
END $$;
CREATE OR REPLACE FUNCTION authorize_year_activation(p_actor uuid, p_year uuid, p_version integer, p_reason text, p_request text) RETURNS academic_years LANGUAGE plpgsql AS $$
DECLARE appointment role_appointments; previous academic_years; revised academic_years;
BEGIN
 SELECT * INTO appointment FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 IF NOT FOUND THEN PERFORM fail('Current Admin appointment required.','P0403'); END IF;
 IF EXISTS(SELECT FROM academic_years WHERE id=p_year AND end_date<today()) THEN PERFORM fail('This academic year has already ended. Only the current or a future year can be activated.'); END IF;
 IF EXISTS(SELECT FROM academic_years WHERE id=p_year AND activation_authorized_at IS NOT NULL) THEN PERFORM fail('Activation is already authorized for this academic year.'); END IF;
 SELECT * INTO previous FROM academic_years WHERE id=p_year AND status='PLANNED' AND version=p_version
 AND end_date>=today() AND activation_authorized_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('This academic year changed. The latest record is shown.'); END IF;
 UPDATE academic_years SET activation_authorized_at=clock_timestamp(),version=version+1 WHERE id=p_year RETURNING * INTO revised;
 PERFORM record_event(p_actor,'ADMIN',appointment.id,NULL,'academic-year',p_year,'ACTIVATION_AUTHORIZED',to_jsonb(previous),to_jsonb(revised),p_reason,p_request);
 PERFORM reconcile_calendar();
 PERFORM reconcile_obligations();
 SELECT * INTO STRICT revised FROM academic_years WHERE id=p_year;
 RETURN revised;
END $$;
-- Reminders name the course and stop once a certificate awaits verification.
CREATE OR REPLACE FUNCTION reconcile_completion_and_obligations() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM reconcile_obligations();
 UPDATE extension_requests x SET status='EXPIRED_UNDECIDED',version=x.version+1 FROM completion_deadlines d WHERE d.application_id=x.application_id AND x.status='PENDING' AND d.effective_date<today();
 UPDATE quota_reservations r SET state='CONSUMED',changed_at=clock_timestamp() FROM completion_deadlines d JOIN nptel_applications a ON a.id=d.application_id WHERE r.application_id=d.application_id AND r.state='CONFIRMED' AND d.effective_date<today() AND a.status='APPROVED';
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT a.staff_id,a.id||':deadline:'||d.effective_date||':'||(d.effective_date-today()),course_title(a.id)||': completion deadline '||due_phrase(d.effective_date),'/app/nptel/applications/'||a.id
 FROM nptel_applications a JOIN completion_deadlines d ON d.application_id=a.id WHERE a.status='APPROVED' AND NOT a.attempt_closed AND d.effective_date-today() IN (0,1,7,30)
  AND NOT EXISTS(SELECT FROM certificate_submissions c WHERE c.application_id=a.id AND c.status='PENDING_VERIFICATION') ON CONFLICT DO NOTHING;
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT a.staff_id,a.id||':expired:'||d.effective_date,course_title(a.id)||': the completion deadline passed on '||spoken_date(d.effective_date),'/app/nptel/applications/'||a.id
 FROM nptel_applications a JOIN completion_deadlines d ON d.application_id=a.id WHERE a.status='APPROVED' AND NOT a.attempt_closed AND d.effective_date<today()
  AND NOT EXISTS(SELECT FROM certificate_submissions c WHERE c.application_id=a.id AND c.status='PENDING_VERIFICATION') ON CONFLICT DO NOTHING;
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT s.staff_id,s.id||':silver:'||s.deadline||':'||(s.deadline-today()),(SELECT name FROM canonical_subjects WHERE id=s.subject_id)||': Silver deadline '||due_phrase(s.deadline),'/app/nptel/compliance/subjects'
 FROM subject_progress s JOIN current_employment e ON e.id=s.employment_id WHERE NOT satisfied AND s.deadline-today() IN (0,1,7,30) ON CONFLICT DO NOTHING;
 DELETE FROM oidc_attempts WHERE expires_at<now();
END $$;
CREATE OR REPLACE FUNCTION reconcile_academic_jobs() RETURNS text LANGUAGE plpgsql AS $$
DECLARE job work_items; outcome text;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended(current_schema()||'.reconcile',0)) THEN RETURN 'BUSY'; END IF;
 IF NOT EXISTS(SELECT FROM work_items WHERE status='PENDING' AND job_type='RECONCILE') THEN
  INSERT INTO work_items(job_type,idempotency_key) VALUES('RECONCILE','reconcile:'||floor(extract(epoch FROM now())/60))
   ON CONFLICT DO NOTHING;
 END IF;
 SELECT * INTO job FROM work_items WHERE status='PENDING' AND job_type='RECONCILE' AND available_at<=now()
 ORDER BY available_at,id LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RETURN 'IDLE'; END IF;
 BEGIN
  PERFORM reconcile_calendar();
  PERFORM reconcile_due_work();
  INSERT INTO notifications(staff_id,event_key,message,path)
  SELECT a.staff_id,a.id||':exam:'||o.scheduled_exam||':'||(o.scheduled_exam-today()),
    course_title(a.id)||': examination '||due_phrase(o.scheduled_exam),'/app/nptel/active-courses/'||a.id||'/exam'
  FROM nptel_applications a JOIN course_offerings o ON o.id=a.offering_id
  JOIN current_employment e ON e.id=a.employment_id LEFT JOIN course_participations p ON p.application_id=a.id
  WHERE a.status='APPROVED' AND NOT a.attempt_closed AND p.actual_exam IS NULL AND o.scheduled_exam-today() IN (0,1,7,30)
  ON CONFLICT DO NOTHING;
  PERFORM capture_report_changes();
  UPDATE work_items SET status='COMPLETED',attempts=attempts+1,completed_at=clock_timestamp(),last_safe_error=NULL WHERE id=job.id;
  RETURN 'COMPLETED';
 EXCEPTION WHEN serialization_failure OR deadlock_detected THEN RAISE;
 WHEN OTHERS THEN
  outcome:=CASE WHEN job.attempts+1>=6 THEN 'FAILED' ELSE 'PENDING' END;
  UPDATE work_items SET status=outcome,attempts=attempts+1,
   available_at=now()+make_interval(mins=>1<<least(attempts,5)),
   last_safe_error='Reconciliation interrupted (SQLSTATE '||SQLSTATE||').' WHERE id=job.id;
  RETURN outcome;
 END;
END $$;
CREATE OR REPLACE FUNCTION reconcile_due_work() RETURNS void LANGUAGE plpgsql AS $$
DECLARE r profile_change_requests;
BEGIN
 PERFORM reconcile_completion_and_obligations();
 PERFORM route_unreviewable_applications();
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT DISTINCT s.id,'quota-missing:'||d.id||':'||y.id,'Set the default seat limit for '||extract(year FROM y.start_date)||'–'||extract(year FROM y.end_date)||'. '||d.name||' cannot submit applications until it is set.','/hod/quotas/default'
 FROM academic_years y CROSS JOIN departments d CROSS JOIN staff_members s
 WHERE y.status='ACTIVE' AND NOT d.archived AND NOT EXISTS(SELECT FROM department_quota_policies p WHERE p.department_id=d.id AND p.academic_year_id=y.id)
  AND EXISTS(SELECT FROM reviewer(s.id,d.id,ARRAY['HOD']::role_code[],'QUOTA')) ON CONFLICT DO NOTHING;
 PERFORM reconcile_review_notices();
 FOR r IN SELECT * FROM profile_change_requests WHERE status IN ('PENDING_HOD','PENDING_ADMIN')
 LOOP PERFORM notify_profile_reviewer(r); END LOOP;
END $$;
-- A whole import file is applied in one call. Each row succeeds or reports its own problem.
CREATE FUNCTION apply_import_row(p_actor uuid,p_kind text,r jsonb,p_request text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE office uuid; dep uuid; person staff_members; period employment_periods; subject uuid; year uuid; authority role_code; starts date; ends date; old jsonb; saved jsonb; joined uuid;
BEGIN
 SELECT id INTO office FROM current_authority WHERE staff_id=p_actor AND role='ADMIN' LIMIT 1;
 IF office IS NULL THEN PERFORM fail('Current Admin appointment required.','P0403'); END IF;
 IF p_kind='departments' THEN
  SELECT to_jsonb(d) INTO old FROM departments d WHERE d.code=r->>'code' FOR UPDATE;
  IF old->>'name'=r->>'name' THEN RETURN 'UNCHANGED'; END IF;
  INSERT INTO departments AS d(code,name) VALUES(r->>'code',r->>'name') ON CONFLICT(code) DO UPDATE SET name=excluded.name,version=d.version+1 RETURNING to_jsonb(d) INTO saved;
  PERFORM record_event(p_actor,'ADMIN',office,NULL,'department',(saved->>'id')::uuid,'IMPORTED',old,saved,'Confirmed departmental import',p_request);
  RETURN CASE WHEN old IS NULL THEN 'NEW' ELSE 'UPDATED' END;
 END IF;
 SELECT id INTO dep FROM departments WHERE code=r->>'departmentCode' AND NOT archived;
 IF dep IS NULL AND (p_kind<>'appointments' OR r->>'departmentCode'<>'') THEN PERFORM fail('Department code '||coalesce(r->>'departmentCode','')||' is not an active department.','P0422'); END IF;
 SELECT * INTO person FROM staff_members WHERE employee_id=r->>'employeeId';
 IF p_kind='roster' THEN
  authority:=(r->>'role')::role_code;starts:=(r->>'joiningDate')::date;
  IF person.id IS NOT NULL THEN
   IF person.official_email=r->>'email' AND person.name=r->>'name' AND person.designation=r->>'designation' AND EXISTS(SELECT FROM employment_periods e JOIN department_assignments d ON d.employment_id=e.id
    JOIN role_appointments a ON a.employment_id=e.id WHERE e.staff_id=person.id AND e.joining_date=starts AND d.department_id=dep AND d.start_date=starts AND a.role=authority AND a.start_date=starts
    AND (a.department_id=dep OR a.role IN ('ADMIN','PRINCIPAL'))) THEN RETURN 'UNCHANGED'; END IF;
   PERFORM fail('Employee ID '||person.employee_id||' already has a different official record. Correct that record or record a transfer instead of importing it.','P0422');
  END IF;
  INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES(r->>'employeeId',r->>'name',r->>'email',r->>'designation') RETURNING * INTO person;
  INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person.id,starts,r->>'source') RETURNING id INTO joined;
  INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person.id,joined,dep,starts,r->>'source');
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(person.id,joined,authority,CASE WHEN authority IN ('ADMIN','PRINCIPAL') THEN NULL ELSE dep END,starts,r->>'source');
  PERFORM record_event(p_actor,'ADMIN',office,NULL,'staff',person.id,'STAFF_PROVISIONED',NULL,to_jsonb(person),r->>'source',p_request);
  RETURN 'NEW';
 END IF;
 IF person.id IS NULL THEN PERFORM fail('Employee ID '||coalesce(r->>'employeeId','')||' is not in the staff directory.','P0422'); END IF;
 starts:=(r->>'startDate')::date;
 SELECT * INTO period FROM employment_periods WHERE staff_id=person.id AND daterange(joining_date,separation_date,'[)') @> starts;
 IF period.id IS NULL THEN PERFORM fail(person.name||' was not employed on '||spoken_date(starts)||'.','P0422'); END IF;
 IF dep IS NOT NULL AND NOT EXISTS(SELECT FROM department_assignments d WHERE d.employment_id=period.id AND d.department_id=dep AND daterange(d.start_date,d.end_date,'[)') @> starts) THEN
  PERFORM fail(person.name||' was not assigned to this department on '||spoken_date(starts)||'.','P0422'); END IF;
 IF p_kind='appointments' THEN
  authority:=(r->>'role')::role_code;ends:=nullif(r->>'endDate','')::date;
  IF person.id=p_actor THEN PERFORM fail('An independent Admin must change your authority.','P0403'); END IF;
  IF (authority IN ('ADMIN','PRINCIPAL'))=(dep IS NOT NULL) THEN PERFORM fail('Give a department code for FACULTY, DRC_HEAD and HOD. Leave it empty for PRINCIPAL and ADMIN.','P0422'); END IF;
  IF ends<=starts THEN PERFORM fail('The end date must be after the start date.','P0422'); END IF;
  IF EXISTS(SELECT FROM role_appointments a WHERE a.staff_id=person.id AND a.role=authority AND a.department_id IS NOT DISTINCT FROM dep AND a.start_date=starts AND a.end_date IS NOT DISTINCT FROM ends) THEN RETURN 'UNCHANGED'; END IF;
  INSERT INTO role_appointments AS a(staff_id,employment_id,role,department_id,start_date,end_date,source) VALUES(person.id,period.id,authority,dep,starts,ends,r->>'source') RETURNING to_jsonb(a) INTO saved;
  PERFORM reassess_obligations(person.id);
  PERFORM record_event(p_actor,'ADMIN',office,dep,'appointment',(saved->>'id')::uuid,'APPOINTED',NULL,saved,r->>'source',p_request);
  RETURN 'NEW';
 END IF;
 SELECT id INTO subject FROM canonical_subjects WHERE code=r->>'subjectCode' AND NOT archived;
 IF subject IS NULL THEN PERFORM fail('Subject code '||coalesce(r->>'subjectCode','')||' is not an active subject.','P0422'); END IF;
 SELECT id INTO year FROM academic_years WHERE start_date=(r->>'yearStart')::date AND starts BETWEEN start_date AND end_date;
 IF year IS NULL THEN PERFORM fail('The teaching date does not fall in a recorded academic year starting '||coalesce(r->>'yearStart','')||'.','P0422'); END IF;
 IF EXISTS(SELECT FROM teaching_assignments t WHERE t.staff_id=person.id AND t.subject_id=subject AND t.start_date=starts AND t.academic_year_id=year AND t.department_id=dep) THEN RETURN 'UNCHANGED'; END IF;
 INSERT INTO teaching_assignments AS t(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source) VALUES(person.id,period.id,dep,subject,year,starts,r->>'source') RETURNING to_jsonb(t) INTO saved;
 PERFORM record_event(p_actor,'ADMIN',office,dep,'teaching-assignment',(saved->>'id')::uuid,'IMPORTED',NULL,saved,r->>'source',p_request);
 RETURN 'NEW';
END $$;
CREATE FUNCTION apply_import_rows(p_actor uuid,p_kind text,p_rows jsonb,p_request text) RETURNS TABLE(row_number integer,outcome text,preview_version integer,code text,rule text,problem text) LANGUAGE plpgsql AS $$
DECLARE item record;
BEGIN
 FOR item IN SELECT (x.value->>'rowNumber')::integer AS n,x.value->'values' AS v FROM jsonb_array_elements(p_rows) WITH ORDINALITY x ORDER BY x.ordinality LOOP
  row_number:=item.n;code:=NULL;rule:=NULL;problem:=NULL;preview_version:=NULL;
  IF p_kind='departments' THEN SELECT d.version INTO preview_version FROM departments d WHERE d.code=item.v->>'code'; END IF;
  BEGIN
   outcome:=apply_import_row(p_actor,p_kind,item.v,p_request);
  EXCEPTION WHEN OTHERS THEN
   GET STACKED DIAGNOSTICS code=RETURNED_SQLSTATE,rule=CONSTRAINT_NAME,problem=MESSAGE_TEXT;
   IF left(code,2) NOT IN ('22','23','P0') THEN RAISE; END IF;
   outcome:='INVALID';
  END;
  RETURN NEXT;
 END LOOP;
END $$;
-- Finished background records are kept long enough to diagnose or safely repeat an action, then removed.
ALTER TABLE idempotency_records ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE FUNCTION discard_expired_records() RETURNS void LANGUAGE sql AS $$
 DELETE FROM idempotency_records WHERE created_at<now()-interval '7 days';
 DELETE FROM work_items WHERE status='COMPLETED' AND completed_at<now()-interval '7 days';
 DELETE FROM sessions WHERE expires_at<now()-interval '30 days';
$$;
