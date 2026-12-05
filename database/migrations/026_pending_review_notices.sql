-- Appointments and delegations can change after a task first enters the queue.
CREATE FUNCTION reconcile_review_notices() RETURNS void LANGUAGE plpgsql AS $$
DECLARE item record;
BEGIN
 FOR item IN
  SELECT t.department_id,ARRAY[t.required_role] AS roles,'APPLICATION' AS action,a.staff_id,
   CASE WHEN t.required_role='DRC_HEAD' THEN a.id||':submitted' ELSE t.id||':review:'||t.department_id END AS event_key,
   'An application is ready for departmental review.' AS message,'applications/'||a.id AS suffix
  FROM application_review_tasks t JOIN nptel_applications a ON a.id=t.application_id
  WHERE t.closed_at IS NULL AND a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW')
  UNION ALL
  SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE',a.staff_id,c.id||':uploaded',
   'Timely certificate evidence is ready for verification.','certificates/'||c.id
  FROM certificate_submissions c JOIN nptel_applications a ON a.id=c.application_id WHERE c.status='PENDING_VERIFICATION'
  UNION ALL
  SELECT a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'EXTENSION',a.staff_id,x.id||':requested',
   'A deadline extension needs a decision before expiry.','extensions/'||x.id
  FROM extension_requests x JOIN nptel_applications a ON a.id=x.application_id JOIN completion_deadlines d ON d.application_id=a.id
  WHERE x.status='PENDING' AND d.effective_date>=today()
 LOOP
  PERFORM notify_reviewers(item.department_id,item.roles,item.action,item.staff_id,item.event_key,item.message,item.suffix);
 END LOOP;
END $$;
ALTER FUNCTION run_reconciliation() RENAME TO reconcile_inbox_and_academics;
CREATE FUNCTION run_reconciliation() RETURNS text LANGUAGE plpgsql AS $$
DECLARE outcome text;
BEGIN
 outcome:=reconcile_inbox_and_academics();
 IF outcome='COMPLETED' THEN PERFORM reconcile_review_notices(); END IF;
 RETURN outcome;
END $$;
