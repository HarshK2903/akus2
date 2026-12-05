-- The unique notification records the intent atomically with the academic change.
-- The inbox receipt is separate so a failed delivery can be retried after commit.
ALTER TABLE notifications ADD COLUMN retry_after timestamptz, ADD COLUMN delivery_attempts integer NOT NULL DEFAULT 0;
CREATE INDEX pending_notification_delivery ON notifications(retry_after) WHERE retry_after IS NOT NULL;
CREATE TABLE notification_deliveries(notification_id uuid PRIMARY KEY REFERENCES notifications,delivered_at timestamptz NOT NULL DEFAULT clock_timestamp());
INSERT INTO notification_deliveries(notification_id,delivered_at) SELECT id,created_at FROM notifications;
CREATE VIEW recipient_notifications AS
 SELECT n.id,n.staff_id,n.event_key,n.message,n.path,n.created_at,n.read_at FROM notifications n JOIN notification_deliveries d ON d.notification_id=n.id;

CREATE FUNCTION deliver_notification(p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN
  INSERT INTO notification_deliveries(notification_id) VALUES(p_id) ON CONFLICT DO NOTHING;
 EXCEPTION WHEN serialization_failure OR deadlock_detected THEN RAISE;
 WHEN OTHERS THEN
  UPDATE notifications SET retry_after=clock_timestamp()+make_interval(mins=>1<<least(delivery_attempts,6)),delivery_attempts=delivery_attempts+1 WHERE id=p_id;
  RETURN;
 END;
 UPDATE notifications SET retry_after=NULL,delivery_attempts=delivery_attempts+1 WHERE id=p_id;
END $$;
CREATE FUNCTION deliver_new_notification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM deliver_notification(NEW.id); RETURN NULL; END $$;
CREATE TRIGGER deliver_to_inbox AFTER INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION deliver_new_notification();

ALTER FUNCTION run_reconciliation() RENAME TO reconcile_academic_jobs;
CREATE FUNCTION run_reconciliation() RETURNS text LANGUAGE plpgsql AS $$
DECLARE pending uuid;
BEGIN
 FOR pending IN SELECT id FROM notifications WHERE retry_after<=clock_timestamp() ORDER BY retry_after,id LIMIT 100 FOR UPDATE SKIP LOCKED LOOP
  PERFORM deliver_notification(pending);
 END LOOP;
 RETURN reconcile_academic_jobs();
END $$;
