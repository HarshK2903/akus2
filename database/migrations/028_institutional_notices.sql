CREATE FUNCTION notify_profile_reviewer(r profile_change_requests) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF r.status='PENDING_HOD' THEN
  PERFORM notify_reviewers(r.department_id,ARRAY['HOD']::role_code[],'CORRECTION',r.staff_id,
   r.id||':hod','An official record correction needs your recommendation.','profile-requests/'||r.id);
 ELSIF r.status='PENDING_ADMIN' THEN
  INSERT INTO notifications(staff_id,event_key,message,path)
   SELECT a.staff_id,r.id||':admin','An official record correction is ready for administrative review.','/admin/profile-requests/'||r.id
   FROM current_authority a WHERE a.role='ADMIN' AND a.staff_id<>r.staff_id ON CONFLICT DO NOTHING;
 END IF;
END $$;
CREATE FUNCTION on_profile_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM notify_profile_reviewer(NEW); RETURN NULL; END $$;
CREATE TRIGGER route_profile_notice AFTER INSERT OR UPDATE OF status ON profile_change_requests FOR EACH ROW EXECUTE FUNCTION on_profile_review();

CREATE FUNCTION on_transfer_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO notifications(staff_id,event_key,message,path)
 SELECT a.staff_id,NEW.id||':transfer','Responsibility for your application has moved to your new department.','/app/nptel/applications/'||a.id
 FROM nptel_applications a WHERE a.id=NEW.application_id;
 RETURN NULL;
END $$;
CREATE TRIGGER notify_application_transfer AFTER INSERT ON transfer_snapshots FOR EACH ROW EXECUTE FUNCTION on_transfer_snapshot();

-- Keep inbox routing inside the scheduled job's exception handling and retry boundary.
ALTER FUNCTION reconcile_due_work() RENAME TO reconcile_completion_and_obligations;
CREATE FUNCTION reconcile_due_work() RETURNS void LANGUAGE plpgsql AS $$
DECLARE r profile_change_requests;
BEGIN
 PERFORM reconcile_completion_and_obligations();
 PERFORM reconcile_review_notices();
 FOR r IN SELECT * FROM profile_change_requests WHERE status IN ('PENDING_HOD','PENDING_ADMIN')
 LOOP PERFORM notify_profile_reviewer(r); END LOOP;
END $$;
CREATE OR REPLACE FUNCTION run_reconciliation() RETURNS text LANGUAGE sql AS $$SELECT reconcile_inbox_and_academics()$$;
