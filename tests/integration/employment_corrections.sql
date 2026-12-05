DO $test$
DECLARE admin_id uuid; admin_emp uuid; owner_id uuid; e employment_periods; dep uuid; subject uuid; teach uuid;
 old academic_years; new_year academic_years; boundary date; original_id uuid; sub_id uuid; v integer;
BEGIN
 boundary:=make_date(extract(year FROM today()-interval '6 months')::int,7,1);
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(boundary,2,'ACTIVE') RETURNING * INTO new_year;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES((boundary-interval '1 year')::date,2,'ENDED') RETURNING * INTO old;
 INSERT INTO departments(code,name) VALUES('HIST','Employment boundary') RETURNING id INTO dep;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('EA','Correction admin','ea@cmrit.ac.in','Admin') RETURNING id INTO admin_id;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(admin_id,boundary,'Test') RETURNING id INTO admin_emp;
 INSERT INTO role_appointments(staff_id,employment_id,role,start_date,source) VALUES(admin_id,admin_emp,'ADMIN',boundary,'Test');
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('EF','Faculty','ef@cmrit.ac.in','Faculty') RETURNING id INTO owner_id;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(owner_id,boundary-1,'Initial dates') RETURNING * INTO e;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(owner_id,e.id,dep,boundary-1,'Test');
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(owner_id,e.id,'FACULTY',dep,boundary-1,'Test');
 INSERT INTO canonical_subjects(code,name) VALUES('EC','Boundary subject') RETURNING id INTO subject;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source) VALUES(owner_id,e.id,dep,subject,old.id,boundary-1,'Old record') RETURNING id INTO teach;
 PERFORM reconcile_obligations();
 SELECT id INTO STRICT original_id FROM annual_progress WHERE staff_id=owner_id AND academic_year_id=old.id;
 SELECT id INTO STRICT sub_id FROM subject_progress WHERE staff_id=owner_id;
 BEGIN PERFORM correct_employment_period(owner_id,e.id,e.version,boundary,NULL,'Unauthorized','test');RAISE EXCEPTION 'Faculty corrected official dates';EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 v:=e.version;
 SELECT * INTO e FROM correct_employment_period(admin_id,e.id,e.version,boundary,NULL,'Roster source correction','test');
 IF EXISTS(SELECT FROM annual_progress WHERE id=original_id) OR EXISTS(SELECT FROM subject_progress WHERE id=sub_id)
  OR EXISTS(SELECT FROM reporting_staff_years WHERE staff_id=owner_id AND academic_year_id=old.id)
  OR NOT EXISTS(SELECT FROM annual_progress WHERE staff_id=owner_id AND academic_year_id=new_year.id AND percent=0)
 THEN RAISE EXCEPTION 'Latest report ignored corrected employment'; END IF;
 IF NOT EXISTS(SELECT FROM annual_obligations WHERE id=original_id AND NOT applicable) OR NOT EXISTS
  (SELECT FROM audit_events WHERE resource_id=e.id AND previous_state->>'joining_date'=(boundary-1)::text AND event='EMPLOYMENT_CORRECTED')
 THEN RAISE EXCEPTION 'Lost historical correction evidence';END IF;
 BEGIN PERFORM correct_employment_period(admin_id,e.id,v,boundary-1,NULL,'Stale','test');RAISE EXCEPTION 'Stale interval accepted';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 PERFORM reconcile_obligations();
 IF EXISTS(SELECT FROM annual_progress WHERE id=original_id) THEN RAISE EXCEPTION 'Scheduler restored ineligible obligation'; END IF;
 SELECT * INTO e FROM correct_employment_period(admin_id,e.id,e.version,boundary-1,NULL,'Restored official starting date','test');
 IF NOT EXISTS(SELECT FROM annual_progress WHERE id=original_id AND eligibility_date=boundary-1) OR NOT EXISTS
  (SELECT FROM subject_progress WHERE id=sub_id AND first_assignment_id=teach) THEN RAISE EXCEPTION 'Lost original obligation identity'; END IF;
END $test$;

-- Simulate an actual inbox write failure during an otherwise valid correction.
DO $delivery$
DECLARE e employment_periods; admin_id uuid; notice uuid;
BEGIN
 SELECT id INTO STRICT admin_id FROM staff_members WHERE employee_id='EA';
 SELECT * INTO STRICT e FROM employment_periods WHERE staff_id=(SELECT id FROM staff_members WHERE employee_id='EF');
 ALTER TABLE notification_deliveries ADD CONSTRAINT fail_new_receipts CHECK(false) NOT VALID;
 SELECT * INTO e FROM correct_employment_period(admin_id,e.id,e.version,e.joining_date+1,NULL,'Delivery failure case','delivery');
 SELECT id INTO STRICT notice FROM notifications WHERE event_key=e.id||':employment:'||e.version AND retry_after>now();
 IF EXISTS(SELECT FROM recipient_notifications WHERE id=notice) OR NOT EXISTS(SELECT FROM audit_events WHERE resource_id=e.id AND request_id='delivery') THEN RAISE EXCEPTION 'Delivery failure lost decision or exposed undelivered message'; END IF;
 ALTER TABLE notification_deliveries DROP CONSTRAINT fail_new_receipts;
 UPDATE notifications SET retry_after=now() WHERE id=notice;
 PERFORM run_reconciliation();
 PERFORM run_reconciliation();
 IF (SELECT count(*) FROM recipient_notifications WHERE id=notice)<>1 OR NOT EXISTS(SELECT FROM notifications WHERE id=notice AND delivery_attempts=2 AND retry_after IS NULL) THEN RAISE EXCEPTION 'Inbox retry failed or duplicated delivery'; END IF;
END $delivery$;

-- A promotion cannot erase an earlier deficiency. A returning HoD becomes eligible
-- on the first Faculty day even when the role transition crosses the annual boundary.
DO $promotion$
DECLARE owner_id uuid; emp uuid; admin_id uuid; dep uuid; old_year academic_years; new_year academic_years;
 old_id uuid; first_day date; ended date; late_subject uuid; course uuid; offering uuid; a uuid; cert uuid;
BEGIN
 SELECT * INTO STRICT new_year FROM academic_years WHERE status='ACTIVE';
 SELECT * INTO STRICT old_year FROM academic_years WHERE status='ENDED';
 SELECT id INTO STRICT admin_id FROM staff_members WHERE employee_id='EA';
 SELECT id INTO STRICT dep FROM departments WHERE code='HIST';
 first_day:=old_year.start_date; ended:=old_year.end_date;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('ROLECHANGE','Role history','rolechange@cmrit.ac.in','Faculty') RETURNING id INTO owner_id;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(owner_id,first_day-800,'Historical appointment') RETURNING id INTO emp;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(owner_id,emp,dep,first_day-800,'Official history');
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,end_date,source) VALUES(owner_id,emp,'FACULTY',dep,first_day-800,ended,'Former appointment');
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES((first_day-interval '2 years')::date,0,'ENDED') RETURNING id INTO late_subject;
 INSERT INTO canonical_subjects(code,name) VALUES('PAST','Prior Silver requirement') RETURNING id INTO course;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
 VALUES(owner_id,emp,dep,course,late_subject,(first_day-interval '2 years')::date,'Prior teaching allocation');
 PERFORM reconcile_obligations();
 SELECT id INTO STRICT old_id FROM annual_progress WHERE staff_id=owner_id AND academic_year_id=old_year.id AND percent=0;
 PERFORM change_appointment(admin_id,owner_id,'HOD',dep,ended,NULL,'Promotion after missed Silver deadline','promotion');
 IF NOT EXISTS(SELECT FROM subject_progress WHERE staff_id=owner_id AND deadline<ended AND NOT satisfied)
 OR NOT EXISTS(SELECT FROM annual_progress WHERE id=old_id AND percent=0)
 OR EXISTS(SELECT FROM annual_progress WHERE staff_id=owner_id AND academic_year_id=new_year.id)
 THEN RAISE EXCEPTION 'Promotion erased a past deficiency or created an exempt-year target'; END IF;
 -- Direct authority over a department does not authorize one's personal evidence.
 INSERT INTO canonical_courses(normalized_title,title) VALUES('former faculty','Former Faculty') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,eligible,weeks) VALUES(course,'TEST','promotion','https://example.invalid',true,12) RETURNING id INTO offering;
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores,status)
 VALUES(owner_id,emp,offering,course,dep,dep,old_year.id,'Prior approved participation',true,'APPROVED') RETURNING id INTO a;
 INSERT INTO certificate_submissions(application_id) VALUES(a) RETURNING id INTO cert;
 BEGIN PERFORM decide_certificate(owner_id,cert,1,true,'{}','[]','Self decision','promotion');RAISE EXCEPTION 'New HoD verified own evidence';EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 UPDATE role_appointments SET end_date=today() WHERE staff_id=owner_id AND role='HOD';
 PERFORM change_appointment(admin_id,owner_id,'FACULTY',dep,today(),NULL,'Return to teaching','return');
 PERFORM reconcile_obligations();
 IF (SELECT count(*) FROM annual_progress WHERE staff_id=owner_id AND academic_year_id=new_year.id AND eligibility_date=today() AND percent=0)<>1
 OR NOT EXISTS(SELECT FROM annual_progress WHERE id=old_id AND percent=0) THEN RAISE EXCEPTION 'Return to Faculty lost or duplicated the annual duty'; END IF;
END $promotion$;
