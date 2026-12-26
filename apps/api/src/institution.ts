import {z} from 'zod';
import {audit,date,reason,uuid,version,type Register,type Context} from './routes.ts';
import {problem,requireAdmin} from './auth.ts';
export const officialEmail=z.string().trim().toLowerCase().pipe(z.email('Enter a valid official email address.').endsWith('@cmrit.ac.in','Use an official @cmrit.ac.in email address.'));
export const rosterEntry=z.strictObject({employeeId:reason.max(80),name:reason.max(200),email:officialEmail,designation:reason.max(120),departmentId:uuid,joiningDate:date,source:reason,role:z.enum(['FACULTY','DRC_HEAD','HOD','PRINCIPAL','ADMIN'])});
export async function addStaff(ctx:Context,entry:z.infer<typeof rosterEntry>){
 const {db}=ctx;
 const {rows:[dept]}=await db.query('SELECT id FROM departments WHERE id=$1 AND NOT archived',[entry.departmentId]);
 if(!dept)throw problem(422,'Select an active department.');
 const {rows:[staff]}=await db.query('INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES($1,$2,$3,$4) RETURNING *',[entry.employeeId,entry.name,entry.email,entry.designation]);
 const {rows:[emp]}=await db.query('INSERT INTO employment_periods(staff_id,joining_date,source) VALUES($1,$2,$3) RETURNING id',[staff.id,entry.joiningDate,entry.source]);
 await db.query('INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES($1,$2,$3,$4,$5)',[staff.id,emp.id,dept.id,entry.joiningDate,entry.source]);
 await db.query('INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES($1,$2,$3,$4,$5,$6)',[staff.id,emp.id,entry.role,['ADMIN','PRINCIPAL'].includes(entry.role)?null:dept.id,entry.joiningDate,entry.source]);
 await db.query('SELECT reconcile_obligations()');
 await audit(ctx,'staff',staff,'STAFF_PROVISIONED',entry.source);
 return staff;
}
export function institutionRoutes(route:Register){
 for(const [path,[table,order]] of Object.entries({departments:['departments','name'],subjects:['canonical_subjects','name'],'academic-years':['academic_years','start_date DESC'],
  staff:[`(SELECT s.*,d.name department,e.id IS NOT NULL employed,coalesce((SELECT string_agg(DISTINCT a.role::text,', ') FROM current_authority a WHERE a.staff_id=s.id),'') roles FROM staff_members s LEFT JOIN current_employment e ON e.staff_id=s.id
   LEFT JOIN department_assignments da ON da.employment_id=e.id AND daterange(da.start_date,da.end_date,'[)') @> today() LEFT JOIN departments d ON d.id=da.department_id) records`,'name,employee_id'],'teaching-assignments':[`(SELECT t.*,s.name staff_name,s.employee_id,sub.name subject_name,d.name department_name,y.start_date year_start FROM teaching_assignments t JOIN staff_members s ON s.id=t.staff_id JOIN canonical_subjects sub ON sub.id=t.subject_id JOIN departments d ON d.id=t.department_id JOIN academic_years y ON y.id=t.academic_year_id) records`,'start_date DESC,staff_name'],appointments:[`(SELECT a.*,s.name staff_name,s.employee_id,d.name department_name,today() AS institutional_date FROM role_appointments a JOIN staff_members s ON s.id=a.staff_id LEFT JOIN departments d ON d.id=a.department_id) records`,'staff_name,start_date DESC'],delegations:[`(SELECT a.*,s.name staff_name,(SELECT name FROM staff_members WHERE id=h.staff_id) head_name,s.employee_id,d.name department_name,today() AS institutional_date FROM authority_delegations a JOIN staff_members s ON s.id=a.staff_id JOIN role_appointments h ON h.id=a.appointment_id JOIN departments d ON d.id=h.department_id) records`,'start_date DESC']})){
   route('GET','/'+path,async({actor,db})=>{requireAdmin(actor);return (await db.query('SELECT * FROM '+table+' ORDER BY '+order)).rows;});
   route('GET','/'+path+'/:id',async({actor,db,id})=>{requireAdmin(actor);const {rows:[row]}=await db.query('SELECT * FROM '+table+' WHERE id=$1',[id]);if(!row)throw problem(404,'Record unavailable.');return row;});
 }
 for(const [path,table,record] of [['departments','departments','department'],['subjects','canonical_subjects','subject']]){
   route('POST','/'+path,async ctx=>{
     requireAdmin(ctx.actor);const b=z.strictObject({code:reason.max(40),name:reason.max(200)}).parse(ctx.req.body);
     const {rows:[row]}=await ctx.db.query('INSERT INTO '+table+'(code,name) VALUES($1,$2) RETURNING *',[b.code,b.name]);
     await audit(ctx,record,row,'CREATED','Institutional setup');return row;
   });
   route('PATCH','/'+path+'/:id',async ctx=>{
     requireAdmin(ctx.actor);const b=z.strictObject({name:reason,archived:z.boolean(),expectedVersion:version,reason}).parse(ctx.req.body);
     const {rows:[old]}=await ctx.db.query('SELECT * FROM '+table+' WHERE id=$1 AND version=$2 FOR UPDATE',[ctx.id,b.expectedVersion]);
     if(!old)throw problem(409,'Refresh the record before editing.');
     const {rows:[row]}=await ctx.db.query('UPDATE '+table+' SET name=$2,archived=$3,version=version+1 WHERE id=$1 RETURNING *',[ctx.id,b.name,b.archived]);
     await audit(ctx,record,row,'UPDATED',b.reason,old);return row;
   });
 }
 route('POST','/academic-years',async ctx=>{
   requireAdmin(ctx.actor);const b=z.strictObject({startDate:date,bufferMonths:z.number().int().nonnegative(),reason}).parse(ctx.req.body);
   const {rows:[row]}=await ctx.db.query('INSERT INTO academic_years(start_date,buffer_months) VALUES($1,$2) RETURNING *',[b.startDate,b.bufferMonths]);
   await audit(ctx,'academic-year',row,'PLANNED',b.reason);return row;
 });
 route('PATCH','/academic-years/:id/configuration',async c=>{
   requireAdmin(c.actor);const b=z.strictObject({bufferMonths:z.number().int().nonnegative(),expectedVersion:version,reason}).parse(c.req.body);
   const {rows:[old]}=await c.db.query("SELECT * FROM academic_years WHERE id=$1 AND version=$2 AND status='PLANNED' AND activation_authorized_at IS NULL FOR UPDATE",[c.id,b.expectedVersion]);
   if(!old)throw problem(409,'Buffer configuration requires a current draft year before activation authorization.');
   const {rows:[year]}=await c.db.query('UPDATE academic_years SET buffer_months=$2,version=version+1 WHERE id=$1 RETURNING *',[c.id,b.bufferMonths]);
   await audit(c,'academic-year',year,'CONFIGURED',b.reason,old);return year;
 });
 route('POST','/academic-years/:id/activate',async ctx=>{
   requireAdmin(ctx.actor);const b=z.strictObject({expectedVersion:version,reason}).parse(ctx.req.body);
   const {rows:[year]}=await ctx.db.query('SELECT * FROM authorize_year_activation($1,$2,$3,$4,$5)',[ctx.actor.id,ctx.id,b.expectedVersion,b.reason,ctx.req.id]);
   return year;
 });
 route('POST','/staff',async ctx=>{requireAdmin(ctx.actor);return addStaff(ctx,rosterEntry.parse(ctx.req.body));});
 route('GET','/staff/:id/employment',async ctx=>{requireAdmin(ctx.actor);return (await ctx.db.query('SELECT e.*,daterange(e.joining_date,e.separation_date,\'[)\') @> today() AS active FROM employment_periods e WHERE e.staff_id=$1 ORDER BY e.joining_date',[ctx.id])).rows;});
 route('POST','/teaching-assignments',async ctx=>{
   requireAdmin(ctx.actor);const b=z.strictObject({staffId:uuid,subjectId:uuid,academicYearId:uuid,startDate:date,source:reason}).parse(ctx.req.body);
   const {rows:[row]}=await ctx.db.query(`INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source)
     SELECT e.staff_id,e.id,d.department_id,s.id,y.id,$4,$5 FROM employment_periods e JOIN department_assignments d ON d.employment_id=e.id
     JOIN canonical_subjects s ON s.id=$2 AND NOT s.archived JOIN academic_years y ON y.id=$3 AND $4::date BETWEEN y.start_date AND y.end_date
     WHERE e.staff_id=$1 AND daterange(e.joining_date,e.separation_date,'[)') @> $4::date AND daterange(d.start_date,d.end_date,'[)') @> $4::date RETURNING *`,[b.staffId,b.subjectId,b.academicYearId,b.startDate,b.source]);
   if(!row)throw problem(422,'Check employment, department, subject and academic year for this date.');
   await ctx.db.query('SELECT reconcile_obligations()');await audit(ctx,'teaching-assignment',row,'ASSIGNED',b.source);return row;
 });
 for(const action of ['correct','end']){
  route('POST','/teaching-assignments/:id/'+action,async c=>{
   requireAdmin(c.actor);const b=z.strictObject({expectedVersion:version,subjectId:uuid.optional(),startDate:date.optional(),endDate:date.nullable(),source:reason}).parse(c.req.body);
   return (await c.db.query('SELECT * FROM revise_teaching($1,$2,$3,$4,$5,$6,$7,$8,$9)',[c.actor.id,c.id,b.expectedVersion,action.toUpperCase(),b.subjectId??null,b.startDate??null,b.endDate,b.source,c.req.id])).rows[0];
  });
 }
 route('PATCH','/staff/:id',async c=>{
  requireAdmin(c.actor);const b=z.strictObject({expectedVersion:version,name:reason,employeeId:reason.max(80).optional(),designation:reason,officialEmail,reason}).parse(c.req.body);
  if(c.actor.id===c.id)throw problem(403,'Independent Admin required for official identity changes.');
  const {rows:[old]}=await c.db.query('SELECT * FROM staff_members WHERE id=$1 AND version=$2 FOR UPDATE',[c.id,b.expectedVersion]);if(!old)throw problem(409,'Refresh the staff record.');
  const {rows:[row]}=await c.db.query('UPDATE staff_members SET name=$2,designation=$3,official_email=$4,employee_id=coalesce($5,employee_id),version=version+1 WHERE id=$1 RETURNING *',[c.id,b.name,b.designation,b.officialEmail,b.employeeId??null]);
  if(old.official_email!==row.official_email)await c.db.query('UPDATE sessions SET revoked_at=now() WHERE staff_id=$1 AND revoked_at IS NULL',[row.id]);
  await audit(c,'staff',row,'OFFICIAL_RECORD_CORRECTED',b.reason,old);return row;
 });
 route('POST','/staff/:id/transfers',async ctx=>{
   requireAdmin(ctx.actor);const b=z.strictObject({departmentId:uuid,effectiveDate:date,source:reason,expectedVersion:version}).parse(ctx.req.body);
   if(ctx.id===ctx.actor.id)throw problem(403,'An independent Admin must change your department.');
   const {rows:[old]}=await ctx.db.query(`SELECT d.*,s.version staff_version,$2::date=today() AS today FROM department_assignments d JOIN staff_members s ON s.id=d.staff_id
     JOIN current_employment e ON e.id=d.employment_id WHERE d.staff_id=$1 AND daterange(d.start_date,d.end_date,'[)') @> today() FOR UPDATE OF s,d`,[ctx.id,b.effectiveDate]);
   if(!old)throw problem(409,'This person has no current department assignment to transfer from.');
   if(old.staff_version!==b.expectedVersion)throw problem(409,'The staff record changed. The latest record is shown.');
   if(old.department_id===b.departmentId)throw problem(422,'Choose a different department. This person already belongs to it.');
   if(!old.today)throw problem(422,'Record a transfer on the day it takes effect. Use today’s date.');
   const {rowCount}=await ctx.db.query('SELECT FROM departments WHERE id=$1 AND NOT archived',[b.departmentId]);
   if(!rowCount)throw problem(422,'Destination must be active.');
   await ctx.db.query('UPDATE department_assignments SET end_date=$2 WHERE id=$1',[old.id,b.effectiveDate]);
   await ctx.db.query('INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES($1,$2,$3,$4,$5)',[ctx.id,old.employment_id,b.departmentId,b.effectiveDate,b.source]);
   const {rows:ended}=await ctx.db.query("UPDATE role_appointments SET end_date=$3 WHERE staff_id=$1 AND department_id=$2 AND daterange(start_date,end_date,'[)') @> today() RETURNING role",[ctx.id,old.department_id,b.effectiveDate]);
   // A DRC Head remains a faculty member. A new leadership role needs its own appointment.
   if(ended.some(r=>['FACULTY','DRC_HEAD'].includes(r.role)))await ctx.db.query("INSERT INTO role_appointments(staff_id,employment_id,department_id,start_date,source,role) VALUES($1,$2,$3,$4,$5,'FACULTY')",[ctx.id,old.employment_id,b.departmentId,b.effectiveDate,b.source]);
   await ctx.db.query("UPDATE nptel_applications SET responsible_department_id=$2,version=version+1 WHERE staff_id=$1 AND status IN ('DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED','INTEGRITY_REVIEW') AND NOT attempt_closed",[ctx.id,b.departmentId]);
   await ctx.db.query('UPDATE application_review_tasks t SET department_id=a.responsible_department_id FROM nptel_applications a WHERE t.application_id=a.id AND a.staff_id=$1 AND t.closed_at IS NULL',[ctx.id]);
   const {rows:[row]}=await ctx.db.query('UPDATE staff_members SET version=version+1 WHERE id=$1 RETURNING *',[ctx.id]);
   await ctx.db.query('SELECT reconcile_obligations(),route_unreviewable_applications()');
   await audit(ctx,'staff',{...row,department_id:b.departmentId},'TRANSFERRED',b.source,old);return row;
 });
}
