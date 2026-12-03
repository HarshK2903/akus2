CREATE FUNCTION change_appointment(p_actor uuid,p_staff uuid,p_role role_code,p_dep uuid,p_start date,p_end date,p_source nonempty,p_request text) RETURNS role_appointments LANGUAGE plpgsql AS $$
DECLARE emp employment_periods; admin_role role_appointments; a role_appointments;
BEGIN
 SELECT * INTO admin_role FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 IF NOT FOUND OR p_actor=p_staff THEN PERFORM fail('An independent Admin must appoint this staff member.','P0403'); END IF;
 SELECT * INTO emp FROM employment_periods WHERE staff_id=p_staff AND daterange(joining_date,separation_date,'[)') @> p_start;
 IF NOT FOUND OR (emp.separation_date IS NOT NULL AND (p_end IS NULL OR p_end>emp.separation_date)) THEN PERFORM fail('Appointment must fall within official employment.','P0422'); END IF;
 IF p_dep IS NOT NULL AND NOT EXISTS(SELECT FROM department_assignments d JOIN departments dep ON dep.id=d.department_id AND NOT dep.archived
 WHERE d.employment_id=emp.id AND d.department_id=p_dep AND daterange(d.start_date,d.end_date,'[)') @> p_start) THEN PERFORM fail('Department does not match the official assignment.','P0422'); END IF;
 IF p_end<=p_start THEN PERFORM fail('Exclusive end date must follow the start date.','P0422'); END IF;
 IF p_role='DRC_HEAD' AND EXISTS(SELECT FROM authority_delegations d WHERE d.staff_id=p_staff AND d.revoked_at IS NULL AND daterange(d.start_date,d.end_date,'[)') && daterange(p_start,p_end,'[)')) THEN PERFORM fail('Acting HoD authority overlaps the proposed DRC appointment.'); END IF;
 INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,end_date,source) VALUES(p_staff,emp.id,p_role,p_dep,p_start,p_end,p_source) RETURNING * INTO a;
 PERFORM reconcile_obligations();
 PERFORM record_event(p_actor,'ADMIN',admin_role.id,p_dep,'appointment',a.id,'APPOINTED',NULL,to_jsonb(a),p_source,p_request);
 RETURN a;
END $$;
CREATE FUNCTION make_delegation(p_actor uuid,p_appointment uuid,p_delegate uuid,p_start date,p_end date,p_actions text[],p_reason nonempty,p_request text) RETURNS authority_delegations LANGUAGE plpgsql AS $$
DECLARE h role_appointments; admin_role role_appointments; d authority_delegations;
BEGIN
 SELECT * INTO admin_role FROM current_authority WHERE staff_id=p_actor AND role='ADMIN';
 IF NOT FOUND OR p_actor=p_delegate THEN PERFORM fail('An independent Admin must record the official delegation.','P0403'); END IF;
 SELECT * INTO h FROM role_appointments WHERE id=p_appointment AND role='HOD' FOR UPDATE;
 IF h.id IS NULL OR h.staff_id=p_delegate OR p_start<today() OR p_end<=p_start OR p_start<h.start_date OR (h.end_date IS NOT NULL AND p_end>h.end_date) OR NOT p_actions<@ARRAY['APPLICATION','CERTIFICATE','EXTENSION','QUOTA','CORRECTION','SEPARATION'] THEN PERFORM fail('Invalid HoD delegation dates, scope or delegate.','P0422'); END IF;
 IF NOT EXISTS(SELECT FROM department_assignments da JOIN employment_periods e ON e.id=da.employment_id WHERE da.staff_id=p_delegate AND da.department_id=h.department_id
 AND daterange(da.start_date,da.end_date,'[)') @> daterange(p_start,p_end,'[)') AND daterange(e.joining_date,e.separation_date,'[)') @> daterange(p_start,p_end,'[)')) THEN PERFORM fail('Delegate requires departmental employment throughout delegation.','P0422'); END IF;
 IF EXISTS(SELECT FROM authority_delegations x WHERE x.revoked_at IS NULL AND (x.staff_id=p_delegate OR x.appointment_id=h.id) AND daterange(x.start_date,x.end_date,'[)') && daterange(p_start,p_end,'[)') AND x.actions && p_actions) THEN PERFORM fail('Delegation overlaps an existing authority.'); END IF;
 INSERT INTO authority_delegations(appointment_id,staff_id,start_date,end_date,actions,reason) VALUES(h.id,p_delegate,p_start,p_end,p_actions,p_reason) RETURNING * INTO d;
 PERFORM record_event(p_actor,'ADMIN',admin_role.id,h.department_id,'delegation',d.id,'DELEGATED',NULL,to_jsonb(d),p_reason,p_request);
 RETURN d;
END $$;
