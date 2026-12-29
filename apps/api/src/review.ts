import {z} from 'zod';
import {reason,uuid,version,date,type Register,type Context} from './routes.ts';
import {problem} from './auth.ts';
import {visibleApplication} from './academic.ts';
import {certificateAddress} from '../../../packages/policy/src/policy.ts';
export async function certificateCase(ctx:Context){
 const [{rows:[c]},a]=await Promise.all([ctx.db.query('SELECT * FROM certificate_submissions WHERE id=$1',[ctx.id]),visibleApplication(ctx,ctx.id,'CERTIFICATE',true)]);if(a.historical)throw problem(403,'Evidence belongs to the current department.');
 return {a,c};
}
async function reviewAuthority(ctx:Context,department:string,owner:string,action:string){
 const {rows:[r]}=await ctx.db.query('SELECT * FROM reviewer($1,$2,ARRAY[\'DRC_HEAD\',\'HOD\']::role_code[],$3)',[ctx.actor.id,department,action]);
 if(!r||ctx.actor.id===owner)throw problem(403,'Independent current departmental reviewer required.');return r;
}
export function reviewRoutes(route:Register){
 route('GET','/certificates/:id/subject-mappings',async ctx=>{
  return (await Promise.all([ctx.db.query(`SELECT s.id obligation_id,t.name,s.start_date,s.deadline,p.satisfied,m.active,m.reason FROM subject_obligations s JOIN canonical_subjects t ON t.id=s.subject_id JOIN subject_progress p ON p.id=s.id LEFT JOIN certificate_subject_mappings m ON m.obligation_id=s.id AND m.certificate_id=$1 JOIN nptel_applications a ON a.staff_id=s.staff_id AND a.employment_id=s.employment_id JOIN certificate_submissions c ON c.application_id=a.id WHERE c.id=$1 ORDER BY s.deadline,t.name`,[ctx.id]),certificateCase(ctx)]))[0].rows;
 });
 // The owner and the reviewers see every review action with its reason.
 route('GET','/certificates/:id/timeline',async ctx=>(await Promise.all([ctx.db.query("SELECT h.event,h.reason,h.actor_role,s.name actor,h.recorded_at FROM audit_events h LEFT JOIN staff_members s ON s.id=h.actor_id WHERE h.resource='certificate' AND h.resource_id=$1 ORDER BY h.recorded_at",[ctx.id]),certificateCase(ctx)]))[0].rows);
 route('POST','/certificates/:id/subject-mappings',async ctx=>{
  const b=z.strictObject({obligationId:uuid,active:z.boolean(),reason,expectedVersion:version}).parse(ctx.req.body);
  return (await ctx.db.query('SELECT * FROM amend_mapping($1,$2,$3,$4,$5,$6,$7)',[ctx.actor.id,ctx.id,b.obligationId,b.active,b.reason,b.expectedVersion,ctx.req.id])).rows[0];
 });
 route('POST','/certificates/:id/correct',async ctx=>{
  const b=z.strictObject({fileId:uuid.optional(),holder:reason,title:reason,score:z.number().min(0).max(100).multipleOf(0.01),classification:z.enum(['PASS','ELITE','ELITE_SILVER','ELITE_GOLD']),verificationUrl:z.url(),actualExam:date,issuedOn:date,reason,expectedVersion:version,
  checks:z.strictObject({authenticity:z.literal(true),name:z.literal(true),course:z.literal(true),score:z.literal(true),classification:z.literal(true),timeliness:z.literal(true),scoreSharing:z.enum(['CONFIRMED','ISSUE','UNAVAILABLE'])}),mappings:z.array(z.strictObject({obligation_id:uuid,reason}))}).parse(ctx.req.body);
  let link;try{link=certificateAddress(b.verificationUrl);}catch{throw problem(422,'Use the official certificate verification link.');}
  const {a,c}=await certificateCase(ctx);const authority=await reviewAuthority(ctx,a.responsible_department_id,a.staff_id,'CERTIFICATE');
  if(c.version!==b.expectedVersion)throw problem(409,'Refresh the reviewed evidence.');
  const {rows:[v]}=await ctx.db.query('SELECT * FROM certificate_versions WHERE certificate_id=$1 AND version=$2',[c.id,c.evidence_version]);
  const ver=c.evidence_version+1;
  await ctx.db.query('INSERT INTO certificate_versions(certificate_id,version,file_id,verification_url,holder,title,score,classification,actual_exam,issued_on,reason,recorded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[c.id,ver,b.fileId??v.file_id,link,b.holder,b.title,b.score,b.classification,b.actualExam,b.issuedOn,b.reason,ctx.actor.id]);
  await ctx.db.query('UPDATE annual_compliance_credits SET active=false WHERE certificate_id=$1',[c.id]);await ctx.db.query('UPDATE certificate_subject_mappings SET active=false WHERE certificate_id=$1',[c.id]);
  await ctx.db.query("UPDATE certificate_submissions SET evidence_version=$2,status='PENDING_VERIFICATION' WHERE id=$1",[c.id,ver]);
  const {rows:[corrected]}=await ctx.db.query('SELECT * FROM decide_certificate($1,$2,$3,true,$4,$5,$6,$7)',[ctx.actor.id,c.id,c.version,JSON.stringify(b.checks),JSON.stringify(b.mappings),b.reason,ctx.req.id]);
  await ctx.db.query("SELECT record_event($1,$2,$3,$4,'certificate',$5,'EVIDENCE_CORRECTED',$6,$7,$8,$9)",[ctx.actor.id,authority.actor_role,authority.appointment_id,a.responsible_department_id,c.id,JSON.stringify(c),JSON.stringify(corrected),b.reason,ctx.req.id]);
  return corrected;
 });
 route('GET','/prior-outcome-reviews',async ctx=>(await ctx.db.query("SELECT p.*,c.title,s.name applicant,s.employee_id,last_decision('prior-outcome',p.id) decision FROM prior_course_outcome_reviews p JOIN staff_members s ON s.id=p.staff_id JOIN canonical_courses c ON c.id=p.canonical_id WHERE p.staff_id=$1 OR EXISTS(SELECT FROM reviewer($1,p.department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION')) ORDER BY p.status<>'PENDING',p.created_at DESC",[ctx.actor.id])).rows);
 route('POST','/prior-outcome-reviews',async ctx=>{
  const b=z.strictObject({canonicalId:uuid,applicationId:uuid.nullable(),claim:reason,source:reason}).parse(ctx.req.body);
  if(!ctx.actor.department_id)throw problem(403,'Current department required.');
  if(b.applicationId){const a=await visibleApplication(ctx,b.applicationId);if(a.staff_id!==ctx.actor.id || a.canonical_id!==b.canonicalId)throw problem(422,'Application must match your course and identity.');}
  if((await ctx.db.query("SELECT FROM prior_course_outcome_reviews WHERE staff_id=$1 AND canonical_id=$2 AND status='PENDING'",[ctx.actor.id,b.canonicalId])).rowCount)throw problem(409,'A review of your earlier outcome for this course is already waiting in your department.');
  return (await ctx.db.query('INSERT INTO prior_course_outcome_reviews(staff_id,canonical_id,application_id,department_id,claim,source) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[ctx.actor.id,b.canonicalId,b.applicationId,ctx.actor.department_id,b.claim,b.source])).rows[0];
 });
 route('POST','/prior-outcome-reviews/:id/decision',async ctx=>{
  const b=z.strictObject({outcome:z.enum(['VERIFIED_FAILURE','VERIFIED_UNCERTIFIED','VERIFIED_CERTIFICATE','REJECTED']),reason,expectedVersion:version,officialVerificationUrl:z.url().optional()}).parse(ctx.req.body);
  const {rows:[p]}=await ctx.db.query('SELECT * FROM prior_course_outcome_reviews WHERE id=$1 FOR UPDATE',[ctx.id]);if(!p)throw problem(404,'Prior review unavailable.');
  const auth=await reviewAuthority(ctx,p.department_id,p.staff_id,'APPLICATION');
  if(p.version!==b.expectedVersion || p.status===b.outcome || !['PENDING','VERIFIED_FAILURE','VERIFIED_UNCERTIFIED','VERIFIED_CERTIFICATE'].includes(p.status))throw problem(409,p.status===b.outcome?'This outcome is already recorded.':'This review changed. The latest record is shown.');
  if(b.outcome==='VERIFIED_CERTIFICATE'){try{certificateAddress(b.officialVerificationUrl||'');}catch{throw problem(422,'A genuine official verification link is required.');}
    const affected=(await ctx.db.query("SELECT * FROM nptel_applications WHERE staff_id=$1 AND canonical_id=$2 AND id IS DISTINCT FROM $3 AND status IN ('APPROVED','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW') AND ($3::uuid IS NULL OR created_at>(SELECT created_at FROM nptel_applications WHERE id=$3)) FOR UPDATE",[p.staff_id,p.canonical_id,p.application_id])).rows;
    for(const a of affected){
      await ctx.db.query('SELECT * FROM suspend_repeat_recognition($1,$2,$3,$4,$5)',[a.id,p.id,ctx.actor.id,b.reason,ctx.req.id]);
    }
  }
  if(p.application_id && ['VERIFIED_FAILURE','VERIFIED_UNCERTIFIED'].includes(b.outcome)){
   if((await ctx.db.query("SELECT FROM certificate_submissions WHERE application_id=$1 AND status='VERIFIED'",[p.application_id])).rowCount)throw problem(409,'A verified certificate already exists.');
   await ctx.db.query("UPDATE nptel_applications SET attempt_closed=true,version=version+1 WHERE id=$1 AND status='APPROVED'",[p.application_id]);
  }
  const {rows:[row]}=await ctx.db.query('UPDATE prior_course_outcome_reviews SET status=$2,version=version+1 WHERE id=$1 RETURNING *',[p.id,b.outcome]);
  await ctx.db.query("SELECT record_event($1,$2,$3,$4,'prior-outcome',$5,$6,$7,$8,$9,$10)",[ctx.actor.id,auth.actor_role,auth.appointment_id,p.department_id,p.id,b.outcome,JSON.stringify(p),JSON.stringify({...row,officialVerificationUrl:b.officialVerificationUrl}),b.reason,ctx.req.id]);return row;
 });
 route('GET','/integrity-reviews',async ctx=>(await ctx.db.query("SELECT i.*,a.staff_id,c.title,s.name applicant,s.employee_id,last_decision('integrity',i.id) decision FROM integrity_reviews i JOIN nptel_applications a ON a.id=i.application_id JOIN canonical_courses c ON c.id=a.canonical_id JOIN staff_members s ON s.id=a.staff_id WHERE EXISTS(SELECT FROM reviewer($1,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION')) ORDER BY i.status<>'PENDING',s.name,i.id",[ctx.actor.id])).rows);
 route('POST','/integrity-reviews/:id/decision',async ctx=>{
  const b=z.strictObject({uphold:z.boolean(),reason,expectedVersion:version}).parse(ctx.req.body);
  return (await ctx.db.query('SELECT * FROM resolve_integrity($1,$2,$3,$4,$5,$6)',[ctx.actor.id,ctx.id,b.expectedVersion,b.uphold,b.reason,ctx.req.id])).rows[0];
 });
 route('GET','/separation-cases',async ctx=>(await ctx.db.query("SELECT s.*,a.staff_id,c.title,p.name applicant,p.employee_id,last_decision('separation-case',s.id) decision FROM separation_cases s JOIN nptel_applications a ON a.id=s.application_id JOIN staff_members p ON p.id=a.staff_id JOIN canonical_courses c ON c.id=a.canonical_id WHERE EXISTS(SELECT FROM reviewer($1,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'SEPARATION')) ORDER BY s.status<>'PENDING',s.separation_date DESC,s.id",[ctx.actor.id])).rows);
 route('POST','/separation-cases/:id/decision',async ctx=>{
  const b=z.strictObject({release:z.boolean(),reason,expectedVersion:version}).parse(ctx.req.body);
  const {rows:[s]}=await ctx.db.query('SELECT s.*,a.staff_id,a.responsible_department_id FROM separation_cases s JOIN nptel_applications a ON a.id=s.application_id WHERE s.id=$1 FOR UPDATE OF s',[ctx.id]);if(!s)throw problem(404,'Case unavailable.');
  const auth=await reviewAuthority(ctx,s.responsible_department_id,s.staff_id,'SEPARATION');
  if(s.status!=='PENDING'||s.version!==b.expectedVersion)throw problem(409,'This case has already been decided.');
  const {rows:[row]}=await ctx.db.query('UPDATE separation_cases SET status=$2,version=version+1 WHERE id=$1 RETURNING *',[ctx.id,b.release?'RELEASED':'RETAINED']);
  await ctx.db.query('UPDATE quota_reservations SET state=$2,changed_at=now() WHERE application_id=$1',[s.application_id,b.release?'RELEASED':'CONSUMED']);
  await ctx.db.query("SELECT record_event($1,$2,$3,$4,'separation-case',$5,$6,$7,$8,$9,$10)",[ctx.actor.id,auth.actor_role,auth.appointment_id,s.responsible_department_id,s.id,row.status,JSON.stringify(s),JSON.stringify(row),b.reason,ctx.req.id]);return row;
 });
}
