CREATE TABLE withdrawal_reviews(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),application_id uuid NOT NULL UNIQUE REFERENCES nptel_applications,
 requested_on date NOT NULL,declared_enrollment date,commencement_at_request date,reason nonempty NOT NULL,
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','RELEASED','RETAINED')),
 version integer NOT NULL DEFAULT 1
);
CREATE FUNCTION request_withdrawal(p_actor uuid,p_id uuid,p_version integer,p_reason nonempty,p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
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
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT s.id,case_id||':withdrawal','Review enrollment and commencement before settling the originating seat.','/hod/withdrawals/'||case_id FROM staff_members s
 WHERE s.id<>p_actor AND EXISTS(SELECT FROM reviewer(s.id,a.responsible_department_id,ARRAY['HOD']::role_code[],'APPLICATION'));
 RETURN a;
END $$;
CREATE FUNCTION resolve_withdrawal(p_actor uuid,p_case uuid,p_version int,p_release boolean,p_start date,p_reason nonempty,p_request text) RETURNS withdrawal_reviews LANGUAGE plpgsql AS $$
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
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,w.id||':resolved','Withdrawal review completed: '||w.status,'/app/nptel/applications/'||a.id);
 RETURN w;
END $$;
