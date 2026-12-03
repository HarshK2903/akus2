CREATE FUNCTION request_extension(p_actor uuid,p_id uuid,p_version integer,p_date date,p_reason nonempty,p_request text) RETURNS extension_requests LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; d completion_deadlines; x extension_requests;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id AND staff_id=p_actor AND status='APPROVED' FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Approved application unavailable.','P0404'); END IF;
 SELECT * INTO STRICT d FROM completion_deadlines WHERE application_id=a.id FOR UPDATE;
 IF d.version<>p_version THEN PERFORM fail('Refresh the completion deadline.'); END IF;
 IF today()>d.effective_date OR p_date<=d.effective_date THEN PERFORM fail('Request a later date before the existing deadline expires.','P0422'); END IF;
 INSERT INTO extension_requests(application_id,previous_date,requested_date,reason) VALUES(a.id,d.effective_date,p_date,p_reason) RETURNING * INTO x;
 PERFORM record_event(p_actor,NULL,NULL,a.responsible_department_id,'extension',x.id,'REQUESTED',NULL,to_jsonb(x),p_reason,p_request);
 RETURN x;
END $$;
CREATE FUNCTION decide_extension(p_actor uuid,p_id uuid,p_version integer,p_approve boolean,p_date date,p_reason nonempty,p_request text) RETURNS extension_requests LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; d completion_deadlines; x extension_requests; auth record; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM extension_requests WHERE id=p_id) FOR UPDATE;
 SELECT * INTO x FROM extension_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR a.status<>'APPROVED' THEN PERFORM fail('Extension unavailable.','P0404'); END IF;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'EXTENSION') LIMIT 1;
 IF NOT FOUND OR a.staff_id=p_actor THEN PERFORM fail('An authorized independent reviewer is required.','P0403'); END IF;
 SELECT * INTO STRICT d FROM completion_deadlines WHERE application_id=a.id FOR UPDATE;
 IF x.version<>p_version OR x.status<>'PENDING' OR d.effective_date<>x.previous_date THEN PERFORM fail('The extension changed. Refresh the record.'); END IF;
 IF today()>d.effective_date THEN PERFORM fail('The existing deadline expired. A late extension is unavailable.'); END IF;
 prior:=to_jsonb(x);
 IF p_approve THEN
   IF p_date IS NULL OR p_date<=d.effective_date THEN PERFORM fail('Select a later authorized date.','P0422'); END IF;
   UPDATE completion_deadlines SET effective_date=p_date,version=version+1 WHERE application_id=a.id;
 END IF;
 UPDATE extension_requests SET status=CASE WHEN p_approve THEN 'APPROVED' ELSE 'REJECTED' END,version=version+1 WHERE id=p_id RETURNING * INTO x;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'extension',x.id,x.status,prior,to_jsonb(x)||jsonb_build_object('authorized_date',CASE WHEN p_approve THEN p_date END,'delegation_id',auth.delegation_id),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,x.id||':decision','Your extension request was '||lower(x.status)||'.','/app/nptel/extensions/'||x.id);
 RETURN x;
END $$;
CREATE FUNCTION decide_certificate(p_actor uuid,p_id uuid,p_version integer,p_approve boolean,p_checks jsonb,p_mappings jsonb,p_reason nonempty,p_request text) RETURNS certificate_submissions LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; c certificate_submissions; v certificate_versions; d completion_deadlines; auth record; m record; w integer; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM certificate_submissions WHERE id=p_id) FOR UPDATE;
 SELECT * INTO c FROM certificate_submissions WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Certificate unavailable.','P0404'); END IF;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE') LIMIT 1;
 IF NOT FOUND OR a.staff_id=p_actor THEN PERFORM fail('An independent departmental verifier is required.','P0403'); END IF;
 IF c.version<>p_version OR NOT(c.status='PENDING_VERIFICATION' OR (c.status='VERIFIED' AND NOT p_approve)) THEN PERFORM fail('Certificate review has already changed.'); END IF;
 prior:=to_jsonb(c);
 IF p_approve THEN
   IF a.status<>'APPROVED' OR NOT coalesce(p_checks @> '{"authenticity":true,"name":true,"course":true,"score":true,"classification":true,"timeliness":true}',false)
   OR coalesce(p_checks->>'scoreSharing','') NOT IN ('CONFIRMED','ISSUE','UNAVAILABLE') THEN PERFORM fail('Complete the evidence checklist for an approved application.','P0422'); END IF;
   SELECT * INTO STRICT v FROM certificate_versions WHERE certificate_id=c.id AND version=c.evidence_version;
   SELECT * INTO STRICT d FROM completion_deadlines WHERE application_id=a.id;
   IF greatest(v.actual_exam,v.issued_on,(c.submitted_at AT TIME ZONE 'Asia/Kolkata')::date)>d.effective_date OR v.issued_on>today()
   OR NOT EXISTS(SELECT FROM evidence_files WHERE id=v.file_id AND staff_id=a.staff_id AND scan_status='CLEAN') THEN PERFORM fail('Timely, clean evidence belonging to this applicant is required.','P0422'); END IF;
   IF EXISTS(SELECT FROM certificate_versions v2 JOIN evidence_files f2 ON f2.id=v2.file_id
   JOIN certificate_submissions c2 ON c2.id=v2.certificate_id AND c2.evidence_version=v2.version AND c2.status='VERIFIED'
   WHERE c2.id<>c.id AND (v2.verification_url=v.verification_url OR f2.sha256=(SELECT sha256 FROM evidence_files WHERE id=v.file_id))) THEN PERFORM fail('The evidence is already linked to a verified certificate.'); END IF;
   SELECT (payload->>'durationWeeks')::integer INTO w FROM course_metadata_versions WHERE offering_id=a.offering_id AND version=a.metadata_version;
   IF w IS NULL THEN PERFORM fail('The submitted metadata needs duration review.'); END IF;
   IF NOT a.emerging OR (v.score>=75 AND v.classification IN ('ELITE_SILVER','ELITE_GOLD')) THEN
     INSERT INTO annual_compliance_credits(certificate_id,obligation_id,canonical_id,weeks)
     SELECT c.id,o.id,a.canonical_id,w FROM annual_obligations o WHERE o.staff_id=a.staff_id AND o.academic_year_id=a.academic_year_id
     ON CONFLICT(certificate_id) DO UPDATE SET active=true,weeks=excluded.weeks WHERE annual_compliance_credits.obligation_id=excluded.obligation_id;
   END IF;
   FOR m IN SELECT * FROM jsonb_to_recordset(p_mappings) AS input(obligation_id uuid,reason nonempty) LOOP
     IF v.score<75 OR v.classification NOT IN ('ELITE_SILVER','ELITE_GOLD') OR NOT EXISTS(
       SELECT FROM subject_obligations s JOIN employment_periods e ON e.id=s.employment_id WHERE s.id=m.obligation_id AND e.id=a.employment_id AND s.staff_id=a.staff_id AND v.actual_exam>=e.joining_date AND v.actual_exam<=s.deadline
     ) THEN PERFORM fail('Subject mapping requires timely Silver evidence and matching employment.','P0422'); END IF;
     INSERT INTO certificate_subject_mappings(certificate_id,obligation_id,reason,reviewed_by) VALUES(c.id,m.obligation_id,m.reason,p_actor)
     ON CONFLICT(certificate_id,obligation_id) DO UPDATE SET active=true,reason=excluded.reason,reviewed_by=p_actor;
   END LOOP;
   UPDATE nptel_applications SET attempt_closed=true,version=version+1 WHERE id=a.id;
   UPDATE quota_reservations SET state='CONSUMED',changed_at=clock_timestamp() WHERE application_id=a.id AND state='CONFIRMED';
 ELSE
   UPDATE annual_compliance_credits SET active=false WHERE certificate_id=c.id;
   UPDATE certificate_subject_mappings SET active=false WHERE certificate_id=c.id;
 END IF;
 UPDATE certificate_submissions SET status=CASE WHEN p_approve THEN 'VERIFIED' WHEN c.status='VERIFIED' THEN 'VERIFICATION_REVERSED' ELSE 'REJECTED' END,version=version+1 WHERE id=c.id RETURNING * INTO c;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'certificate',c.id,c.status,prior,to_jsonb(c)||jsonb_build_object('checks',p_checks,'mappings',p_mappings,'delegation_id',auth.delegation_id),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,c.id||':'||c.version,'Certificate decision recorded: '||c.status,'/app/nptel/certificates/'||c.id);
 RETURN c;
END $$;
