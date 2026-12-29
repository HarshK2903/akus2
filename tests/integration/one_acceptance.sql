-- Rules added by migration 031: one acceptance is enough, special cases reach both reviewers, and the other reviewer is told.
DO $test$
DECLARE yr date; ay uuid; dep uuid; other uuid; st jsonb:='{}'; code text; person uuid; emp uuid; n int:=0; course uuid; offering uuid; quota uuid;
 app nptel_applications; second nptel_applications; w withdrawal_reviews; r profile_change_requests; prior uuid; item integrity_reviews; first_role text; f uuid; d uuid; h uuid; admin_id uuid; outsider uuid; x jsonb; got int;
BEGIN
 yr:=make_date(extract(year FROM today()-interval '6 months')::int,7,1);
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(yr,2,'ACTIVE') ON CONFLICT(start_date) DO UPDATE SET status='ACTIVE' RETURNING id INTO ay;
 INSERT INTO departments(code,name) VALUES('ONE','One acceptance') RETURNING id INTO dep;
 INSERT INTO departments(code,name) VALUES('TWO','Another department') RETURNING id INTO other;
 FOREACH code IN ARRAY ARRAY['ADMIN','HOD','DRC_HEAD','FACULTY','OUTSIDE'] LOOP
  INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('ONE_'||code,'One '||code,'one-'||lower(replace(code,'_',''))||'@cmrit.ac.in',code) RETURNING id INTO person;
  INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,yr,'Fixture') RETURNING id INTO emp;
  IF code<>'ADMIN' THEN INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,emp,CASE WHEN code='OUTSIDE' THEN other ELSE dep END,yr,'Fixture'); END IF;
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source)
   VALUES(person,emp,CASE WHEN code='OUTSIDE' THEN 'DRC_HEAD' ELSE code END::role_code,CASE code WHEN 'ADMIN' THEN NULL WHEN 'OUTSIDE' THEN other ELSE dep END,yr,'Fixture');
  st:=st||jsonb_build_object(code,person);
 END LOOP;
 f:=st->>'FACULTY'; d:=st->>'DRC_HEAD'; h:=st->>'HOD'; admin_id:=st->>'ADMIN'; outsider:=st->>'OUTSIDE';
 INSERT INTO department_quota_policies(department_id,academic_year_id,seat_limit) VALUES(dep,ay,1);
 -- Either reviewer approves alone. Either reviewer can reject the approval afterwards.
 FOREACH first_role IN ARRAY ARRAY['DRC_HEAD','HOD'] LOOP
  n:=n+1;
  INSERT INTO canonical_courses(normalized_title,title) VALUES('one '||n,'One '||n) RETURNING id INTO course;
  INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,start_date,eligible) VALUES(course,'TEST','one-'||n,'https://example.invalid/'||n,12,today()+20,true) RETURNING id INTO offering;
  INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES(offering,1,'Fixture','{"durationWeeks":12}');
  INSERT INTO nptel_applications(staff_id,employment_id,origin_department_id,responsible_department_id,academic_year_id,offering_id,canonical_id,purpose,share_scores)
   VALUES(f,(SELECT id FROM current_employment WHERE staff_id=f),dep,dep,ay,offering,course,'Teaching',true) RETURNING * INTO app;
  SELECT * INTO app FROM submit_application(f,app.id,app.version,'one');
  -- Both are asked, each in their own office, and nobody else is.
  IF (SELECT array_agg(path ORDER BY path) FROM notifications WHERE path LIKE '%/applications/'||app.id)<>ARRAY['/drc/applications/'||app.id,'/hod/applications/'||app.id] THEN RAISE EXCEPTION 'Both reviewers must be asked once'; END IF;
  BEGIN PERFORM decide_application(outsider,app.id,app.version,'APPROVE','Other department','one'); RAISE EXCEPTION 'Another department decided'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
  BEGIN PERFORM decide_application(admin_id,app.id,app.version,'APPROVE','Admin','one'); RAISE EXCEPTION 'Admin decided'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
  SELECT * INTO app FROM decide_application((st->>first_role)::uuid,app.id,app.version,'APPROVE','Relevant','one');
  IF app.status<>'APPROVED' OR (SELECT state FROM quota_reservations WHERE application_id=app.id)<>'CONFIRMED' OR NOT EXISTS(SELECT FROM course_participations WHERE application_id=app.id)
   OR EXISTS(SELECT FROM application_review_tasks WHERE application_id=app.id AND closed_at IS NULL) THEN RAISE EXCEPTION '% approval was not enough',first_role; END IF;
  x:=last_decision('application',app.id);
  IF x->>'event'<>'APPROVE' OR x->>'role'<>first_role OR x->>'actor'<>'One '||first_role OR x->>'reason'<>'Relevant' THEN RAISE EXCEPTION 'Decision summary %',x; END IF;
  -- The other reviewer is told who decided. The person who decided is not told about their own action. The question is closed for both.
  person:=CASE first_role WHEN 'HOD' THEN d ELSE h END;
  IF (SELECT count(*) FROM notifications WHERE staff_id=person AND read_at IS NULL AND message LIKE 'Application approved by One '||first_role||' (%' AND path=CASE first_role WHEN 'HOD' THEN '/drc/' ELSE '/hod/' END||'applications/'||app.id)<>1 THEN RAISE EXCEPTION 'Other reviewer was not told'; END IF;
  IF EXISTS(SELECT FROM notifications WHERE staff_id=(st->>first_role)::uuid AND message LIKE 'Application approved by%' AND path LIKE '%'||app.id)
   OR EXISTS(SELECT FROM notifications WHERE message LIKE 'Application to review%' AND read_at IS NULL AND path LIKE '%'||app.id) THEN RAISE EXCEPTION 'Stale or repeated notice'; END IF;
  IF (SELECT count(*) FROM notifications WHERE staff_id=f AND path LIKE '%'||app.id)<>1 THEN RAISE EXCEPTION 'Applicant notice'; END IF;
  SELECT * INTO app FROM decide_application(person,app.id,app.version,'REJECT','No longer needed','one');
  IF app.status<>'REJECTED' OR (SELECT state FROM quota_reservations WHERE application_id=app.id)<>'RELEASED' THEN RAISE EXCEPTION 'Later rejection failed'; END IF;
  IF (SELECT count(*) FROM notifications WHERE staff_id=(st->>first_role)::uuid AND message LIKE 'Approved application rejected by %' AND path LIKE '%'||app.id)<>1 THEN RAISE EXCEPTION 'First reviewer was not told about the rejection'; END IF;
  BEGIN PERFORM decide_application(d,app.id,app.version,'APPROVE','Reopen','one'); RAISE EXCEPTION 'Rejected application reopened'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 END LOOP;
 -- A DRC Head's own application waits only for the HoD, also when the office changes while it waits.
 INSERT INTO nptel_applications(staff_id,employment_id,origin_department_id,responsible_department_id,academic_year_id,offering_id,canonical_id,purpose,share_scores)
  VALUES(d,(SELECT id FROM current_employment WHERE staff_id=d),dep,dep,ay,offering,course,'Own',true) RETURNING * INTO app;
 SELECT * INTO app FROM submit_application(d,app.id,app.version,'one');
 IF app.status<>'PENDING_HOD_REVIEW' OR EXISTS(SELECT FROM notifications WHERE staff_id=d AND path='/drc/applications/'||app.id) THEN RAISE EXCEPTION 'Direct application'; END IF;
 BEGIN PERFORM decide_application(d,app.id,app.version,'APPROVE','Own case','one'); RAISE EXCEPTION 'Own application decided'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 BEGIN
  UPDATE role_appointments SET end_date=today() WHERE staff_id=d AND role='DRC_HEAD';
  PERFORM route_unreviewable_applications(),route_unreviewable_applications();
  SELECT * INTO second FROM nptel_applications WHERE id=app.id;
  IF second.status<>'PENDING_DRC_REVIEW' OR second.version<>app.version+1 OR (SELECT count(*) FROM audit_events WHERE resource_id=app.id AND event='ROUTED_TO_DEPARTMENT')<>1 THEN RAISE EXCEPTION 'Former DRC Head kept the direct route'; END IF;
  UPDATE role_appointments SET end_date=NULL WHERE staff_id=d AND role='DRC_HEAD';
  PERFORM route_unreviewable_applications();
  SELECT * INTO second FROM nptel_applications WHERE id=app.id;
  IF second.status<>'PENDING_HOD_REVIEW' OR (SELECT count(*) FROM application_review_tasks WHERE application_id=app.id AND closed_at IS NULL AND required_role='HOD')<>1 THEN RAISE EXCEPTION 'New DRC Head kept the shared route'; END IF;
  RAISE SQLSTATE 'T0001';
 EXCEPTION WHEN SQLSTATE 'T0001' THEN NULL; END;
 SELECT * INTO app FROM decide_application(h,app.id,app.version,'APPROVE','Relevant','one');
 -- An enrolled withdrawal: either reviewer decides the seat, and either can correct it while a seat is free.
 UPDATE course_participations SET enrolled_on=today() WHERE application_id=app.id;
 SELECT * INTO app FROM request_withdrawal(d,app.id,app.version,'Timetable','one');
 SELECT * INTO STRICT w FROM withdrawal_reviews WHERE application_id=app.id;
 IF EXISTS(SELECT FROM waiting_reviews q CROSS JOIN LATERAL reviewer(d,q.department_id,q.roles,q.action) WHERE q.owner_id<>d AND q.suffix='withdrawals/'||w.id) THEN RAISE EXCEPTION 'Owner was asked about their own seat'; END IF;
 BEGIN PERFORM resolve_withdrawal(d,w.id,w.version,true,w.commencement_at_request,'Own','one'); RAISE EXCEPTION 'Own withdrawal decided'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 SELECT * INTO w FROM resolve_withdrawal(h,w.id,w.version,true,w.commencement_at_request,'Before start','one');
 UPDATE course_offerings SET start_date=today()+30 WHERE id=offering;
 INSERT INTO nptel_applications(staff_id,employment_id,origin_department_id,responsible_department_id,academic_year_id,offering_id,canonical_id,purpose,share_scores)
  VALUES(f,(SELECT id FROM current_employment WHERE staff_id=f),dep,dep,ay,offering,course,'Next in line',true) RETURNING * INTO second;
 SELECT * INTO second FROM submit_application(f,second.id,second.version,'one');
 BEGIN PERFORM resolve_withdrawal(h,w.id,w.version,false,w.commencement_at_request,'Changed','one'); RAISE EXCEPTION 'A taken seat was counted twice'; EXCEPTION WHEN SQLSTATE 'P0409' THEN IF SQLERRM NOT LIKE 'Another person has taken this seat%' THEN RAISE; END IF; END;
 SELECT * INTO second FROM decide_application(d,second.id,second.version,'APPROVE','Relevant','one');
 UPDATE course_participations SET enrolled_on=today() WHERE application_id=second.id;
 SELECT * INTO second FROM request_withdrawal(f,second.id,second.version,'Changed plan','one');
 SELECT * INTO STRICT w FROM withdrawal_reviews WHERE application_id=second.id;
 IF (SELECT count(*) FROM waiting_reviews q WHERE q.suffix='withdrawals/'||w.id AND EXISTS(SELECT FROM reviewer(d,q.department_id,q.roles,q.action)) AND EXISTS(SELECT FROM reviewer(h,q.department_id,q.roles,q.action)))<>1
  OR (SELECT count(*) FROM notifications WHERE path IN ('/drc/withdrawals/'||w.id,'/hod/withdrawals/'||w.id))<>2 THEN RAISE EXCEPTION 'Withdrawal did not reach both reviewers'; END IF;
 SELECT * INTO w FROM resolve_withdrawal(d,w.id,w.version,true,w.commencement_at_request,'Before start','one');
 IF last_decision('withdrawal',w.id)->>'role'<>'DRC_HEAD' OR (SELECT count(*) FROM notifications WHERE staff_id=h AND read_at IS NULL AND path='/hod/withdrawals/'||w.id AND message LIKE 'Withdrawal decided, seat released by One DRC_HEAD (DRC Head)%')<>1 THEN RAISE EXCEPTION 'HoD was not told about the withdrawal'; END IF;
 BEGIN PERFORM resolve_withdrawal(h,w.id,w.version,true,w.commencement_at_request,'Again','one'); RAISE EXCEPTION 'Same outcome recorded twice'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 BEGIN PERFORM resolve_withdrawal(h,w.id,w.version-1,false,w.commencement_at_request,'Stale','one'); RAISE EXCEPTION 'Stale withdrawal change'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 SELECT * INTO w FROM resolve_withdrawal(h,w.id,w.version,false,w.commencement_at_request,'Seat stays used','one');
 IF w.status<>'RETAINED' OR (SELECT state FROM quota_reservations WHERE application_id=second.id)<>'CONSUMED' THEN RAISE EXCEPTION 'Withdrawal decision could not be changed'; END IF;
 IF (SELECT count(*) FROM notifications WHERE staff_id=f AND event_key LIKE w.id||':resolved:%')<>2 THEN RAISE EXCEPTION 'Applicant missed the changed outcome'; END IF;
 SELECT * INTO w FROM resolve_withdrawal(d,w.id,w.version,true,w.commencement_at_request,'Before start','one');
 IF (SELECT state FROM quota_reservations WHERE application_id=second.id)<>'RELEASED' THEN RAISE EXCEPTION 'Seat was not released again'; END IF;
 -- A repeated course can be opened and resolved by the DRC Head.
 INSERT INTO canonical_courses(normalized_title,title) VALUES('one repeat','One repeat') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,start_date,eligible) VALUES(course,'TEST','one-repeat','https://example.invalid/repeat',12,today()+20,true) RETURNING id INTO offering;
 INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES(offering,1,'Fixture','{"durationWeeks":12}');
 INSERT INTO nptel_applications(staff_id,employment_id,origin_department_id,responsible_department_id,academic_year_id,offering_id,canonical_id,purpose,share_scores)
  VALUES(f,(SELECT id FROM current_employment WHERE staff_id=f),dep,dep,ay,offering,course,'Repeat',true) RETURNING * INTO app;
 SELECT * INTO app FROM submit_application(f,app.id,app.version,'one');
 INSERT INTO prior_course_outcome_reviews(staff_id,canonical_id,department_id,claim,source) VALUES(f,course,dep,'Earlier attempt','Record') RETURNING id INTO prior;
 PERFORM reconcile_review_notices();
 IF (SELECT count(*) FROM notifications WHERE path IN ('/drc/prior-outcomes/'||prior,'/hod/prior-outcomes/'||prior))<>2 THEN RAISE EXCEPTION 'Prior attempt did not reach both reviewers'; END IF;
 UPDATE prior_course_outcome_reviews SET status='VERIFIED_CERTIFICATE' WHERE id=prior;
 SELECT * INTO item FROM suspend_repeat_recognition(app.id,prior,d,'Earlier certificate found','one');
 PERFORM reconcile_review_notices();
 IF (SELECT count(*) FROM notifications WHERE path IN ('/drc/integrity/'||item.id,'/hod/integrity/'||item.id))<>2 THEN RAISE EXCEPTION 'Repeated course did not reach both reviewers'; END IF;
 SELECT * INTO item FROM resolve_integrity(d,item.id,item.version,false,'Confirmed','one');
 IF (SELECT actor_role FROM audit_events WHERE resource='integrity' AND resource_id=item.id AND event='INVALIDATED')<>'DRC_HEAD' OR NOT EXISTS(SELECT FROM notifications WHERE staff_id=h AND path='/hod/integrity/'||item.id AND message LIKE 'Repeated course resolved, newer application closed by%') THEN RAISE EXCEPTION 'DRC resolution was not recorded or shared'; END IF;
 -- A record correction: either reviewer recommends, then Admin applies.
 INSERT INTO profile_change_requests(staff_id,department_id,field,old_value,new_value,reason) VALUES(f,dep,'designation','FACULTY','Professor','Promotion') RETURNING * INTO r;
 IF (SELECT count(*) FROM notifications WHERE path IN ('/drc/profile-requests/'||r.id,'/hod/profile-requests/'||r.id))<>2 THEN RAISE EXCEPTION 'Correction did not reach both reviewers'; END IF;
 SELECT * INTO r FROM decide_profile_change(d,r.id,r.version,true,'Checked','one');
 IF r.status<>'PENDING_ADMIN' OR last_decision('profile-request',r.id)->>'role'<>'DRC_HEAD' OR NOT EXISTS(SELECT FROM notifications WHERE staff_id=h AND path='/hod/profile-requests/'||r.id AND message LIKE 'Record correction recommended by One DRC_HEAD (DRC Head): designation%') THEN RAISE EXCEPTION 'DRC recommendation'; END IF;
 BEGIN PERFORM decide_profile_change(h,r.id,r.version,true,'Second','one'); RAISE EXCEPTION 'HoD acted for the Admin'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 SELECT * INTO r FROM decide_profile_change(admin_id,r.id,r.version,true,'Applied','one');
 IF r.status<>'APPLIED' THEN RAISE EXCEPTION 'Admin application'; END IF;
 -- One database connection serves every kind of case, one after another and in any order. Each decision must still tell the other reviewer.
 FOR x IN SELECT cases.c FROM (VALUES (1),(2)) turn(pass) CROSS JOIN LATERAL (SELECT jsonb_build_object('resource',k.resource,'id',k.id,'event',k.event) c,k.place FROM (VALUES
   (1,'application',app.id,'APPROVE'),(2,'prior-outcome',prior,'VERIFIED_FAILURE'),(3,'withdrawal',w.id,'RELEASED'),(4,'profile-request',r.id,'REJECTED'),(5,'integrity',item.id,'UPHELD')) k(place,resource,id,event)) cases
  ORDER BY turn.pass,CASE turn.pass WHEN 1 THEN place ELSE -place END LOOP
  SELECT count(*) INTO got FROM notifications WHERE staff_id=h AND path LIKE '%/'||(x->>'id');
  PERFORM record_event(d,'DRC_HEAD',(SELECT id FROM role_appointments WHERE staff_id=d AND role='DRC_HEAD'),dep,x->>'resource',(x->>'id')::uuid,x->>'event',NULL,NULL,'Mixed order','one');
  IF (SELECT count(*) FROM notifications WHERE staff_id=h AND path LIKE '%/'||(x->>'id'))<>got+1 THEN RAISE EXCEPTION 'No notice for % in mixed order',x->>'resource'; END IF;
 END LOOP;
 -- While a staff member acts for the HoD, that person and the DRC Head share the work. The HoD on leave is not asked.
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('ONE_ACTING','One ACTING','one-acting@cmrit.ac.in','Professor') RETURNING id INTO person;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,yr,'Fixture') RETURNING id INTO emp;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,emp,dep,yr,'Fixture');
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(person,emp,'FACULTY',dep,yr,'Fixture');
 INSERT INTO authority_delegations(appointment_id,staff_id,start_date,end_date,actions,reason) SELECT id,person,today(),today()+2,ARRAY['APPLICATION','CORRECTION'],'Leave' FROM role_appointments WHERE staff_id=h AND role='HOD';
 INSERT INTO profile_change_requests(staff_id,department_id,field,old_value,new_value,reason) VALUES(f,dep,'name','One FACULTY','New','Spelling') RETURNING * INTO r;
 SELECT count(*) INTO got FROM notifications WHERE split_part(path,'/',4)=r.id::text AND staff_id IN (person,d);
 IF got<>2 OR EXISTS(SELECT FROM notifications WHERE staff_id=h AND path LIKE '%'||r.id) THEN RAISE EXCEPTION 'Acting HoD routing'; END IF;
 BEGIN PERFORM decide_profile_change(h,r.id,r.version,true,'On leave','one'); RAISE EXCEPTION 'HoD on leave decided'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 SELECT * INTO r FROM decide_profile_change(person,r.id,r.version,false,'Not supported','one');
 IF NOT EXISTS(SELECT FROM notifications WHERE staff_id=d AND path='/drc/profile-requests/'||r.id AND message LIKE 'Record correction rejected by One ACTING (HoD)%') THEN RAISE EXCEPTION 'DRC Head was not told about the acting HoD'; END IF;
END $test$;
