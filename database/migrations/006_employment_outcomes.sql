CREATE TABLE separation_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid UNIQUE NOT NULL REFERENCES nptel_applications,
 separation_date date NOT NULL, basis nonempty NOT NULL, status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','RELEASED','RETAINED')),
 version integer NOT NULL DEFAULT 1
);
CREATE TABLE separation_snapshots (
 employment_id uuid PRIMARY KEY REFERENCES employment_periods, effective_date date NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(), annual jsonb NOT NULL, subjects jsonb NOT NULL
);
CREATE TABLE prior_course_outcome_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),staff_id uuid NOT NULL REFERENCES staff_members,canonical_id uuid NOT NULL REFERENCES canonical_courses,
 application_id uuid REFERENCES nptel_applications,department_id uuid NOT NULL REFERENCES departments,claim nonempty NOT NULL,source nonempty NOT NULL,
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','VERIFIED_FAILURE','VERIFIED_UNCERTIFIED','VERIFIED_CERTIFICATE','REJECTED')),
 version integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE integrity_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),application_id uuid NOT NULL REFERENCES nptel_applications,prior_review_id uuid NOT NULL REFERENCES prior_course_outcome_reviews,
 previous_status nonempty NOT NULL,status text NOT NULL DEFAULT 'PENDING',reason nonempty NOT NULL, UNIQUE(application_id,prior_review_id)
);
CREATE FUNCTION check_repeat_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') AND OLD.status='DRAFT' AND EXISTS(
 SELECT FROM prior_course_outcome_reviews WHERE staff_id=NEW.staff_id AND canonical_id=NEW.canonical_id AND status IN ('PENDING','VERIFIED_CERTIFICATE')) THEN
 PERFORM fail('A certified course or unresolved historical outcome exists for this title.'); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER enforce_historical_repeat BEFORE UPDATE OF status ON nptel_applications FOR EACH ROW EXECUTE FUNCTION check_repeat_history();
CREATE FUNCTION withdraw_application(p_actor uuid,p_id uuid,p_version int,p_reason nonempty,p_request text) RETURNS nptel_applications LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; old jsonb; course_start date; enrolled date; seat_state text;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=p_id AND staff_id=p_actor FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Application unavailable.','P0404'); END IF;
 IF a.version<>p_version OR a.status NOT IN ('DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED') OR a.attempt_closed THEN PERFORM fail('Refresh the application before withdrawing.'); END IF;
 SELECT o.start_date INTO course_start FROM course_offerings o WHERE o.id=a.offering_id;
 SELECT p.enrolled_on INTO enrolled FROM course_participations p WHERE p.application_id=p_id;
 IF a.status<>'DRAFT' AND (course_start IS NULL OR (course_start>today() AND enrolled IS NOT NULL)) THEN PERFORM fail('The HoD must review enrollment and commencement before releasing this seat.'); END IF;
 seat_state:=CASE WHEN course_start>today() AND enrolled IS NULL THEN 'RELEASED' ELSE 'CONSUMED' END;
 old:=to_jsonb(a);
 UPDATE quota_reservations SET state=seat_state,changed_at=now() WHERE application_id=a.id;
 UPDATE application_review_tasks SET closed_at=now() WHERE application_id=a.id AND closed_at IS NULL;
 UPDATE nptel_applications SET status='WITHDRAWN',attempt_closed=true,version=version+1 WHERE id=p_id RETURNING * INTO a;
 PERFORM record_event(p_actor,NULL,NULL,a.responsible_department_id,'application',a.id,'WITHDRAWN',old,to_jsonb(a)||jsonb_build_object('seat',seat_state),p_reason,p_request);
 RETURN a;
END $$;
CREATE FUNCTION separate_staff(p_actor uuid,p_staff uuid,p_date date,p_version int,p_reason nonempty,p_request text) RETURNS staff_members LANGUAGE plpgsql AS $$
DECLARE s staff_members; e employment_periods; auth role_appointments; rec record; retain boolean; old jsonb;
BEGIN
 SELECT * INTO auth FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 IF NOT FOUND OR p_actor=p_staff THEN PERFORM fail('An independent Admin must record separation.','P0403'); END IF;
 SELECT * INTO s FROM staff_members WHERE id=p_staff FOR UPDATE;
 IF NOT FOUND OR s.version<>p_version THEN PERFORM fail('Refresh the staff record.'); END IF;
 SELECT * INTO e FROM current_employment WHERE staff_id=p_staff;
 IF NOT FOUND OR p_date<e.joining_date OR p_date>today() THEN PERFORM fail('Record an effective separation within the current employment period.','P0422'); END IF;
 old:=to_jsonb(s);
 INSERT INTO separation_snapshots(employment_id,effective_date,annual,subjects) SELECT e.id,p_date,
 coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM annual_progress p WHERE p.staff_id=p_staff),'[]'),
 coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM subject_progress p WHERE p.employment_id=e.id),'[]');
 UPDATE employment_periods SET separation_date=p_date WHERE id=e.id;
 UPDATE department_assignments SET end_date=greatest(p_date,start_date) WHERE employment_id=e.id AND (end_date IS NULL OR end_date>p_date);
 UPDATE role_appointments SET end_date=greatest(p_date,start_date) WHERE employment_id=e.id AND (end_date IS NULL OR end_date>p_date);
 UPDATE sessions SET revoked_at=now() WHERE staff_id=p_staff AND revoked_at IS NULL;
 UPDATE authority_delegations SET revoked_at=now() WHERE revoked_at IS NULL AND (staff_id=p_staff OR appointment_id IN (SELECT id FROM role_appointments WHERE employment_id=e.id));
 FOR rec IN SELECT a.*,o.start_date,p.enrolled_on,p.enrollment_verified,p.actual_exam,r.state seat_state FROM nptel_applications a JOIN course_offerings o ON o.id=a.offering_id
 LEFT JOIN course_participations p ON p.application_id=a.id LEFT JOIN quota_reservations r ON r.application_id=a.id
 WHERE a.employment_id=e.id AND NOT a.attempt_closed AND a.status IN ('DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED') FOR UPDATE OF a LOOP
   retain:=rec.start_date IS NULL OR rec.start_date=p_date OR (rec.start_date>p_date AND rec.enrolled_on IS NOT NULL);
   IF retain AND rec.seat_state IS NOT NULL THEN
     INSERT INTO separation_cases(application_id,separation_date,basis) VALUES(rec.id,p_date,'Confirm enrollment and commencement chronology.');
   ELSE
     UPDATE quota_reservations SET state='RELEASED',changed_at=now() WHERE application_id=rec.id;
   END IF;
   UPDATE nptel_applications SET status='CLOSED_SEPARATION',version=version+1 WHERE id=rec.id;
   UPDATE application_review_tasks SET closed_at=now() WHERE application_id=rec.id AND closed_at IS NULL;
   PERFORM record_event(p_actor,'ADMIN',auth.id,rec.responsible_department_id,'application',rec.id,'CLOSED_SEPARATION',to_jsonb(rec),jsonb_build_object('chronology_review',retain),p_reason,p_request);
 END LOOP;
 UPDATE staff_members SET version=version+1 WHERE id=p_staff RETURNING * INTO s;
 PERFORM record_event(p_actor,'ADMIN',auth.id,NULL,'staff',s.id,'SEPARATED',old,to_jsonb(s)||jsonb_build_object('effective_date',p_date),p_reason,p_request);
 RETURN s;
END $$;
