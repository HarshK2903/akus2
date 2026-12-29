-- The application has been approved by exactly one of two simultaneous reviewers.
DO $$
DECLARE a nptel_applications; e uuid; cert uuid;
BEGIN
 SELECT * INTO STRICT a FROM nptel_applications WHERE status='APPROVED';
 PERFORM request_extension(a.staff_id,a.id,1,(SELECT effective_date+1 FROM completion_deadlines WHERE application_id=a.id),'Deadline contention','race');
 INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES(a.staff_id,gen_random_uuid(),'isolated.pdf',10,repeat('a',64),'CLEAN') RETURNING id INTO e;
 INSERT INTO certificate_submissions(application_id) VALUES(a.id) RETURNING id INTO cert;
 INSERT INTO certificate_versions VALUES(cert,1,e,'https://example.invalid/fixture','Isolated','Race',75,'ELITE_SILVER',today(),today(),'SQL-only fixture',a.staff_id,now());
END $$;
