DO $$
DECLARE department uuid; faculty uuid; admin_id uuid; head_id uuid; person uuid; employment uuid;
 r profile_change_requests; other_request profile_change_requests; event_id uuid;
BEGIN
 INSERT INTO departments(code,name) VALUES('PROFILE','Profile correction test') RETURNING id INTO department;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('OLD','Applicant','profile-f@cmrit.ac.in','Faculty') RETURNING id INTO faculty;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('HEAD','Reviewer','profile-h@cmrit.ac.in','HoD') RETURNING id INTO head_id;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('ADMIN','Administrator','profile-a@cmrit.ac.in','Admin') RETURNING id INTO admin_id;
 FOREACH person IN ARRAY ARRAY[faculty,head_id,admin_id] LOOP
  INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,today()-20,'Temporary verification record') RETURNING id INTO employment;
  INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,employment,department,today()-20,'Verification');
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source)
   VALUES(person,employment,(CASE person WHEN faculty THEN 'FACULTY' WHEN head_id THEN 'HOD' ELSE 'ADMIN' END)::role_code,
    CASE WHEN person=admin_id THEN NULL ELSE department END,today()-20,'Verification');
 END LOOP;
 INSERT INTO external_identities(staff_id,issuer,subject,bound_email) VALUES(faculty,'isolated-test','profile-id','profile-f@cmrit.ac.in');
 INSERT INTO profile_change_requests(staff_id,department_id,field,old_value,new_value,reason,effective_date,source)
  VALUES(faculty,department,'employee_id','OLD','NEW','Clerical correction',today()-1,'Personnel record') RETURNING * INTO r;
 BEGIN PERFORM decide_profile_change(faculty,r.id,r.version,true,'Self decision','test');RAISE EXCEPTION 'Self decision accepted'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 BEGIN PERFORM decide_profile_change(admin_id,r.id,r.version,true,'Out of sequence','test');RAISE EXCEPTION 'Department recommendation bypassed'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 SELECT * INTO r FROM decide_profile_change(head_id,r.id,r.version,true,'Reviewed source','test');
 IF r.status<>'PENDING_ADMIN' OR (SELECT employee_id FROM staff_members WHERE id=faculty)<>'OLD' THEN RAISE EXCEPTION 'HoD changed permanent record'; END IF;
 SELECT * INTO r FROM decide_profile_change(admin_id,r.id,r.version,true,'Checked official record','test');
 IF r.status<>'APPLIED' OR (SELECT employee_id FROM staff_members WHERE id=faculty)<>'NEW'
 OR NOT EXISTS(SELECT FROM external_identities WHERE staff_id=faculty AND subject='profile-id')
 OR NOT EXISTS(SELECT FROM employment_periods WHERE staff_id=faculty)
 OR NOT EXISTS(SELECT FROM notifications WHERE staff_id=faculty AND event_key=r.id||':'||r.version)
 OR NOT EXISTS(SELECT FROM audit_events WHERE resource='staff' AND resource_id=faculty AND actor_id=admin_id AND event='OFFICIAL_RECORD_CORRECTED')
 THEN RAISE EXCEPTION 'Correction lost identity, authority history or notification'; END IF;
 INSERT INTO profile_change_requests(staff_id,department_id,field,old_value,new_value,reason,status)
  VALUES(faculty,department,'employee_id','NEW','HEAD','Conflicting identifier','PENDING_ADMIN') RETURNING * INTO other_request;
 BEGIN PERFORM decide_profile_change(admin_id,other_request.id,other_request.version,true,'Conflicting record','test');RAISE EXCEPTION 'Duplicate identifier accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 IF (SELECT status FROM profile_change_requests WHERE id=other_request.id)<>'PENDING_ADMIN'
 OR (SELECT employee_id FROM staff_members WHERE id=faculty)<>'NEW' THEN RAISE EXCEPTION 'Conflict partially applied'; END IF;
 UPDATE profile_change_requests SET old_value='OBSOLETE',new_value='CHANGED' WHERE id=other_request.id;
 BEGIN PERFORM decide_profile_change(admin_id,other_request.id,other_request.version,true,'Outdated request','test');RAISE EXCEPTION 'Stale value applied'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 INSERT INTO profile_change_requests(staff_id,department_id,field,old_value,new_value,reason,effective_date,source)
  VALUES(faculty,department,'employment','Employed','End employment today','Correction request',today(),'Official record') RETURNING * INTO r;
 SELECT * INTO r FROM decide_profile_change(head_id,r.id,r.version,true,'Recommend correction','test');
 BEGIN PERFORM decide_profile_change(admin_id,r.id,r.version,true,'No official change yet','test');RAISE EXCEPTION 'Empty evidence closed relational request'; EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL; END;
 PERFORM separate_staff(admin_id,faculty,today(),(SELECT version FROM staff_members WHERE id=faculty),'Official separation record','test-separate');
 SELECT e.event_id INTO STRICT event_id FROM profile_correction_events e WHERE e.request_id=r.id AND e.event='SEPARATED';
 INSERT INTO profile_change_requests(staff_id,department_id,field,old_value,new_value,reason,status)
  VALUES(head_id,department,'employment','Employed','Review employment','Another staff member','PENDING_ADMIN') RETURNING * INTO other_request;
 BEGIN PERFORM decide_profile_change(admin_id,other_request.id,other_request.version,true,'Foreign evidence','test',event_id);RAISE EXCEPTION 'Another employee used this evidence'; EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL; END;
 SELECT * INTO r FROM decide_profile_change(admin_id,r.id,r.version,true,'Applied official record','test',event_id);
 IF r.status<>'APPLIED' OR r.applied_event_id IS DISTINCT FROM event_id THEN RAISE EXCEPTION 'Official change omitted from closed request'; END IF;
END $$;
