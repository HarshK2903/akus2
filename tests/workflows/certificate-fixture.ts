// Disposable native browser acceptance only. No issuer documents or institutional claims.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import {connection,transaction} from '../../apps/api/src/database.ts';

const url=new URL(process.env.TEST_DATABASE_URL!),root=process.env.AKUS_TEST_DIR!;
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.pathname,'/akus_test_certificates');
assert.match(path.basename(root),/^akus-native\.[a-zA-Z0-9]+$/);
pg.types.setTypeParser(1082,value=>value);
const pool=new pg.Pool(connection(url.href));
try {
 const cases=await transaction(pool,async db=>{
  assert.equal((await db.query('SELECT count(*)::int AS n FROM academic_years')).rows[0].n,0);
  const {rows:[dep]}=await db.query("INSERT INTO departments(code,name) VALUES ('CERT','Certificate acceptance') RETURNING id");
  const {rows:[current]}=await db.query("INSERT INTO academic_years(start_date,buffer_months,status) VALUES(make_date(extract(year FROM today()-interval '6 months')::int,7,1),12,'ACTIVE') RETURNING *,today() AS exam");
  const {rows:[old]}=await db.query("INSERT INTO academic_years(start_date,buffer_months,status) VALUES(($1::date-interval '1 year')::date,12,'ENDED') RETURNING *",[current.start_date]);
  async function person(code:string,role:'FACULTY'|'DRC_HEAD'|'HOD'){
   const name='Acceptance '+code;
   const {rows:[staff]}=await db.query("INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES($1::text,$2,lower($1::text)||'@cmrit.ac.in',$3) RETURNING id",[code,name,role]);
   const {rows:[employment]}=await db.query("INSERT INTO employment_periods(staff_id,joining_date,source) VALUES($1,$2,'Disposable acceptance') RETURNING id",[staff.id,old.start_date]);
   await db.query("INSERT INTO department_assignments(staff_id,employment_id,department_id,start_date,source) VALUES($1,$2,$3,$4,'Disposable acceptance')",[staff.id,employment.id,dep.id,old.start_date]);
   await db.query("INSERT INTO role_appointments(staff_id,employment_id,department_id,role,start_date,source) VALUES($1,$2,$3,$4,$5,'Disposable acceptance')",[staff.id,employment.id,dep.id,role,old.start_date]);
   const cookie={name:'akus_session',value:randomUUID(),domain:'127.0.0.1',path:'/',expires:-1,httpOnly:true,secure:false,sameSite:'Lax'};
   const state={cookies:[cookie],origins:[]};
   await db.query("INSERT INTO sessions(token_hash,staff_id,csrf,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[createHash('sha256').update(cookie.value).digest('hex'),staff.id,randomUUID()]);
   const statePath=path.join(root,code+'.json');
   await fs.writeFile(statePath,JSON.stringify(state),{mode:0o600});
   return {id:staff.id,employment:employment.id,name,statePath};
  }
  await person('CERTDRC','DRC_HEAD');const head=await person('CERTHOD','HOD');
  const dualOwner=await person('CERTDUAL','FACULTY'),shortOwner=await person('CERTSHORT','FACULTY'),reverseOwner=await person('CERTREV','FACULTY'),replaceOwner=await person('CERTREPL','FACULTY');
  async function participation(owner:typeof dualOwner,code:string,weeks:number,subjectCount:number,year=current){
   const title='Synthetic coursework '+code;
   const {rows:[course]}=await db.query('INSERT INTO canonical_courses(normalized_title,title) VALUES(lower($1::text),$1::text) RETURNING id',[title]);
   const {rows:[offering]}=await db.query("INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) VALUES($1,'TEST',$2,'https://example.invalid',$3,true) RETURNING id",[course.id,code,weeks]);
   await db.query("INSERT INTO course_metadata_versions VALUES($1,1,'fixture',jsonb_build_object('durationWeeks',$2::int),now())",[offering.id,weeks]);
   const {rows:[app]}=await db.query("INSERT INTO nptel_applications(staff_id,employment_id,offering_id,canonical_id,origin_department_id,responsible_department_id,academic_year_id,purpose,share_scores,status,submitted_at,metadata_version) VALUES($1,$2,$3,$4,$5,$5,$6,'Browser acceptance',true,'APPROVED',$7::date,1) RETURNING id",[owner.id,owner.employment,offering.id,course.id,dep.id,year.id,year.start_date]);
   await db.query("INSERT INTO completion_deadlines(application_id,original_date,effective_date) SELECT $1,d,d FROM (SELECT ($2::date+make_interval(months=>$3::int))::date d) s",[app.id,year.end_date,year.buffer_months]);
   await db.query('INSERT INTO department_quota_policies(department_id,academic_year_id,seat_limit) VALUES($1,$2,1) ON CONFLICT DO NOTHING',[dep.id,year.id]);
   const {rows:[quota]}=await db.query('INSERT INTO department_offering_quotas(department_id,offering_id,origin_year_id,policy_id,seat_limit) SELECT $1,$2,$3,id,1 FROM department_quota_policies WHERE department_id=$1 AND academic_year_id=$3 RETURNING id',[dep.id,offering.id,year.id]);
   await db.query("INSERT INTO quota_reservations(application_id,quota_id,state) VALUES($1,$2,'CONFIRMED')",[app.id,quota.id]);
   for(let i=1;i<=subjectCount;i++){
    const {rows:[subject]}=await db.query('INSERT INTO canonical_subjects(code,name) VALUES($1,$1) RETURNING id',[code+i]);
    await db.query("INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source) VALUES($1,$2,$3,$4,$5,$6,'Disposable acceptance')",[owner.id,owner.employment,dep.id,subject.id,current.id,current.start_date]);
   }
   await db.query('SELECT reconcile_obligations()');
   const {rows:mappings}=await db.query("SELECT o.id,'Synthetic subject relevance case' AS reason FROM subject_obligations o JOIN canonical_subjects s ON s.id=o.subject_id WHERE o.staff_id=$1 AND starts_with(s.code,$2) ORDER BY s.code",[owner.id,code]);
   assert.equal(mappings.length,subjectCount);
   return {application:app.id,year:year.id,synthetic:true,ownerState:owner.statePath,holder:owner.name,title,
    // Sentinel for input validation. It is never requested or represented as issuer confirmation.
    verificationUrl:'https://archive.nptel.ac.in/noc/Ecertificate/AKUS_TEST_ONLY/'+code,
    score:78,classification:'ELITE_SILVER',actualExam:current.exam,issuedOn:current.exam,notes:'Synthetic checklist exercise in a disposable database. No provider verification.',
    scoreSharing:'UNAVAILABLE',reviewerChecks:{authenticity:true,name:true,course:true,score:true,classification:true,timeliness:true},mappings};
  }
  return {dual:{...await participation(dualOwner,'DUAL',12,2),headState:head.statePath},twoFourWeek:[await participation(shortOwner,'SHORTA',4,0),await participation(shortOwner,'SHORTB',4,0)],
   historical:await participation(dualOwner,'BUFFER',12,0,old),reversalStart:await participation(reverseOwner,'REVERSE',12,1),replacement:await participation(replaceOwner,'REPLACE',12,0)};
 });
 await fs.writeFile(path.join(root,'certificates.json'),JSON.stringify(cases),{mode:0o600,flag:'wx'});
}finally{await pool.end();}
