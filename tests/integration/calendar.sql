DO $boundary$
DECLARE y academic_years; e uuid; s uuid; dep uuid; sub uuid; first_day date; last_day date;
BEGIN
 first_day:=make_date(extract(year from today())::int-4,7,1);
 last_day:=(first_day+interval '1 year - 1 day')::date;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(first_day,3,'ENDED') RETURNING * INTO y;
 IF y.end_date<>last_day OR (y.end_date+interval '3 months')::date<>make_date(extract(year from last_day)::int,9,30) THEN RAISE EXCEPTION 'Calendar buffer failed'; END IF;
 INSERT INTO departments(code,name) VALUES('CAL','Calendar') RETURNING id INTO dep;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('CAL','Calendar fixture','calendar@cmrit.ac.in','Faculty') RETURNING id INTO s;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(s,last_day,'Test date') RETURNING id INTO e;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(s,e,dep,last_day,'Test');
 INSERT INTO role_appointments(staff_id,employment_id,department_id,role,start_date,end_date,source) VALUES(s,e,dep,'FACULTY',last_day,last_day+1,'One day');
 PERFORM reconcile_obligations();
 IF NOT EXISTS(SELECT FROM annual_progress WHERE staff_id=s AND eligibility_date=last_day AND percent=0) THEN RAISE EXCEPTION 'June 30 joiner lost obligation'; END IF;
 IF EXISTS(SELECT FROM current_authority WHERE staff_id=s) THEN RAISE EXCEPTION 'Expired appointment grants authority'; END IF;
 BEGIN INSERT INTO academic_years(start_date,buffer_months) VALUES(last_day,1); RAISE EXCEPTION 'Invalid year start'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(s,last_day,'Bad overlap'); RAISE EXCEPTION 'Employment overlapped'; EXCEPTION WHEN exclusion_violation THEN NULL; END;
 BEGIN DELETE FROM departments WHERE id=dep; RAISE EXCEPTION 'Referenced department deleted'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $boundary$;
