ALTER TABLE import_batches DROP CONSTRAINT import_batches_status_check;
ALTER TABLE import_batches ADD CHECK(status IN ('UPLOADED','PARSED','VALIDATED','VALIDATION_FAILED','AWAITING_CONFIRMATION','COMMITTING','COMMITTED','COMMIT_FAILED')),
 ADD COLUMN new_annual integer, ADD COLUMN new_subject integer, ADD COLUMN revised_annual integer, ADD COLUMN revised_subject integer, ADD COLUMN commit_error text;
ALTER TABLE import_rows ADD COLUMN preview_version integer;
CREATE TABLE import_status_history(
 sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, batch_id uuid NOT NULL REFERENCES import_batches,
 status text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX import_status_by_batch ON import_status_history(batch_id,sequence);
CREATE FUNCTION record_import_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
  INSERT INTO import_status_history(batch_id,status) VALUES(NEW.id,NEW.status);
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER import_status AFTER INSERT OR UPDATE OF status ON import_batches FOR EACH ROW EXECUTE FUNCTION record_import_status();
