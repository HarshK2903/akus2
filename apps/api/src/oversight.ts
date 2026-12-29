import {z} from 'zod';
import {oversees,problem} from './auth.ts';
import {uuid,type Register,type Context} from './routes.ts';

function principal(c:Context){if(!c.actor.roles.includes('PRINCIPAL'))throw problem(403,'Principal oversight required.');}
function scope(c:Context){
 if(c.actor.roles.includes('PRINCIPAL'))return c.query.department?uuid.parse(c.query.department):null;
 if(oversees(c.actor))return c.actor.department_id;
 throw problem(403,'Departmental reporting authority required.');
}
export function oversightRoutes(route:Register){
 route('GET','/oversight/departments',async c=>{
  return (await c.db.query(`SELECT d.id,d.code,d.name,d.archived,m.*,(SELECT count(*)::int FROM reporting_staff_years r WHERE r.department_id=d.id AND r.academic_year_id=$1) staff,
   (SELECT coalesce(sum(q.seat_limit),0)::int FROM department_offering_quotas q WHERE q.department_id=d.id AND q.origin_year_id=$1) seats
   FROM departments d JOIN departmental_metrics m ON m.department_id=d.id AND m.academic_year_id=$1 WHERE $2::uuid IS NULL OR d.id=$2 ORDER BY d.name`,[uuid.parse(c.query.year),scope(c)])).rows;
 });
 route('GET','/oversight/faculty',async c=>{
  const department=scope(c);return (await c.db.query(`SELECT s.id,s.employee_id,s.name,s.designation,d.name department,p.percent annual_percent
   FROM reporting_staff_years sy JOIN staff_members s ON s.id=sy.staff_id JOIN departments d ON d.id=sy.department_id
   LEFT JOIN annual_progress p ON p.staff_id=s.id AND p.academic_year_id=sy.academic_year_id
   WHERE sy.academic_year_id=$1 AND ($2::uuid IS NULL OR sy.department_id=$2) ORDER BY s.name,s.employee_id`,[uuid.parse(c.query.year),department])).rows;
 });
 route('GET','/oversight/faculty/:id',async c=>{
  const dep=scope(c),year=uuid.parse(c.query.year);
  const [{rows:[staff]},{rows:annual},{rows:subjects},{rows:applications}]=await Promise.all([c.db.query(`SELECT s.id,s.employee_id,s.name,s.designation,d.name AS department,sy.department_id
   FROM reporting_staff_years sy JOIN staff_members s ON s.id=sy.staff_id JOIN departments d ON d.id=sy.department_id
   WHERE sy.staff_id=$1 AND sy.academic_year_id=$2 AND ($3::uuid IS NULL OR sy.department_id=$3)`,[c.id,year,dep]),
   c.db.query('SELECT * FROM annual_progress WHERE staff_id=$1 AND academic_year_id=$2',[c.id,year]),
   c.db.query(`SELECT p.id,s.name,p.start_date,p.deadline,p.deadline-today() AS remaining_days,p.satisfied FROM reporting_subject_obligations p JOIN canonical_subjects s ON s.id=p.subject_id WHERE p.staff_id=$1 AND p.academic_year_id=$2 ORDER BY p.deadline`,[c.id,year]),
   // The historical roster entry alone does not grant access to later activity after transfer.
   c.db.query(`SELECT a.id,c.title,a.status,a.submitted_at FROM nptel_applications a JOIN canonical_courses c ON c.id=a.canonical_id
   WHERE a.staff_id=$1 AND a.academic_year_id=$2 AND ($3::uuid IS NULL OR a.responsible_department_id=$3) ORDER BY a.created_at DESC`,[c.id,year,dep])]);
  if(!staff)throw problem(404,'Faculty record unavailable for this year and department.');
  return {...staff,annual,subjects,applications};
 });
 route('GET','/reports/quotas',async c=>{
  return (await c.db.query(`SELECT q.*,d.name department,c.title FROM quota_usage q JOIN departments d ON d.id=q.department_id
    JOIN course_offerings o ON o.id=q.offering_id JOIN canonical_courses c ON c.id=o.canonical_id WHERE q.origin_year_id=$1 AND ($2::uuid IS NULL OR q.department_id=$2) ORDER BY d.name,c.title`,[uuid.parse(c.query.year),scope(c)])).rows;
 });
 route('GET','/reports/applications',async c=>{
  return (await c.db.query(`SELECT a.id,s.name applicant,c.title,a.status,a.submitted_at,d.name department FROM nptel_applications a JOIN staff_members s ON s.id=a.staff_id
   JOIN canonical_courses c ON c.id=a.canonical_id JOIN departments d ON d.id=a.responsible_department_id WHERE a.academic_year_id=$1 AND ($2::uuid IS NULL OR a.responsible_department_id=$2) AND a.status<>'DRAFT' ORDER BY a.created_at DESC`,[uuid.parse(c.query.year),scope(c)])).rows;
 });
 route('GET','/reports/subject-compliance',async c=>(await c.db.query(`SELECT p.id,s.name applicant,sub.name subject,p.start_date,p.deadline,p.satisfied,d.name department FROM reporting_subject_obligations p JOIN staff_members s ON s.id=p.staff_id
   JOIN departments d ON d.id=p.department_id JOIN canonical_subjects sub ON sub.id=p.subject_id WHERE p.academic_year_id=$1 AND ($2::uuid IS NULL OR p.department_id=$2) ORDER BY d.name,s.name,p.deadline`,[uuid.parse(c.query.year),scope(c)])).rows);
 route('GET','/reports/risks',async c=>(await c.db.query(`SELECT a.id,s.name applicant,s.employee_id,c.title,d.effective_date,d.effective_date-today() AS completion_days,
   CASE WHEN a.status='INTEGRITY_REVIEW' THEN 'Integrity review' WHEN d.effective_date<today() THEN 'Completion overdue' ELSE 'Completion due within 30 days' END risk
   FROM nptel_applications a JOIN completion_deadlines d ON d.application_id=a.id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id
   LEFT JOIN certificate_submissions cert ON cert.application_id=a.id WHERE a.academic_year_id=$1 AND ($2::uuid IS NULL OR a.responsible_department_id=$2)
   AND (a.status='INTEGRITY_REVIEW' OR (a.status='APPROVED' AND NOT a.attempt_closed AND d.effective_date<=today()+30 AND (cert.id IS NULL OR cert.status IN ('VERIFICATION_REVERSED','REJECTED')))) ORDER BY d.effective_date`,[uuid.parse(c.query.year),scope(c)])).rows);
 route('GET','/oversight/provisioning',async c=>{principal(c);return (await c.db.query(`SELECT s.employee_id,s.name,s.provisioned,(x.staff_id IS NOT NULL) google_bound,d.name department FROM reporting_staff_years sy JOIN staff_members s ON s.id=sy.staff_id JOIN departments d ON d.id=sy.department_id LEFT JOIN external_identities x ON x.staff_id=s.id WHERE sy.academic_year_id=$1 ORDER BY d.name,s.name`,[uuid.parse(c.query.year)])).rows;});
 route('GET','/reports/audit',async c=>{const dep=scope(c);return (await c.db.query('SELECT h.id,h.resource,h.resource_id,h.actor_role,s.name actor,d.name department,h.event,h.reason,h.recorded_at FROM audit_events h LEFT JOIN staff_members s ON s.id=h.actor_id LEFT JOIN departments d ON d.id=h.department_id WHERE ($1::uuid IS NULL OR h.department_id=$1) ORDER BY h.recorded_at DESC LIMIT $2',[dep,z.coerce.number().int().min(1).max(500).parse(c.query.limit??100)])).rows;});
}
