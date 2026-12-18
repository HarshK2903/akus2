import {z} from 'zod';
import {uuid,version,reason,type Register,type Context} from './routes.ts';
import {problem,requireAdmin} from './auth.ts';
import {visibleApplication} from './academic.ts';
async function department(ctx:Context,id:string){if(ctx.actor.roles.includes('PRINCIPAL'))return;if(ctx.actor.department_id!==id||!ctx.actor.roles.some((x:string)=>['DRC_HEAD','HOD'].includes(x)))throw problem(403,'Current departmental oversight required.');}
export function readModels(route:Register){
 route('GET','/courses/:id',async c=>{const row=(await c.db.query('SELECT * FROM canonical_courses WHERE id=$1',[c.id])).rows[0];if(!row)throw problem(404,'Course unavailable.');return row;});
 route('GET','/courses/:id/offerings',async c=>(await c.db.query('SELECT * FROM course_offerings WHERE canonical_id=$1 ORDER BY start_date DESC NULLS LAST',[c.id])).rows);
 route('GET','/offerings/:id/metadata-history',async c=>(await c.db.query("SELECT version,source,retrieved_at,payload-'raw' metadata FROM course_metadata_versions WHERE offering_id=$1 ORDER BY version DESC",[c.id])).rows);
 route('GET','/offerings/:id/eligibility',async c=>{
   const year=uuid.parse(c.query.year);
   const row=(await c.db.query(`SELECT o.id,o.eligible,o.weeks,q.seat_limit,q.occupied,q.available,p.seat_limit default_limit,
   (EXISTS(SELECT FROM prior_course_outcome_reviews h WHERE h.staff_id=$1 AND h.canonical_id=o.canonical_id AND h.status IN ('PENDING','VERIFIED_CERTIFICATE')) OR EXISTS(SELECT FROM nptel_applications a LEFT JOIN certificate_submissions s ON s.application_id=a.id WHERE a.staff_id=$1 AND a.canonical_id=o.canonical_id AND (s.status='VERIFIED' OR (a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED','INTEGRITY_REVIEW') AND NOT a.attempt_closed)))) existing_attempt,
   EXISTS(SELECT FROM annual_obligations WHERE staff_id=$1 AND academic_year_id=$3) annual_obligation
   FROM course_offerings o LEFT JOIN quota_usage q ON q.offering_id=o.id AND q.department_id=$2 LEFT JOIN department_quota_policies p ON p.department_id=$2 AND p.academic_year_id=$3 WHERE o.id=$4`,[c.actor.id,c.actor.department_id,year,c.id])).rows[0];if(!row)throw problem(404,'Offering unavailable.');return row;
 });
 route('GET','/me/compliance/annual/:id',async c=>{const r=(await c.db.query('SELECT * FROM annual_progress WHERE staff_id=$1 AND academic_year_id=$2',[c.actor.id,c.id])).rows[0];if(!r)throw problem(404,'Annual obligation unavailable.');return r;});
 route('GET','/me/compliance/subjects/:id',async c=>{const r=(await c.db.query('SELECT p.*,p.deadline-today() AS remaining_days,s.name FROM subject_progress p JOIN canonical_subjects s ON s.id=p.subject_id WHERE p.staff_id=$1 AND p.id=$2',[c.actor.id,c.id])).rows[0];if(!r)throw problem(404,'Subject obligation unavailable.');return r;});
 for(const scope of ['departments/:id','institution']){
  for(const kind of ['annual','subjects']){
   route('GET','/'+scope+'/compliance/'+kind,async c=>{
    if(scope==='institution'){
     if(!c.actor.roles.includes('PRINCIPAL'))throw problem(403,'Institutional oversight required.');
    }else await department(c,c.id);
    const parameters=[uuid.parse(c.query.year),c.id||null];
    if(kind==='annual')return (await c.db.query(
     'SELECT p.*,s.name,s.employee_id FROM reporting_annual_obligations p JOIN staff_members s ON s.id=p.staff_id WHERE p.academic_year_id=$1 AND ($2::uuid IS NULL OR p.department_id=$2) ORDER BY s.name,p.id',parameters)).rows;
    return (await c.db.query(
     'SELECT p.*,s.name,s.employee_id,sub.name subject FROM reporting_subject_obligations p JOIN staff_members s ON s.id=p.staff_id JOIN canonical_subjects sub ON sub.id=p.subject_id WHERE p.academic_year_id=$1 AND ($2::uuid IS NULL OR p.department_id=$2) ORDER BY s.name,p.deadline,p.id',parameters)).rows;
   });
  }
 }
 route('GET','/me/tasks',async c=>(await c.db.query(`SELECT t.id,t.required_role,t.opened_at,c.title,a.id application_id FROM application_review_tasks t JOIN nptel_applications a ON a.id=t.application_id JOIN canonical_courses c ON c.id=a.canonical_id WHERE t.closed_at IS NULL AND a.staff_id<>$1 AND EXISTS(SELECT FROM reviewer($1,t.department_id,ARRAY[t.required_role],'APPLICATION')) ORDER BY t.opened_at`,[c.actor.id])).rows);
 route('GET','/applications/:id/teaching-context',async c=>{
  const a=await visibleApplication(c);
  if(a.historical)throw problem(403,'Current teaching belongs to the responsible department.');
  return (await c.db.query("SELECT p.id,s.name,p.start_date,p.deadline,p.deadline-today() remaining_days,p.satisfied,EXISTS(SELECT FROM qualifying_teaching t WHERE t.employment_id=p.employment_id AND t.subject_id=p.subject_id AND (t.end_date IS NULL OR t.end_date>=today())) currently_taught FROM subject_progress p JOIN canonical_subjects s ON s.id=p.subject_id WHERE p.staff_id=$1 AND p.employment_id=$2 ORDER BY p.satisfied,p.deadline,s.name",[a.staff_id,a.employment_id])).rows;
 });
 route('GET','/applications/:id/evidence',async c=>{if((await visibleApplication(c)).historical)throw problem(403,'Current evidence unavailable.');return (await c.db.query('SELECT id,submitted_at,status,evidence_version FROM certificate_submissions WHERE application_id=$1',[c.id])).rows;});
 route('GET','/applications/:id/deadline-history',async c=>{if((await visibleApplication(c)).historical)throw problem(403,'Current deadline unavailable.');return (await c.db.query("SELECT h.event,h.reason,h.actor_role,h.recorded_at,h.new_state FROM audit_events h JOIN extension_requests x ON x.id=h.resource_id WHERE h.resource='extension' AND x.application_id=$1 ORDER BY h.recorded_at",[c.id])).rows;});
 route('GET','/offering-quotas/:id',async c=>{const q=(await c.db.query('SELECT * FROM quota_usage WHERE id=$1',[c.id])).rows[0];if(!q)throw problem(404,'Quota unavailable.');await department(c,q.department_id);return q;});
 for(const suffix of ['history','reservations']){
  route('GET','/offering-quotas/:id/'+suffix,async c=>{const q=(await c.db.query('SELECT department_id FROM department_offering_quotas WHERE id=$1',[c.id])).rows[0];if(!q)throw problem(404,'Quota unavailable.');await department(c,q.department_id);return suffix==='history'?(await c.db.query("SELECT * FROM audit_events WHERE resource='quota' AND resource_id=$1 ORDER BY recorded_at DESC",[c.id])).rows:(await c.db.query('SELECT r.*,s.name FROM quota_reservations r JOIN nptel_applications a ON a.id=r.application_id JOIN staff_members s ON s.id=a.staff_id WHERE r.quota_id=$1 ORDER BY held_at DESC',[c.id])).rows;});
 }
 route('POST','/offering-quotas/:id/reconcile',async c=>{
  const b=z.strictObject({expectedVersion:version,reason}).parse(c.req.body);
  const {rows:[q]}=await c.db.query('SELECT * FROM department_offering_quotas WHERE id=$1 FOR UPDATE',[c.id]);
  if(!q)throw problem(404,'Quota unavailable.');
  const {rows:[authority]}=await c.db.query("SELECT * FROM reviewer($1,$2,ARRAY['HOD']::role_code[],'QUOTA')",[c.actor.id,q.department_id]);
  if(!authority)throw problem(403,'Current HoD quota authority required.');
  if(q.version!==b.expectedVersion)throw problem(409,'Refresh the offering quota.');
  const {rows:[usage]}=await c.db.query('SELECT * FROM quota_usage WHERE id=$1',[c.id]);
  await c.db.query("SELECT record_event($1,'HOD',$2,$3,'quota',$4,'RECONCILED',NULL,$5,$6,$7)",[c.actor.id,authority.appointment_id,q.department_id,c.id,JSON.stringify(usage),b.reason,c.req.id]);
  return usage;
 });
 route('GET','/department-decisions',async c=>{
  if(!c.actor.department_id||!c.actor.review_permissions.APPLICATION)throw problem(403,'Departmental review authority required.');
  return (await c.db.query("SELECT h.resource_id,h.event,h.recorded_at,h.actor_role,h.reason,t.title FROM audit_events h JOIN nptel_applications a ON a.id=h.resource_id JOIN canonical_courses t ON t.id=a.canonical_id WHERE h.resource='application' AND h.event IN ('APPROVE','REJECT') AND h.department_id=$1 AND a.academic_year_id=$2 ORDER BY h.recorded_at DESC",[c.actor.department_id,uuid.parse(c.query.year)])).rows;
 });
 route('POST','/notifications/read-all',async c=>({read:(await c.db.query('UPDATE notifications SET read_at=now() WHERE staff_id=$1 AND read_at IS NULL AND id IN (SELECT notification_id FROM notification_deliveries)',[c.actor.id])).rowCount}));
 route('GET','/notifications/:id',async c=>{const r=(await c.db.query('SELECT * FROM recipient_notifications WHERE id=$1 AND staff_id=$2',[c.id,c.actor.id])).rows[0];if(!r)throw problem(404,'Notification unavailable.');return r;});
 route('GET','/admin/identity-links',async c=>{requireAdmin(c.actor);return (await c.db.query('SELECT s.id,s.employee_id,s.name,s.official_email,x.bound_at,x.bound_email FROM staff_members s LEFT JOIN external_identities x ON x.staff_id=s.id ORDER BY s.name')).rows;});
 route('GET','/admin/identity-links/:id',async c=>{
  requireAdmin(c.actor);
  const {rows:[staff]}=await c.db.query(`SELECT s.id,s.employee_id,s.name,s.official_email,s.version,x.bound_at,x.bound_email
   FROM staff_members s LEFT JOIN external_identities x ON x.staff_id=s.id WHERE s.id=$1`,[c.id]);
  if(!staff)throw problem(404,'Staff record unavailable.');
  return staff;
 });
 route('POST','/admin/identity-links/:id/reset',async c=>{
  requireAdmin(c.actor);if(c.id===c.actor.id)throw problem(403,'Independent Admin required.');
  const b=z.strictObject({reason:z.string().trim().min(1),expectedVersion:z.number().int().positive()}).parse(c.req.body);
  const {rows:[s]}=await c.db.query('UPDATE staff_members SET version=version+1 WHERE id=$1 AND version=$2 RETURNING id,version',[c.id,b.expectedVersion]);if(!s)throw problem(409,'Refresh staff identity.');
  const {rows:[old]}=await c.db.query('DELETE FROM external_identities WHERE staff_id=$1 RETURNING issuer,bound_at,bound_email',[c.id]);if(!old)throw problem(409,'No Google identity is currently bound.');
  await c.db.query('UPDATE sessions SET revoked_at=now() WHERE staff_id=$1 AND revoked_at IS NULL',[c.id]);
  await c.db.query("SELECT record_event($1,'ADMIN',id,NULL,'staff',$2,'GOOGLE_BINDING_RESET',$3,NULL,$4,$5) FROM current_authority WHERE staff_id=$1 AND role='ADMIN'",[c.actor.id,c.id,JSON.stringify(old),b.reason,c.req.id]);return s;
 });
}
