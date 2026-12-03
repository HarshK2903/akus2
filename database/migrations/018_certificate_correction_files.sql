CREATE TABLE certificate_correction_files (
 certificate_id uuid NOT NULL REFERENCES certificate_submissions,
 file_id uuid NOT NULL UNIQUE REFERENCES evidence_files,
 received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor_id uuid NOT NULL REFERENCES staff_members,
 reason nonempty NOT NULL,
 PRIMARY KEY(certificate_id,file_id)
);
CREATE TRIGGER immutable_correction_files BEFORE UPDATE OR DELETE OR TRUNCATE ON certificate_correction_files FOR EACH STATEMENT EXECUTE FUNCTION reject_history_edit();

CREATE VIEW timely_certificate_files AS
 SELECT c.id AS certificate_id,f.id AS file_id,f.original_name,f.uploaded_at,f.sha256
 FROM certificate_submissions c JOIN nptel_applications a ON a.id=c.application_id
 JOIN completion_deadlines d ON d.application_id=a.id JOIN evidence_files f ON f.staff_id=a.staff_id AND f.scan_status='CLEAN'
 WHERE (f.uploaded_at AT TIME ZONE 'Asia/Kolkata')::date<=d.effective_date AND (
  EXISTS(SELECT FROM certificate_versions v WHERE v.certificate_id=c.id AND v.file_id=f.id)
  OR EXISTS(SELECT FROM participation_evidence p WHERE p.application_id=a.id AND p.file_id=f.id AND (p.recorded_at AT TIME ZONE 'Asia/Kolkata')::date<=d.effective_date)
  OR EXISTS(SELECT FROM certificate_correction_files t WHERE t.certificate_id=c.id AND t.file_id=f.id AND (t.received_at AT TIME ZONE 'Asia/Kolkata')::date<=d.effective_date)
 );
CREATE FUNCTION validate_certificate_file_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.version>1 AND NOT EXISTS(SELECT FROM timely_certificate_files t WHERE t.certificate_id=NEW.certificate_id AND t.file_id=NEW.file_id) THEN
  PERFORM fail('Use evidence received for this application by its completion deadline.','P0422');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER require_timely_correction BEFORE INSERT ON certificate_versions FOR EACH ROW EXECUTE FUNCTION validate_certificate_file_change();
