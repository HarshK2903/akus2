-- Owner decision, 25 December 2026: two calendar years from the first effective assignment,
-- unaffected by reassignment, separate from the annual duty and preserved after separation.
DO $silver$
DECLARE
 dep uuid; staff uuid; head uuid; admin_id uuid; emp uuid; head_emp uuid; admin_emp uuid; started date; leap date; yr date;
 first_year uuid; next_year uuid; this_year uuid; first_subject uuid; second_subject uuid; leap_subject uuid; later uuid;
 t teaching_assignments; o subject_obligations; course uuid; offering uuid; a nptel_applications; c certificate_submissions; pdf uuid;
 checks jsonb:='{"authenticity":true,"name":true,"course":true,"score":true,"classification":true,"timeliness":true,"scoreSharing":"CONFIRMED"}';
BEGIN
 yr:=make_date(extract(year FROM today()-interval '6 months')::int,7,1);
 started:=(yr-interval '1 year')::date+45;
 INSERT INTO departments(code,name) VALUES('SILVER','Silver clock fixture') RETURNING id INTO dep;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES((yr-interval '1 year')::date,12,'ENDED') RETURNING id INTO first_year;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(yr,1,'ACTIVE') RETURNING id INTO this_year;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('SF','Faculty','sf@cmrit.ac.in','Faculty') RETURNING id INTO staff;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('SH','HoD','sh@cmrit.ac.in','HoD') RETURNING id INTO head;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('SA','Admin','sa@cmrit.ac.in','Admin') RETURNING id INTO admin_id;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(staff,started-3000,'Test') RETURNING id INTO emp;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(head,yr,'Test') RETURNING id INTO head_emp;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(admin_id,yr,'Test') RETURNING id INTO admin_emp;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(staff,emp,dep,started-3000,'Test'),(head,head_emp,dep,yr,'Test');
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source)
 VALUES(staff,emp,'FACULTY',dep,started-3000,'Test'),(head,head_emp,'HOD',dep,yr,'Test'),(admin_id,admin_emp,'ADMIN',NULL,yr,'Test');
 INSERT INTO canonical_subjects(code,name) VALUES('SC1','First subject') RETURNING id INTO first_subject;
 INSERT INTO canonical_subjects(code,name) VALUES('SC2','Second subject') RETURNING id INTO second_subject;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
 VALUES(staff,emp,dep,first_subject,first_year,started,'First official assignment') RETURNING * INTO t;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
 VALUES(staff,emp,dep,second_subject,this_year,yr,'Another subject');
 PERFORM reconcile_obligations();
 SELECT * INTO STRICT o FROM subject_obligations WHERE staff_id=staff AND subject_id=first_subject;
 IF o.start_date<>started OR o.deadline<>(started+interval '2 years')::date OR to_char(o.deadline,'MM-DD')='06-30'
  THEN RAISE EXCEPTION 'Silver deadline is not two calendar years from the first assignment'; END IF;
 -- Stop teaching the subject, then receive it again a year later.
 PERFORM revise_teaching(admin_id,t.id,t.version,'END',NULL,NULL,started+100,'Subject handed over','silver-end');
 PERFORM reconcile_obligations();
 IF (SELECT deadline FROM subject_progress WHERE id=o.id) IS DISTINCT FROM o.deadline THEN RAISE EXCEPTION 'A break in teaching paused the Silver clock'; END IF;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
 VALUES(staff,emp,dep,first_subject,this_year,yr,'Reassigned later') RETURNING id INTO later;
 PERFORM reconcile_obligations();
 IF (SELECT count(*) FROM subject_obligations WHERE staff_id=staff AND subject_id=first_subject)<>1
  OR NOT EXISTS(SELECT FROM subject_obligations WHERE id=o.id AND start_date=started AND deadline=o.deadline AND first_assignment_id<>later)
  THEN RAISE EXCEPTION 'Reassignment reset the Silver clock'; END IF;
 -- 29 February has no counterpart two years later. PostgreSQL uses the last day of that February.
 leap:=make_date((extract(year FROM today())::int/4-1)*4,2,29);
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(make_date(extract(year FROM leap)::int-1,7,1),0,'ENDED')
 ON CONFLICT(start_date) DO UPDATE SET status=excluded.status RETURNING id INTO next_year;
 INSERT INTO canonical_subjects(code,name) VALUES('SCL','Leap-day subject') RETURNING id INTO leap_subject;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
 VALUES(staff,emp,dep,leap_subject,next_year,leap,'Leap-day assignment');
 PERFORM reconcile_obligations();
 IF (SELECT deadline FROM subject_obligations WHERE staff_id=staff AND subject_id=leap_subject)<>make_date(extract(year FROM leap)::int+2,2,28)
  THEN RAISE EXCEPTION 'Leap-day deadline'; END IF;
 -- Calendar years, not 730 days: this interval contains a 29 February.
 INSERT INTO canonical_subjects(code,name) VALUES('SCJ','Subject across a leap day') RETURNING id INTO leap_subject;
 INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
 VALUES(staff,emp,dep,leap_subject,next_year,leap-45,'Assignment before a leap day');
 PERFORM reconcile_obligations();
 IF (SELECT deadline FROM subject_obligations WHERE staff_id=staff AND subject_id=leap_subject)<>make_date(extract(year FROM leap)::int+2,1,15)
  THEN RAISE EXCEPTION 'Silver deadline is a day count instead of calendar years'; END IF;
 -- An 8-week course carries no annual credit, so one certificate shows both rules acting separately.
 INSERT INTO canonical_courses(normalized_title,title) VALUES('silver clock course','Silver clock course') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) VALUES(course,'TEST','silver-clock','https://example.invalid',8,true) RETURNING id INTO offering;
 INSERT INTO course_metadata_versions VALUES(offering,1,'test','{"durationWeeks":8}',now());
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores,status,metadata_version)
 VALUES(staff,emp,offering,course,dep,dep,this_year,'Test',true,'APPROVED',1) RETURNING * INTO a;
 INSERT INTO completion_deadlines VALUES(a.id,today(),today(),1);
 INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES(staff,gen_random_uuid(),'silver.pdf',12,repeat('d',64),'CLEAN') RETURNING id INTO pdf;
 INSERT INTO certificate_submissions(application_id) VALUES(a.id) RETURNING * INTO c;
 INSERT INTO certificate_versions VALUES(c.id,1,pdf,'https://example.invalid/silver','Faculty','Silver clock course',75,'ELITE_SILVER',today()-1,today()-1,'Test',staff,now());
 PERFORM decide_certificate(head,c.id,1,true,checks,(SELECT jsonb_agg(jsonb_build_object('obligation_id',id,'reason','Relevant to both')) FROM subject_obligations WHERE staff_id=staff AND subject_id IN (first_subject,second_subject)),'Verified','silver');
 IF (SELECT count(*) FROM subject_progress WHERE staff_id=staff AND satisfied)<>2 THEN RAISE EXCEPTION 'One certificate did not satisfy both relevant subjects'; END IF;
 IF (SELECT percent FROM annual_progress WHERE staff_id=staff AND academic_year_id=this_year)<>0 THEN RAISE EXCEPTION 'Subject Silver changed the annual obligation'; END IF;
 PERFORM separate_staff(admin_id,staff,today(),(SELECT version FROM staff_members WHERE id=staff),'Official separation','silver-separation');
 PERFORM reconcile_obligations();
 IF (SELECT count(*) FROM subject_progress WHERE staff_id=staff AND satisfied)<>2
  OR NOT EXISTS(SELECT FROM certificate_versions v JOIN evidence_files f ON f.id=v.file_id WHERE v.certificate_id=c.id AND f.id=pdf)
  OR (SELECT status FROM certificate_submissions WHERE id=c.id)<>'VERIFIED' THEN RAISE EXCEPTION 'Separation lost Silver compliance or its evidence'; END IF;
END $silver$;
