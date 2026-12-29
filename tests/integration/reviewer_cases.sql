DO $$
DECLARE dep uuid; yr uuid; staff uuid; head uuid; deputy uuid; emp uuid; hd uuid; offer uuid; course uuid;
 app nptel_applications; earlier uuid; case_row integrity_reviews; head_role uuid; delegation uuid;
BEGIN
 INSERT INTO departments(code,name) VALUES('CASE','Case review fixtures') RETURNING id INTO dep;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(make_date(extract(year FROM today())::int-CASE WHEN extract(month FROM today())<7 THEN 1 ELSE 0 END,7,1),1,'ACTIVE') RETURNING id INTO yr;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('A','Applicant','applicant@cmrit.ac.in','Faculty') RETURNING id INTO staff;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('H','Reviewer','reviewer@cmrit.ac.in','HoD') RETURNING id INTO head;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('D','Delegate','delegate@cmrit.ac.in','DRC') RETURNING id INTO deputy;
 INSERT INTO employment_periods(staff_id,joining_date,source) SELECT id,today()-1,'Test' FROM staff_members;
 SELECT id INTO emp FROM employment_periods WHERE staff_id=staff;
 INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) SELECT staff_id,id,dep,today()-1,'Test' FROM employment_periods;
 INSERT INTO role_appointments(staff_id,employment_id,department_id,role,start_date,source)
 SELECT staff_id,id,dep,CASE WHEN staff_id=head THEN 'HOD'::role_code WHEN staff_id=deputy THEN 'DRC_HEAD'::role_code ELSE 'FACULTY'::role_code END,today()-1,'Test' FROM employment_periods;
 SELECT id INTO head_role FROM role_appointments WHERE staff_id=head;
 INSERT INTO authority_delegations(appointment_id,staff_id,start_date,end_date,actions,reason) VALUES(head_role,deputy,today(),today()+1,ARRAY['CERTIFICATE'],'Test limited leave') RETURNING id INTO delegation;
 IF NOT case_access(deputy,staff,dep,'CERTIFICATE') OR case_access(deputy,staff,dep,'APPLICATION') OR case_access(head,staff,dep,'CERTIFICATE') THEN RAISE EXCEPTION 'Scope-specific read failed'; END IF;
 IF (SELECT count(*) FROM review_permissions(deputy,dep))<>1 THEN RAISE EXCEPTION 'UI authority exceeds actual delegation'; END IF;
 UPDATE authority_delegations SET revoked_at=now() WHERE id=delegation;
 INSERT INTO canonical_courses(normalized_title,title) VALUES('fixture','Fixture') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) VALUES(course,'TEST','case','https://example.invalid',12,true) RETURNING id INTO offer;
 INSERT INTO course_metadata_versions VALUES(offer,1,'Test','{"durationWeeks":12}',now());
 INSERT INTO department_quota_policies(department_id,academic_year_id,seat_limit) VALUES(dep,yr,1);
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores) VALUES(staff,emp,offer,course,dep,dep,yr,'Test',true) RETURNING * INTO app;
 SELECT * INTO app FROM submit_application(staff,app.id,1,'case-submit');
 INSERT INTO prior_course_outcome_reviews(staff_id,canonical_id,department_id,claim,source,status) VALUES(staff,course,dep,'Historical certificate','Test','VERIFIED_CERTIFICATE') RETURNING id INTO earlier;
 SELECT * INTO case_row FROM suspend_repeat_recognition(app.id,earlier,head,'Reconciled earlier outcome','suspend');
 IF (SELECT state FROM quota_reservations WHERE application_id=app.id)<>'HELD' THEN RAISE EXCEPTION 'Suspension released seat'; END IF;
 BEGIN PERFORM resolve_integrity(head,case_row.id,1,true,'Uncorrected identity','resume');RAISE EXCEPTION 'Unresolved repeated course recognized'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 BEGIN PERFORM resolve_integrity(staff,case_row.id,1,false,'Self decision','self');RAISE EXCEPTION 'Self resolution'; EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL; END;
 SELECT * INTO case_row FROM resolve_integrity(head,case_row.id,1,false,'Prior certification confirmed','resolve');
 IF case_row.status<>'INVALIDATED' OR (SELECT state FROM quota_reservations WHERE application_id=app.id)<>'RELEASED' OR EXISTS(SELECT FROM application_review_tasks WHERE application_id=app.id AND closed_at IS NULL) THEN RAISE EXCEPTION 'Final invalidation did not close dependent records'; END IF;
 BEGIN PERFORM resolve_integrity(head,case_row.id,1,false,'Stale decision','retry'); RAISE EXCEPTION 'Repeated resolution'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
END $$;
DO $$
DECLARE app nptel_applications; who uuid; source_file uuid; entry participation_evidence; h uuid; drc uuid; course uuid; offer uuid;
BEGIN
 SELECT id INTO who FROM staff_members WHERE employee_id='A';
 SELECT id INTO h FROM staff_members WHERE employee_id='H';
 SELECT id INTO drc FROM staff_members WHERE employee_id='D';
 INSERT INTO canonical_courses(normalized_title,title) VALUES('preenrolled','Preenrolled') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible,start_date) VALUES(course,'TEST','pre','https://example.invalid',12,true,today()+4) RETURNING id INTO offer;
 INSERT INTO course_metadata_versions VALUES(offer,1,'Test','{"durationWeeks":12}',now());
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores)
 SELECT staff_id,employment_id,offer,course,origin_department_id,responsible_department_id,academic_year_id,'Pre-enrolled',true FROM nptel_applications WHERE staff_id=who LIMIT 1 RETURNING * INTO app;
 INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES(who,gen_random_uuid(),'fixture.pdf',17,repeat('a',64),'CLEAN') RETURNING id INTO source_file;
 SELECT * INTO entry FROM record_participation_document(who,app.id,1,source_file,'ENROLLMENT',today(),'Isolated enrollment evidence','test');
 IF (SELECT count(*) FROM quota_reservations WHERE application_id=app.id)<>0 THEN RAISE EXCEPTION 'External enrollment reserved a seat'; END IF;
 BEGIN PERFORM record_participation_document(who,app.id,2,source_file,'ACTUAL_EXAM',today(),'Early exam','test'); RAISE EXCEPTION 'Exam recorded before approval'; EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL; END;
 SELECT * INTO app FROM submit_application(who,app.id,2,'submit');
 SELECT * INTO app FROM decide_application(h,app.id,app.version,'APPROVE','Approve','test');
 IF NOT EXISTS(SELECT FROM course_participations WHERE application_id=app.id AND enrolled_on=today() AND NOT enrollment_verified) THEN RAISE EXCEPTION 'Approval lost pre-existing enrollment or falsely verified it'; END IF;
 BEGIN PERFORM withdraw_application(who,app.id,app.version,'Pre-start enrolled','test');RAISE EXCEPTION 'Faculty released already enrolled seat'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
END $$;
DO $$
DECLARE a nptel_applications; h uuid; w withdrawal_reviews;
BEGIN
 SELECT * INTO STRICT a FROM nptel_applications WHERE status='APPROVED';
 SELECT id INTO h FROM staff_members WHERE employee_id='H';
 SELECT * INTO a FROM request_withdrawal(a.staff_id,a.id,a.version,'Withdraw before start','test');
 SELECT * INTO STRICT w FROM withdrawal_reviews WHERE application_id=a.id;
 IF a.status<>'WITHDRAWN' OR (SELECT state FROM quota_reservations WHERE application_id=a.id)<>'CONFIRMED' THEN RAISE EXCEPTION 'Ambiguous withdrawal discarded the originating seat'; END IF;
 BEGIN PERFORM resolve_withdrawal(a.staff_id,w.id,1,true,w.commencement_at_request,'Own case','test');RAISE EXCEPTION 'Self withdrawal review';EXCEPTION WHEN SQLSTATE 'P0403' THEN NULL;END;
 SELECT * INTO w FROM resolve_withdrawal(h,w.id,1,true,w.commencement_at_request,'Verified pre-start evidence','test');
 IF w.status<>'RELEASED' OR (SELECT state FROM quota_reservations WHERE application_id=a.id)<>'RELEASED' THEN RAISE EXCEPTION 'Withdrawal resolution did not release originating seat'; END IF;
END $$;
DO $$
DECLARE a nptel_applications; dep uuid; staff uuid; h uuid; drc uuid; admin_id uuid; emp uuid; duty role_appointments; dq uuid; saved text;
BEGIN
 SELECT id INTO h FROM staff_members WHERE employee_id='H';
 SELECT id INTO drc FROM staff_members WHERE employee_id='D';
 SELECT id INTO staff FROM staff_members WHERE employee_id='A';
 SELECT department_id INTO dep FROM current_authority WHERE staff_id=h;
 INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('OPS','Ops','ops@cmrit.ac.in','Admin') RETURNING id INTO admin_id;
 INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(admin_id,today(),'Test') RETURNING id INTO emp;
 INSERT INTO role_appointments(staff_id,employment_id,role,start_date,source) VALUES(admin_id,emp,'ADMIN',today(),'Test');
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores)
 SELECT staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,'Late review exercise',true FROM nptel_applications WHERE status='WITHDRAWN' AND staff_id=staff LIMIT 1 RETURNING * INTO a;
 SELECT * INTO a FROM submit_application(staff,a.id,a.version,'exercise');
 IF NOT EXISTS(SELECT FROM notifications WHERE staff_id=drc AND path='/drc/applications/'||a.id) THEN RAISE EXCEPTION 'Current DRC was not notified'; END IF;
 -- Test a temporary appointment change on this genuinely pending submission.
 BEGIN
  -- The other reviewer can always decide, so Admin hears about a gap only when nobody is left.
  UPDATE role_appointments SET end_date=today() WHERE staff_id=drc AND role='DRC_HEAD';
  PERFORM reconcile_review_notices();
  IF EXISTS(SELECT FROM recipient_notifications WHERE staff_id=admin_id AND event_key='authority-gap:'||a.id||':submitted') THEN RAISE EXCEPTION 'Admin was told of a gap while the HoD could decide'; END IF;
  UPDATE role_appointments SET end_date=today() WHERE staff_id=h AND role='HOD';
  PERFORM reconcile_review_notices();PERFORM reconcile_review_notices();
  IF (SELECT count(*) FROM recipient_notifications WHERE staff_id=admin_id AND event_key='authority-gap:'||a.id||':submitted')<>1
   OR NOT EXISTS(SELECT FROM quota_reservations WHERE application_id=a.id AND state='HELD')
   OR NOT EXISTS(SELECT FROM application_review_tasks WHERE application_id=a.id AND closed_at IS NULL)
   THEN RAISE EXCEPTION 'Authority gap changed the held case or failed to notify Admin once'; END IF;
  INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(admin_id,emp,dep,today(),'Temporary appointment fixture');
  INSERT INTO role_appointments(staff_id,employment_id,department_id,role,start_date,source) VALUES(admin_id,emp,dep,'DRC_HEAD',today(),'Replacement reviewer');
  PERFORM reconcile_review_notices();
  IF NOT EXISTS(SELECT FROM recipient_notifications WHERE staff_id=admin_id AND event_key=a.id||':submitted' AND path='/drc/applications/'||a.id)
   THEN RAISE EXCEPTION 'Replacement reviewer did not receive pending case'; END IF;
  RAISE SQLSTATE 'T0001' USING MESSAGE='Restore original appointments after gap exercise';
 EXCEPTION WHEN SQLSTATE 'T0001' THEN NULL; END;
 IF NOT EXISTS(SELECT FROM notifications WHERE staff_id=h AND path='/hod/applications/'||a.id) THEN RAISE EXCEPTION 'HoD was not told about the application'; END IF;
 SELECT * INTO duty FROM current_authority WHERE staff_id=h AND role='HOD';
 SELECT id INTO dq FROM make_delegation(admin_id,duty.id,drc,today(),today()+1,ARRAY['APPLICATION'],'Temporary HoD','delegation');
 UPDATE completion_deadlines SET effective_date=today()-1 WHERE application_id=a.id;
 BEGIN PERFORM decide_application(drc,a.id,a.version,'APPROVE','Expired','exercise');RAISE EXCEPTION 'Expired participation approved'; EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL; END;
 UPDATE completion_deadlines SET effective_date=today() WHERE application_id=a.id;
 SELECT * INTO a FROM decide_application(drc,a.id,a.version,'APPROVE','Reviewed as acting HoD','exercise');
 IF a.status<>'APPROVED' OR (SELECT array_agg(actor_role::text) FROM audit_events WHERE resource_id=a.id AND actor_id=drc AND event='APPROVE')<>ARRAY['HOD'] THEN RAISE EXCEPTION 'Acting HoD could not approve or the acting office was lost'; END IF;
END $$;
DO $$
DECLARE a nptel_applications;
BEGIN
 SELECT * INTO STRICT a FROM nptel_applications WHERE purpose='Late review exercise';
 UPDATE course_offerings SET scheduled_exam=today()+1 WHERE id=a.offering_id;
 IF run_reconciliation()<>'COMPLETED' THEN RAISE EXCEPTION 'Exam reminder job failed'; END IF;
 IF NOT EXISTS(SELECT FROM notifications WHERE staff_id=a.staff_id AND event_key LIKE a.id||':exam:%' AND path='/app/nptel/active-courses/'||a.id||'/exam') THEN RAISE EXCEPTION 'Upcoming exam reminder missing'; END IF;
END $$;

-- Historical first submission may be made within the deadline on behalf of a separated applicant.
DO $$
DECLARE a nptel_applications; head_id uuid; admin_id uuid; e employment_periods; eligibility boolean;
BEGIN
 SELECT * INTO STRICT a FROM nptel_applications WHERE purpose='Late review exercise';
 SELECT id INTO admin_id FROM staff_members WHERE employee_id='OPS';
 SELECT id INTO head_id FROM staff_members WHERE employee_id='H';
 -- The fixture's applicant joined today. Put a real interval before separation in this isolated scenario.
 SELECT * INTO STRICT e FROM employment_periods WHERE id=a.employment_id;
 UPDATE employment_periods SET joining_date=least(joining_date,today()-10) WHERE id=e.id;
 PERFORM separate_staff(admin_id,a.staff_id,today(),(SELECT version FROM staff_members WHERE id=a.staff_id),'Official effective separation','historical-evidence');
 IF NOT historical_submission_allowed(head_id,a.id,today()-1) THEN RAISE EXCEPTION 'Timely pre-separation examination could not be submitted for review'; END IF;
 IF historical_submission_allowed(a.staff_id,a.id,today()-1) OR historical_submission_allowed(admin_id,a.id,today()-1)
  OR historical_submission_allowed(head_id,a.id,today()) THEN RAISE EXCEPTION 'Historical submission bypassed role, self or chronology'; END IF;
 UPDATE completion_deadlines SET effective_date=today()-1 WHERE application_id=a.id;
 IF historical_submission_allowed(head_id,a.id,today()-2) THEN RAISE EXCEPTION 'New historical upload bypassed expiry'; END IF;
END $$;
