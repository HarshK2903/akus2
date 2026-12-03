ALTER TABLE profile_change_requests DROP CONSTRAINT profile_change_requests_field_check;
ALTER TABLE profile_change_requests ADD CONSTRAINT profile_change_requests_field_check
 CHECK(field IN ('name','employee_id','designation','official_email'));
ALTER TABLE profile_change_requests ADD COLUMN effective_date date, ADD COLUMN source nonempty;
ALTER TABLE profile_change_requests ALTER COLUMN effective_date SET DEFAULT today();

CREATE FUNCTION decide_profile_change(p_actor uuid,p_id uuid,p_version integer,p_approve boolean,p_reason nonempty,p_request text)
RETURNS profile_change_requests LANGUAGE plpgsql AS $$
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
 IF next_state='APPLIED' THEN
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
 UPDATE profile_change_requests SET status=next_state,version=version+1 WHERE id=r.id RETURNING * INTO r;
 PERFORM record_event(p_actor,office,appointment,r.department_id,'profile-request',r.id,r.status,to_jsonb(original),
   to_jsonb(r)||jsonb_build_object('delegation_id',delegation),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(r.staff_id,r.id||':'||r.version,'Profile correction: '||r.status,'/app/settings/requests/'||r.id);
 RETURN r;
END $$;
