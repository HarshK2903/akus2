-- Ordinary imports use the unqualified normalized title. Only an audited correction
-- can assign an offering to a distinct course documented under the same title.
ALTER TABLE canonical_courses ADD COLUMN identity_reference text NOT NULL DEFAULT '';
ALTER TABLE canonical_courses DROP CONSTRAINT canonical_courses_normalized_title_key;
ALTER TABLE canonical_courses ADD UNIQUE (normalized_title,identity_reference);
ALTER TABLE nptel_applications DROP CONSTRAINT nptel_applications_offering_id_canonical_id_fkey;
ALTER TABLE nptel_applications ADD FOREIGN KEY (offering_id,canonical_id)
 REFERENCES course_offerings(id,canonical_id) ON UPDATE CASCADE;

CREATE FUNCTION correct_course_identity(p_actor uuid,p_offering uuid,p_expected uuid,p_reference nonempty,p_reason nonempty,p_request text)
RETURNS course_offerings LANGUAGE plpgsql AS $$
DECLARE source canonical_courses; target uuid; prev course_offerings; revised course_offerings; appointment uuid;
BEGIN
 SELECT id INTO appointment FROM current_authority WHERE staff_id=p_actor AND role='ADMIN' LIMIT 1;
 IF NOT FOUND THEN PERFORM fail('Institutional registry authority required.','P0403'); END IF;
 SELECT * INTO prev FROM course_offerings WHERE id=p_offering FOR UPDATE;
 IF NOT FOUND THEN PERFORM fail('Offering unavailable.','P0404'); END IF;
 IF prev.canonical_id<>p_expected THEN PERFORM fail('Refresh the current course identity.'); END IF;
 SELECT * INTO STRICT source FROM canonical_courses WHERE id=prev.canonical_id;
 INSERT INTO canonical_courses(normalized_title,title,identity_reference)
 VALUES(source.normalized_title,source.title,lower(trim(p_reference)))
 ON CONFLICT(normalized_title,identity_reference) DO UPDATE SET title=canonical_courses.title RETURNING id INTO target;
 IF target=prev.canonical_id THEN PERFORM fail('The offering already has this course identity.'); END IF;
 -- Merging conflicting histories could legitimize a repeat. Keep their original
 -- linkage intact until the original outcome has been reviewed.
 IF EXISTS(SELECT FROM nptel_applications a WHERE a.offering_id=p_offering AND
  (EXISTS(SELECT FROM nptel_applications b WHERE b.staff_id=a.staff_id AND b.canonical_id=target AND b.status<>'DRAFT')
   OR EXISTS(SELECT FROM prior_course_outcome_reviews h WHERE h.staff_id=a.staff_id AND h.canonical_id=target AND h.status IN ('PENDING','VERIFIED_CERTIFICATE'))))
 THEN PERFORM fail('Conflicting participation history requires review before changing this identity.'); END IF;
 UPDATE course_offerings SET canonical_id=target WHERE id=p_offering RETURNING * INTO revised;
 UPDATE nptel_applications SET version=version+1 WHERE offering_id=p_offering;
 UPDATE annual_compliance_credits cr SET canonical_id=target FROM certificate_submissions c JOIN nptel_applications a ON a.id=c.application_id
 WHERE cr.certificate_id=c.id AND a.offering_id=p_offering;
 UPDATE prior_course_outcome_reviews h SET canonical_id=target,version=h.version+1 FROM nptel_applications a WHERE h.application_id=a.id AND a.offering_id=p_offering;
 PERFORM record_event(p_actor,'ADMIN',appointment,NULL,'offering',p_offering,'COURSE_IDENTITY_CORRECTED',to_jsonb(prev),
  to_jsonb(revised)||jsonb_build_object('identity_reference',trim(p_reference)),p_reason,p_request);
 RETURN revised;
END $$;
