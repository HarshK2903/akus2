DO $$
DECLARE d1 uuid; d2 uuid; person uuid; ep uuid; ay uuid; y date; version_one timestamptz; before_count int; subject uuid; later_year uuid;
BEGIN
 -- Use a historical year so the fixture is independent of the day the suite runs.
 y:=make_date(extract(year from today())::int-3,7,1);
 INSERT INTO departments(code,name) VALUES('FROM','Origin') RETURNING id INTO d1;
 INSERT INTO departments(code,name) VALUES('TO','Destination') RETURNING id INTO d2;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(y,2,'ENDED') RETURNING id INTO ay;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('MET','Test faculty','met@cmrit.ac.in','Faculty') RETURNING id INTO person;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,y,'Test') RETURNING id INTO ep;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,ep,d1,y,'Test');
 INSERT INTO role_appointments(staff_id,employment_id,department_id,role,start_date,end_date,source) VALUES(person,ep,d1,'FACULTY',y,y+10,'Test');
 INSERT INTO canonical_subjects(code,name) VALUES('MET','Historical subject') RETURNING id INTO subject;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source) VALUES(person,ep,d1,subject,ay,y,'Test');
 PERFORM reconcile_obligations();
 SET CONSTRAINTS record_committed_report IMMEDIATE;
 SELECT captured_at INTO STRICT version_one FROM report_snapshots WHERE department_id=d1 AND academic_year_id=ay AND metrics->>'annual_required'='1';
 SET CONSTRAINTS record_committed_report DEFERRED;
 UPDATE department_assignments SET end_date=y+10 WHERE staff_id=person;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,end_date,source) VALUES(person,ep,d2,y+10,y+20,'Test transfer');
 UPDATE employment_periods SET separation_date=y+20 WHERE id=ep;
 SET CONSTRAINTS record_committed_report IMMEDIATE;
 IF (SELECT annual_required FROM departmental_metrics WHERE department_id=d1 AND academic_year_id=ay)<>0 OR
    (SELECT annual_required FROM departmental_metrics WHERE department_id=d2 AND academic_year_id=ay)<>1 THEN RAISE EXCEPTION 'Separated employee missing or duplicated in annual denominator'; END IF;
 IF (SELECT metrics->>'annual_required' FROM report_snapshots WHERE department_id=d1 AND academic_year_id=ay AND captured_at<=version_one ORDER BY captured_at DESC LIMIT 1)<>'1' THEN RAISE EXCEPTION 'Historical report overwritten'; END IF;
 IF EXISTS(SELECT FROM reporting_annual_obligations WHERE academic_year_id=ay AND department_id=d1)
 OR EXISTS(SELECT FROM reporting_subject_obligations WHERE academic_year_id=ay AND department_id=d1)
 OR (SELECT count(*) FROM reporting_annual_obligations WHERE academic_year_id=ay AND department_id=d2 AND staff_id=person)<>1
 OR (SELECT count(*) FROM reporting_subject_obligations WHERE academic_year_id=ay AND department_id=d2 AND subject_id=subject)<>1
 OR (SELECT subject_required FROM departmental_metrics WHERE department_id=d2 AND academic_year_id=ay)<>1
 THEN RAISE EXCEPTION 'Historical drilldown and department totals disagree after transfer and separation'; END IF;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES((y+interval '1 year')::date,2,'ENDED') RETURNING id INTO later_year;
 IF EXISTS(SELECT FROM reporting_subject_obligations WHERE academic_year_id=later_year AND staff_id=person) THEN RAISE EXCEPTION 'Ended employment appeared in later reporting year'; END IF;
 SELECT count(*) INTO before_count FROM report_snapshots;PERFORM capture_report_changes();
 IF (SELECT count(*) FROM report_snapshots)<>before_count THEN RAISE EXCEPTION 'Snapshot duplication'; END IF;
 BEGIN UPDATE report_snapshots SET metrics='{}';RAISE EXCEPTION 'Editable historical metrics'; EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
