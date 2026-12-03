CREATE FUNCTION review_permissions(p_actor uuid,p_department uuid)
RETURNS TABLE(action text,role role_code) LANGUAGE sql STABLE AS $$
 SELECT DISTINCT actions.action,r.actor_role FROM unnest(ARRAY['APPLICATION','CERTIFICATE','EXTENSION','QUOTA','CORRECTION','SEPARATION']) actions(action)
 CROSS JOIN LATERAL reviewer(p_actor,p_department,ARRAY['HOD','DRC_HEAD']::role_code[],actions.action) r
$$;

CREATE FUNCTION case_access(p_actor uuid,p_applicant uuid,p_department uuid,p_action text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_actor=p_applicant OR EXISTS(SELECT FROM current_authority r WHERE r.staff_id=p_actor AND r.role='PRINCIPAL')
 OR EXISTS(SELECT FROM reviewer(p_actor,p_department,ARRAY['DRC_HEAD','HOD']::role_code[],p_action))
$$;

ALTER TABLE integrity_reviews ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE integrity_reviews ADD COLUMN suspended_annual_credit uuid REFERENCES annual_compliance_credits(certificate_id);
ALTER TABLE integrity_reviews ADD CONSTRAINT integrity_resolution CHECK(status IN ('PENDING','UPHELD','INVALIDATED'));

CREATE FUNCTION suspend_repeat_recognition(p_application uuid,p_review uuid,p_actor uuid,p_reason nonempty,p_request text)
RETURNS integrity_reviews LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; h record; out_case integrity_reviews; credit uuid;
BEGIN
 SELECT * INTO STRICT a FROM nptel_applications WHERE id=p_application FOR UPDATE;
 SELECT r.* INTO h FROM prior_course_outcome_reviews p CROSS JOIN LATERAL reviewer(p_actor,p.department_id,ARRAY['HOD']::role_code[],'APPLICATION') r WHERE p.id=p_review LIMIT 1;
 IF NOT FOUND OR p_actor=a.staff_id THEN PERFORM fail('An independent departmental reviewer is required.','P0403'); END IF;
 IF a.status NOT IN ('APPROVED','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') THEN PERFORM fail('Application is unavailable for integrity review.'); END IF;
 IF NOT EXISTS (SELECT FROM prior_course_outcome_reviews p WHERE p.id=p_review AND p.staff_id=a.staff_id AND p.canonical_id=a.canonical_id) THEN PERFORM fail('Prior outcome does not match this applicant and course.','P0422'); END IF;
 UPDATE annual_compliance_credits ac SET active=false FROM certificate_submissions c WHERE ac.certificate_id=c.id AND c.application_id=a.id AND ac.active RETURNING ac.certificate_id INTO credit;
 INSERT INTO integrity_reviews(application_id,prior_review_id,previous_status,reason,suspended_annual_credit) VALUES(a.id,p_review,a.status,p_reason,credit) RETURNING * INTO out_case;
 UPDATE nptel_applications SET status='INTEGRITY_REVIEW',version=version+1 WHERE id=a.id;
 PERFORM record_event(p_actor,h.actor_role,h.appointment_id,a.responsible_department_id,'integrity',out_case.id,'OPENED',to_jsonb(a),to_jsonb(out_case),p_reason,p_request);
 RETURN out_case;
END $$;

CREATE FUNCTION resolve_integrity(p_actor uuid,p_case uuid,p_version integer,p_uphold boolean,p_basis nonempty,p_request text)
RETURNS integrity_reviews LANGUAGE plpgsql AS $$
DECLARE a nptel_applications; item integrity_reviews; h record; prior jsonb;
BEGIN
 SELECT * INTO a FROM nptel_applications WHERE id=(SELECT application_id FROM integrity_reviews WHERE id=p_case) FOR UPDATE;
 SELECT * INTO item FROM integrity_reviews WHERE id=p_case FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Integrity case unavailable.','P0404'); END IF;
 SELECT * INTO h FROM reviewer(p_actor,a.responsible_department_id,ARRAY['HOD']::role_code[],'APPLICATION') LIMIT 1;
 IF NOT FOUND OR p_actor=a.staff_id THEN PERFORM fail('An independent departmental reviewer is required.','P0403'); END IF;
 IF item.status<>'PENDING' OR item.version<>p_version OR a.status<>'INTEGRITY_REVIEW' THEN PERFORM fail('Refresh the integrity case before deciding.'); END IF;
 prior:=to_jsonb(item);
 IF p_uphold THEN
  -- A same-title collision needs an audited identity correction before newer recognition can resume.
  IF EXISTS(SELECT FROM prior_course_outcome_reviews p WHERE p.id=item.prior_review_id AND p.status='VERIFIED_CERTIFICATE' AND p.canonical_id=a.canonical_id)
  THEN PERFORM fail('The verified earlier certificate still identifies this course. Resolve the identity or prior outcome before upholding recognition.'); END IF;
  UPDATE nptel_applications SET status=item.previous_status,version=version+1 WHERE id=a.id;
  UPDATE annual_compliance_credits ac SET active=true FROM certificate_submissions c WHERE c.id=ac.certificate_id AND c.status='VERIFIED' AND ac.certificate_id=item.suspended_annual_credit;
 ELSE
  UPDATE nptel_applications SET status='REJECTED',attempt_closed=true,version=version+1 WHERE id=a.id;
  UPDATE quota_reservations SET state='RELEASED',changed_at=clock_timestamp() WHERE application_id=a.id AND state<>'RELEASED';
  UPDATE application_review_tasks SET closed_at=clock_timestamp() WHERE application_id=a.id AND closed_at IS NULL;
 END IF;
 UPDATE integrity_reviews SET status=CASE WHEN p_uphold THEN 'UPHELD' ELSE 'INVALIDATED' END,version=version+1 WHERE id=item.id RETURNING * INTO item;
 PERFORM record_event(p_actor,h.actor_role,h.appointment_id,a.responsible_department_id,'integrity',item.id,item.status,prior,to_jsonb(item),p_basis,p_request);
 INSERT INTO notifications(staff_id,event_key,message,path) VALUES(a.staff_id,item.id||':resolution','Integrity review completed: '||item.status,'/app/nptel/applications/'||a.id);
 RETURN item;
END $$;
