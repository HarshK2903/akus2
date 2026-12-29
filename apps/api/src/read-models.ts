import {z} from 'zod';
import {uuid,version,reason,type Register,type Context} from './routes.ts';
import {oversees,problem,requireAdmin} from './auth.ts';
import {permittedRecords} from './academic.ts';
async function department(ctx:Context,id:string){if(ctx.actor.roles.includes('PRINCIPAL'))return;if(!oversees(ctx.actor,id))throw problem(403,'Current departmental oversight required.');}
// Every case that needs a decision from this person, whichever office they hold today.
const taskSQL=`SELECT DISTINCT w.event_key id,w.kind,w.title,w.applicant,w.opened_at,w.due,w.application_id,r.actor_role::text required_role,
  CASE r.actor_role WHEN 'HOD' THEN '/hod/' ELSE '/drc/' END||w.suffix path
 FROM waiting_reviews w CROSS JOIN LATERAL reviewer($1,w.department_id,w.roles,w.action) r WHERE w.owner_id<>$1
 UNION ALL SELECT p.id||':'||p.status,'Record correction',initcap(replace(p.field,'_',' '))||' → '||p.new_value,s.name,p.created_at,NULL,NULL,r.actor_role::text,CASE r.actor_role WHEN 'ADMIN' THEN '/admin/' WHEN 'HOD' THEN '/hod/' ELSE '/drc/' END||'profile-requests/'||p.id
 FROM profile_change_requests p JOIN staff_members s ON s.id=p.staff_id CROSS JOIN LATERAL (SELECT actor_role FROM reviewer($1,p.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CORRECTION') WHERE p.status='PENDING_HOD'
  UNION ALL SELECT role FROM current_authority WHERE staff_id=$1 AND role='ADMIN' AND p.status='PENDING_ADMIN') r WHERE p.staff_id<>$1`;
export function readModels(route:Register){
 route('GET','/courses/:id',async c=>{const row=(await c.db.query('SELECT * FROM canonical_courses WHERE id=$1',[c.id])).rows[0];if(!row)throw problem(404,'Course unavailable.');return row;});
 route('GET','/courses/:id/offerings',async c=>(await c.db.query('SELECT * FROM course_offerings WHERE canonical_id=$1 ORDER BY start_date DESC NULLS LAST',[c.id])).rows);
 route('GET','/offerings/:id/metadata-history',async c=>(await c.db.query("SELECT version,source,retrieved_at,payload-'raw' metadata FROM course_metadata_versions WHERE offering_id=$1 ORDER BY version DESC",[c.id])).rows);
 route('GET','/offerings/:id/eligibility',async c=>{
   const year=uuid.parse(c.query.year);
   const row=(await c.db.query(`SELECT o.id,o.eligible,o.weeks,q.seat_limit,q.occupied,q.available,p.seat_limit default_limit,
   EXISTS(SELECT FROM prior_course_outcome_reviews h WHERE h.staff_id=$1 AND h.canonical_id=o.canonical_id AND h.status='VERIFIED_CERTIFICATE')
    OR EXISTS(SELECT FROM nptel_applications a JOIN certificate_submissions s ON s.application_id=a.id AND s.status='VERIFIED' WHERE a.staff_id=$1 AND a.canonical_id=o.canonical_id) certified,
   EXISTS(SELECT FROM prior_course_outcome_reviews h WHERE h.staff_id=$1 AND h.canonical_id=o.canonical_id AND h.status='PENDING') outcome_pending,
   EXISTS(SELECT FROM nptel_applications a WHERE a.staff_id=$1 AND a.canonical_id=o.canonical_id AND a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED','INTEGRITY_REVIEW') AND NOT a.attempt_closed) open_attempt,
   EXISTS(SELECT FROM nptel_applications a WHERE a.staff_id=$1 AND a.canonical_id=o.canonical_id AND a.status='APPROVED' AND a.attempt_closed AND NOT EXISTS(SELECT FROM certificate_submissions s WHERE s.application_id=a.id AND s.status='VERIFIED')
    AND NOT EXISTS(SELECT FROM prior_course_outcome_reviews h WHERE h.application_id=a.id AND h.status IN ('VERIFIED_FAILURE','VERIFIED_UNCERTIFIED'))) outcome_needed,
   EXISTS(SELECT FROM academic_years y WHERE y.id=$3 AND y.status='ACTIVE' AND today() BETWEEN y.start_date AND y.end_date) year_open,
   EXISTS(SELECT FROM annual_obligations WHERE staff_id=$1 AND academic_year_id=$3) annual_obligation
   FROM course_offerings o LEFT JOIN quota_usage q ON q.offering_id=o.id AND q.department_id=$2 LEFT JOIN department_quota_policies p ON p.department_id=$2 AND p.academic_year_id=$3 WHERE o.id=$4`,[c.actor.id,c.actor.department_id,year,c.id])).rows[0];if(!row)throw problem(404,'Offering unavailable.');
   const applicant=c.actor.roles.some((r:string)=>['FACULTY','DRC_HEAD'].includes(r))&&!c.actor.roles.includes('HOD');
   const reasons=[
    !applicant&&'Only a current Faculty member or DRC Head can apply for a course.',
    !row.year_open&&'Applications open only in the active academic year.',
    !row.eligible&&'This offering is not eligible. It must be on the NPTEL platform and match its recorded title.',
    row.eligible&&!row.weeks&&'The provider has not published the course duration. Refresh the provider details later.',
    row.certified&&'You already hold a verified certificate for this course. A certified course cannot be repeated.',
    row.open_attempt&&'You already have an open application for this course.',
    row.outcome_pending&&'Your earlier outcome for this course is waiting for review in your department.',
    !row.certified&&!row.outcome_pending&&row.outcome_needed&&'Your earlier attempt needs a verified outcome first. Request a review under Prior attempts.',
    applicant&&row.year_open&&(row.seat_limit??row.default_limit)==null&&'Your HoD has not set the departmental quota for this academic year.',
    applicant&&(row.available??row.default_limit)===0&&'No seats are available for this offering in your department.'
   ].filter(Boolean);
   return {...row,existing_attempt:row.certified||row.open_attempt||row.outcome_pending,can_submit:!reasons.length,reasons};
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
 route('GET','/me/tasks',async c=>(await c.db.query('SELECT * FROM ('+taskSQL+') tasks ORDER BY opened_at,id',[c.actor.id])).rows);
 route('GET','/me/summary',async c=>(await c.db.query('SELECT (SELECT count(*)::int FROM recipient_notifications WHERE staff_id=$1 AND read_at IS NULL) unread,(SELECT count(*)::int FROM ('+taskSQL+') tasks) tasks',[c.actor.id])).rows[0]);
 route('GET','/applications/:id/teaching-context',async c=>{
  return permittedRecords(c,'Current teaching belongs to the responsible department.',"SELECT p.id,s.name,p.start_date,p.deadline,p.deadline-today() remaining_days,p.satisfied,EXISTS(SELECT FROM qualifying_teaching t WHERE t.employment_id=p.employment_id AND t.subject_id=p.subject_id AND (t.end_date IS NULL OR t.end_date>=today())) currently_taught FROM subject_progress p JOIN canonical_subjects s ON s.id=p.subject_id JOIN nptel_applications a ON a.staff_id=p.staff_id AND a.employment_id=p.employment_id WHERE a.id=$1 ORDER BY p.satisfied,p.deadline,s.name");
 });
 route('GET','/applications/:id/evidence',async c=>permittedRecords(c,'Current evidence unavailable.','SELECT id,submitted_at,status,evidence_version FROM certificate_submissions WHERE application_id=$1'));
 route('GET','/applications/:id/deadline-history',async c=>permittedRecords(c,'Current deadline unavailable.',"SELECT h.event,h.reason,h.actor_role,h.recorded_at,h.new_state,s.name actor FROM audit_events h JOIN extension_requests x ON x.id=h.resource_id LEFT JOIN staff_members s ON s.id=h.actor_id WHERE h.resource='extension' AND x.application_id=$1 ORDER BY h.recorded_at"));
 route('GET','/offering-quotas/:id',async c=>{const q=(await c.db.query('SELECT q.*,t.title,o.external_id FROM quota_usage q JOIN course_offerings o ON o.id=q.offering_id JOIN canonical_courses t ON t.id=o.canonical_id WHERE q.id=$1',[c.id])).rows[0];if(!q)throw problem(404,'Quota unavailable.');await department(c,q.department_id);return q;});
 for(const suffix of ['history','reservations']){
  route('GET','/offering-quotas/:id/'+suffix,async c=>{
   const [{rows:[q]},{rows}]=await Promise.all([c.db.query('SELECT department_id FROM department_offering_quotas WHERE id=$1',[c.id]),suffix==='history'?c.db.query("SELECT h.*,s.name actor FROM audit_events h LEFT JOIN staff_members s ON s.id=h.actor_id WHERE h.resource='quota' AND h.resource_id=$1 ORDER BY h.recorded_at DESC",[c.id]):c.db.query('SELECT r.*,s.name FROM quota_reservations r JOIN nptel_applications a ON a.id=r.application_id JOIN staff_members s ON s.id=a.staff_id WHERE r.quota_id=$1 ORDER BY held_at DESC',[c.id])]);
   if(!q)throw problem(404,'Quota unavailable.');await department(c,q.department_id);return rows;
  });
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
  return (await c.db.query("SELECT h.resource_id id,h.resource_id,h.event,h.recorded_at,h.actor_role,h.reason,t.title,s.name applicant,p.name actor FROM audit_events h JOIN nptel_applications a ON a.id=h.resource_id JOIN staff_members s ON s.id=a.staff_id LEFT JOIN staff_members p ON p.id=h.actor_id JOIN canonical_courses t ON t.id=a.canonical_id WHERE h.resource='application' AND h.event IN ('APPROVE','REJECT') AND h.department_id=$1 AND a.academic_year_id=$2 ORDER BY h.recorded_at DESC",[c.actor.department_id,uuid.parse(c.query.year)])).rows;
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
