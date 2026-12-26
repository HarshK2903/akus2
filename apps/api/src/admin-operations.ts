import {z} from 'zod';
import {requireAdmin,problem} from './auth.ts';
import {reason,type Register} from './routes.ts';

export function adminOperations(route:Register){
 route('GET','/audit/resources/:type/:id',async c=>{
  if(!c.actor.roles.some((r:string)=>r==='ADMIN'||r==='PRINCIPAL'))throw problem(403,'Institutional audit oversight required.');
  const type=z.string().min(1).max(64).parse((c.req.params as {type:string}).type);
  return (await c.db.query('SELECT h.id,h.resource_id,h.event,h.actor_role,s.name actor,h.reason,h.recorded_at FROM audit_events h LEFT JOIN staff_members s ON s.id=h.actor_id WHERE h.resource=$1 AND h.resource_id=$2 ORDER BY h.recorded_at DESC',[type,c.id])).rows;
 });
 route('GET','/staff/:id/teaching',async c=>{
  requireAdmin(c.actor);
  return (await c.db.query('SELECT t.id,s.name,t.start_date,t.end_date,t.source FROM teaching_assignments t JOIN canonical_subjects s ON s.id=t.subject_id WHERE t.staff_id=$1 ORDER BY t.start_date DESC',[c.id])).rows;
 });
 route('GET','/admin/setup',async c=>{
  requireAdmin(c.actor);
  return (await c.db.query(`WITH current_year AS (
    SELECT id,status FROM academic_years WHERE today() BETWEEN start_date AND end_date
   ), offices AS (
    SELECT a.department_id,a.role FROM current_authority a JOIN departments d ON d.id=a.department_id WHERE NOT d.archived
   ) SELECT
   (SELECT count(*) FROM departments WHERE NOT archived) departments,
   (SELECT count(*) FROM current_year WHERE status='ACTIVE') active_years,
   (SELECT id FROM current_year) current_year_id,
   make_date(extract(year FROM today()-interval '6 months')::int,7,1) current_year_start,
   (SELECT count(*) FROM current_employment e WHERE NOT EXISTS(SELECT FROM current_authority a WHERE a.staff_id=e.staff_id)) staff_without_role,
   (SELECT count(*) FROM current_employment) employed_staff,
   (SELECT count(DISTINCT staff_id) FROM current_authority WHERE role IN ('FACULTY','DRC_HEAD')) faculty,
   (SELECT count(*) FROM canonical_subjects WHERE NOT archived) subjects,
   (SELECT count(*) FROM teaching_assignments t JOIN current_year y ON y.id=t.academic_year_id) teaching,
   (SELECT count(DISTINCT department_id) FROM offices WHERE role='DRC_HEAD') drc_appointments,
   (SELECT count(DISTINCT department_id) FROM offices WHERE role='HOD') hod_appointments,
   (SELECT count(*) FROM department_quota_policies p JOIN current_year y ON y.id=p.academic_year_id
    JOIN departments d ON d.id=p.department_id WHERE y.status='ACTIVE' AND NOT d.archived) quota_policies`)).rows[0];
 });
 route('POST','/admin/operations/reconcile',async c=>{
  requireAdmin(c.actor);
  const b=z.strictObject({reason}).parse(c.req.body);
  const {rows:[result]}=await c.db.query('SELECT run_reconciliation() AS outcome');
  await c.db.query("SELECT record_event($1,'ADMIN',id,NULL,'operations',$1,'RECONCILIATION_CHECK',NULL,$2,$3,$4) FROM current_authority WHERE staff_id=$1 AND role='ADMIN'",[c.actor.id,JSON.stringify(result),b.reason,c.req.id]);
  return result;
 });
}
