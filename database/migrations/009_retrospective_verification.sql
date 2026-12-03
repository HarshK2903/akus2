-- Allow verification of previously submitted, timely evidence on an approved pre-separation participation.
CREATE OR REPLACE FUNCTION decide_certificate(p_actor uuid,p_id uuid,p_version integer,p_approve boolean,p_checks jsonb,p_mappings jsonb,p_reason nonempty,p_request text) RETURNS certificate_submissions LANGUAGE plpgsql AS $$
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
   IF a.status NOT IN ('APPROVED','CLOSED_SEPARATION') OR NOT coalesce(p_checks @> '{"authenticity":true,"name":true,"course":true,"score":true,"classification":true,"timeliness":true}',false)
   OR coalesce(p_checks->>'scoreSharing','') NOT IN ('CONFIRMED','ISSUE','UNAVAILABLE') THEN PERFORM fail('Complete the evidence checklist for an approved application.','P0422'); END IF;
   SELECT * INTO STRICT v FROM certificate_versions WHERE certificate_id=c.id AND version=c.evidence_version;
   SELECT * INTO STRICT d FROM completion_deadlines WHERE application_id=a.id;
   IF a.status='CLOSED_SEPARATION' AND NOT EXISTS(SELECT FROM employment_periods e JOIN audit_events h ON h.resource='application' AND h.resource_id=a.id AND h.event='CLOSED_SEPARATION' AND h.previous_state->>'status'='APPROVED' WHERE e.id=a.employment_id AND v.actual_exam>=e.joining_date AND v.actual_exam<e.separation_date) THEN PERFORM fail('Historical recognition requires an approved participation and a qualifying exam before separation.','P0422'); END IF;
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
