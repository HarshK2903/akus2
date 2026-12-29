import {z} from 'zod';
import {requireAdmin,problem} from './auth.ts';
import {audit,date,version,reason,uuid,type Register} from './routes.ts';
import {permittedRecords,visibleApplication} from './academic.ts';
export function lifecycleRoutes(route:Register){
 route('PATCH','/employment-periods/:id',async c=>{
  requireAdmin(c.actor);
  const b=z.strictObject({expectedVersion:version,joiningDate:date,separationDate:date.nullable(),source:reason}).parse(c.req.body);
  return (await c.db.query('SELECT * FROM correct_employment_period($1,$2,$3,$4,$5,$6,$7)',[c.actor.id,c.id,b.expectedVersion,b.joiningDate,b.separationDate,b.source,c.req.id])).rows[0];
 });
 route('POST','/staff/:id/appointments',async c=>{
  requireAdmin(c.actor);const b=z.strictObject({role:z.enum(['ADMIN','PRINCIPAL','HOD','DRC_HEAD','FACULTY']),departmentId:uuid.nullable(),startDate:date,endDate:date.nullable(),source:reason}).parse(c.req.body);
  return (await c.db.query('SELECT * FROM change_appointment($1,$2,$3,$4,$5,$6,$7,$8)',[c.actor.id,c.id,b.role,b.departmentId,b.startDate,b.endDate,b.source,c.req.id])).rows[0];
 });
 route('POST','/delegations',async c=>{
  requireAdmin(c.actor);const b=z.strictObject({appointmentId:uuid,delegateId:uuid,startDate:date,endDate:date,actions:z.array(z.enum(['APPLICATION','CERTIFICATE','EXTENSION','QUOTA','CORRECTION','SEPARATION'])).min(1),reason}).parse(c.req.body);
  return (await c.db.query('SELECT * FROM make_delegation($1,$2,$3,$4,$5,$6,$7,$8)',[c.actor.id,b.appointmentId,b.delegateId,b.startDate,b.endDate,b.actions,b.reason,c.req.id])).rows[0];
 });
 for(const [path,table,record] of [['appointments','role_appointments','appointment'],['delegations','authority_delegations','delegation']]){
  route('POST','/'+path+'/:id/revoke',async c=>{
   requireAdmin(c.actor);const b=z.strictObject({reason}).parse(c.req.body);
   const {rows:[prior]}=await c.db.query('SELECT * FROM '+table+' WHERE id=$1 FOR UPDATE',[c.id]);
   if(!prior||prior.staff_id===c.actor.id)throw problem(403,'Independent authority administration required.');
   const update=path==='appointments'?"SET end_date=greatest(start_date,today()) WHERE id=$1 AND (end_date IS NULL OR end_date>today())":"SET revoked_at=clock_timestamp() WHERE id=$1 AND revoked_at IS NULL";
   const {rows:[row]}=await c.db.query('UPDATE '+table+' '+update+' RETURNING *',[c.id]);if(!row)throw problem(409,'Authority already ended.');
   await c.db.query('SELECT reassess_obligations($1),route_unreviewable_applications()',[prior.staff_id]);
   await audit(c,record,row,'REVOKED',b.reason,prior);return row;
  });
 }
 route('POST','/staff/:id/separation',async c=>{const b=z.strictObject({effectiveDate:date,expectedVersion:version,reason}).parse(c.req.body);return (await c.db.query('SELECT * FROM separate_staff($1,$2,$3,$4,$5,$6)',[c.actor.id,c.id,b.effectiveDate,b.expectedVersion,b.reason,c.req.id])).rows[0];});
 route('POST','/staff/:id/employment',async c=>{
  requireAdmin(c.actor);const b=z.strictObject({joiningDate:date,source:reason,departmentId:uuid,role:z.enum(['FACULTY','DRC_HEAD','HOD','PRINCIPAL','ADMIN']).default('FACULTY')}).parse(c.req.body);
  if(c.actor.id===c.id)throw problem(403,'An independent Admin must record your employment.');
  if(!(await c.db.query('SELECT FROM departments WHERE id=$1 AND NOT archived',[b.departmentId])).rowCount)throw problem(422,'Select an active department.');
  const {rows:[e]}=await c.db.query('INSERT INTO employment_periods(staff_id,joining_date,source) VALUES($1,$2,$3) RETURNING *',[c.id,b.joiningDate,b.source]);
  await c.db.query('INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES($1,$2,$3,$4,$5)',[c.id,e.id,b.departmentId,b.joiningDate,b.source]);
  await c.db.query('INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES($1,$2,$3,$4,$5,$6)',[c.id,e.id,b.role,['ADMIN','PRINCIPAL'].includes(b.role)?null:b.departmentId,b.joiningDate,b.source]);
  await c.db.query('SELECT reconcile_obligations()');
  await audit(c,'employment',e,'REJOINED',b.source);return e;
 });
 route('GET','/staff/:id/department-history',async c=>{requireAdmin(c.actor);return (await c.db.query('SELECT d.*,p.name department FROM department_assignments d JOIN departments p ON p.id=d.department_id WHERE staff_id=$1 ORDER BY start_date',[c.id])).rows;});
 route('GET','/staff/:id/appointments',async c=>{requireAdmin(c.actor);return (await c.db.query('SELECT * FROM role_appointments WHERE staff_id=$1 ORDER BY start_date',[c.id])).rows;});
 route('PATCH','/applications/:id/draft',async c=>{
  const b=z.strictObject({purpose:reason,shareScores:z.boolean(),emerging:z.boolean(),expectedVersion:version}).parse(c.req.body);
  const {rows:[row]}=await c.db.query("UPDATE nptel_applications SET purpose=$3,share_scores=$4,emerging=$5,version=version+1 WHERE id=$1 AND staff_id=$2 AND status='DRAFT' AND version=$6 RETURNING *",[c.id,c.actor.id,b.purpose,b.shareScores,b.emerging,b.expectedVersion]);if(!row)throw problem(409,'Draft changed or unavailable.');return row;
 });
 route('POST','/applications/:id/withdraw',async c=>{const b=z.strictObject({reason,expectedVersion:version}).parse(c.req.body);return (await c.db.query('SELECT * FROM request_withdrawal($1,$2,$3,$4,$5)',[c.actor.id,c.id,b.expectedVersion,b.reason,c.req.id])).rows[0];});
 for(const [path,table] of [['participation','course_participations'],['deadline','completion_deadlines'],['quota','quota_reservations']]){
  route('GET','/applications/:id/'+path,async c=>{return (await permittedRecords(c,'Current record unavailable.','SELECT * FROM '+table+' WHERE application_id=$1'))[0]??null;});
 }
 route('POST','/applications/:id/participation-update',async c=>{
  const a=await visibleApplication(c);if(a.staff_id!==c.actor.id||a.status!=='APPROVED'||a.attempt_closed)throw problem(403,'An open approved personal application is required.');
  const b=z.strictObject({enrolledOn:date.nullable(),examRegistered:z.boolean(),actualExam:date.nullable(),expectedVersion:version,reason}).parse(c.req.body);
  const {rows:[prior]}=await c.db.query('SELECT * FROM course_participations WHERE application_id=$1 AND version=$2 FOR UPDATE',[c.id,b.expectedVersion]);if(!prior)throw problem(409,'Refresh participation details.');
  const {rows:[row]}=await c.db.query('UPDATE course_participations SET enrolled_on=$2,exam_registered=$3,actual_exam=$4,version=version+1 WHERE application_id=$1 AND ($2::date IS NULL OR $2<=today()) AND ($4::date IS NULL OR $4<=today()) RETURNING *',[c.id,b.enrolledOn,b.examRegistered,b.actualExam]);
  if(!row)throw problem(422,'Actual enrollment and examination dates cannot be in the future.');
  await c.db.query("SELECT record_event($1,NULL,NULL,$2,'application',$3,'PARTICIPATION_DECLARED',$4,$5,$6,$7)",[c.actor.id,a.responsible_department_id,a.id,JSON.stringify(prior),JSON.stringify(row),b.reason,c.req.id]);return row;
 });
 route('GET','/withdrawal-reviews',async c=>(await c.db.query("SELECT w.*,course.title,a.staff_id,s.name applicant,s.employee_id,last_decision('withdrawal',w.id) decision FROM withdrawal_reviews w JOIN nptel_applications a ON a.id=w.application_id JOIN staff_members s ON s.id=a.staff_id JOIN canonical_courses course ON course.id=a.canonical_id WHERE EXISTS(SELECT FROM reviewer($1,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'APPLICATION')) ORDER BY w.status<>'PENDING',w.requested_on DESC,w.id",[c.actor.id])).rows);
 route('POST','/withdrawal-reviews/:id/decision',async c=>{
  const b=z.strictObject({release:z.boolean(),commencement:date,expectedVersion:version,reason}).parse(c.req.body);
  return (await c.db.query('SELECT * FROM resolve_withdrawal($1,$2,$3,$4,$5,$6,$7)',[c.actor.id,c.id,b.expectedVersion,b.release,b.commencement,b.reason,c.req.id])).rows[0];
 });
 route('PATCH','/offering-quotas/:id',async c=>{
  const b=z.strictObject({newLimit:z.number().int().nonnegative(),expectedVersion:version,reason}).parse(c.req.body);
  const {rows:[q]}=await c.db.query('SELECT * FROM department_offering_quotas WHERE id=$1 FOR UPDATE',[c.id]);if(!q)throw problem(404,'Quota unavailable.');
  const {rows:[auth]}=await c.db.query("SELECT * FROM reviewer($1,$2,ARRAY['HOD']::role_code[],'QUOTA')",[c.actor.id,q.department_id]);if(!auth)throw problem(403,'Current departmental quota authority required.');
  if(q.version!==b.expectedVersion)throw problem(409,'Refresh the offering quota.');
  const {rows:[row]}=await c.db.query('UPDATE department_offering_quotas SET seat_limit=$2,version=version+1 WHERE id=$1 RETURNING *',[c.id,b.newLimit]);
  await c.db.query("SELECT record_event($1,'HOD',$2,$3,'quota',$4,'REVISED',$5,$6,$7,$8)",[c.actor.id,auth.appointment_id,q.department_id,q.id,JSON.stringify(q),JSON.stringify(row),b.reason,c.req.id]);return row;
 });
}
