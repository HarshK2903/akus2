CREATE FUNCTION historical_submission_allowed(p_actor uuid,p_application uuid,p_exam date)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(
  SELECT FROM nptel_applications a JOIN employment_periods e ON e.id=a.employment_id
  JOIN completion_deadlines d ON d.application_id=a.id
  WHERE a.id=p_application AND a.status='CLOSED_SEPARATION' AND a.staff_id<>p_actor
   AND e.separation_date IS NOT NULL AND today()<=d.effective_date
   AND (p_exam IS NULL OR p_exam>=e.joining_date AND p_exam<e.separation_date AND p_exam<=d.effective_date)
   AND EXISTS(SELECT FROM audit_events h WHERE h.resource='application' AND h.resource_id=a.id
     AND h.event='CLOSED_SEPARATION' AND h.previous_state->>'status'='APPROVED')
   AND EXISTS(SELECT FROM reviewer(p_actor,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE'))
 )
$$;
