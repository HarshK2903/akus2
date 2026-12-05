-- Continue from the single winner of the isolated last-seat contention.
DO $$
DECLARE authority role_code; person uuid; emp uuid; a nptel_applications; e uuid; h uuid; d uuid; cert uuid;
BEGIN
 SELECT * INTO STRICT a FROM nptel_applications WHERE status='PENDING_DRC_REVIEW';
 PERFORM reconcile_obligations();
 FOREACH authority IN ARRAY ARRAY['DRC_HEAD','HOD']::role_code[] LOOP
  INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES(authority::text,'Reviewer '||authority,lower(authority::text)||'@cmrit.ac.in','Test') RETURNING id INTO person;
  INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,today(),'Isolated contention test') RETURNING id INTO emp;
  INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,emp,a.responsible_department_id,today(),'Test');
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(person,emp,authority,a.responsible_department_id,today(),'Test');
  IF authority='HOD' THEN h:=person; ELSE d:=person; END IF;
 END LOOP;
 SELECT * INTO a FROM decide_application(d,a.id,a.version,'APPROVE','Test recommendation','race');
 SELECT * INTO a FROM decide_application(h,a.id,a.version,'APPROVE','Test final approval','race');
 PERFORM request_extension(a.staff_id,a.id,1,(SELECT effective_date+1 FROM completion_deadlines WHERE application_id=a.id),'Deadline contention','race');
 INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES(a.staff_id,gen_random_uuid(),'isolated.pdf',10,repeat('a',64),'CLEAN') RETURNING id INTO e;
 INSERT INTO certificate_submissions(application_id) VALUES(a.id) RETURNING id INTO cert;
 INSERT INTO certificate_versions VALUES(cert,1,e,'https://example.invalid/fixture','Isolated','Race',75,'ELITE_SILVER',today(),today(),'SQL-only fixture',a.staff_id,now());
END $$;
