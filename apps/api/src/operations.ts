import {backupStatus} from './backup-status.ts';
import {refreshDueOffering} from './provider.ts';
import type pg from 'pg';
import type {FastifyBaseLogger} from 'fastify';
import {z} from 'zod';
import {transaction} from './database.ts';
import {oversees,problem,requireAdmin} from './auth.ts';
import {officialEmail} from './institution.ts';
import {uuid,reason,version,type Register} from './routes.ts';
import {csvCell} from '../../../packages/policy/src/policy.ts';
export function operationsRoutes(route:Register,pool:pg.Pool,log:FastifyBaseLogger){
 let current:Promise<void>|undefined,cleaned=0;
 async function tick(){
  if(current)return;
  current=(async()=>{
   const outcome=await transaction(pool,async db=>(await db.query('SELECT run_reconciliation() AS outcome')).rows[0].outcome);
   if(outcome==='COMPLETED'||outcome==='IDLE')await refreshDueOffering(pool);
   if(Date.now()-cleaned>86_400_000){await pool.query('SELECT discard_expired_records()');cleaned=Date.now();}
   if(outcome==='FAILED'||outcome==='PENDING')log.warn({outcome},'Scheduled reconciliation failed. Check the Admin jobs page.');
  })().catch(()=>log.warn('Scheduled reconciliation pending. Check migration and database status.')).finally(()=>{current=undefined;});
  await current;
 }
 const enabled=process.env.SCHEDULER_ENABLED!=='false';
 const interval=z.coerce.number().int().min(1).max(86400).parse(process.env.SCHEDULER_INTERVAL_SECONDS||60);
 const timer=enabled?setInterval(()=>void tick(),interval*1000):undefined;
 if(enabled)void tick();
 route('GET','/admin/operations/status',async ctx=>{
   requireAdmin(ctx.actor);return {...await backupStatus(),scheduler:enabled,timeZone:'Asia/Kolkata',uploadLimit:Number(process.env.MAX_CERTIFICATE_UPLOAD_MB||10),googleConfigured:!!process.env.GOOGLE_CLIENT_ID&&!!process.env.GOOGLE_CLIENT_SECRET,migrations:(await ctx.db.query('SELECT id,checksum,applied_at FROM migration_history ORDER BY id')).rows,
   lastJob:(await ctx.db.query('SELECT completed_at FROM work_items WHERE completed_at IS NOT NULL ORDER BY completed_at DESC LIMIT 1')).rows[0]??null};
 });
 route('GET','/admin/operations/work-items',async ctx=>{requireAdmin(ctx.actor);return (await ctx.db.query('SELECT * FROM work_items ORDER BY available_at DESC LIMIT 100')).rows;});
 route('GET','/audit',async ctx=>{if(!ctx.actor.roles.some((r:string)=>['ADMIN','PRINCIPAL'].includes(r)))throw problem(403,'Audit oversight required.');
 return (await ctx.db.query('SELECT h.id,h.event,h.resource,h.resource_id,h.actor_role,s.name actor,d.name department,h.reason,h.recorded_at FROM audit_events h LEFT JOIN staff_members s ON s.id=h.actor_id LEFT JOIN departments d ON d.id=h.department_id ORDER BY h.recorded_at DESC LIMIT 500')).rows;});
 for(const [method,path] of [['GET','/reports/annual-compliance'],['POST','/reports/exports']] as const){
  route(method,path,async ctx=>{
   const appointedScope=ctx.actor.roles.includes('PRINCIPAL')?null:ctx.actor.department_id;
   if(!ctx.actor.roles.includes('PRINCIPAL') && !oversees(ctx.actor))throw problem(403,'Report oversight required.');
   const q=z.object({year:uuid,department:uuid.optional(),asOf:z.iso.datetime({offset:true}).optional()}).parse(method==='GET'?ctx.query:ctx.req.body);
   if(appointedScope&&q.department&&q.department!==appointedScope)throw problem(403,'Departmental report scope required.');
   const scope=q.department??appointedScope;
   const rows=q.asOf?(await ctx.db.query(`SELECT DISTINCT ON(s.department_id) d.name department,s.metrics,s.captured_at FROM report_snapshots s JOIN departments d ON d.id=s.department_id WHERE s.academic_year_id=$1 AND ($2::uuid IS NULL OR s.department_id=$2) AND s.captured_at<=$3 ORDER BY s.department_id,s.captured_at DESC`,[q.year,scope,q.asOf])).rows:
   (await ctx.db.query("SELECT d.name department,to_jsonb(m)-'department_id'-'academic_year_id' metrics,clock_timestamp() captured_at FROM departmental_metrics m JOIN departments d ON d.id=m.department_id WHERE academic_year_id=$1 AND ($2::uuid IS NULL OR department_id=$2) ORDER BY d.name",[q.year,scope])).rows;
   if(method==='GET')return rows;
   const {rows:[named]}=await ctx.db.query("SELECT extract(year FROM y.start_date)||'-'||extract(year FROM y.end_date) AS year,(SELECT name FROM departments WHERE id=$2) department FROM academic_years y WHERE y.id=$1",[q.year,scope]);
   if(!named)throw problem(404,'Academic year unavailable.');
   await ctx.db.query("SELECT record_event($1,a.role,a.id,a.department_id,'report',$2,'EXPORTED',NULL,$3,'Compliance report exported',$4) FROM (SELECT * FROM current_authority WHERE staff_id=$1 ORDER BY role='FACULTY' LIMIT 1) a",
    [ctx.actor.id,q.year,JSON.stringify({report:'annual-compliance',department:named.department,asOf:q.asOf??null,rows:rows.length}),ctx.req.id]);
   const header=['department','academic_year','mode','as_of','captured_at','annual_required','annual_fulfilled','subject_required','subject_fulfilled','applications','pending','occupied','department_filter','definitions'];
   return {csv:[header,...rows.map(r=>[r.department,named.year,q.asOf?'as-of':'latest',q.asOf??'',r.captured_at.toISOString(),r.metrics.annual_required,r.metrics.annual_fulfilled,r.metrics.subject_required,r.metrics.subject_fulfilled,r.metrics.applications,r.metrics.pending,r.metrics.occupied,named.department??'All departments','Annual: applicable staff-year obligations. Silver: applicable teaching-subject obligations. Pending: applications awaiting departmental decision. Occupied: retained reservations.'])].map(r=>r.map(csvCell).join(',')).join('\r\n')};
  });
 }
 route('GET','/me/profile-details',async ctx=>(await ctx.db.query('SELECT interests,skills,preferences,version FROM faculty_profile_details WHERE staff_id=$1',[ctx.actor.id])).rows[0]??{interests:'',skills:'',preferences:{},version:0});
 route('PATCH','/me/profile-details',async ctx=>{
   const b=z.strictObject({interests:z.string().max(2000),skills:z.string().max(2000),expectedVersion:z.number().int().nonnegative()}).parse(ctx.req.body);
   const result=b.expectedVersion===0
    ?await ctx.db.query('INSERT INTO faculty_profile_details(staff_id,interests,skills) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *',[ctx.actor.id,b.interests,b.skills])
    :await ctx.db.query('UPDATE faculty_profile_details SET interests=$2,skills=$3,version=version+1 WHERE staff_id=$1 AND version=$4 RETURNING *',[ctx.actor.id,b.interests,b.skills,b.expectedVersion]);
   if(!result.rowCount)throw problem(409,'Refresh your profile.');
   return result.rows[0];
 });
 route('POST','/profile-change-requests',async ctx=>{
   const b=z.strictObject({field:z.enum(['name','employee_id','designation','official_email','department','employment','teaching']),newValue:reason,reason,effectiveDate:z.iso.date().optional(),source:reason.optional()}).parse(ctx.req.body);
   if(b.field==='employee_id')reason.max(80).parse(b.newValue);
   if(b.field==='official_email')b.newValue=officialEmail.parse(b.newValue);
   let previous=ctx.actor[b.field];
   if(b.field==='department')previous=ctx.actor.department??'No current department';
   if(b.field==='employment')previous=(await ctx.db.query("SELECT concat('Joined ',joining_date::text) summary FROM current_employment WHERE id=$1",[ctx.actor.employment_id])).rows[0].summary;
   if(b.field==='teaching')previous=(await ctx.db.query("SELECT coalesce(string_agg(s.code||' ('||t.start_date::text||')',', ' ORDER BY t.start_date,s.code),'No recorded teaching allocation') summary FROM teaching_assignments t JOIN canonical_subjects s ON s.id=t.subject_id WHERE t.employment_id=$1",[ctx.actor.employment_id])).rows[0].summary;
   const {rows:[r]}=await ctx.db.query("INSERT INTO profile_change_requests(staff_id,department_id,field,old_value,new_value,reason,status,effective_date,source) VALUES($1,$2,$3,$4,$5,$6,$7,coalesce($8::date,today()),$9) RETURNING *",[ctx.actor.id,ctx.actor.department_id,b.field,previous,b.newValue,b.reason,ctx.actor.department_id && ctx.actor.review_permissions.CORRECTION!=='HOD'?'PENDING_HOD':'PENDING_ADMIN',b.effectiveDate??null,b.source??b.reason]);
   return r;
 });
 route('GET','/profile-change-requests',async ctx=>(await ctx.db.query("SELECT p.*,s.name applicant,s.employee_id,last_decision('profile-request',p.id) decision FROM profile_change_requests p JOIN staff_members s ON s.id=p.staff_id WHERE p.staff_id=$1 OR $2::boolean OR EXISTS(SELECT FROM reviewer($1,p.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CORRECTION')) ORDER BY p.status NOT IN ('PENDING_HOD','PENDING_ADMIN'),p.created_at DESC",[ctx.actor.id,ctx.actor.roles.includes('ADMIN')])).rows);
 route('GET','/profile-change-requests/:id',async ctx=>{
  const {rows:[row]}=await ctx.db.query("SELECT p.*,s.name applicant,s.employee_id,last_decision('profile-request',p.id) decision FROM profile_change_requests p JOIN staff_members s ON s.id=p.staff_id WHERE p.id=$1 AND (p.staff_id=$2 OR $3::boolean OR EXISTS(SELECT FROM reviewer($2,p.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CORRECTION')))",[ctx.id,ctx.actor.id,ctx.actor.roles.includes('ADMIN')]);
  if(!row)throw problem(404,'Correction request unavailable.');return row;
 });
 route('GET','/profile-change-requests/:id/official-changes',async c=>{
  requireAdmin(c.actor);
  return (await c.db.query('SELECT event_id,event,reason,recorded_at FROM profile_correction_events WHERE request_id=$1 ORDER BY recorded_at DESC,event_id',[c.id])).rows;
 });
 route('POST','/profile-change-requests/:id/decision',async ctx=>{
  const b=z.strictObject({approve:z.boolean(),reason,expectedVersion:version,appliedEventId:uuid.optional()}).parse(ctx.req.body);
  return (await ctx.db.query('SELECT * FROM decide_profile_change($1,$2,$3,$4,$5,$6,$7)',[ctx.actor.id,ctx.id,b.expectedVersion,b.approve,b.reason,ctx.req.id,b.appliedEventId??null])).rows[0];
 });
 return async()=>{clearInterval(timer);await current;};
}
