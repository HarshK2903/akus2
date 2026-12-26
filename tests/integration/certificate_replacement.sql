-- Owner decision, 25 December 2026: faculty replace an incorrect certificate until the deadline, then only DRC or HoD.
DO $replace$
DECLARE
 dep uuid; ay uuid; yr date; staff uuid; drc uuid; head uuid; person uuid; emp uuid; who text; course uuid; offering uuid;
 a nptel_applications; c certificate_submissions; f uuid[]; g uuid; n integer; stale integer; result certificate_submissions;
 checks jsonb:='{"authenticity":true,"name":true,"course":true,"score":true,"classification":true,"timeliness":true,"scoreSharing":"CONFIRMED"}';
BEGIN
 yr:=make_date(extract(year FROM today()-interval '6 months')::int,7,1);
 INSERT INTO departments(code,name) VALUES('REPL','Replacement fixture') RETURNING id INTO dep;
 INSERT INTO academic_years(start_date,buffer_months,status) VALUES(yr,1,'ACTIVE') RETURNING id INTO ay;
 FOREACH who IN ARRAY ARRAY['FACULTY','DRC_HEAD','HOD'] LOOP
  INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('R'||who,who,lower(who)||'.replace@cmrit.ac.in',who) RETURNING id INTO person;
  INSERT INTO employment_periods(staff_id,joining_date,source) VALUES(person,yr,'Test') RETURNING id INTO emp;
  INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES(person,emp,dep,yr,'Test');
  INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES(person,emp,who::role_code,dep,yr,'Test');
  IF who='FACULTY' THEN staff:=person; ELSIF who='DRC_HEAD' THEN drc:=person; ELSE head:=person; END IF;
 END LOOP;
 SELECT id INTO emp FROM employment_periods WHERE staff_id=staff;
 PERFORM reconcile_obligations();
 INSERT INTO canonical_courses(normalized_title,title) VALUES('replacement course','Replacement course') RETURNING id INTO course;
 INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) VALUES(course,'TEST','replacement','https://example.invalid',12,true) RETURNING id INTO offering;
 INSERT INTO course_metadata_versions VALUES(offering,1,'test','{"durationWeeks":12}',now());
 INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores,status,metadata_version)
 VALUES(staff,emp,offering,course,dep,dep,ay,'Test',true,'APPROVED',1) RETURNING * INTO a;
 INSERT INTO completion_deadlines VALUES(a.id,today(),today(),1);
 FOR n IN 1..6 LOOP
  INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES(staff,gen_random_uuid(),'v'||n||'.pdf',12,repeat(n::text,64),'CLEAN') RETURNING id INTO g;
  f[n]:=g;
 END LOOP;
 INSERT INTO certificate_submissions(application_id) VALUES(a.id) RETURNING * INTO c;
 INSERT INTO certificate_versions VALUES(c.id,1,f[1],'https://example.invalid/1','Faculty','Wrong course',60,'PASS',today(),today(),'Initial submission',staff,now());
 -- Replace while the first review is pending, on the final eligible day.
 stale:=c.version;
 SELECT * INTO c FROM replace_certificate(staff,c.id,c.version,f[2],'https://example.invalid/2','Faculty','Replacement course',80,'ELITE_SILVER',today(),today(),'Uploaded another course by mistake','r1');
 IF c.status<>'PENDING_VERIFICATION' OR c.evidence_version<>2 OR c.version<>stale+1 THEN RAISE EXCEPTION 'Pending certificate was not replaced'; END IF;
 IF NOT EXISTS(SELECT FROM certificate_versions WHERE certificate_id=c.id AND version=1 AND file_id=f[1] AND title='Wrong course') THEN RAISE EXCEPTION 'Earlier evidence was lost'; END IF;
 IF (SELECT count(*) FROM notifications WHERE event_key=c.id||':uploaded:2' AND staff_id IN (drc,head))<>2 THEN RAISE EXCEPTION 'Reviewers were not told about the replacement'; END IF;
 IF NOT EXISTS(SELECT FROM audit_events WHERE resource_id=c.id AND event='REPLACED_BY_FACULTY' AND actor_id=staff AND reason='Uploaded another course by mistake') THEN RAISE EXCEPTION 'Replacement was not audited'; END IF;
 BEGIN PERFORM decide_certificate(drc,c.id,stale,true,checks,'[]','Reviewed the earlier PDF','r');RAISE EXCEPTION 'Reviewer approved evidence they had not opened';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL;END;
 BEGIN PERFORM replace_certificate(staff,c.id,stale,f[3],'https://example.invalid/3','Faculty','Stale',80,'ELITE',today(),today(),'Stale page','r');RAISE EXCEPTION 'Stale replacement accepted';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL;END;
 BEGIN PERFORM replace_certificate(drc,c.id,c.version,f[3],'https://example.invalid/3','Faculty','Other person',80,'ELITE',today(),today(),'Not the owner','r');RAISE EXCEPTION 'Another person used the faculty route';EXCEPTION WHEN SQLSTATE 'P0404' THEN NULL;END;
 -- Resubmit after rejection.
 SELECT * INTO c FROM decide_certificate(drc,c.id,c.version,false,'{}','[]','Name does not match','r');
 IF c.status<>'REJECTED' THEN RAISE EXCEPTION 'Rejection fixture failed'; END IF;
 SELECT * INTO c FROM replace_certificate(staff,c.id,c.version,f[3],'https://example.invalid/3','Faculty','Replacement course',80,'ELITE_SILVER',today(),today(),'Corrected name','r2');
 IF c.status<>'PENDING_VERIFICATION' OR c.evidence_version<>3 THEN RAISE EXCEPTION 'Rejected certificate was not resubmitted'; END IF;
 -- A verified certificate carries credit, so only a reviewer may change it.
 SELECT * INTO c FROM decide_certificate(drc,c.id,c.version,true,checks,'[]','Verified','r');
 IF (SELECT percent FROM annual_progress WHERE staff_id=staff)<>100 THEN RAISE EXCEPTION 'Replacement did not earn its annual credit'; END IF;
 BEGIN PERFORM replace_certificate(staff,c.id,c.version,f[4],'https://example.invalid/4','Faculty','After verification',80,'ELITE',today(),today(),'Changed my mind','r');RAISE EXCEPTION 'Faculty withdrew a verified decision';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL;END;
 IF (SELECT percent FROM annual_progress WHERE staff_id=staff)<>100 THEN RAISE EXCEPTION 'Refused replacement changed credit'; END IF;
 -- A reversed verification can also be resubmitted, and is recognized once.
 SELECT * INTO c FROM decide_certificate(head,c.id,c.version,false,'{}','[]','Reversed','r');
 IF c.status<>'VERIFICATION_REVERSED' OR (SELECT percent FROM annual_progress WHERE staff_id=staff)<>0 THEN RAISE EXCEPTION 'Reversal fixture failed'; END IF;
 SELECT * INTO c FROM replace_certificate(staff,c.id,c.version,f[4],'https://example.invalid/4','Faculty','Replacement course',80,'ELITE_SILVER',today(),today(),'Correct document','r3');
 SELECT * INTO c FROM decide_certificate(head,c.id,c.version,true,checks,'[]','Verified again','r');
 IF (SELECT percent FROM annual_progress WHERE staff_id=staff)<>100 OR (SELECT count(*) FROM annual_compliance_credits WHERE certificate_id=c.id)<>1 THEN RAISE EXCEPTION 'Resubmission lost or duplicated credit'; END IF;
 SELECT * INTO c FROM decide_certificate(head,c.id,c.version,false,'{}','[]','Wrong document found later','r');
 -- The day after the deadline. Received evidence keeps its true time, so move every date together.
 UPDATE completion_deadlines SET effective_date=today()-1 WHERE application_id=a.id;
 UPDATE certificate_submissions SET submitted_at=now()-interval '1 day' WHERE id=c.id;
 BEGIN PERFORM replace_certificate(staff,c.id,c.version,f[5],'https://example.invalid/5','Faculty','Late',80,'ELITE_SILVER',today()-1,today()-1,'Too late','r');RAISE EXCEPTION 'Faculty replaced after the deadline';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL;END;
 INSERT INTO certificate_correction_files(certificate_id,file_id,actor_id,reason) VALUES(c.id,f[5],drc,'Faculty supplied the correct PDF');
 IF NOT EXISTS(SELECT FROM certificate_review_files WHERE certificate_id=c.id AND file_id=f[5] AND NOT timely) OR EXISTS(SELECT FROM timely_certificate_files WHERE file_id=f[5]) THEN RAISE EXCEPTION 'Late reviewer file is not marked as late'; END IF;
 BEGIN INSERT INTO certificate_versions VALUES(c.id,5,f[5],'https://example.invalid/5','Faculty','Late',80,'ELITE_SILVER',today()-1,today()-1,'Owner bypass',staff,now());RAISE EXCEPTION 'Owner recorded a late version';EXCEPTION WHEN SQLSTATE 'P0409' THEN NULL;END;
 BEGIN INSERT INTO certificate_versions VALUES(c.id,5,f[6],'https://example.invalid/6','Faculty','Unattached',80,'ELITE_SILVER',today()-1,today()-1,'No provenance',drc,now());RAISE EXCEPTION 'Unattached file accepted';EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL;END;
 -- A reviewer correction cannot turn a late examination or issue date into timely completion.
 BEGIN
  INSERT INTO certificate_versions VALUES(c.id,5,f[5],'https://example.invalid/5','Faculty','Replacement course',80,'ELITE_SILVER',today()-1,today(),'Issued late',drc,now());
  UPDATE certificate_submissions SET evidence_version=5,status='PENDING_VERIFICATION' WHERE id=c.id;
  PERFORM decide_certificate(drc,c.id,c.version,true,checks,'[]','Late issue','r');
  RAISE EXCEPTION 'Late issue date was recognized';
 EXCEPTION WHEN SQLSTATE 'P0422' THEN NULL;END;
 INSERT INTO certificate_versions VALUES(c.id,5,f[5],'https://example.invalid/5','Faculty','Replacement course',80,'ELITE_SILVER',today()-1,today()-1,'Corrected by DRC',drc,now());
 UPDATE certificate_submissions SET evidence_version=5,status='PENDING_VERIFICATION' WHERE id=c.id;
 SELECT * INTO result FROM decide_certificate(drc,c.id,c.version,true,checks,'[]','Corrected after the deadline','r');
 IF result.status<>'VERIFIED' OR (SELECT percent FROM annual_progress WHERE staff_id=staff)<>100 THEN RAISE EXCEPTION 'DRC could not correct after the deadline'; END IF;
 IF (SELECT count(*) FROM certificate_versions WHERE certificate_id=c.id)<>5 THEN RAISE EXCEPTION 'Version history incomplete'; END IF;
 -- First evidence that missed the deadline gains nothing from a later attachment.
 UPDATE certificate_submissions SET submitted_at=now() WHERE id=c.id;
 IF EXISTS(SELECT FROM certificate_review_files WHERE certificate_id=c.id AND NOT timely) THEN RAISE EXCEPTION 'Late first submission bypassed the deadline'; END IF;
END $replace$;
