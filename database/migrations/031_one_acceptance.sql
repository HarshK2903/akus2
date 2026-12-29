-- Owner decision, 30 December 2026. The DRC Head runs the NPTEL program in a department, and the HoD shares the authority.
-- One acceptance by either of them approves an application, and either of them can reject it afterwards.
-- Every special case also reaches both, and one decision settles it. Seat limits stay with the HoD. Nobody decides their own case.
--
-- PENDING_DRC_REVIEW waits for the DRC Head or the HoD. PENDING_HOD_REVIEW is the DRC Head's own application, which the HoD decides.
CREATE FUNCTION leads_drc(p_staff uuid,p_department uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM current_authority a WHERE a.staff_id=p_staff AND a.department_id=p_department AND a.role='DRC_HEAD')
$$;
CREATE OR REPLACE FUNCTION route_unreviewable_applications() RETURNS void LANGUAGE plpgsql AS $$
DECLARE waiting nptel_applications; moved nptel_applications; heads boolean;
BEGIN
 -- The route changes only when the applicant becomes or stops being the DRC Head of the responsible department.
 FOR waiting IN SELECT a.* FROM nptel_applications a WHERE a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW')
  AND (a.status='PENDING_HOD_REVIEW')<>leads_drc(a.staff_id,a.responsible_department_id) FOR UPDATE LOOP
  heads:=waiting.status='PENDING_DRC_REVIEW';
  BEGIN
   UPDATE application_review_tasks SET closed_at=clock_timestamp() WHERE application_id=waiting.id AND closed_at IS NULL;
   UPDATE nptel_applications SET status=CASE WHEN heads THEN 'PENDING_HOD_REVIEW' ELSE 'PENDING_DRC_REVIEW' END,version=version+1 WHERE id=waiting.id RETURNING * INTO moved;
   INSERT INTO application_review_tasks(application_id,required_role,department_id) VALUES(waiting.id,CASE WHEN heads THEN 'HOD' ELSE 'DRC_HEAD' END::role_code,waiting.responsible_department_id);
   PERFORM record_event(NULL,NULL,NULL,waiting.responsible_department_id,'application',waiting.id,CASE WHEN heads THEN 'ROUTED_TO_HOD' ELSE 'ROUTED_TO_DEPARTMENT' END,to_jsonb(waiting),to_jsonb(moved),
    CASE WHEN heads THEN 'The applicant is now the DRC Head, so the HoD decides.' ELSE 'The applicant is no longer the DRC Head, so the DRC Head or the HoD can decide.' END,'routing');
  EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; -- An expired or conflicting application keeps its current route for manual closure.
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
DROP FUNCTION drc_unavailable(uuid,uuid);
CREATE OR REPLACE FUNCTION decide_application(p_actor uuid, p_id uuid, p_version integer, p_decision text, p_reason nonempty, p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; auth record; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Application unavailable.','P0404'); END IF;
 IF a.staff_id=p_actor THEN PERFORM fail('An independent reviewer must decide your application.','P0403'); END IF;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION') LIMIT 1;
 IF NOT FOUND THEN PERFORM fail('Only the current DRC Head or HoD of this department can decide this application.','P0403'); END IF;
 IF p_version<>a.version OR NOT (a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') OR (a.status='APPROVED' AND p_decision='REJECT')) THEN PERFORM fail('Another action already changed this application. The latest record is shown.'); END IF;
 IF p_decision NOT IN ('APPROVE','REJECT') THEN PERFORM fail('Select a valid decision.','P0422'); END IF;
 prior:=to_jsonb(a);
 UPDATE application_review_tasks SET closed_at=clock_timestamp() WHERE application_id=p_id AND closed_at IS NULL;
 IF p_decision='REJECT' THEN
   a.status:='REJECTED';
   UPDATE quota_reservations SET state='RELEASED',changed_at=clock_timestamp() WHERE application_id=p_id;
   UPDATE annual_compliance_credits SET active=false WHERE certificate_id IN (SELECT id FROM certificate_submissions WHERE application_id=p_id);
 ELSE
   a.status:='APPROVED';
   UPDATE quota_reservations SET state='CONFIRMED',changed_at=clock_timestamp() WHERE application_id=p_id AND state='HELD';
   INSERT INTO course_participations(application_id) VALUES(p_id) ON CONFLICT(application_id) DO NOTHING;
 END IF;
 UPDATE nptel_applications SET status=a.status,version=version+1 WHERE id=p_id RETURNING * INTO a;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'application',a.id,p_decision,prior,to_jsonb(a)||jsonb_build_object('delegation_id',auth.delegation_id),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,a.id||':'||a.version,CASE a.status WHEN 'APPROVED' THEN 'Application approved: '||course_title(a.id) ELSE 'Application rejected: '||course_title(a.id)||'. Open it to read the reason.' END,'/app/nptel/applications/'||a.id);
 RETURN a;
END $$;
-- A withdrawal after enrollment needs one seat decision. Either reviewer can change it later, for example when the start date was wrong.
CREATE OR REPLACE FUNCTION resolve_withdrawal(p_actor uuid, p_case uuid, p_version integer, p_release boolean, p_start date, p_reason nonempty, p_request text) RETURNS withdrawal_reviews LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; w withdrawal_reviews; q department_offering_quotas; h record; prior jsonb; outcome text:=CASE WHEN p_release THEN 'RELEASED' ELSE 'RETAINED' END;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM withdrawal_reviews WHERE id=p_case) FOR UPDATE;
 SELECT * INTO w FROM withdrawal_reviews WHERE id=p_case FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Withdrawal review unavailable.','P0404'); END IF;
 SELECT * INTO h FROM reviewer(p_actor,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION') LIMIT 1;
 IF NOT FOUND OR p_actor=a.staff_id THEN PERFORM fail('Only another current DRC Head or HoD of this department can decide this seat.','P0403'); END IF;
 IF w.version<>p_version OR a.status<>'WITHDRAWN' THEN PERFORM fail('Another action already changed this withdrawal. The latest record is shown.'); END IF;
 IF w.status=outcome THEN PERFORM fail('This seat decision is already recorded.'); END IF;
 IF p_start IS NULL OR (w.commencement_at_request IS NOT NULL AND p_start<>w.commencement_at_request) THEN PERFORM fail('Confirm the documented commencement date.','P0422'); END IF;
 IF p_release AND p_start<=w.requested_on THEN PERFORM fail('Withdrawal at or after commencement retains the seat.','P0422'); END IF;
 IF w.status='RELEASED' THEN
  -- Someone else may hold the released seat by now.
  SELECT x.* INTO STRICT q FROM department_offering_quotas x JOIN quota_reservations r ON r.quota_id=x.id WHERE r.application_id=a.id FOR UPDATE OF x;
  IF (SELECT count(*) FROM quota_reservations WHERE quota_id=q.id AND state<>'RELEASED')>=q.seat_limit THEN PERFORM fail('Another person has taken this seat. The HoD can raise the seat limit first.'); END IF;
 END IF;
 prior:=to_jsonb(w);
 UPDATE quota_reservations SET state=CASE WHEN p_release THEN 'RELEASED' ELSE 'CONSUMED' END,changed_at=clock_timestamp() WHERE application_id=a.id;
 UPDATE withdrawal_reviews SET status=outcome,version=version+1 WHERE id=w.id RETURNING * INTO w;
 UPDATE nptel_applications SET attempt_closed=true,version=version+1 WHERE id=a.id;
 PERFORM record_event(p_actor,h.actor_role,h.appointment_id,a.responsible_department_id,'withdrawal',w.id,w.status,prior,to_jsonb(w)||jsonb_build_object('confirmed_commencement',p_start),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,w.id||':resolved:'||w.version,CASE WHEN p_release THEN 'Withdrawal reviewed. The seat was released: ' ELSE 'Withdrawal reviewed. The seat stays counted: ' END||course_title(a.id),'/app/nptel/applications/'||a.id);
 RETURN w;
END $$;
CREATE OR REPLACE FUNCTION resolve_integrity(p_actor uuid, p_case uuid, p_version integer, p_uphold boolean, p_basis nonempty, p_request text) RETURNS integrity_reviews LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; item integrity_reviews; h record; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM integrity_reviews WHERE id=p_case) FOR UPDATE;
 SELECT * INTO item FROM integrity_reviews WHERE id=p_case FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Integrity case unavailable.','P0404'); END IF;
 SELECT * INTO h FROM reviewer(p_actor,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION') LIMIT 1;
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
CREATE OR REPLACE FUNCTION suspend_repeat_recognition(p_application uuid,p_review uuid,p_actor uuid,p_reason nonempty,p_request text)
RETURNS integrity_reviews LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; h record; out_case integrity_reviews; credit uuid;
BEGIN
 SELECT * INTO STRICT a FROM nptel_applications WHERE id=p_application FOR UPDATE;
 SELECT r.* INTO h FROM prior_course_outcome_reviews p CROSS JOIN LATERAL reviewer(p_actor,p.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION') r WHERE p.id=p_review LIMIT 1;
 IF NOT FOUND OR p_actor=a.staff_id THEN PERFORM fail('An independent departmental reviewer is required.','P0403'); END IF;
 IF a.status NOT IN ('APPROVED','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') THEN PERFORM fail('Application is unavailable for integrity review.'); END IF;
 IF NOT EXISTS (SELECT FROM prior_course_outcome_reviews p WHERE p.id=p_review AND p.staff_id=a.staff_id AND p.canonical_id=a.canonical_id) THEN PERFORM fail('Prior outcome does not match this applicant and course.','P0422'); END IF;
 UPDATE annual_compliance_credits ac SET active=false FROM certificate_submissions c WHERE ac.certificate_id=c.id AND c.application_id=a.id AND ac.active RETURNING ac.certificate_id INTO credit;
 INSERT INTO integrity_reviews(application_id,prior_review_id,previous_status,reason,suspended_annual_credit) VALUES(a.id,p_review,a.status,p_reason,credit) RETURNING * INTO out_case;
 UPDATE nptel_applications SET status='INTEGRITY_REVIEW',version=version+1 WHERE id=a.id;
 PERFORM record_event(p_actor,h.actor_role,h.appointment_id,a.responsible_department_id,'integrity',out_case.id,'OPENED',to_jsonb(a),to_jsonb(out_case),p_reason,p_request);
 RETURN out_case;
END $$;
CREATE OR REPLACE FUNCTION decide_profile_change(p_actor uuid, p_id uuid, p_version integer, p_approve boolean, p_reason nonempty, p_request text, p_change uuid) RETURNS profile_change_requests LANGUAGE plpgsql AS $$
DECLARE r profile_change_requests; original profile_change_requests; staff staff_members; changed staff_members;
 office role_code; appointment uuid; delegation uuid; next_state text;
BEGIN
 SELECT * INTO r FROM profile_change_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR r.staff_id=p_actor THEN PERFORM fail('Independent authorized reviewer required.','P0403'); END IF;
 IF r.status='PENDING_HOD' THEN
  SELECT actor_role,appointment_id,delegation_id INTO office,appointment,delegation FROM reviewer(p_actor,r.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CORRECTION') LIMIT 1;
 ELSE
  office:='ADMIN';
  SELECT id INTO appointment FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 END IF;
 IF appointment IS NULL THEN PERFORM fail('Current review authority required.','P0403'); END IF;
 IF r.version<>p_version OR r.status NOT IN ('PENDING_HOD','PENDING_ADMIN') THEN PERFORM fail('Request has changed.'); END IF;
 original:=r;
 next_state:=CASE WHEN NOT p_approve THEN 'REJECTED' WHEN r.status='PENDING_HOD' THEN 'PENDING_ADMIN' ELSE 'APPLIED' END;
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
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(r.staff_id,r.id||':'||r.version,CASE r.status WHEN 'PENDING_ADMIN' THEN 'Your department recommended your record correction. An Admin will review it next.' WHEN 'APPLIED' THEN 'Your record correction was applied.' ELSE 'Your record correction was rejected. Open it to read the reason.' END,'/app/settings/requests/'||r.id);
 RETURN r;
END $$;
CREATE OR REPLACE FUNCTION keep_declared_enrollment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.enrolled_on IS NOT NULL AND NEW.enrolled_on IS NULL THEN
  PERFORM fail('An enrollment date has been declared. Correct the date, or withdraw the application so the DRC Head or HoD can review the seat.','P0422');
 END IF;
 RETURN NEW;
END $$;
-- Every waiting case reaches both reviewers.
CREATE OR REPLACE VIEW waiting_reviews AS
 SELECT t.department_id,ARRAY['DRC_HEAD','HOD']::role_code[] roles,'APPLICATION' AS action,a.staff_id owner_id,'Application' kind,
  a.id||':submitted' event_key,'applications/'||a.id suffix,
  a.id application_id,c.title,s.name applicant,t.opened_at,d.effective_date due
 FROM application_review_tasks t JOIN nptel_applications a ON a.id=t.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id
 LEFT JOIN completion_deadlines d ON d.application_id=a.id WHERE t.closed_at IS NULL AND a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW')
 UNION ALL SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE',a.staff_id,'Certificate',
  x.id||':uploaded'||CASE WHEN x.evidence_version>1 THEN ':'||x.evidence_version ELSE '' END,'certificates/'||x.id,a.id,c.title,s.name,x.submitted_at,NULL
 FROM certificate_submissions x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE x.status='PENDING_VERIFICATION'
 UNION ALL SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'EXTENSION',a.staff_id,'Extension',x.id||':requested','extensions/'||x.id,a.id,c.title,s.name,x.requested_at,d.effective_date
 FROM extension_requests x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id
 JOIN completion_deadlines d ON d.application_id=a.id WHERE x.status='PENDING' AND d.effective_date>=today()
 UNION ALL SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION',a.staff_id,'Withdrawal',x.id||':withdrawal','withdrawals/'||x.id,a.id,c.title,s.name,x.requested_on::timestamptz,NULL
 FROM withdrawal_reviews x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE x.status='PENDING'
 UNION ALL SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION',a.staff_id,'Course integrity',x.id||':integrity','integrity/'||x.id,a.id,c.title,s.name,
  (SELECT min(h.recorded_at) FROM audit_events h WHERE h.resource='integrity' AND h.resource_id=x.id),NULL
 FROM integrity_reviews x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE x.status='PENDING'
 UNION ALL SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'SEPARATION',a.staff_id,'Separation seat',x.id||':separation','separation-cases/'||x.id,a.id,c.title,s.name,x.separation_date::timestamptz,NULL
 FROM separation_cases x JOIN nptel_applications a ON a.id=x.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE x.status='PENDING'
 UNION ALL SELECT x.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION',x.staff_id,'Prior course outcome',x.id||':prior-outcome','prior-outcomes/'||x.id,x.application_id,c.title,s.name,x.created_at,NULL
 FROM prior_course_outcome_reviews x JOIN canonical_courses c ON c.id=x.canonical_id JOIN staff_members s ON s.id=x.staff_id WHERE x.status='PENDING';
CREATE OR REPLACE FUNCTION notify_profile_reviewer(r profile_change_requests) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF r.status='PENDING_HOD' THEN
  PERFORM notify_reviewers(r.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CORRECTION',r.staff_id,
   r.id||':hod','Record correction to review: '||(SELECT name FROM staff_members WHERE id=r.staff_id),'profile-requests/'||r.id);
 ELSIF r.status='PENDING_ADMIN' THEN
  INSERT INTO notifications(staff_id,event_key,message,path)
   SELECT a.staff_id,r.id||':admin','Record correction to apply: '||(SELECT name FROM staff_members WHERE id=r.staff_id),'/admin/profile-requests/'||r.id
   FROM current_authority a WHERE a.role='ADMIN' AND a.staff_id<>r.staff_id ON CONFLICT DO NOTHING;
 END IF;
END $$;
-- The latest decision on a record: who made it, in which office, when and why.
CREATE FUNCTION last_decision(p_resource text,p_id uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('event',h.event,'actor',s.name,'role',h.actor_role,'recorded_at',h.recorded_at,'reason',h.reason) FROM audit_events h LEFT JOIN staff_members s ON s.id=h.actor_id
 WHERE h.resource=p_resource AND h.resource_id=p_id AND h.event IN ('APPROVE','REJECT','VERIFIED','REJECTED','VERIFICATION_REVERSED','APPROVED','RELEASED','RETAINED','VERIFIED_FAILURE','VERIFIED_UNCERTIFIED','VERIFIED_CERTIFICATE','UPHELD','INVALIDATED','PENDING_ADMIN','APPLIED')
 ORDER BY h.recorded_at DESC LIMIT 1
$$;
-- When one reviewer decides, the other is told who decided and what. Earlier notices about the case stop asking for a decision.
CREATE FUNCTION inform_other_reviewer() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner uuid; subject text; done text; suffix text; action text;
BEGIN
 done:=CASE NEW.resource||':'||NEW.event
  WHEN 'application:APPROVE' THEN 'Application approved' WHEN 'application:REJECT' THEN CASE WHEN NEW.previous_state->>'status'='APPROVED' THEN 'Approved application rejected' ELSE 'Application rejected' END
  WHEN 'certificate:VERIFIED' THEN 'Certificate verified' WHEN 'certificate:REJECTED' THEN 'Certificate rejected' WHEN 'certificate:VERIFICATION_REVERSED' THEN 'Certificate verification reversed'
  WHEN 'extension:APPROVED' THEN 'Extension approved' WHEN 'extension:REJECTED' THEN 'Extension rejected'
  WHEN 'withdrawal:RELEASED' THEN 'Withdrawal decided, seat released' WHEN 'withdrawal:RETAINED' THEN 'Withdrawal decided, seat kept as used'
  WHEN 'prior-outcome:VERIFIED_FAILURE' THEN 'Prior attempt confirmed as not passed' WHEN 'prior-outcome:VERIFIED_UNCERTIFIED' THEN 'Prior attempt confirmed without a certificate'
  WHEN 'prior-outcome:VERIFIED_CERTIFICATE' THEN 'Prior attempt confirmed as certified' WHEN 'prior-outcome:REJECTED' THEN 'Prior attempt request rejected'
  WHEN 'integrity:UPHELD' THEN 'Repeated course resolved, newer application kept' WHEN 'integrity:INVALIDATED' THEN 'Repeated course resolved, newer application closed'
  WHEN 'separation-case:RELEASED' THEN 'Seat of a person who left was released' WHEN 'separation-case:RETAINED' THEN 'Seat of a person who left stays used'
  WHEN 'profile-request:PENDING_ADMIN' THEN 'Record correction recommended' WHEN 'profile-request:REJECTED' THEN 'Record correction rejected' END;
 IF done IS NULL THEN RETURN NULL; END IF;
 CASE NEW.resource
  WHEN 'application' THEN suffix:='applications/'; action:='APPLICATION'; SELECT a.staff_id,course_title(a.id) INTO owner,subject FROM nptel_applications a WHERE a.id=NEW.resource_id;
  WHEN 'certificate' THEN suffix:='certificates/'; action:='CERTIFICATE'; SELECT a.staff_id,course_title(a.id) INTO owner,subject FROM certificate_submissions x JOIN nptel_applications a ON a.id=x.application_id WHERE x.id=NEW.resource_id;
  WHEN 'extension' THEN suffix:='extensions/'; action:='EXTENSION'; SELECT a.staff_id,course_title(a.id) INTO owner,subject FROM extension_requests x JOIN nptel_applications a ON a.id=x.application_id WHERE x.id=NEW.resource_id;
  WHEN 'withdrawal' THEN suffix:='withdrawals/'; action:='APPLICATION'; SELECT a.staff_id,course_title(a.id) INTO owner,subject FROM withdrawal_reviews x JOIN nptel_applications a ON a.id=x.application_id WHERE x.id=NEW.resource_id;
  WHEN 'integrity' THEN suffix:='integrity/'; action:='APPLICATION'; SELECT a.staff_id,course_title(a.id) INTO owner,subject FROM integrity_reviews x JOIN nptel_applications a ON a.id=x.application_id WHERE x.id=NEW.resource_id;
  WHEN 'separation-case' THEN suffix:='separation-cases/'; action:='SEPARATION'; SELECT a.staff_id,course_title(a.id) INTO owner,subject FROM separation_cases x JOIN nptel_applications a ON a.id=x.application_id WHERE x.id=NEW.resource_id;
  WHEN 'prior-outcome' THEN suffix:='prior-outcomes/'; action:='APPLICATION'; SELECT x.staff_id,c.title INTO owner,subject FROM prior_course_outcome_reviews x JOIN canonical_courses c ON c.id=x.canonical_id WHERE x.id=NEW.resource_id;
  ELSE suffix:='profile-requests/'; action:='CORRECTION'; SELECT x.staff_id,replace(x.field,'_',' ') INTO owner,subject FROM profile_change_requests x WHERE x.id=NEW.resource_id;
 END CASE;
 suffix:=suffix||NEW.resource_id;
 UPDATE notifications SET read_at=clock_timestamp() WHERE read_at IS NULL AND staff_id<>owner AND path IN ('/drc/'||suffix,'/hod/'||suffix);
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT DISTINCT ON (s.id) s.id,NEW.id||':decided',done||' by '||(SELECT name FROM staff_members WHERE id=NEW.actor_id)||' ('||office_name(NEW.actor_role)||'): '||subject||' · '||(SELECT name FROM staff_members WHERE id=owner),
  CASE r.actor_role WHEN 'HOD' THEN '/hod/' ELSE '/drc/' END||suffix
 FROM staff_members s CROSS JOIN LATERAL reviewer(s.id,NEW.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],action) r
 WHERE s.provisioned AND s.id NOT IN (NEW.actor_id,owner) ON CONFLICT DO NOTHING;
 RETURN NULL;
END $$;
CREATE TRIGGER inform_other_reviewer AFTER INSERT ON audit_events FOR EACH ROW WHEN (NEW.actor_id IS NOT NULL AND NEW.actor_role IN ('DRC_HEAD','HOD')) EXECUTE FUNCTION inform_other_reviewer();
-- Cases that were already waiting when this rule took effect.
SELECT route_unreviewable_applications(),reconcile_review_notices();
