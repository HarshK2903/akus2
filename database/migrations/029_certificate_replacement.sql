-- Owner decision, 25 December 2026. Faculty may replace their own unverified certificate until its
-- completion deadline. Afterwards only an independent DRC Head or HoD may attach a replacement, and
-- only for a certificate first submitted on time. Exam and issue dates must still meet the deadline.
CREATE VIEW certificate_review_files AS
 SELECT certificate_id,file_id,original_name,uploaded_at,sha256,true AS timely FROM timely_certificate_files
 UNION ALL
 SELECT c.id,f.id,f.original_name,f.uploaded_at,f.sha256,false
 FROM certificate_correction_files t JOIN certificate_submissions c ON c.id=t.certificate_id
 JOIN nptel_applications a ON a.id=c.application_id JOIN completion_deadlines d ON d.application_id=a.id
 JOIN evidence_files f ON f.id=t.file_id AND f.staff_id=a.staff_id AND f.scan_status='CLEAN'
 WHERE t.actor_id<>a.staff_id AND (c.submitted_at AT TIME ZONE 'Asia/Kolkata')::date<=d.effective_date
 AND NOT EXISTS(SELECT FROM timely_certificate_files e WHERE e.certificate_id=c.id AND e.file_id=f.id);

CREATE OR REPLACE FUNCTION validate_certificate_file_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.version>1 THEN
  IF EXISTS(SELECT FROM certificate_submissions c JOIN nptel_applications a ON a.id=c.application_id JOIN completion_deadlines d ON d.application_id=a.id
   WHERE c.id=NEW.certificate_id AND a.staff_id=NEW.recorded_by AND d.effective_date<today()) THEN
   PERFORM fail('The completion deadline has passed. Ask the DRC Head or HoD to correct this certificate.');
  END IF;
  IF NOT EXISTS(SELECT FROM certificate_review_files r WHERE r.certificate_id=NEW.certificate_id AND r.file_id=NEW.file_id) THEN
   PERFORM fail('Use evidence received for this certificate.','P0422');
  END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION replace_certificate(p_actor uuid,p_id uuid,p_version integer,p_file uuid,p_url nonempty,p_holder nonempty,p_title nonempty,p_score numeric,
 p_classification nonempty,p_exam date,p_issued date,p_reason nonempty,p_request text) RETURNS certificate_submissions LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; c certificate_submissions; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM certificate_submissions WHERE id=p_id) FOR UPDATE;
 SELECT * INTO c FROM certificate_submissions WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR a.staff_id<>p_actor THEN PERFORM fail('Certificate unavailable.','P0404'); END IF;
 IF a.status<>'APPROVED' THEN PERFORM fail('This participation no longer accepts certificates.'); END IF;
 IF NOT EXISTS(SELECT FROM completion_deadlines d WHERE d.application_id=a.id AND today()<=d.effective_date) THEN
  PERFORM fail('The completion deadline has passed. Ask the DRC Head or HoD to correct this certificate.');
 END IF;
 IF c.status='VERIFIED' THEN PERFORM fail('This certificate is already verified. Ask the DRC Head or HoD to correct it.'); END IF;
 IF c.version<>p_version THEN PERFORM fail('The certificate review has changed. Refresh before replacing it.'); END IF;
 prior:=to_jsonb(c);
 INSERT INTO certificate_correction_files(certificate_id,file_id,actor_id,reason) VALUES(c.id,p_file,p_actor,p_reason);
 INSERT INTO certificate_versions(certificate_id,version,file_id,verification_url,holder,title,score,classification,actual_exam,issued_on,reason,recorded_by)
 VALUES(c.id,c.evidence_version+1,p_file,p_url,p_holder,p_title,p_score,p_classification,p_exam,p_issued,p_reason,p_actor);
 -- A reviewer who opened the earlier evidence must refresh before deciding.
 UPDATE certificate_submissions SET evidence_version=evidence_version+1,version=version+1,status='PENDING_VERIFICATION' WHERE id=c.id RETURNING * INTO c;
 PERFORM record_event(p_actor,NULL,NULL,a.responsible_department_id,'certificate',c.id,'REPLACED_BY_FACULTY',prior,to_jsonb(c),p_reason,p_request);
 PERFORM notify_reviewers(a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE',a.staff_id,c.id||':uploaded:'||c.evidence_version,
  'A replacement certificate is ready for verification.','certificates/'||c.id);
 RETURN c;
END $$;
