CREATE TABLE participation_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),application_id uuid NOT NULL REFERENCES nptel_applications,
 kind text NOT NULL CHECK(kind IN ('ENROLLMENT','EXAM_REGISTRATION','ACTUAL_EXAM','RESCHEDULE')),
 file_id uuid NOT NULL REFERENCES evidence_files, actual_date date NOT NULL, note nonempty NOT NULL,
 recorded_by uuid NOT NULL REFERENCES staff_members,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(application_id,kind,file_id)
);
CREATE INDEX application_participation_documents ON participation_evidence(application_id,recorded_at);
CREATE TRIGGER immutable_participation_document BEFORE UPDATE OR DELETE OR TRUNCATE ON participation_evidence FOR EACH STATEMENT EXECUTE FUNCTION reject_history_edit();
CREATE FUNCTION record_participation_document(p_actor uuid,p_id uuid,p_version int,p_file uuid,p_kind text,p_date date,p_reason nonempty,p_request text)
RETURNS participation_evidence LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; f evidence_files; doc participation_evidence; previous jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id AND staff_id=p_actor FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Personal application unavailable.','P0404'); END IF;
 IF a.version<>p_version OR a.attempt_closed OR a.status NOT IN ('DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED') THEN PERFORM fail('Refresh the open application before recording evidence.'); END IF;
 IF p_kind<>'ENROLLMENT' AND a.status<>'APPROVED' THEN PERFORM fail('Exam evidence requires an approved course.','P0422'); END IF;
 IF p_date>today() AND p_kind<>'RESCHEDULE' THEN PERFORM fail('An actual event cannot be in the future.','P0422'); END IF;
 SELECT * INTO f FROM evidence_files WHERE id=p_file AND staff_id=p_actor AND scan_status='CLEAN';
 IF NOT FOUND THEN PERFORM fail('Upload clean evidence belonging to this applicant.','P0422'); END IF;
 SELECT p.* INTO doc FROM participation_evidence p JOIN LATERAL (SELECT sha256 FROM evidence_files WHERE id=p.file_id) e ON true
 WHERE p.application_id=a.id AND p.kind=p_kind AND e.sha256=f.sha256 AND p.actual_date=p_date AND p.note=p_reason LIMIT 1;
 IF FOUND THEN RETURN doc; END IF;
 INSERT INTO participation_evidence(application_id,kind,file_id,actual_date,note,recorded_by) VALUES(p_id,p_kind,p_file,p_date,p_reason,p_actor) RETURNING * INTO doc;
 SELECT to_jsonb(p) INTO previous FROM course_participations p WHERE application_id=a.id;
 INSERT INTO course_participations(application_id) VALUES(a.id) ON CONFLICT DO NOTHING;
 IF p_kind='ENROLLMENT' THEN UPDATE course_participations SET enrolled_on=p_date,enrollment_verified=false,version=version+1 WHERE application_id=a.id;
 ELSIF p_kind='EXAM_REGISTRATION' THEN UPDATE course_participations SET exam_registered=true,version=version+1 WHERE application_id=a.id;
 ELSIF p_kind='ACTUAL_EXAM' THEN UPDATE course_participations SET actual_exam=p_date,version=version+1 WHERE application_id=a.id; END IF;
 UPDATE nptel_applications SET version=version+1 WHERE id=a.id;
 PERFORM record_event(p_actor,NULL,NULL,a.responsible_department_id,'application',a.id,'PARTICIPATION_EVIDENCE',previous,to_jsonb(doc),p_reason,p_request);
 RETURN doc;
END $$;

-- Preserve external enrollment recorded before AKUS approval.
CREATE OR REPLACE FUNCTION decide_application(p_actor uuid,p_id uuid,p_version integer,p_decision text,p_reason nonempty,p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; auth record; roles role_code[]; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Application unavailable.','P0404'); END IF;
 IF a.staff_id=p_actor THEN PERFORM fail('An independent reviewer must decide your application.','P0403'); END IF;
 roles:=CASE a.status WHEN 'PENDING_DRC_REVIEW' THEN ARRAY['DRC_HEAD']::role_code[] WHEN 'PENDING_HOD_REVIEW' THEN ARRAY['HOD']::role_code[] ELSE ARRAY['HOD','DRC_HEAD']::role_code[] END;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,roles,'APPLICATION') LIMIT 1;
 IF NOT FOUND THEN PERFORM fail('You do not hold current authority for this stage.','P0403'); END IF;
 IF p_version<>a.version OR NOT (a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') OR (a.status='APPROVED' AND p_decision='REJECT')) THEN PERFORM fail('The application changed. Refresh its timeline.'); END IF;
 IF p_decision NOT IN ('APPROVE','REJECT') THEN PERFORM fail('Select a valid decision.','P0422'); END IF;
 prior:=to_jsonb(a);
 UPDATE application_review_tasks SET closed_at=clock_timestamp() WHERE application_id=p_id AND closed_at IS NULL;
 IF p_decision='REJECT' THEN
   a.status:='REJECTED';
   UPDATE quota_reservations SET state='RELEASED',changed_at=clock_timestamp() WHERE application_id=p_id;
   UPDATE annual_compliance_credits SET active=false WHERE certificate_id IN (SELECT id FROM certificate_submissions WHERE application_id=p_id);
 ELSIF a.status='PENDING_DRC_REVIEW' THEN
   a.status:='PENDING_HOD_REVIEW';
   INSERT INTO application_review_tasks(application_id,required_role,department_id) VALUES(a.id,'HOD',a.responsible_department_id);
 ELSE
   a.status:='APPROVED';
   UPDATE quota_reservations SET state='CONFIRMED',changed_at=clock_timestamp() WHERE application_id=p_id AND state='HELD';
   INSERT INTO course_participations(application_id) VALUES(p_id) ON CONFLICT(application_id) DO NOTHING;
 END IF;
 UPDATE nptel_applications SET status=a.status,version=version+1 WHERE id=p_id RETURNING * INTO a;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'application',a.id,p_decision,prior,to_jsonb(a)||jsonb_build_object('delegation_id',auth.delegation_id),p_reason,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,a.id||':'||a.version,'Application decision recorded: '||a.status,'/app/nptel/applications/'||a.id);
 RETURN a;
END $$;
