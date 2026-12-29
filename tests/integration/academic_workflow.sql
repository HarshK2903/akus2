DO $test$
DECLARE
 dep uuid; person uuid; faculty uuid; drc uuid; hod uuid; emp uuid; ay uuid; subj uuid; course uuid; offering uuid;
 app nptel_applications; other nptel_applications; ext extension_requests; cert certificate_submissions;
 next_offering uuid; next_attempt nptel_applications; file_id uuid; mapper uuid; checks jsonb; staff_role role_code; yr date;
BEGIN
 yr:=make_date(extract(year from today())::int - CASE WHEN extract(month from today())<7 THEN 1 ELSE 0 END,7,1);
 INSERT INTO departments(code,name) VALUES('TEST','Isolated test department') RETURNING id INTO dep;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(yr,3,'ACTIVE') RETURNING id INTO ay;
 FOREACH staff_role IN ARRAY ARRAY['FACULTY','DRC_HEAD','HOD']::role_code[] LOOP
   INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES(staff_role::text,staff_role::text,lower(staff_role::text)||'@cmrit.ac.in','Test fixture') RETURNING id INTO person;
   INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,yr,'Isolated test') RETURNING id INTO emp;
   INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,emp,dep,yr,'Isolated test');
   INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(person,emp,staff_role,dep,yr,'Isolated test');
   CASE staff_role WHEN 'FACULTY' THEN faculty:=person; WHEN 'DRC_HEAD' THEN drc:=person; ELSE hod:=person; END CASE;
 END LOOP;
 SELECT id INTO emp FROM employment_periods WHERE staff_id=faculty;
 INSERT INTO canonical_subjects(code,name) VALUES('S','Test subject') RETURNING id INTO subj;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source) VALUES(faculty,emp,dep,subj,ay,yr,'Fixture');
 PERFORM reconcile_obligations(); PERFORM reconcile_obligations();
 IF (SELECT count(*) FROM annual_obligations)<>2 OR (SELECT count(*) FROM subject_obligations)<>1 THEN RAISE EXCEPTION 'Obligation eligibility failed'; END IF;
 SELECT id INTO mapper FROM subject_obligations;
 INSERT INTO canonical_courses(normalized_title,title) VALUES('fixture','Fixture') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) VALUES(course,'TEST','isolated','https://example.invalid',4,true) RETURNING id INTO offering;
 INSERT INTO course_metadata_versions VALUES(offering,1,'Isolated test','{"durationWeeks":4}',now());
 INSERT INTO department_quota_policies(department_id,academic_year_id,seat_limit) VALUES(dep,ay,1);
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores)
 VALUES(faculty,emp,offering,course,dep,dep,ay,'Subject relevance',true) RETURNING * INTO app;
 SELECT * INTO app FROM submit_application(faculty,app.id,1,'test-submit');
 IF app.status<>'PENDING_DRC_REVIEW' OR (SELECT held FROM quota_usage)<>1 THEN RAISE EXCEPTION 'Seat or stage failed'; END IF;
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores)
 SELECT drc,id,offering,course,dep,dep,ay,'Department relevance',true FROM employment_periods WHERE staff_id=drc RETURNING * INTO other;
 BEGIN PERFORM submit_application(drc,other.id,1,'full'); RAISE EXCEPTION 'Oversubscription allowed'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 UPDATE department_offering_quotas SET seat_limit=0;
 IF (SELECT over_capacity FROM quota_usage)<>1 THEN RAISE EXCEPTION 'Reduction evicted seat'; END IF;
 BEGIN PERFORM decide_application(faculty,app.id,2,'APPROVE','Own case','self'); RAISE EXCEPTION 'Self review'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 SELECT * INTO app FROM decide_application(drc,app.id,2,'APPROVE','Relevant','accept');
 BEGIN PERFORM decide_application(hod,app.id,app.version,'APPROVE','Second approval','stale'); RAISE EXCEPTION 'Approved twice'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 IF app.status<>'APPROVED' OR (SELECT confirmed FROM quota_usage)<>1 THEN RAISE EXCEPTION 'One acceptance must approve the application and confirm the seat'; END IF;
 SELECT * INTO ext FROM request_extension(faculty,app.id,1,(SELECT effective_date+10 FROM completion_deadlines),'Provider delay','extension');
 SELECT * INTO ext FROM decide_extension(drc,ext.id,1,true,ext.requested_date,'Verified delay','decision');
 BEGIN PERFORM decide_extension(hod,ext.id,1,true,ext.requested_date,'Second approval','stale'); RAISE EXCEPTION 'Duplicate extension decision'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES(faculty,gen_random_uuid(),'test-fixture.pdf',20,repeat('a',64),'CLEAN') RETURNING id INTO file_id;
 INSERT INTO certificate_submissions(application_id) VALUES(app.id) RETURNING * INTO cert;
 INSERT INTO certificate_versions VALUES(cert.id,1,file_id,'https://example.invalid/fixture','Test','Fixture',75,'ELITE_SILVER',today(),today(),'Test data',faculty,now());
 checks:='{"authenticity":true,"name":true,"course":true,"score":true,"classification":true,"timeliness":true,"scoreSharing":"CONFIRMED"}';
 SELECT * INTO cert FROM decide_certificate(drc,cert.id,1,true,checks,jsonb_build_array(jsonb_build_object('obligation_id',mapper,'reason','Test relevance')),'Test verification','verify');
 IF NOT (SELECT satisfied FROM subject_progress WHERE id=mapper) OR (SELECT percent FROM annual_progress WHERE staff_id=faculty)<>50 THEN RAISE EXCEPTION 'Dual credit failed'; END IF;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) VALUES(course,'TEST','next-semester','https://example.invalid',4,true) RETURNING id INTO next_offering;
 INSERT INTO course_metadata_versions VALUES(next_offering,1,'Test semester','{"durationWeeks":4}',now());
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores)
 VALUES(faculty,emp,next_offering,course,dep,dep,ay,'Next semester',true) RETURNING * INTO next_attempt;
 BEGIN PERFORM submit_application(faculty,next_attempt.id,1,'certified-repeat');RAISE EXCEPTION 'Distinct offering ID bypassed a verified course';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 BEGIN PERFORM decide_certificate(hod,cert.id,1,true,checks,'[]','Duplicate','second'); RAISE EXCEPTION 'Duplicate certificate decision'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 SELECT * INTO cert FROM decide_certificate(hod,cert.id,2,false,'{}','[]','Evidence invalidated','reverse');
 IF (SELECT satisfied FROM subject_progress WHERE id=mapper) OR (SELECT percent FROM annual_progress WHERE staff_id=faculty)<>0 OR (SELECT consumed FROM quota_usage)<>1 THEN RAISE EXCEPTION 'Credit reversal or quota failed'; END IF;
 -- The former participation is closed but its prior outcome has not yet been reviewed.
 BEGIN PERFORM submit_application(faculty,next_attempt.id,1,'unresolved');RAISE EXCEPTION 'Unresolved outcome allowed a repeat';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 INSERT INTO prior_course_outcome_reviews(staff_id,canonical_id,application_id,department_id,claim,source,status) VALUES(faculty,course,app.id,dep,'No valid certificate','Reviewed prior outcome','VERIFIED_UNCERTIFIED');
 SELECT * INTO next_attempt FROM submit_application(faculty,next_attempt.id,1,'verified-retry');
 IF next_attempt.status<>'PENDING_DRC_REVIEW' THEN RAISE EXCEPTION 'Reviewed unsuccessful outcome prevented a new semester attempt'; END IF;
 SELECT * INTO app FROM decide_application(hod,app.id,(SELECT version FROM nptel_applications WHERE id=app.id),'REJECT','Application invalidated','manual-reject');
 UPDATE department_offering_quotas SET seat_limit=1;
 SELECT * INTO other FROM submit_application(drc,other.id,1,'direct');
 IF other.status<>'PENDING_HOD_REVIEW' THEN RAISE EXCEPTION 'DRC direct route failed'; END IF;
 BEGIN UPDATE audit_events SET reason='change'; RAISE EXCEPTION 'Audit changed'; EXCEPTION WHEN check_violation THEN NULL; END;
END $test$;
-- Continue on the same isolated fixture to exercise later lifecycle transitions.
DO $transitions$
DECLARE
 dep uuid; destination uuid; admin_id uuid; emp uuid; actor uuid; head uuid; faculty uuid; app nptel_applications; yr academic_years; q uuid;
 new_role role_appointments; delegation authority_delegations; c certificate_submissions; m uuid; extra uuid; d date; h role_appointments; old_emp uuid;
BEGIN
 SELECT * INTO yr FROM academic_years;SELECT id INTO dep FROM departments LIMIT 1;
 SELECT id INTO actor FROM staff_members WHERE employee_id='DRC_HEAD';
 SELECT id INTO faculty FROM staff_members WHERE employee_id='FACULTY';
 SELECT id INTO head FROM staff_members WHERE employee_id='HOD';
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('TEST_ADMIN','Isolated Admin','testadmin@cmrit.ac.in','Admin') RETURNING id INTO admin_id;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(admin_id,yr.start_date,'Test') RETURNING id INTO emp;
 INSERT INTO role_appointments(staff_id,employment_id,role,start_date,source) VALUES(admin_id,emp,'ADMIN',yr.start_date,'Test');
 SELECT * INTO h FROM role_appointments WHERE staff_id=head;
 BEGIN PERFORM change_appointment(admin_id,actor,'HOD',dep,today(),NULL,'Conflicting authority','test'); RAISE EXCEPTION 'Overlapping HoD permitted'; EXCEPTION WHEN exclusion_violation THEN NULL; END;
 BEGIN PERFORM change_appointment(admin_id,admin_id,'PRINCIPAL',NULL,today(),NULL,'Self grant','test'); RAISE EXCEPTION 'Self grant permitted'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 -- The expiration boundary restores the incumbent, regardless of a stale browser session.
 INSERT INTO authority_delegations(appointment_id,staff_id,start_date,end_date,actions,reason) VALUES(h.id,actor,today()-1,today(),ARRAY['APPLICATION'],'Expired boundary');
 IF EXISTS(SELECT FROM reviewer(actor,dep,ARRAY['HOD']::role_code[],'APPLICATION')) OR NOT EXISTS(SELECT FROM reviewer(head,dep,ARRAY['HOD']::role_code[],'APPLICATION')) THEN RAISE EXCEPTION 'Expired delegate kept authority';END IF;
 SELECT * INTO delegation FROM make_delegation(admin_id,h.id,actor,today(),today()+2,ARRAY['APPLICATION'],'Authorized leave','test');
 IF EXISTS(SELECT FROM reviewer(actor,dep,ARRAY['DRC_HEAD']::role_code[],'APPLICATION')) OR NOT EXISTS(SELECT FROM reviewer(actor,dep,ARRAY['HOD']::role_code[],'APPLICATION')) OR EXISTS(SELECT FROM reviewer(actor,dep,ARRAY['HOD']::role_code[],'QUOTA')) THEN RAISE EXCEPTION 'Delegate scope conflict'; END IF;
 SELECT * INTO app FROM nptel_applications WHERE staff_id=actor;
 BEGIN PERFORM decide_application(actor,app.id,app.version,'APPROVE','Own application','test'); RAISE EXCEPTION 'Delegate self approval'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 UPDATE authority_delegations SET revoked_at=now() WHERE id=delegation.id;
 IF EXISTS(SELECT FROM reviewer(actor,dep,ARRAY['HOD']::role_code[],'APPLICATION')) THEN RAISE EXCEPTION 'Revoked delegation retained'; END IF;
 -- An Admin office by itself cannot finalize or substitute for a missing HoD.
 BEGIN PERFORM decide_application(admin_id,app.id,app.version,'APPROVE','No academic office','test');RAISE EXCEPTION 'Administrative escalation';EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 INSERT INTO role_appointments(staff_id,employment_id,role,start_date,source) SELECT head,id,'ADMIN',today(),'Combined office boundary' FROM employment_periods WHERE staff_id=head;
 SELECT * INTO app FROM decide_application(head,app.id,app.version,'APPROVE','Direct application','test');
 IF NOT EXISTS(SELECT FROM audit_events WHERE resource_id=app.id AND event='APPROVE' AND actor_id=head AND actor_role='HOD') THEN RAISE EXCEPTION 'Combined office approval lost historical academic role';END IF;
 INSERT INTO extension_requests(application_id,previous_date,requested_date,reason) VALUES(app.id,today()-1,today()+1,'Pending provider delay at cutoff');
 UPDATE completion_deadlines SET effective_date=today()-1 WHERE application_id=app.id;
 BEGIN PERFORM decide_extension(head,(SELECT id FROM extension_requests WHERE application_id=app.id AND status='PENDING'),1,true,today()+1,'Late decision','late');RAISE EXCEPTION 'Late approval extended deadline';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 BEGIN PERFORM request_extension(actor,app.id,1,today()+2,'Late','test'); RAISE EXCEPTION 'Late extension permitted'; EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL; END;
 PERFORM reconcile_due_work(); PERFORM reconcile_due_work();
 IF NOT EXISTS(SELECT FROM extension_requests WHERE application_id=app.id AND status='EXPIRED_UNDECIDED') OR NOT EXISTS(SELECT FROM completion_deadlines WHERE application_id=app.id AND effective_date=today()-1) THEN RAISE EXCEPTION 'Expired pending extension changed the deadline';END IF;
 IF (SELECT state FROM quota_reservations WHERE application_id=app.id)<>'CONSUMED' THEN RAISE EXCEPTION 'Expired seat lost'; END IF;
 IF (SELECT count(*) FROM notifications WHERE staff_id=actor AND event_key LIKE '%:expired:%')<>1 THEN RAISE EXCEPTION 'Expiry notification duplication'; END IF;
 INSERT INTO departments(code,name) VALUES('NEXT','Destination') RETURNING id INTO destination;
 SELECT quota_id INTO q FROM quota_reservations WHERE application_id=app.id;
 UPDATE nptel_applications SET responsible_department_id=destination WHERE id=app.id;
 IF NOT EXISTS(SELECT FROM transfer_snapshots WHERE application_id=app.id AND department_id=dep) OR (SELECT quota_id FROM quota_reservations WHERE application_id=app.id)<>q THEN RAISE EXCEPTION 'Transfer changed origin seat or lost history'; END IF;
 SELECT * INTO c FROM certificate_submissions LIMIT 1;
 SELECT id INTO m FROM subject_obligations WHERE staff_id=faculty;
 SELECT id INTO old_emp FROM current_employment WHERE staff_id=faculty;
 SELECT start_date INTO d FROM subject_obligations WHERE id=m;
 BEGIN
  INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
  SELECT faculty,old_emp,dep,subject_id,yr.id,today(),'Entered twice' FROM subject_obligations WHERE id=m;
  RAISE EXCEPTION USING ERRCODE='XX000',MESSAGE='Duplicate teaching accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'This teaching assignment is already recorded%' THEN RAISE; END IF; END;
 UPDATE teaching_assignments SET end_date=today()-1 WHERE staff_id=faculty;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
 SELECT faculty,old_emp,dep,subject_id,yr.id,today(),'Repeated teaching' FROM subject_obligations WHERE id=m;
 PERFORM reconcile_obligations();
 IF (SELECT start_date FROM subject_obligations WHERE id=m)<>d THEN RAISE EXCEPTION 'Teaching reset clock'; END IF;
 SELECT id INTO emp FROM employment_periods WHERE staff_id=actor;
 PERFORM separate_staff(admin_id,actor,today(),1,'Permanent separation','test');
 IF EXISTS(SELECT FROM current_authority WHERE staff_id=actor) OR EXISTS(SELECT FROM current_employment WHERE staff_id=actor) THEN RAISE EXCEPTION 'Separated access retained'; END IF;
 IF NOT EXISTS(SELECT FROM separation_cases WHERE application_id=app.id AND status='PENDING') OR (SELECT state FROM quota_reservations WHERE application_id=app.id)='RELEASED' THEN RAISE EXCEPTION 'Unknown chronology must stay counted'; END IF;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(actor,today()+1,'Rejoin') RETURNING id INTO extra;
 IF extra=emp OR (SELECT count(*) FROM employment_periods WHERE staff_id=actor)<>2 THEN RAISE EXCEPTION 'Rejoin overwrote episode'; END IF;
END $transitions$;
