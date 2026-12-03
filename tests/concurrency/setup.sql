DO $$
DECLARE dep uuid; yr uuid; course uuid; offering uuid; staff uuid; emp uuid; i integer;
BEGIN
 INSERT INTO departments(code,name) VALUES('RACE','Isolated race') RETURNING id INTO dep;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(make_date(extract(year FROM today())::int - CASE WHEN extract(month FROM today())<7 THEN 1 ELSE 0 END,7,1),0,'ACTIVE') RETURNING id INTO yr;
 INSERT INTO canonical_courses(normalized_title,title) VALUES('race','Race') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) VALUES(course,'TEST','race','https://example.invalid',12,true) RETURNING id INTO offering;
 INSERT INTO course_metadata_versions VALUES(offering,1,'Test','{"durationWeeks":12}',now());
 INSERT INTO department_quota_policies(department_id,academic_year_id,seat_limit) VALUES(dep,yr,1);
 FOR i IN 1..2 LOOP
  INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('RACE'||i,'Test '||i,'race'||i||'@cmrit.ac.in','Test') RETURNING id INTO staff;
  INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(staff,today(),'Test') RETURNING id INTO emp;
  INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(staff,emp,dep,today(),'Test');
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(staff,emp,'FACULTY',dep,today(),'Test');
  INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores) VALUES(staff,emp,offering,course,dep,dep,yr,'Test',true);
 END LOOP;
END $$;
