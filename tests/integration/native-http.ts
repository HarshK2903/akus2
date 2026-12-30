// Only scripts/test-native.sh may create this isolated cluster and its disposable sessions.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import {createHash,randomUUID,randomBytes} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import pg from 'pg';
import * as XLSX from 'xlsx';
import {eligibleRosterMember} from '../../apps/api/src/auth.ts';
import {connection,migrations,transaction} from '../../apps/api/src/database.ts';

const root=process.env.AKUS_TEST_DIR!,url=new URL(process.env.DATABASE_URL!),base=new URL(process.env.APP_BASE_URL!);
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/akus_test_native');assert.equal(base.hostname,'127.0.0.1');
assert.match(path.basename(root),/^akus-native\.[a-zA-Z0-9]+$/);
const pool=new pg.Pool(connection(url.href));
type Login={cookie:string,csrf:string};
async function session(role:string,staff:string):Promise<Login>{
 const cookie=randomBytes(32).toString('base64url'),csrf=randomUUID();
 await pool.query("INSERT INTO sessions(token_hash,staff_id,csrf,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[createHash('sha256').update(cookie).digest('hex'),staff,csrf]);
 await fs.writeFile(path.join(root,role+'.json'),JSON.stringify({cookies:[{name:'akus_session',value:cookie,domain:base.hostname,path:'/',expires:-1,httpOnly:true,secure:false,sameSite:'Lax'}],origins:[]}),{mode:0o600,flag:'wx'});
 return {cookie,csrf};
}
async function api(user:Login,method:string,route:string,body?:unknown,status=200,key:string=randomUUID()){
 const headers:Record<string,string>={origin:base.origin,cookie:'akus_session='+user.cookie,'x-csrf-token':user.csrf,'idempotency-key':key};
 if(body!==undefined && !(body instanceof FormData))headers['content-type']='application/json';
 const response=await fetch(new URL('/api/v1'+route,base),{method,headers,body:body instanceof FormData?body:JSON.stringify(body)});
 const result=await response.json();
 assert.equal(response.status,status,[method,route,response.status,result.error?.message,result.error?.requestId].filter(Boolean).join(' '));
 return result.data;
}
try{
 const ledger=(await pool.query('SELECT id,checksum FROM migration_history ORDER BY id')).rows;
 const baseline=JSON.parse(await fs.readFile('docs/checkpoints/0043.json','utf8')).migrationsOnDisk as {file:string,sha256:string}[];
 assert.deepEqual(ledger.slice(0,baseline.length),baseline.map(m=>({id:m.file,checksum:m.sha256})));
 assert.deepEqual(ledger,migrations().map(({id,checksum})=>({id,checksum})));
 const {rows:[seed]}=await pool.query("SELECT id,today()::text AS day,to_char(make_date(extract(year from today())::int-(extract(month from today())<7)::int,7,1),'YYYY-MM-DD') AS year FROM staff_members WHERE employee_id='TADMIN'");
 await transaction(pool,async db=>{
  assert.equal(await eligibleRosterMember(db,'missing-roster@cmrit.ac.in'),undefined);
  assert.equal((await eligibleRosterMember(db,'ISOLATEDADMIN@CMRIT.AC.IN')).id,seed.id);
 });
 const admin=await session('ADMIN',seed.id);
 assert.equal((await api(admin,'GET','/auth/session')).id,seed.id);
 const entry=await fetch(new URL('/app/home',base),{headers:{accept:'text/html'}});
 assert.equal(entry.status,200);const html=await entry.text();
 for(const ref of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g))assert.equal((await fetch(new URL(ref[1],base))).status,200);
 const dept=await api(admin,'POST','/departments',{code:'TC',name:'Test department'},201);
 const priorStart=(Number(seed.year.slice(0,4))-1)+'-07-01';
 const prior=await api(admin,'POST','/academic-years',{startDate:priorStart,bufferMonths:1,reason:'Historical visibility boundary'},201);
 const year=await api(admin,'POST','/academic-years',{startDate:seed.year,bufferMonths:2,reason:'Isolated exercise'},201);
 await api(admin,'POST','/academic-years/'+year.id+'/activate',{expectedVersion:year.version,reason:'Isolated exercise'});
 const staff:Record<string,{id:string,login:Login}>={};
 for(const role of ['FACULTY','DRC_HEAD','HOD','PRINCIPAL']){
  const person=await api(admin,'POST','/staff',{employeeId:'T'+role,name:'Test '+role,email:'isolated'+role.toLowerCase()+'@cmrit.ac.in',designation:role,departmentId:dept.id,joiningDate:seed.day,source:'Isolated role test',role},201);
  const login=await session(role,person.id);staff[role]={id:person.id,login};
  assert.ok((await api(login,'GET','/auth/session')).roles.includes(role));
  await api(login,'GET','/admin/setup',undefined,403);
 }
 const actors=[admin,...Object.values(staff).map(s=>s.login)];
 async function timed(f:()=>Promise<unknown>){const since=performance.now();await f();return Math.round(performance.now()-since);}
 const readTimes=await Promise.all(actors.map(user=>timed(()=>api(user,'GET','/me/academic-years'))));
 const writeTimes=await Promise.all(actors.map(user=>timed(()=>api(user,'PATCH','/me/preferences',{compactTables:false,defaultNptel:false,expectedVersion:0}))));
 console.log('Five simultaneous sessions on loopback, read ms ['+readTimes+'], committed preference update ms ['+writeTimes+'].');
 // The network cuts a database connection while a save is using it. The service stays up and repeats the unsaved work once.
 // This instance reaches PostgreSQL through a relay that can drop a connection without a word, as an unreliable link does.
 const links=new Set<net.Socket>(),relay=net.createServer(link=>{
  const server=net.connect(Number(url.port),'127.0.0.1');links.add(link);
  link.on('error',()=>server.destroy()).on('close',()=>{links.delete(link);server.destroy();}).pipe(server);
  server.on('error',()=>link.destroy()).on('close',()=>link.destroy()).pipe(link);
 });
 await new Promise<void>(ready=>relay.listen(0,'127.0.0.1',ready));
 const relayed=new URL(url);relayed.port=String((relay.address() as net.AddressInfo).port);
 process.env.DATABASE_URL=relayed.href;
 const unsteady=await (await import('../../apps/api/src/server.ts')).buildApp().finally(()=>{process.env.DATABASE_URL=url.href;}),holder=await pool.connect();
 try{
  await holder.query('BEGIN');
  const {rows:[held]}=await holder.query('SELECT version FROM faculty_profile_details WHERE staff_id=$1 FOR UPDATE',[seed.id]);
  const saving=unsteady.inject({method:'PATCH',url:'/api/v1/me/preferences',cookies:{akus_session:admin.cookie},headers:{origin:base.origin,'x-csrf-token':admin.csrf,'idempotency-key':randomUUID()},payload:{compactTables:false,defaultNptel:false,expectedVersion:held.version}});
  const waiting=async()=>(await pool.query("SELECT FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE 'UPDATE faculty_profile_details%'")).rowCount;
  for(let i=0;i<100&&!await waiting();i++)await delay(50);
  assert.equal(await waiting(),1,'The save must be waiting inside its transaction.');
  assert.ok(links.size>0);for(const link of links)link.resetAndDestroy();
  await delay(200);
  await holder.query('ROLLBACK');
  const saved=await saving;
  assert.equal(saved.statusCode,200,saved.body);assert.equal(saved.json().data.version,held.version+1);
  assert.equal((await unsteady.inject('/health/ready')).statusCode,200);
 }finally{holder.release();await unsteady.close();relay.close();}
 assert.equal((await pool.query("SELECT FROM idempotency_records WHERE staff_id=$1 AND operation='PATCH /api/v1/me/preferences'",[seed.id])).rowCount,2);
 console.log('PASS a database connection cut during a save: service running, change recorded once.');
 const subject=await api(admin,'POST','/subjects',{code:'T1',name:'Test subject'},201);
 await api(admin,'POST','/teaching-assignments',{staffId:staff.FACULTY.id,subjectId:subject.id,academicYearId:year.id,startDate:seed.day,source:'Isolated exercise'},201);
 assert.equal((await api(staff.FACULTY.login,'GET','/me/compliance/subjects')).length,1);
 assert.equal((await api(staff.FACULTY.login,'GET','/me/compliance/annual')).length,1);
 assert.ok(!(await api(staff.FACULTY.login,'GET','/me/academic-years')).some((y:{id:string})=>y.id===prior.id));
 await api(admin,'PATCH','/subjects/'+subject.id,{name:subject.name,archived:true,expectedVersion:subject.version,reason:'Retired official subject'});
 assert.equal((await api(staff.FACULTY.login,'GET','/me/compliance/subjects'))[0].name,subject.name);
 const principal=staff.PRINCIPAL.login;
 assert.equal((await api(principal,'GET','/oversight/faculty/'+staff.FACULTY.id+'?year='+year.id)).department_id,dept.id);
 await api(principal,'POST','/subjects',{code:'DENIED',name:'Denied'},403);
 console.log('PASS real HTTP bootstrap, five test-session roles, staff, year, teaching, obligations, scoped denial and Principal drilldown.');
 await api(staff.HOD.login,'PATCH','/departments/'+dept.id+'/quota-policy',{academicYearId:year.id,newLimit:2,expectedVersion:0,reason:'Isolated policy'});
 // Two people use one pre-existing catalogue offering. No network provider is simulated.
 const {rows:[offering]}=await pool.query("WITH c AS (INSERT INTO canonical_courses(normalized_title,title) VALUES('test offering','Test offering') RETURNING id) INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) SELECT id,'TEST','isolated','https://example.invalid',12,true FROM c RETURNING id");
 await pool.query("INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES($1,1,'Isolated fixture','{\"durationWeeks\":12}')",[offering.id]);
 for(const role of ['FACULTY','DRC_HEAD']){
  const owner=staff[role].login;
  const draft=await api(owner,'POST','/applications/drafts',{academicYearId:year.id,offeringId:offering.id,purpose:'Test application',shareScores:true},201);
  const key=randomUUID(),submit='/applications/'+draft.id+'/submit',body={expectedVersion:draft.version};
  const [fresh,replay]=await Promise.all([api(owner,'POST',submit,body,200,key),api(owner,'POST',submit,body,200,key)]);
  assert.equal(fresh.version,replay.version);assert.equal(fresh.status,role==='FACULTY'?'PENDING_DRC_REVIEW':'PENDING_HOD_REVIEW');
  const review='/applications/'+draft.id+'/decisions';
  // A faculty application waits with both reviewers. The DRC Head's own waits with the HoD alone.
  const waiting=async(who:string)=>(await api(staff[who].login,'GET','/me/tasks')).filter((t:{path:string})=>t.path.endsWith(draft.id)).length;
  assert.deepEqual([await waiting('DRC_HEAD'),await waiting('HOD'),await waiting('PRINCIPAL')],role==='FACULTY'?[1,1,0]:[0,1,0]);
  const chance=await api(owner,'GET','/offerings/'+offering.id+'/eligibility?year='+year.id);assert.equal(chance.can_submit,false);assert.ok(chance.reasons.length);
  await api(principal,'POST',review,{decision:'APPROVE',reason:'Principal has oversight only',expectedVersion:fresh.version},403);
  // One acceptance is enough. Nobody else has to repeat it, and nobody decides their own case.
  if(role==='DRC_HEAD')await api(owner,'POST',review,{decision:'APPROVE',reason:'Own case',expectedVersion:fresh.version},403);
  const [decider,other]=role==='FACULTY'?['DRC_HEAD','HOD']:['HOD','DRC_HEAD'];
  const final=await api(staff[decider].login,'POST',review,{decision:role==='FACULTY'?'APPROVE':'REJECT',reason:'Test outcome',expectedVersion:fresh.version});
  assert.deepEqual([await waiting('DRC_HEAD'),await waiting('HOD')],[0,0]);
  if(role==='FACULTY'){
   await api(staff.HOD.login,'POST',review,{decision:'APPROVE',reason:'Repeated approval',expectedVersion:final.version},409);
   const told=(await api(staff[other].login,'GET','/notifications')).find((n:{path:string,message:string})=>n.path==='/hod/applications/'+draft.id&&/approved/i.test(n.message));
   assert.ok(told,'The HoD was not told about the DRC Head’s approval.');
  }
  assert.equal(final.status,role==='FACULTY'?'APPROVED':'REJECTED');
  const detail=await api(owner,'GET','/applications/'+draft.id);assert.equal(detail.certificate_id,null);assert.equal(detail.status,final.status);
  assert.deepEqual([detail.decision.event,detail.decision.role,detail.decision.reason],[role==='FACULTY'?'APPROVE':'REJECT',decider,'Test outcome']);
  assert.equal((await api(owner,'GET','/applications?scope=personal&year='+year.id)).length,1);
  const seat=await api(owner,'GET','/applications/'+draft.id+'/quota');
  assert.equal(seat.state,role==='FACULTY'?'CONFIRMED':'RELEASED');
 }
 console.log('PASS two concurrent HTTP submissions with one idempotency key, approval by the DRC Head alone, notice to the HoD, refused repeat, direct route, rejection and origin accounting.');
 const quota=(await api(staff.HOD.login,'GET','/departments/'+dept.id+'/offering-quotas'))[0];
 const quotaRoute='/offering-quotas/'+quota.id;
 assert.equal(quota.occupied,1);
 await api(staff.HOD.login,'PATCH','/departments/'+dept.id+'/quota-policy',{academicYearId:year.id,newLimit:3,expectedVersion:1,reason:'Revised default'});
 assert.equal((await api(staff.HOD.login,'GET',quotaRoute)).seat_limit,2);
 const reduction=await api(staff.HOD.login,'PATCH',quotaRoute,{expectedVersion:quota.version,newLimit:0,reason:'Below occupied capacity'});
 const over=await api(staff.HOD.login,'GET',quotaRoute);assert.equal(over.over_capacity,1);assert.equal(over.occupied,1);
 const deniedDraft=await api(staff.DRC_HEAD.login,'POST','/applications/drafts',{academicYearId:year.id,offeringId:offering.id,purpose:'Quota boundary',shareScores:true},201);
 const deniedKey=randomUUID();
 await api(staff.DRC_HEAD.login,'POST','/applications/'+deniedDraft.id+'/submit',{expectedVersion:deniedDraft.version},409,deniedKey);
 assert.equal((await api(staff.DRC_HEAD.login,'GET','/applications/'+deniedDraft.id)).status,'DRAFT');
 assert.equal((await api(staff.DRC_HEAD.login,'GET','/applications/'+deniedDraft.id+'/quota')),null);
 assert.equal((await pool.query('SELECT FROM idempotency_records WHERE key=$1',[deniedKey])).rowCount,0);
 await api(staff.HOD.login,'PATCH',quotaRoute,{expectedVersion:reduction.version,newLimit:2,reason:'Restore isolated acceptance capacity'});
 console.log('PASS reduction below occupancy retains reservations. Failed submit rolls back the claim, seat and application transition.');
 const identityRoute='/offerings/'+offering.id+'/identity';
 const correction={expectedCanonicalId:deniedDraft.canonical_id,reference:'Isolated syllabus record',reason:'Documented distinct same-title offering'};
 await api(staff.FACULTY.login,'POST',identityRoute,correction,403);
 const distinct=await api(admin,'POST',identityRoute,correction);
 assert.notEqual(distinct.canonical_id,deniedDraft.canonical_id);
 assert.equal((await api(staff.DRC_HEAD.login,'GET','/applications/'+deniedDraft.id)).canonical_id,distinct.canonical_id);
 await api(admin,'POST',identityRoute,correction,409);
 console.log('PASS authorized course identity correction, Faculty denial, retained linked participation and stale edit rejection.');
 for(const format of ['csv','xlsx']){
  const code='T'+format.toUpperCase();const name='Import '+format;
  let blob:Blob;
  if(format==='xlsx'){const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['code','name'],[code,name]]),'Departments');blob=new Blob([XLSX.write(book,{type:'array',bookType:'xlsx'})]);}
  else blob=new Blob(['code,name\n'+code+','+name+'\n']);
  const form=new FormData();form.append('file',blob,'departments.'+format);
  const preview=()=>api(admin,'POST','/imports?kind=departments',form);
  const [batch,parallel]=await Promise.all([preview(),preview()]);
  assert.equal(batch.id,parallel.id);assert.equal(batch.status,'AWAITING_CONFIRMATION');
  assert.equal((await pool.query('SELECT FROM import_rows WHERE batch_id=$1',[batch.id])).rowCount,1);
  assert.equal((await pool.query('SELECT FROM departments WHERE code=$1',[code])).rowCount,0);
  const committed=await api(admin,'POST','/imports/'+batch.id+'/commit',{expectedVersion:batch.version});assert.equal(committed.status,'COMMITTED');
  const repeat=await api(admin,'POST','/imports?kind=departments',form);assert.equal(repeat.id,batch.id);assert.equal(repeat.reopened,true);
  assert.equal((await pool.query('SELECT FROM departments WHERE code=$1',[code])).rowCount,1);
 }
 console.log('PASS simultaneous CSV and XLSX previews each produced one batch, with explicit commit and repeat upload against PostgreSQL.');
 async function csvImport(kind:string,data:string){
  const form=new FormData();form.set('file',new Blob([data]),kind+'.csv');return api(admin,'POST','/imports?kind='+kind,form);
 }
 const stale=await csvImport('departments','code,name\nTC,Revised department\n');
 await api(admin,'PATCH','/departments/'+dept.id,{expectedVersion:dept.version,name:dept.name,archived:false,reason:'Intervening official edit'});
 const batchPath='/imports/'+stale.id;
 await api(admin,'POST',batchPath+'/commit',{expectedVersion:stale.version},409);
 const stopped=await api(admin,'GET',batchPath+'/preview');
 assert.equal(stopped.status,'COMMIT_FAILED');assert.equal((await api(admin,'GET','/departments/'+dept.id)).name,dept.name);
 const updated=await api(admin,'POST',batchPath+'/validate',{expectedVersion:stopped.version});
 await api(admin,'POST',batchPath+'/commit',{expectedVersion:updated.version});
 const finished=await api(admin,'GET',batchPath+'/results');
 assert.deepEqual(finished.history.map((h:{status:string})=>h.status),['UPLOADED','PARSED','VALIDATED','AWAITING_CONFIRMATION','COMMITTING','COMMIT_FAILED','VALIDATED','AWAITING_CONFIRMATION','COMMITTING','COMMITTED']);
 dept.name='Revised department';
 const roster=await csvImport('roster','employeeId,name,email,designation,departmentCode,joiningDate,role,source\nIMPORTFAC,Import faculty,importfac@cmrit.ac.in,Faculty,TC,'+seed.day+',FACULTY,Official import control\n');
 assert.equal(roster.new_annual,1);
 assert.equal((await pool.query("SELECT FROM staff_members WHERE employee_id='IMPORTFAC'")).rowCount,0);
 await api(admin,'POST','/imports/'+roster.id+'/commit',{expectedVersion:roster.version});
 const importedSubject=await api(admin,'POST','/subjects',{code:'IMPSUB',name:'Teaching import control'},201);
 const teach=await csvImport('teaching','employeeId,subjectCode,departmentCode,yearStart,startDate,source\nIMPORTFAC,'+importedSubject.code+',TC,'+seed.year+','+seed.day+',Teaching import control\n');
 assert.equal(teach.new_subject,1);await api(admin,'POST','/imports/'+teach.id+'/commit',{expectedVersion:teach.version});
 const appointment=await csvImport('appointments','employeeId,departmentCode,role,startDate,endDate,source\nIMPORTFAC,TC,FACULTY,'+seed.day+',,Appointment import control\n');
 assert.equal((await api(admin,'GET','/imports/'+appointment.id+'/preview')).rows[0].outcome,'UNCHANGED');
 await api(admin,'POST','/imports/'+appointment.id+'/commit',{expectedVersion:appointment.version});
 console.log('PASS stale import commit retained official edit; revalidation, lifecycle history, four import types and obligation impact.');
 const formulaBook=XLSX.utils.book_new(),formulaSheet=XLSX.utils.aoa_to_sheet([['code','name'],['FORMULA','value']]);
 formulaSheet.B2={t:'s',v:'computed',f:'"computed"'};
 XLSX.utils.book_append_sheet(formulaBook,formulaSheet,'Departments');
 const formulaFile=new FormData();formulaFile.set('file',new Blob([XLSX.write(formulaBook,{type:'array',bookType:'xlsx'})]),'formula.xlsx');
 await api(admin,'POST','/imports?kind=departments',formulaFile,422);
 const invalid=new FormData();
 invalid.set('file',new Blob(['code,name\nERRPREVIEW,First row\n\nERRPREVIEW,Duplicate row\n']),'invalid.csv');
 const failed=await api(admin,'POST','/imports?kind=departments',invalid);
 assert.equal(failed.status,'VALIDATION_FAILED');
 const rows=(await api(admin,'GET','/imports/'+failed.id+'/preview')).rows;
 assert.equal(rows.length,2);assert.equal(rows[1].outcome,'INVALID');assert.equal(rows[1].row_number,4);
 await api(admin,'POST','/imports/'+failed.id+'/commit',{expectedVersion:failed.version},409);
 assert.equal((await pool.query("SELECT FROM departments WHERE code='ERRPREVIEW'")).rowCount,0);
 const rejectedFile=await fetch(new URL('/api/v1/imports/'+failed.id+'/errors/export',base),{headers:{cookie:'akus_session='+admin.cookie}});
 assert.equal(rejectedFile.status,200);assert.match(await rejectedFile.text(),/Duplicate row/);
 console.log('PASS failed-row export, all-or-nothing import, historical roster filtering, subject archival and established quota preservation.');
 // Exercise an actual storage error through the assembled service in this private directory.
 const evidenceRoot=process.env.EVIDENCE_STORAGE_PATH!;
 assert.equal(evidenceRoot,path.join(root,'evidence'));
 await fs.mkdir(evidenceRoot,{recursive:true,mode:0o700});
 const {rows:[approvedCase]}=await pool.query("SELECT id FROM nptel_applications WHERE staff_id=$1 AND status='APPROVED'",[staff.FACULTY.id]);
 const beforeUpload=await api(staff.FACULTY.login,'GET','/applications/'+approvedCase.id);
 assert.equal(beforeUpload.scheduled_exam,null);assert.ok(beforeUpload.effective_date);
 await api(staff.FACULTY.login,'POST','/applications/'+approvedCase.id+'/participation-update',{offeringId:randomUUID(),url:'https://example.invalid',expectedVersion:1},422);
 assert.equal((await api(staff.FACULTY.login,'GET','/applications/'+approvedCase.id)).offering_id,beforeUpload.offering_id);
 // The single record a reviewer opens carries the same participation dates as the list.
 const joined=await api(staff.FACULTY.login,'GET','/applications/'+approvedCase.id+'/participation');
 await api(staff.FACULTY.login,'POST','/applications/'+approvedCase.id+'/participation-update',{enrolledOn:seed.day,examRegistered:false,actualExam:null,reason:'Isolated enrollment record',expectedVersion:joined.version});
 for(const login of [staff.FACULTY.login,staff.DRC_HEAD.login,staff.HOD.login])assert.equal((await api(login,'GET','/applications/'+approvedCase.id)).enrolled_on,seed.day);
 // Days left and course codes are part of the records that reviewers read.
 const progress=await api(staff.HOD.login,'GET','/oversight/faculty/'+staff.FACULTY.id+'?year='+beforeUpload.academic_year_id);
 assert.ok(progress.subjects.length>0&&progress.subjects.every((s:{remaining_days:unknown})=>Number.isInteger(s.remaining_days)));
 assert.ok(beforeUpload.external_id);
 const pdf=new FormData();
 pdf.set('pdf',new Blob(['%PDF-1.4\n% synthetic storage failure control\n%%EOF']),'storage-control.pdf');
 pdf.set('metadata',JSON.stringify({holder:'Isolated storage control',title:'Synthetic intake',score:80,classification:'PASS',actualExam:seed.day,issuedOn:seed.day,verificationUrl:'https://archive.nptel.ac.in/noc/Ecertificate/AKUS_TEST_ONLY/storage'}));
 await fs.chmod(evidenceRoot,0o500);
 try{await api(staff.FACULTY.login,'POST','/applications/'+approvedCase.id+'/certificates',pdf,503);}
 finally{await fs.chmod(evidenceRoot,0o700);}
 assert.ok((await api(admin,'GET','/notifications')).some((n:{event_key:string})=>n.event_key.startsWith('evidence:storage:')));
 assert.equal((await pool.query('SELECT FROM certificate_submissions WHERE application_id=$1',[approvedCase.id])).rowCount,0);
 const report=await api(principal,'POST','/reports/exports',{year:year.id});
 const scopedReport=await api(principal,'POST','/reports/exports',{year:year.id,department:dept.id});
 assert.equal(scopedReport.csv.split('\r\n').length,2);assert.ok(scopedReport.csv.includes(dept.name));
 await api(staff.HOD.login,'POST','/reports/exports',{year:year.id,department:randomUUID()},403);
 assert.match(report.csv,/annual_fulfilled/);assert.ok(report.csv.includes(dept.name));assert.ok(report.csv.includes('All departments'));assert.doesNotMatch(report.csv,/[0-9a-f]{8}-[0-9a-f]{4}-/);
 console.log('PASS real private-storage write denial delivered an Admin alert, no partial submission, unchanged offering and Principal CSV export.');
 // Restore private bytes without representing the fixture as a scanned certificate.
 const recoveryBytes=Buffer.from('AKUS isolated restore fixture\n'),key=randomUUID();
 await fs.mkdir(process.env.EVIDENCE_STORAGE_PATH!,{recursive:true,mode:0o700});
 await fs.writeFile(path.join(process.env.EVIDENCE_STORAGE_PATH!,key),recoveryBytes,{flag:'wx',mode:0o600});
 await pool.query("INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES($1,$2,'restore-fixture.txt',$3,$4,'QUARANTINED')",[seed.id,key,recoveryBytes.length,createHash('sha256').update(recoveryBytes).digest('hex')]);
 if(['--browser','--http-cases','--core-workflows','--admin'].some(option=>process.argv.includes(option))){
 const preview='https://onlinecourses.nptel.ac.in/noc24_cs38/preview';
 let browserOffering;
 if(process.env.AKUS_TEST_PROVIDER==='1'){
  const lookup=(user:Login,courseUrl:string)=>api(user,'POST','/courses/import-url',{courseUrl});
  const [first,second]=await Promise.all([lookup(staff.FACULTY.login,preview),lookup(staff.DRC_HEAD.login,preview)]);
  assert.equal(first.id,second.id);assert.equal(first.eligible,true);assert.equal(first.weeks,12);
  const detail=await api(staff.FACULTY.login,'GET','/offerings/'+first.id);
  assert.equal(detail.start_date,'2024-01-22');assert.equal(detail.scheduled_exam,'2024-04-20');
  assert.ok(detail.metadata.syllabus);assert.ok(detail.metadata.criteria);assert.ok(detail.metadata.instructors);
  const other=await lookup(staff.FACULTY.login,'https://onlinecourses.swayam2.ac.in/e-learning/preview/nos26_ge19');
  assert.equal(other.eligible,false);assert.equal(other.scheduled_exam,null);
  // A humanities course qualifies, and one stored under the earlier subject list is reassessed on refresh.
  const humanities=await lookup(staff.FACULTY.login,'https://onlinecourses.nptel.ac.in/noc24_hs01/preview');
  assert.equal(humanities.eligible,true);assert.equal(humanities.weeks,12);
  await pool.query('UPDATE course_offerings SET eligible=false WHERE id=$1',[humanities.id]);
  const reassessed=await api(staff.FACULTY.login,'POST','/offerings/'+humanities.id+'/refresh',{expectedVersion:humanities.metadata_version});
  assert.equal(reassessed.eligible,true);assert.equal(reassessed.metadata_version,humanities.metadata_version);
  assert.equal((await pool.query("SELECT FROM audit_events WHERE resource_id=$1 AND event='ELIGIBILITY_REASSESSED'",[humanities.id])).rowCount,1);
  // Model a previously retrieved, incomplete version without modifying its immutable source history.
  await transaction(pool,async db=>{
   await db.query("INSERT INTO course_metadata_versions SELECT offering_id,2,'Earlier incomplete acceptance record',payload-'criteria',now() FROM course_metadata_versions WHERE offering_id=$1 AND version=1",[first.id]);
   await db.query("UPDATE course_offerings SET metadata_version=2 WHERE id=$1",[first.id]);
  });
  const refreshed=await api(staff.FACULTY.login,'POST','/offerings/'+first.id+'/refresh',{expectedVersion:2});
  assert.equal(refreshed.metadata_version,3);
  const stable=await api(staff.FACULTY.login,'POST','/offerings/'+first.id+'/refresh',{expectedVersion:3});
  assert.equal(stable.metadata_version,3);
  // A second native service instance uses the same test DB with a one-millisecond upstream budget.
  const {buildApp}=await import('../../apps/api/src/server.ts');
  const timeout=process.env.PROVIDER_TIMEOUT_MS;
  process.env.PROVIDER_TIMEOUT_MS='1';
  const impatient=await buildApp();
  try{
   const result=await impatient.inject({method:'POST',url:'/api/v1/offerings/'+first.id+'/refresh',cookies:{akus_session:staff.FACULTY.login.cookie},headers:{origin:base.origin,'x-csrf-token':staff.FACULTY.login.csrf},payload:{expectedVersion:3}});
   assert.equal(result.statusCode,502);
  }finally{await impatient.close();if(timeout===undefined)delete process.env.PROVIDER_TIMEOUT_MS;else process.env.PROVIDER_TIMEOUT_MS=timeout;}
  assert.equal((await api(staff.FACULTY.login,'GET','/offerings/'+first.id)).metadata_version,3);
  assert.equal((await pool.query('SELECT FROM course_metadata_versions WHERE offering_id=$1',[first.id])).rowCount,3);
  browserOffering=first;
  console.log('PASS live official NPTEL and SWAYAM previews, institutional calendar dates, eligibility and concurrent catalogue reuse.');
 }else{
  const {rows:[fixture]}=await pool.query("WITH c AS (INSERT INTO canonical_courses(normalized_title,title) VALUES('browser offering','Browser offering') RETURNING id) INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) SELECT id,'TEST','browser','https://example.invalid',12,true FROM c RETURNING id");
  await pool.query("INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES($1,1,'Isolated fixture',jsonb_build_object('durationWeeks',12))",[fixture.id]);
  browserOffering=fixture;
 }
 await fs.writeFile(path.join(root,'browser-records.json'),JSON.stringify({offering:browserOffering.id,year:year.id,staff:staff.FACULTY.id,department:dept.id}));
 const decisions={preview,purpose:'Isolated course relevance',recommendation:'Test recommendation',finalReason:'Test final approval',rejectionReason:'Test rejection'};
 await fs.writeFile(path.join(root,'workflows.json'),JSON.stringify({ordinary:decisions,direct:decisions}));
 await fs.writeFile(path.join(root,'departments.csv'),'code,name\nTBROWSER,Browser department\n');
 const {rows:[approved]}=await pool.query("SELECT a.id,(d.effective_date+1)::text AS requested FROM nptel_applications a JOIN completion_deadlines d ON d.application_id=a.id WHERE a.staff_id=$1 AND a.status='APPROVED'",[staff.FACULTY.id]);
 const applicationCases:Record<string,string>={};
 for(const name of ['acting','expired']){
  const {rows:[o]}=await pool.query("WITH c AS (INSERT INTO canonical_courses(normalized_title,title) VALUES($1,$1) RETURNING id) INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,eligible) SELECT id,'TEST',$1,'https://example.invalid',12,true FROM c RETURNING id",[name]);
  await pool.query("INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES($1,1,'Isolated fixture',jsonb_build_object('durationWeeks',12))",[o.id]);
  const faculty=staff.FACULTY.login;
  const draft=await api(faculty,'POST','/applications/drafts',{offeringId:o.id,academicYearId:year.id,purpose:'Separate '+name+' case',shareScores:true},201);
  const pending=await api(faculty,'POST','/applications/'+draft.id+'/submit',{expectedVersion:draft.version});
  applicationCases[name]=draft.id;
  if(name==='expired'){
   const decide='/applications/'+draft.id+'/decisions';
   const approved=await api(staff.HOD.login,'POST',decide,{expectedVersion:pending.version,reason:'Isolated boundary',decision:'APPROVE'});
   assert.equal(approved.status,'APPROVED');
   await pool.query('UPDATE completion_deadlines SET effective_date=today()-1 WHERE application_id=$1',[draft.id]);
  }
 }
 const dest=await api(admin,'POST','/departments',{code:'MOVE',name:'Transfer destination'},201);
 async function transferUser(employeeId:string,role:string,departmentId:string){
  const person=await api(admin,'POST','/staff',{employeeId,name:'Test '+employeeId,email:employeeId.toLowerCase()+'@cmrit.ac.in',designation:role,departmentId,joiningDate:seed.day,source:'Isolated transfer acceptance',role},201);
  return {person,login:await session(employeeId,person.id)};
 }
 const mover=await transferUser('TESTMOVING','FACULTY',dept.id);
 await transferUser('TESTDESTHEAD','HOD',dest.id);
 const move=await api(mover.login,'POST','/applications/drafts',{offeringId:offering.id,academicYearId:year.id,purpose:'Transfer boundary',shareScores:true},201);
 await api(mover.login,'POST','/applications/'+move.id+'/submit',{expectedVersion:move.version});
 let official=await api(admin,'GET','/staff/'+mover.person.id);
 await api(admin,'PATCH','/staff/'+official.id,{expectedVersion:official.version,name:official.name,designation:official.designation,officialEmail:'changed-mover@cmrit.ac.in',reason:'Isolated official address correction'});
 await api(mover.login,'GET','/auth/session',undefined,401);
 official=await api(admin,'GET','/staff/'+official.id);
 assert.equal(official.official_email,'changed-mover@cmrit.ac.in');
 mover.login=await session('TESTMOVINGUPDATED',official.id);
 if(process.env.AKUS_TEST_PROVIDER==='1'){
  const {refreshDueOffering}=await import('../../apps/api/src/provider.ts');
  const active=await api(mover.login,'POST','/applications/drafts',{offeringId:browserOffering.id,academicYearId:year.id,purpose:'Provider refresh acceptance',shareScores:true},201);
  await api(mover.login,'POST','/applications/'+active.id+'/submit',{expectedVersion:active.version});
  const readJob=async()=>(await pool.query("SELECT *,available_at>now() delayed FROM work_items WHERE job_type='PROVIDER_REFRESH' AND resource_id=$1",[browserOffering.id])).rows;
  const savedTimeout=process.env.PROVIDER_TIMEOUT_MS;
  try{process.env.PROVIDER_TIMEOUT_MS='1';await refreshDueOffering(pool);}
  finally{if(savedTimeout===undefined)delete process.env.PROVIDER_TIMEOUT_MS;else process.env.PROVIDER_TIMEOUT_MS=savedTimeout;}
  const [queued]=await readJob();
  assert.equal(queued.status,'PENDING');assert.equal(queued.attempts,1);assert.ok(queued.delayed);assert.ok(queued.last_safe_error);
  await refreshDueOffering(pool);assert.equal((await readJob())[0].attempts,1);
  await pool.query('UPDATE work_items SET available_at=now() WHERE id=$1',[queued.id]);
  await Promise.all([refreshDueOffering(pool),refreshDueOffering(pool)]);
  const jobs=await readJob();assert.equal(jobs.length,1);assert.equal(jobs[0].status,'COMPLETED');assert.equal(jobs[0].attempts,2);
  assert.equal((await api(mover.login,'GET','/offerings/'+browserOffering.id)).metadata_version,3);
  console.log('PASS scheduled official provider timeout, delayed retry and single completion under two workers.');
 }
 const originalSeat=await api(mover.login,'GET','/applications/'+move.id+'/quota');
 for(const departmentId of [dest.id,dept.id]){
  const person=await api(admin,'GET','/staff/'+mover.person.id);
  await api(admin,'POST','/staff/'+person.id+'/transfers',{departmentId,effectiveDate:seed.day,source:'Repeated transfer case',expectedVersion:person.version});
  const after=await api(mover.login,'GET','/applications/'+move.id);
  assert.equal(after.responsible_department_id,departmentId);assert.equal(after.origin_department_id,dept.id);
  const reservation=await api(mover.login,'GET','/applications/'+move.id+'/quota');
  assert.equal(reservation.id,originalSeat.id);assert.equal(reservation.quota_id,originalSeat.quota_id);assert.equal(reservation.state,'HELD');
 }
 assert.equal((await pool.query('SELECT FROM quota_reservations WHERE application_id=$1',[move.id])).rowCount,1);
 assert.equal((await pool.query('SELECT FROM transfer_snapshots WHERE application_id=$1',[move.id])).rowCount,2);
 const pendingOffer=(await api(staff.FACULTY.login,'GET','/applications/'+applicationCases.expired)).offering_id;
 async function pendingCase(person:Login,purpose:string){
  const draft=await api(person,'POST','/applications/drafts',{offeringId:pendingOffer,academicYearId:year.id,purpose,shareScores:true},201);
  return api(person,'POST','/applications/'+draft.id+'/submit',{expectedVersion:draft.version});
 }
 const ambiguous=await pendingCase(mover.login,'Unannounced start at separation');
 const priorCase=await pendingCase(staff.DRC_HEAD.login,'Isolated prior identity conflict');
 const claim=await api(staff.DRC_HEAD.login,'POST','/prior-outcome-reviews',{canonicalId:priorCase.canonical_id,applicationId:null,claim:'Course identity conflict under review',source:'Historical case fixture; no provider credential'},201);
 const {rows:[integrity]}=await pool.query('SELECT id FROM suspend_repeat_recognition($1,$2,$3,$4,$5)',[priorCase.id,claim.id,staff.HOD.id,'Isolated historical identity conflict','case-acceptance']);
 await fs.writeFile(path.join(root,'review-cases.json'),JSON.stringify({integrity:integrity.id,application:priorCase.id}));
 console.log('PASS EC-081 two transfers of one pending application preserved one original held seat and both departmental snapshots.');
 await fs.writeFile(path.join(root,'transfer.json'),JSON.stringify({separateAfterTransfer:true,separationApplication:ambiguous.id,application:move.id,staff:mover.person.id,destination:dest.id,date:seed.day,source:'Isolated transfer acceptance',ownerState:path.join(root,'TESTMOVINGUPDATED.json'),destinationHodState:path.join(root,'TESTDESTHEAD.json')}));
 const {rows:[appointment]}=await pool.query("SELECT id,(today()+1)::text tomorrow FROM current_authority WHERE staff_id=$1 AND role='HOD'",[staff.HOD.id]);
 await fs.writeFile(path.join(root,'provisioning.json'),JSON.stringify({departmentCode:'ONBOARD',departmentName:'Onboarding test',subjectCode:'ONB',subjectName:'Isolated onboarding subject',year:year.id,employeeId:'TNEW',staffName:'Isolated new faculty',email:'isolatednew@cmrit.ac.in',joiningDate:seed.day,designation:'Faculty',source:'Isolated browser acceptance'}));
 await fs.writeFile(path.join(root,'authority.json'),JSON.stringify({today:seed.day,tomorrow:appointment.tomorrow,
  timelyApplication:approved.id,requestedDate:approved.requested,
  expiredApplication:applicationCases.expired,actingApplication:applicationCases.acting,hodAppointment:appointment.id,drc:staff.DRC_HEAD.id}));
 }

}finally{await pool.end();}
