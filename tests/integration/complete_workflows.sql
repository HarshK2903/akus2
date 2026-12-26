-- Rules added by migration 030.
DO $test$
DECLARE yr date; ay uuid; dep uuid; course uuid; offering uuid; policy uuid; person uuid; emp uuid; st jsonb:='{}'; code text; app nptel_applications;
 outcomes text[]; before_count int;
BEGIN
 yr:=make_date(extract(year FROM today()-interval '6 months')::int,7,1);
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(yr,2,'ACTIVE') ON CONFLICT(start_date) DO UPDATE SET status='ACTIVE' RETURNING id INTO ay;
 INSERT INTO departments(code,name) VALUES('CWF','Complete workflow department') RETURNING id INTO dep;
 FOREACH code IN ARRAY ARRAY['ADMIN','HOD','DRC_HEAD','FACULTY'] LOOP
  INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('CWF_'||code,code,'cwf-'||lower(replace(code,'_',''))||'@cmrit.ac.in',code) RETURNING id INTO person;
  INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,yr,'Fixture') RETURNING id INTO emp;
  IF code<>'ADMIN' THEN INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,emp,dep,yr,'Fixture'); END IF;
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(person,emp,code::role_code,CASE WHEN code<>'ADMIN' THEN dep END,yr,'Fixture');
  st:=st||jsonb_build_object(code,person);
 END LOOP;
 -- The end of a DRC Head appointment leaves the person a faculty member.
 IF NOT EXISTS(SELECT FROM current_authority WHERE staff_id=(st->>'DRC_HEAD')::uuid AND role='FACULTY') THEN RAISE EXCEPTION 'DRC Head lost the Faculty role'; END IF;
 IF (SELECT count(*) FROM role_appointments WHERE staff_id=(st->>'FACULTY')::uuid)<>1 THEN RAISE EXCEPTION 'Faculty appointment duplicated'; END IF;
 -- A certificate can only be claimed for a real enrollment, and a declared enrollment cannot be erased before withdrawal.
 INSERT INTO canonical_courses(normalized_title,title) VALUES('cwf course','CWF course') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,start_date,eligible) VALUES(course,'TEST','cwf','https://example.invalid/cwf',12,today()+20,true) RETURNING id INTO offering;
 INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES(offering,1,'Fixture','{"durationWeeks":12}');
 INSERT INTO department_quota_policies(department_id,academic_year_id,seat_limit) VALUES(dep,ay,3) RETURNING id INTO policy;
 PERFORM reconcile_obligations();
 INSERT INTO nptel_applications(staff_id,employment_id,origin_department_id,responsible_department_id,academic_year_id,offering_id,canonical_id,purpose,share_scores)
  VALUES((st->>'FACULTY')::uuid,(SELECT id FROM current_employment WHERE staff_id=(st->>'FACULTY')::uuid),dep,dep,ay,offering,course,'Teaching',true) RETURNING * INTO app;
 SELECT * INTO app FROM submit_application((st->>'FACULTY')::uuid,app.id,app.version,'cwf');
 IF app.status<>'PENDING_DRC_REVIEW' THEN RAISE EXCEPTION 'Expected DRC review, got %',app.status; END IF;
 IF NOT EXISTS(SELECT FROM notifications WHERE staff_id=(st->>'DRC_HEAD')::uuid AND path LIKE '%'||app.id) THEN RAISE EXCEPTION 'Reviewer was not told'; END IF;
 INSERT INTO course_participations(application_id,enrolled_on) VALUES(app.id,today()-1) ON CONFLICT(application_id) DO UPDATE SET enrolled_on=excluded.enrolled_on;
 BEGIN UPDATE course_participations SET enrolled_on=NULL WHERE application_id=app.id; RAISE EXCEPTION USING ERRCODE='XX000',MESSAGE='Declared enrollment erased'; EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL; END;
 UPDATE course_participations SET enrolled_on=today()-2 WHERE application_id=app.id;
 -- A delegated DRC Head cannot decide the same case twice, so the application moves to the HoD.
 INSERT INTO authority_delegations(appointment_id,staff_id,start_date,end_date,actions,reason)
  SELECT id,(st->>'DRC_HEAD')::uuid,today(),today()+2,ARRAY['APPLICATION'],'Leave' FROM role_appointments WHERE staff_id=(st->>'HOD')::uuid AND role='HOD';
 IF NOT drc_unavailable(dep,(st->>'FACULTY')::uuid) THEN RAISE EXCEPTION 'Acting HoD still recommends to themselves'; END IF;
 PERFORM route_unreviewable_applications();
 SELECT * INTO app FROM nptel_applications WHERE id=app.id;
 IF app.status<>'PENDING_HOD_REVIEW' OR NOT EXISTS(SELECT FROM audit_events WHERE resource_id=app.id AND event='ROUTED_TO_HOD') THEN RAISE EXCEPTION 'Routing left no history'; END IF;
 -- A Faculty role recorded by mistake and ended the same day takes its annual obligation with it. Established duties remain.
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('CWF_CLERK','Clerk','cwf-clerk@cmrit.ac.in','Clerk') RETURNING id INTO person;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,today(),'Fixture') RETURNING id INTO emp;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,emp,dep,today(),'Fixture');
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(person,emp,'FACULTY',dep,today(),'Recorded by mistake');
 PERFORM reassess_obligations(person);
 IF NOT EXISTS(SELECT FROM annual_obligations WHERE staff_id=person AND academic_year_id=ay AND applicable) THEN RAISE EXCEPTION 'Obligation missing'; END IF;
 UPDATE role_appointments SET end_date=start_date WHERE staff_id=person;
 PERFORM reassess_obligations(person),reassess_obligations((st->>'FACULTY')::uuid);
 IF EXISTS(SELECT FROM annual_obligations WHERE staff_id=person AND applicable) THEN RAISE EXCEPTION 'Mistaken role kept its obligation'; END IF;
 IF NOT EXISTS(SELECT FROM annual_obligations WHERE staff_id=(st->>'FACULTY')::uuid AND academic_year_id=ay AND applicable) THEN RAISE EXCEPTION 'Established obligation removed'; END IF;
 -- One file, several rows: valid rows are applied and each faulty row keeps its own reason.
 SELECT count(*) INTO before_count FROM departments;
 SELECT array_agg(r.outcome ORDER BY r.row_number) INTO outcomes FROM apply_import_rows((st->>'ADMIN')::uuid,'departments',
  '[{"rowNumber":2,"values":{"code":"CWF2","name":"Second"}},{"rowNumber":3,"values":{"code":"CWF","name":"Complete workflow department"}},{"rowNumber":4,"values":{"code":"CWF3","name":""}}]','cwf') r;
 IF outcomes<>ARRAY['NEW','UNCHANGED','INVALID'] THEN RAISE EXCEPTION 'Import outcomes %',outcomes; END IF;
 IF (SELECT count(*) FROM departments)<>before_count+1 THEN RAISE EXCEPTION 'Faulty row stored'; END IF;
 -- Finished background records are removed; recent and unfinished ones stay.
 INSERT INTO sessions(token_hash,staff_id,csrf,expires_at) VALUES(repeat('a',64),person,'x',now()-interval '31 days'),(repeat('b',64),person,'x',now()+interval '1 hour');
 PERFORM discard_expired_records();
 IF EXISTS(SELECT FROM sessions WHERE token_hash=repeat('a',64)) OR NOT EXISTS(SELECT FROM sessions WHERE token_hash=repeat('b',64)) THEN RAISE EXCEPTION 'Session cleanup'; END IF;
END $test$;
