import {z} from 'zod';
import {date,reason,uuid,version,type Register,type Context} from './routes.ts';
import {oversees,problem} from './auth.ts';
const authoritySQL="case_access($1,a.staff_id,a.responsible_department_id,'APPLICATION')";
/** Records of one application. The access check and the query travel together, and nothing is returned without access. */
export async function permittedRecords(ctx:Context,refusal:string,sql:string,parameters:unknown[]=[ctx.id]){
 const [application,{rows}]=await Promise.all([visibleApplication(ctx),ctx.db.query(sql,parameters)]);
 if(application.historical)throw problem(403,refusal);
 return rows;
}
export async function visibleApplication(ctx:Context,id=ctx.id,scope:'APPLICATION'|'CERTIFICATE'|'EXTENSION'='APPLICATION',byCertificate=false){
 const {rows:[row]}=await ctx.db.query(`SELECT a.*,c.title,historical_submission_allowed($1,a.id,NULL) AND NOT EXISTS(SELECT FROM certificate_submissions cert WHERE cert.application_id=a.id) AS may_submit_historical,o.url,o.external_id,o.weeks,o.start_date,o.end_date,o.scheduled_exam,d.effective_date,d.effective_date-today() AS completion_days,o.scheduled_exam-today() AS exam_days,today() AS institutional_date,(meta.payload->>'enrollmentCloses')::date AS enrollment_closes,(meta.payload->>'registrationCloses')::date AS registration_closes,(meta.payload->>'enrollmentCloses')::date-today() enrollment_days,(meta.payload->>'registrationCloses')::date-today() registration_days,d.version deadline_version,r.state seat,s.name applicant,s.employee_id,s.designation,dep.name department,y.start_date AS year_start,last_decision('application',a.id) decision,(a.status='PENDING_HOD_REVIEW' OR EXISTS(SELECT FROM application_review_tasks t WHERE t.application_id=a.id AND t.required_role='HOD') AND NOT EXISTS(SELECT FROM application_review_tasks t WHERE t.application_id=a.id AND t.required_role='DRC_HEAD')) direct_review,held.id AS certificate_id,held.status AS certificate_status,part.enrolled_on,part.actual_exam
 FROM nptel_applications a JOIN staff_members s ON s.id=a.staff_id JOIN course_offerings o ON o.id=a.offering_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN departments dep ON dep.id=a.responsible_department_id JOIN academic_years y ON y.id=a.academic_year_id
 LEFT JOIN certificate_submissions held ON held.application_id=a.id LEFT JOIN course_participations part ON part.application_id=a.id LEFT JOIN course_metadata_versions meta ON meta.offering_id=o.id AND meta.version=o.metadata_version
 LEFT JOIN completion_deadlines d ON d.application_id=a.id LEFT JOIN quota_reservations r ON r.application_id=a.id WHERE a.id=${byCertificate?'(SELECT application_id FROM certificate_submissions WHERE id=$2)':'$2'} AND case_access($1,a.staff_id,a.responsible_department_id,$3)`,[ctx.actor.id,id,scope]);
 if(row)return row;
 if(scope!=='APPLICATION')throw problem(404,byCertificate?'Certificate unavailable.':'Case unavailable.');
 const history=(await ctx.db.query("SELECT t.details FROM transfer_snapshots t JOIN current_authority r ON r.department_id=t.department_id AND r.role IN ('DRC_HEAD','HOD') WHERE t.application_id=$1 AND r.staff_id=$2 ORDER BY t.recorded_at DESC LIMIT 1",[id,ctx.actor.id])).rows[0];
 if(!history)throw problem(404,'Application unavailable.');return history.details;
}
export function academicRoutes(route:Register){
 for(const path of ['/me','/auth/session'])route('GET',path,async({actor,db})=>({...actor,
  // A HoD or Principal keeps a personal workspace only when an earlier role left records in it.
  personal_record:(await db.query('SELECT EXISTS(SELECT FROM nptel_applications WHERE staff_id=$1) OR EXISTS(SELECT FROM annual_obligations WHERE staff_id=$1 AND applicable) OR EXISTS(SELECT FROM subject_obligations WHERE staff_id=$1 AND applicable) AS held',[actor.id])).rows[0].held}));
 route('GET','/me/permissions',async({actor})=>actor.roles);
 route('GET','/me/academic-years',async({actor,db})=>(await db.query(`SELECT * FROM academic_years y WHERE EXISTS(SELECT FROM current_authority WHERE staff_id=$1 AND role='ADMIN') OR y.status<>'PLANNED' AND (EXISTS(SELECT FROM employment_periods e
 WHERE e.staff_id=$1 AND daterange(e.joining_date,e.separation_date,'[)') && daterange(y.start_date,y.end_date,'[]')) OR EXISTS(SELECT FROM current_authority WHERE staff_id=$1 AND role='PRINCIPAL')) ORDER BY start_date DESC`,[actor.id])).rows);
 route('POST','/offerings/:id/identity',async c=>{
  const b=z.strictObject({expectedCanonicalId:uuid,reference:reason.max(160),reason}).parse(c.req.body);
  return (await c.db.query('SELECT * FROM correct_course_identity($1,$2,$3,$4,$5,$6)',[c.actor.id,c.id,b.expectedCanonicalId,b.reference,b.reason,c.req.id])).rows[0];
 });
 route('GET','/courses',async({db,query})=>(await db.query(`SELECT o.*,c.title,m.payload->>'category' AS category,CASE WHEN o.start_date>today() THEN 'Upcoming' WHEN o.end_date<today() THEN 'Ended' WHEN o.start_date<=today() AND o.end_date>=today() THEN 'In progress' ELSE 'Dates unannounced' END AS schedule_status FROM course_offerings o JOIN canonical_courses c ON c.id=o.canonical_id LEFT JOIN course_metadata_versions m ON m.offering_id=o.id AND m.version=o.metadata_version WHERE position(lower($1) in lower(c.title))>0 ORDER BY c.title,o.external_id,o.id`,[query.search||''])).rows);
 route('GET','/offerings/:id',async({db,id})=>{const row=(await db.query("SELECT o.*,c.title,c.identity_reference,m.payload-'raw' AS metadata FROM course_offerings o JOIN canonical_courses c ON c.id=o.canonical_id JOIN course_metadata_versions m ON m.offering_id=o.id AND m.version=o.metadata_version WHERE o.id=$1",[id])).rows[0];if(!row)throw problem(404,'Offering unavailable.');return row;});
 route('GET','/applications',async({actor,db,query})=>(await db.query(`SELECT a.*,c.title,o.weeks,o.external_id,o.scheduled_exam,d.effective_date,d.effective_date-today() completion_days,o.scheduled_exam-today() exam_days,p.enrolled_on,p.actual_exam,cert.id certificate_id,cert.status certificate_status,cert.submitted_at certificate_submitted_at,
  (SELECT x.id FROM extension_requests x WHERE x.application_id=a.id AND x.status='PENDING') pending_extension,y.start_date AS year_start,s.name applicant,s.employee_id,(a.status='PENDING_HOD_REVIEW' OR EXISTS(SELECT FROM application_review_tasks t WHERE t.application_id=a.id AND t.required_role='HOD') AND NOT EXISTS(SELECT FROM application_review_tasks t WHERE t.application_id=a.id AND t.required_role='DRC_HEAD')) direct_review,last_decision('application',a.id) decision FROM nptel_applications a JOIN canonical_courses c ON c.id=a.canonical_id JOIN course_offerings o ON o.id=a.offering_id JOIN academic_years y ON y.id=a.academic_year_id LEFT JOIN completion_deadlines d ON d.application_id=a.id JOIN staff_members s ON s.id=a.staff_id
  LEFT JOIN course_participations p ON p.application_id=a.id LEFT JOIN certificate_submissions cert ON cert.application_id=a.id WHERE `+authoritySQL+
 " AND ($2::uuid IS NULL OR a.academic_year_id=$2) AND ($3::boolean=false OR a.staff_id=$1) ORDER BY a.created_at DESC",[actor.id,query.year?uuid.parse(query.year):null,query.scope==='personal'])).rows);
 route('GET','/applications/:id',ctx=>visibleApplication(ctx));
 route('GET','/applications/:id/timeline',async ctx=>{
  const [app,{rows}]=await Promise.all([visibleApplication(ctx),ctx.db.query("SELECT h.event,h.actor_role,h.reason,h.recorded_at,h.department_id,s.name actor FROM audit_events h LEFT JOIN staff_members s ON s.id=h.actor_id WHERE h.resource='application' AND h.resource_id=$1 ORDER BY h.recorded_at",[ctx.id])]);
  if(app.historical)return (await ctx.db.query('SELECT timeline FROM transfer_snapshots WHERE application_id=$1 AND department_id=$2 ORDER BY recorded_at DESC LIMIT 1',[ctx.id,ctx.actor.department_id])).rows[0].timeline;
  return rows;
 });
 route('POST','/applications/drafts',async ctx=>{
  const b=z.strictObject({offeringId:uuid,academicYearId:uuid,purpose:reason,shareScores:z.boolean(),emerging:z.boolean().default(false)}).parse(ctx.req.body);
  if(!ctx.actor.department_id || !ctx.actor.roles.some((r:string)=>['DRC_HEAD','FACULTY'].includes(r)))throw problem(403,'A current Faculty or DRC appointment is required.');
  const {rows:[row]}=await ctx.db.query(`INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores,emerging)
  SELECT $1,$2,o.id,o.canonical_id,$3,$3,y.id,$6,$7,$8 FROM course_offerings o JOIN academic_years y ON y.id=$5 AND y.status='ACTIVE' AND today() BETWEEN y.start_date AND y.end_date WHERE o.id=$4 RETURNING *`,
  [ctx.actor.id,ctx.actor.employment_id,ctx.actor.department_id,b.offeringId,b.academicYearId,b.purpose,b.shareScores,b.emerging]);
  if(!row)throw problem(422,'Applications open only in the active academic year. Ask your Admin to add or activate the current year.');return row;
 });
 route('POST','/applications/:id/submit',async ctx=>{const b=z.strictObject({expectedVersion:version}).parse(ctx.req.body);return (await ctx.db.query('SELECT * FROM submit_application($1,$2,$3,$4)',[ctx.actor.id,ctx.id,b.expectedVersion,ctx.req.id])).rows[0];});
 route('POST','/applications/:id/decisions',async ctx=>{const b=z.strictObject({decision:z.enum(['APPROVE','REJECT']),reason,expectedVersion:version}).parse(ctx.req.body);return (await ctx.db.query('SELECT * FROM decide_application($1,$2,$3,$4,$5,$6)',[ctx.actor.id,ctx.id,b.expectedVersion,b.decision,b.reason,ctx.req.id])).rows[0];});
 route('POST','/applications/:id/extensions',async ctx=>{const b=z.strictObject({requestedDate:date,reason,expectedVersion:version}).parse(ctx.req.body);return (await ctx.db.query('SELECT * FROM request_extension($1,$2,$3,$4,$5,$6)',[ctx.actor.id,ctx.id,b.expectedVersion,b.requestedDate,b.reason,ctx.req.id])).rows[0];});
 route('POST','/extensions/:id/decision',async ctx=>{const b=z.strictObject({decision:z.enum(['APPROVE','REJECT']),authorizedDate:date.nullable(),reason,expectedVersion:version}).parse(ctx.req.body);return (await ctx.db.query('SELECT * FROM decide_extension($1,$2,$3,$4,$5,$6,$7)',[ctx.actor.id,ctx.id,b.expectedVersion,b.decision==='APPROVE',b.authorizedDate,b.reason,ctx.req.id])).rows[0];});
 for(const [path,table] of [['certificates','certificate_submissions'],['extensions','extension_requests']]){
  const authoritySQL=path==='certificates'?"case_access($1,a.staff_id,a.responsible_department_id,'CERTIFICATE')":"case_access($1,a.staff_id,a.responsible_department_id,'EXTENSION')";
  route('GET','/'+path,async({actor,db,query})=>(await db.query('SELECT x.*,c.title,a.staff_id,a.responsible_department_id,s.name applicant,s.employee_id,d.effective_date FROM '+table+' x JOIN nptel_applications a ON a.id=x.application_id JOIN staff_members s ON s.id=a.staff_id JOIN canonical_courses c ON c.id=a.canonical_id LEFT JOIN completion_deadlines d ON d.application_id=a.id WHERE '+authoritySQL+' AND ($2::uuid IS NULL OR a.academic_year_id=$2) AND (NOT $3::boolean OR a.staff_id=$1) ORDER BY x.status NOT IN (\'PENDING\',\'PENDING_VERIFICATION\'),x.'+(path==='certificates'?'submitted_at':'requested_at')+' DESC,x.id',[actor.id,query.year?uuid.parse(query.year):null,query.scope==='personal'])).rows);
  route('GET','/'+path+'/:id',async ctx=>{const {rows:[row]}=await ctx.db.query('SELECT x.*,a.staff_id<>$1 AND EXISTS(SELECT FROM reviewer($1,a.responsible_department_id,ARRAY[\'DRC_HEAD\',\'HOD\']::role_code[],$3)) AS may_review,t.title,a.staff_id,a.responsible_department_id,a.academic_year_id,a.status application_status,o.external_id,o.scheduled_exam,s.name applicant,s.employee_id,s.designation,d.effective_date,d.effective_date-today() completion_days,last_decision(\''+(path==='certificates'?'certificate':'extension')+'\',x.id) decision FROM '+table+' x JOIN nptel_applications a ON a.id=x.application_id JOIN staff_members s ON s.id=a.staff_id JOIN canonical_courses t ON t.id=a.canonical_id JOIN course_offerings o ON o.id=a.offering_id JOIN completion_deadlines d ON d.application_id=a.id WHERE '+authoritySQL+' AND x.id=$2',[ctx.actor.id,ctx.id,path==='certificates'?'CERTIFICATE':'EXTENSION']);if(!row)throw problem(404,'Record unavailable.');return row;});
 }
 route('GET','/me/compliance/annual',async({actor,db})=>(await db.query('SELECT p.*,y.start_date,y.end_date FROM annual_progress p JOIN academic_years y ON y.id=p.academic_year_id WHERE staff_id=$1 ORDER BY start_date DESC',[actor.id])).rows);
 route('GET','/me/compliance/subjects',async({actor,db})=>(await db.query('SELECT p.*,p.deadline-today() AS remaining_days,s.name FROM subject_progress p JOIN canonical_subjects s ON s.id=p.subject_id WHERE p.staff_id=$1 ORDER BY deadline',[actor.id])).rows);
 route('GET','/notifications',async({actor,db})=>(await db.query('SELECT * FROM recipient_notifications WHERE staff_id=$1 ORDER BY created_at DESC',[actor.id])).rows);
 route('POST','/notifications/:id/read',async ctx=>{const {rows:[row]}=await ctx.db.query('UPDATE notifications SET read_at=coalesce(read_at,now()) WHERE id=$1 AND staff_id=$2 AND id IN (SELECT notification_id FROM notification_deliveries) RETURNING *',[ctx.id,ctx.actor.id]);if(!row)throw problem(404,'Notification unavailable.');return row;});
 route('GET','/departments/:id/offering-quotas',async ctx=>{
  if(!ctx.actor.roles.includes('PRINCIPAL') && !oversees(ctx.actor,ctx.id))throw problem(403,'Departmental quota access required.');
  return (await ctx.db.query('SELECT q.*,c.title FROM quota_usage q JOIN course_offerings o ON o.id=q.offering_id JOIN canonical_courses c ON c.id=o.canonical_id WHERE q.department_id=$1 ORDER BY c.title',[ctx.id])).rows;
 });
 route('PATCH','/departments/:id/quota-policy',async ctx=>{
  const b=z.strictObject({academicYearId:uuid,newLimit:z.number().int().nonnegative(),expectedVersion:z.number().int().nonnegative(),reason}).parse(ctx.req.body);
  const auth=(await ctx.db.query("SELECT * FROM reviewer($1,$2,ARRAY['HOD']::role_code[],'QUOTA')",[ctx.actor.id,ctx.id])).rows[0];
  if(!auth)throw problem(403,'Current HoD quota authority is required.');
  const {rows:[old]}=await ctx.db.query('SELECT * FROM department_quota_policies WHERE department_id=$1 AND academic_year_id=$2 FOR UPDATE',[ctx.id,b.academicYearId]);
  if((old?.version??0)!==b.expectedVersion)throw problem(409,'Refresh the quota policy.');
  const {rows:[row]}=await ctx.db.query('INSERT INTO department_quota_policies(department_id,academic_year_id,seat_limit) VALUES($1,$2,$3) ON CONFLICT(department_id,academic_year_id) DO UPDATE SET seat_limit=excluded.seat_limit,version=department_quota_policies.version+1 RETURNING *',[ctx.id,b.academicYearId,b.newLimit]);
  await ctx.db.query("SELECT record_event($1,'HOD',$2,$3,'quota-policy',$4,'REVISED',$5,$6,$7,$8)",[ctx.actor.id,auth.appointment_id,ctx.id,row.id,JSON.stringify(old??null),JSON.stringify(row),b.reason,ctx.req.id]);return row;
 });
 route('GET','/departments/:id/quota-policy',async ctx=>{
  if(ctx.id!==ctx.actor.department_id && !ctx.actor.roles.includes('PRINCIPAL'))throw problem(403,'Department unavailable.');
  return (await ctx.db.query('SELECT * FROM department_quota_policies WHERE department_id=$1 AND academic_year_id=$2',[ctx.id,uuid.parse(ctx.query.year)])).rows[0]??null;
 });
}
