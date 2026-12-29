// Only the native harness creates this second isolated database, before starting the API.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import {connection,transaction} from '../../apps/api/src/database.ts';

const url=new URL(process.env.TEST_DATABASE_URL!),root=process.env.AKUS_TEST_DIR!;
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.pathname,'/akus_test_rollover');
assert.match(path.basename(root),/^akus-native\.[a-zA-Z0-9]+$/);
const pool=new pg.Pool(connection(url.href));
try{
 const fixture=await transaction(pool,async db=>{
  assert.equal((await db.query('SELECT count(*)::int n FROM academic_years')).rows[0].n,0);
  const {rows:[admin]}=await db.query("SELECT id FROM staff_members WHERE employee_id='TADMIN'");
  const {rows:[department]}=await db.query("INSERT INTO departments(code,name) VALUES('RC','Rollover test') RETURNING id");
  const {rows:[next]}=await db.query("INSERT INTO academic_years(start_date,buffer_months) VALUES(make_date(extract(year FROM today()-interval '6 months')::int,7,1),1) RETURNING id,start_date::text");
  const {rows:[old]}=await db.query("INSERT INTO academic_years(start_date,buffer_months,status) VALUES(($1::date-interval '1 year')::date,12,'ACTIVE') RETURNING id,start_date::text,end_date::text",[next.start_date]);
  const {rows:[faculty]}=await db.query("INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES('RCFAC','Rollover faculty','rollover@cmrit.ac.in','Faculty') RETURNING id");
  const {rows:[employment]}=await db.query("INSERT INTO employment_periods(staff_id,joining_date,source) VALUES($1,$2,'Calendar boundary fixture') RETURNING id",[faculty.id,old.start_date]);
  await db.query("INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES($1,$2,$3,$4,'Calendar boundary fixture')",[faculty.id,employment.id,department.id,old.start_date]);
  await db.query("INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,source) VALUES($1,$2,'FACULTY',$3,$4,'Calendar boundary fixture')",[faculty.id,employment.id,department.id,old.start_date]);
  await db.query('SELECT reconcile_obligations()');
  // Historical starting state for a rollover. All actions under test use the normal UI and API.
  const {rows:[offering]}=await db.query("WITH c AS (INSERT INTO canonical_courses(normalized_title,title) VALUES('rollover','Rollover') RETURNING id) INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) SELECT id,'TEST','rollover','https://example.invalid',12,true FROM c RETURNING id,canonical_id");
  const {rows:[application]}=await db.query("INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores,status,submitted_at) VALUES($1,$2,$3,$4,$5,$5,$6,'Historical buffer fixture',true,'APPROVED',$7::date) RETURNING id",[faculty.id,employment.id,offering.id,offering.canonical_id,department.id,old.id,old.end_date]);
  await db.query("INSERT INTO completion_deadlines(application_id,original_date,effective_date) SELECT $1,d,d FROM (SELECT ($2::date+interval '12 months')::date d) s",[application.id,old.end_date]);
  const {rows:[quota]}=await db.query("WITH p AS (INSERT INTO department_quota_policies(department_id,academic_year_id,seat_limit) VALUES($1,$2,1) RETURNING id) INSERT INTO department_offering_quotas(department_id,offering_id,origin_year_id,policy_id,seat_limit) SELECT $1,$3,$2,id,1 FROM p RETURNING id",[department.id,old.id,offering.id]);
  await db.query("INSERT INTO quota_reservations(application_id,quota_id,state) VALUES($1,$2,'CONFIRMED')",[application.id,quota.id]);
  // This Admin also has a sourced departmental HoD appointment for this isolated pending case.
  const headEmp=(await db.query("SELECT id FROM current_employment WHERE staff_id=$1",[admin.id])).rows[0];
  await db.query("INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES($1,$2,$3,today(),'Rollover review scope')",[admin.id,headEmp.id,department.id]);
  await db.query("INSERT INTO role_appointments(staff_id,employment_id,department_id,role,start_date,source) VALUES($1,$2,$3,'HOD',today(),'Rollover review scope')",[admin.id,headEmp.id,department.id]);
  const {rows:[pendingOffering]}=await db.query("WITH c AS (INSERT INTO canonical_courses(normalized_title,title) VALUES('rollover pending','Rollover pending') RETURNING id) INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) SELECT id,'TEST','rollover-pending','https://example.invalid',12,true FROM c RETURNING id,canonical_id");
  const {rows:[pending]}=await db.query("INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores,status,submitted_at) VALUES($1,$2,$3,$4,$5,$5,$6,'Historical pending decision',true,'PENDING_DRC_REVIEW',$7::date) RETURNING id",[faculty.id,employment.id,pendingOffering.id,pendingOffering.canonical_id,department.id,old.id,old.end_date]);
  await db.query("INSERT INTO completion_deadlines(application_id,original_date,effective_date) SELECT $1,original_date,effective_date FROM completion_deadlines WHERE application_id=$2",[pending.id,application.id]);
  await db.query("INSERT INTO application_review_tasks(application_id,required_role,department_id) VALUES($1,'DRC_HEAD',$2)",[pending.id,department.id]);
  await db.query("WITH q AS (INSERT INTO department_offering_quotas(department_id,offering_id,origin_year_id,policy_id,seat_limit) SELECT department_id,$2,origin_year_id,policy_id,1 FROM department_offering_quotas WHERE id=$1 RETURNING id) INSERT INTO quota_reservations(application_id,quota_id,state) SELECT $3,id,'HELD' FROM q",[quota.id,pendingOffering.id,pending.id]);
  for(const [role,id] of [['ADMIN',admin.id],['FACULTY',faculty.id]]){
   const state=JSON.parse(await fs.readFile(path.join(root,role+'.json'),'utf8'));
   const cookie=state.cookies.find((c:{name:string})=>c.name==='akus_session');
   await db.query("INSERT INTO sessions(token_hash,staff_id,csrf,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[createHash('sha256').update(cookie.value).digest('hex'),id,randomUUID()]);
  }
  return {pending:pending.id,oldYear:old.id,nextYear:next.id,oldApplication:application.id,reference:'Isolated calendar activation'};
 });
 await fs.writeFile(path.join(root,'rollover.json'),JSON.stringify(fixture),{mode:0o600,flag:'wx'});
}finally{await pool.end();}
