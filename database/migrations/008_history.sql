CREATE TABLE transfer_snapshots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid NOT NULL REFERENCES nptel_applications, department_id uuid NOT NULL REFERENCES departments,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(), details jsonb NOT NULL, timeline jsonb NOT NULL
);
CREATE TRIGGER immutable_transfer BEFORE UPDATE OR DELETE OR TRUNCATE ON transfer_snapshots FOR EACH STATEMENT EXECUTE FUNCTION reject_history_edit();
CREATE FUNCTION capture_transfer() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.responsible_department_id IS DISTINCT FROM NEW.responsible_department_id AND OLD.status<>'DRAFT' THEN
  INSERT INTO transfer_snapshots(application_id,department_id,details,timeline)
  SELECT OLD.id,OLD.responsible_department_id,to_jsonb(OLD)||jsonb_build_object('title',c.title,'applicant',s.name,'historical',true),
  coalesce((SELECT jsonb_agg(jsonb_build_object('event',h.event,'actor_role',h.actor_role,'reason',h.reason,'recorded_at',h.recorded_at,'department_id',h.department_id) ORDER BY h.recorded_at)
  FROM audit_events h WHERE h.resource='application' AND h.resource_id=OLD.id AND h.department_id=OLD.responsible_department_id),'[]')
  FROM canonical_courses c JOIN staff_members s ON s.id=OLD.staff_id WHERE c.id=OLD.canonical_id;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER preserve_origin BEFORE UPDATE OF responsible_department_id ON nptel_applications FOR EACH ROW EXECUTE FUNCTION capture_transfer();
CREATE FUNCTION guard_unresolved_attempt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='DRAFT' AND NEW.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') AND EXISTS(
  SELECT FROM nptel_applications a WHERE a.staff_id=NEW.staff_id AND a.canonical_id=NEW.canonical_id AND a.status='APPROVED' AND a.attempt_closed
  AND NOT EXISTS(SELECT FROM prior_course_outcome_reviews h WHERE h.application_id=a.id AND h.status IN ('VERIFIED_FAILURE','VERIFIED_UNCERTIFIED'))
 ) THEN PERFORM fail('Previous approved participation requires a verified outcome before another attempt.'); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER prevent_unresolved_repeat BEFORE UPDATE OF status ON nptel_applications FOR EACH ROW EXECUTE FUNCTION guard_unresolved_attempt();
ALTER TABLE certificate_subject_mappings ADD COLUMN version integer NOT NULL DEFAULT 1;
CREATE FUNCTION amend_mapping(p_actor uuid,p_cert uuid,p_obligation uuid,p_active boolean,p_reason nonempty,p_version integer,p_request text) RETURNS certificate_subject_mappings LANGUAGE plpgsql AS $$
DECLARE c certificate_submissions; a nptel_applications; v certificate_versions; auth record; m certificate_subject_mappings; old jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM certificate_submissions WHERE id=p_cert) FOR UPDATE;
 SELECT * INTO c FROM certificate_submissions WHERE id=p_cert FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Certificate unavailable.','P0404'); END IF;
 SELECT * INTO auth FROM reviewer(p_actor,a.responsible_department_id,ARRAY['HOD','DRC_HEAD']::role_code[],'CERTIFICATE') LIMIT 1;
 IF NOT FOUND OR a.staff_id=p_actor THEN PERFORM fail('Independent certificate reviewer required.','P0403'); END IF;
 IF c.status<>'VERIFIED' OR c.version<>p_version OR a.status NOT IN ('APPROVED','CLOSED_SEPARATION') THEN PERFORM fail('Refresh the verified certificate.'); END IF;
 SELECT * INTO STRICT v FROM certificate_versions WHERE certificate_id=c.id AND version=c.evidence_version;
 IF p_active AND (v.score<75 OR v.classification NOT IN ('ELITE_SILVER','ELITE_GOLD') OR NOT EXISTS(
 SELECT FROM subject_obligations s JOIN employment_periods e ON e.id=s.employment_id WHERE s.id=p_obligation AND s.staff_id=a.staff_id AND e.id=a.employment_id AND v.actual_exam>=e.joining_date AND v.actual_exam<=s.deadline)) THEN PERFORM fail('Verified timely Silver evidence for this employment episode is required.','P0422'); END IF;
 SELECT to_jsonb(sm) INTO old FROM certificate_subject_mappings sm WHERE sm.certificate_id=p_cert AND sm.obligation_id=p_obligation FOR UPDATE;
 IF NOT p_active AND old IS NULL THEN PERFORM fail('Mapping unavailable.','P0404'); END IF;
 INSERT INTO certificate_subject_mappings(certificate_id,obligation_id,reason,reviewed_by,active)
 VALUES(p_cert,p_obligation,p_reason,p_actor,p_active) ON CONFLICT(certificate_id,obligation_id) DO UPDATE SET reason=p_reason,active=p_active,reviewed_by=p_actor,version=certificate_subject_mappings.version+1 RETURNING * INTO m;
 UPDATE certificate_submissions SET version=version+1 WHERE id=p_cert;
 PERFORM record_event(p_actor,auth.actor_role,auth.appointment_id,a.responsible_department_id,'certificate',p_cert,'MAPPING_REVIEWED',old,to_jsonb(m),p_reason,p_request);
 RETURN m;
END $$;
