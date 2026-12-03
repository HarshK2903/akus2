-- The reporting year determines both the roster and which employment intervals qualify.
CREATE VIEW reporting_annual_obligations AS
 SELECT p.*,r.department_id FROM annual_progress p
 JOIN reporting_staff_years r USING (staff_id,academic_year_id);

CREATE VIEW reporting_subject_obligations AS
 SELECT p.*,r.academic_year_id,r.department_id
 FROM subject_progress p JOIN employment_periods e ON e.id=p.employment_id
 JOIN reporting_staff_years r ON r.staff_id=p.staff_id JOIN academic_years y ON y.id=r.academic_year_id
 WHERE p.start_date<=least(today(),y.end_date)
 AND daterange(e.joining_date,e.separation_date,'[)') && daterange(y.start_date,y.end_date,'[]');
