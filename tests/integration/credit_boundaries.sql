-- Create only the small set of records needed to test distinct course credit and timing.
DO $credits$
DECLARE
 dep uuid; ay uuid; other_year uuid; staff uuid; hod uuid; emp uuid; hd_emp uuid; subject uuid; course uuid; offering uuid;
 a nptel_applications; c certificate_submissions; file_id uuid; sub_ob uuid; first_map uuid; first_cert uuid; yr date;
 checks jsonb:='{"authenticity":true,"name":true,"course":true,"score":true,"classification":true,"timeliness":true,"scoreSharing":"ISSUE"}';
 duration int; sequence int:=0; expected int; cert_score numeric; map_set jsonb; changed certificate_subject_mappings; second_ob uuid;
BEGIN
 yr:=make_date(extract(year FROM today())::int-CASE WHEN extract(month FROM today())<7 THEN 1 ELSE 0 END,7,1);
 INSERT INTO departments(code,name) VALUES('BOUND','Boundary fixture') RETURNING id INTO dep;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(yr,1,'ACTIVE') RETURNING id INTO ay;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES((yr-interval '1 year')::date,1,'ENDED') RETURNING id INTO other_year;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('B','Faculty','b@cmrit.ac.in','Faculty') RETURNING id INTO staff;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('BH','HoD','bh@cmrit.ac.in','HoD') RETURNING id INTO hod;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(staff,yr-400,'Test') RETURNING id INTO emp;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(hod,yr,'Test') RETURNING id INTO hd_emp;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(staff,emp,dep,yr-400,'Test'),(hod,hd_emp,dep,yr,'Test');
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(staff,emp,'FACULTY',dep,yr-400,'Test'),(hod,hd_emp,'HOD',dep,yr,'Test');
 FOR sequence IN 1..2 LOOP
   INSERT INTO canonical_subjects(code,name) VALUES('SUB'||sequence,'Boundary subject '||sequence) RETURNING id INTO subject;
   INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source) VALUES(staff,emp,dep,subject,ay,yr,'Test');
 END LOOP;
 PERFORM reconcile_obligations();
 SELECT id INTO sub_ob FROM subject_obligations ORDER BY id LIMIT 1;
 SELECT id INTO second_ob FROM subject_obligations WHERE id<>sub_ob;
 sequence:=0;
 FOREACH duration IN ARRAY ARRAY[8,8,4,4,12] LOOP
  sequence:=sequence+1;cert_score:=CASE WHEN sequence=3 THEN 74.99 ELSE 75 END;
  INSERT INTO canonical_courses(normalized_title,title) VALUES('fixture '||sequence,'Fixture '||sequence) RETURNING id INTO course;
  INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) VALUES(course,'TEST','b'||sequence,'https://example.invalid',duration,true) RETURNING id INTO offering;
  INSERT INTO course_metadata_versions VALUES(offering,1,'test',jsonb_build_object('durationWeeks',duration),now());
  INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores,status,metadata_version)
  VALUES(staff,emp,offering,course,dep,dep,ay,'Test',true,'APPROVED',1) RETURNING * INTO a;
  INSERT INTO completion_deadlines VALUES(a.id,today()-1,today()-1,1);
  INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status,uploaded_at) VALUES(staff,gen_random_uuid(),'test.pdf',12,repeat(sequence::text,64),'CLEAN',now()-interval '1 day') RETURNING id INTO file_id;
  INSERT INTO certificate_submissions(application_id,submitted_at) VALUES(a.id,now()-interval '1 day') RETURNING * INTO c;
  INSERT INTO certificate_versions VALUES(c.id,1,file_id,'https://example.invalid/'||sequence,'Faculty','Fixture '||sequence,cert_score,'ELITE_SILVER',today()-2,today()-1,'Isolated fixture',staff,now()-interval '1 day');
  IF sequence=3 THEN
   BEGIN PERFORM decide_certificate(hod,c.id,1,true,checks,jsonb_build_array(jsonb_build_object('obligation_id',sub_ob,'reason','Test')),'Test','test'); RAISE EXCEPTION '74.99 counted as Silver'; EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL; END;
  END IF;
  map_set:=CASE WHEN sequence=1 THEN jsonb_build_array(jsonb_build_object('obligation_id',sub_ob,'reason','Reviewed relevance'),jsonb_build_object('obligation_id',second_ob,'reason','Also relevant')) ELSE '[]'::jsonb END;
  SELECT * INTO c FROM decide_certificate(hod,c.id,1,true,checks,map_set,'Reviewed after timely upload','test');
  IF sequence=1 THEN first_cert:=c.id;
   IF (SELECT count(*) FROM subject_progress WHERE satisfied)<>2 THEN RAISE EXCEPTION 'Many-to-many relevance failed'; END IF;
   SELECT * INTO changed FROM amend_mapping(hod,c.id,sub_ob,false,'Incorrect mapping',c.version,'test');
   IF (SELECT count(*) FROM subject_progress WHERE satisfied)<>1 OR NOT (SELECT satisfied FROM subject_progress WHERE id=second_ob) THEN RAISE EXCEPTION 'Mapping invalidation affected another subject'; END IF;
  END IF;
  expected:=CASE WHEN sequence<3 THEN 0 WHEN sequence=3 THEN 50 ELSE 100 END;
  IF (SELECT percent FROM annual_progress WHERE staff_id=staff AND academic_year_id=ay)<>expected THEN RAISE EXCEPTION 'Annual duration assessment at step %',sequence; END IF;
  BEGIN INSERT INTO annual_compliance_credits SELECT c.id,o.id,course,duration,true FROM annual_obligations o WHERE academic_year_id=other_year AND staff_id=staff; RAISE EXCEPTION 'Double annual credit'; EXCEPTION WHEN unique_violation THEN NULL; END;
 END LOOP;
 PERFORM decide_certificate(hod,c.id,c.version,false,'{}','[]','Reversed long course','test');
 IF (SELECT percent FROM annual_progress WHERE academic_year_id=ay)<>100 THEN RAISE EXCEPTION 'Alternative pathway lost'; END IF;
END $credits$;
DO $$
DECLARE admin_id uuid; ep uuid; t teaching_assignments; moved uuid; old_subject uuid; old_obligation uuid; old_deadline date;
BEGIN
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('AC','Admin','corrections@cmrit.ac.in','Admin') RETURNING id INTO admin_id;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(admin_id,today(),'Test') RETURNING id INTO ep;
 INSERT INTO role_appointments(staff_id,employment_id,role,start_date,source) VALUES(admin_id,ep,'ADMIN',today(),'Test');
 SELECT * INTO t FROM teaching_assignments ORDER BY id LIMIT 1;
 old_subject:=t.subject_id;
 SELECT id,deadline INTO STRICT old_obligation,old_deadline FROM subject_obligations WHERE subject_id=old_subject;
 SELECT * INTO t FROM revise_teaching(admin_id,t.id,t.version,'END',NULL,NULL,t.start_date+1,'No longer teaches','end');
 IF NOT EXISTS(SELECT FROM subject_progress WHERE id=old_obligation AND deadline=old_deadline) THEN RAISE EXCEPTION 'Ending allocation erased duty'; END IF;
 INSERT INTO canonical_subjects(code,name) VALUES('COR','Correct official subject') RETURNING id INTO moved;
 SELECT * INTO t FROM revise_teaching(admin_id,t.id,t.version,'CORRECT',moved,t.start_date,t.end_date,'Authoritative subject correction','correct');
 IF EXISTS(SELECT FROM subject_progress WHERE id=old_obligation) OR NOT EXISTS(SELECT FROM subject_obligations WHERE id=old_obligation AND NOT applicable) OR NOT EXISTS(SELECT FROM subject_progress WHERE subject_id=moved) THEN RAISE EXCEPTION 'Corrected teaching failed to preserve or reassess both subjects'; END IF;
 PERFORM reconcile_obligations();
 IF EXISTS(SELECT FROM subject_progress WHERE id=old_obligation) THEN RAISE EXCEPTION 'Scheduler revived invalidated duty'; END IF;
END $$;

DO $$
DECLARE c certificate_submissions; v certificate_versions; a nptel_applications; verified_file uuid; other_file uuid; late_file uuid; timely_file uuid; head_id uuid; cutoff date;
BEGIN
 SELECT * INTO STRICT c FROM certificate_submissions ORDER BY submitted_at,id LIMIT 1;
 SELECT * INTO STRICT a FROM nptel_applications WHERE id=c.application_id;
 SELECT * INTO STRICT v FROM certificate_versions WHERE certificate_id=c.id AND version=1;
 SELECT effective_date INTO cutoff FROM completion_deadlines WHERE application_id=a.id;
 SELECT id INTO head_id FROM staff_members WHERE id<>a.staff_id LIMIT 1;
 INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status,uploaded_at)
 VALUES(a.staff_id,gen_random_uuid(),'corrected.pdf',10,repeat('a',64),'CLEAN',(cutoff::timestamp AT TIME ZONE 'Asia/Kolkata')) RETURNING id INTO timely_file;
 INSERT INTO certificate_correction_files(certificate_id,file_id,actor_id,reason,received_at)
 VALUES(c.id,timely_file,head_id,'Timely correction document',(cutoff::timestamp AT TIME ZONE 'Asia/Kolkata'));
 INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES(a.staff_id,gen_random_uuid(),'late.pdf',10,repeat('b',64),'CLEAN') RETURNING id INTO late_file;
 INSERT INTO certificate_correction_files(certificate_id,file_id,actor_id,reason) VALUES(c.id,late_file,head_id,'Isolated late record');
 INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status,uploaded_at)
 VALUES(head_id,gen_random_uuid(),'other.pdf',10,repeat('c',64),'CLEAN',(cutoff::timestamp AT TIME ZONE 'Asia/Kolkata')) RETURNING id INTO other_file;
 IF EXISTS(SELECT FROM timely_certificate_files WHERE certificate_id=c.id AND file_id IN (other_file,late_file)) THEN RAISE EXCEPTION 'Wrong owner or late evidence exposed'; END IF;
 BEGIN INSERT INTO certificate_versions SELECT c.id,2,late_file,v.verification_url,v.holder,v.title,v.score,v.classification,v.actual_exam,v.issued_on,'Late replacement',head_id,now();
  RAISE EXCEPTION 'Late correction accepted'; EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL; END;
 BEGIN INSERT INTO certificate_versions SELECT c.id,2,other_file,v.verification_url,v.holder,v.title,v.score,v.classification,v.actual_exam,v.issued_on,'Wrong owner',head_id,now();
  RAISE EXCEPTION 'Another applicant file accepted'; EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL; END;
 INSERT INTO certificate_versions SELECT c.id,2,timely_file,v.verification_url,v.holder,v.title,v.score,v.classification,v.actual_exam,v.issued_on,'Timely replacement reviewed later',head_id,now();
 IF (SELECT count(DISTINCT file_id) FROM certificate_versions WHERE certificate_id=c.id)<>2 THEN RAISE EXCEPTION 'Original evidence overwritten'; END IF;
END $$;
