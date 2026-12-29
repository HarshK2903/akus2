-- Continue from the single winner of the isolated last-seat contention.
DO $$
DECLARE authority role_code; person uuid; emp uuid; a nptel_applications;
BEGIN
 SELECT * INTO STRICT a FROM nptel_applications WHERE status='PENDING_DRC_REVIEW';
 PERFORM reconcile_obligations();
 FOREACH authority IN ARRAY ARRAY['DRC_HEAD','HOD']::role_code[] LOOP
  INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES(authority::text,'Reviewer '||authority,lower(authority::text)||'@cmrit.ac.in','Test') RETURNING id INTO person;
  INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,today(),'Isolated contention test') RETURNING id INTO emp;
  INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,emp,a.responsible_department_id,today(),'Test');
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(person,emp,authority,a.responsible_department_id,today(),'Test');
 END LOOP;
END $$;
