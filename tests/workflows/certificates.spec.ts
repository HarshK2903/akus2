import {withPages} from './sessions.ts';
import fs from 'node:fs';
import type {Browser,Page} from '@playwright/test';
import {test,expect} from '@playwright/test';
import {z} from 'zod';

const certificate=z.object({
 application:z.uuid(),year:z.uuid(),headState:z.string().optional(),file:z.string().min(1).optional(),synthetic:z.literal(true).optional(),ownerState:z.string().optional(),verificationUrl:z.url(),holder:z.string().min(1),
 title:z.string().min(1),score:z.number().min(0).max(100),classification:z.enum(['PASS','ELITE','ELITE_SILVER','ELITE_GOLD']),
 actualExam:z.iso.date(),issuedOn:z.iso.date(),notes:z.string().min(1),scoreSharing:z.enum(['CONFIRMED','ISSUE','UNAVAILABLE']),
 reviewerChecks:z.object({authenticity:z.literal(true),name:z.literal(true),course:z.literal(true),score:z.literal(true),classification:z.literal(true),timeliness:z.literal(true)}),
 mappings:z.array(z.object({id:z.uuid(),reason:z.string().min(1)}))
});
type Certificate=z.infer<typeof certificate>;
const inputs=z.object({
 dual:certificate,twoFourWeek:z.tuple([certificate,certificate]),historical:certificate,
 reversalStart:certificate.optional(),reversal:z.object({certificate:z.uuid(),application:z.uuid(),year:z.uuid(),obligations:z.array(z.uuid()).min(1),reason:z.string().min(1),expectedPercent:z.number()}).optional()
});
const file=process.env.AKUS_E2E_CERTIFICATE_CASES;

function cases(){if(!file)throw Error('Supply AKUS_E2E_CERTIFICATE_CASES.');return inputs.parse(JSON.parse(fs.readFileSync(file,'utf8')));}
async function data(page:Page,url:string){
 const res=await page.request.get('/api/v1'+url);expect(res.status()).toBe(200);return (await res.json()).data;
}
async function people(browser:Browser,baseURL:string|undefined,caseOwner:string|undefined,run:(faculty:Page,reviewer:Page)=>Promise<void>){
 const states=['FACULTY','DRC_HEAD'].map(role=>{const p=process.env['AKUS_E2E_'+role+'_STATE'];if(!p)throw Error('Missing private '+role+' session');return p;});
 await withPages(browser,baseURL,[caseOwner??states[0],states[1]],run);
}
async function verify(faculty:Page,reviewer:Page,c:Certificate){
 const application=await data(faculty,'/applications/'+c.application);
 expect(application.status).toBe('APPROVED');expect(application.academic_year_id).toBe(c.year);
 let document;
 if(c.synthetic){
  await faculty.setContent('<main><h1>AKUS browser acceptance</h1><p>This synthetic document has no academic or provider validity.</p><p id="case"></p></main>');
  await faculty.locator('#case').evaluate((node,title)=>{node.textContent=title;},c.title);
  document={name:'synthetic-acceptance.pdf',mimeType:'application/pdf',buffer:await faculty.pdf()};
 }else{
  if(!c.file)throw Error('Provide the privately reviewed PDF for this case.');
  document=c.file;
 }
 if(c.synthetic && c.mappings.length>1)await test.step('Record enrollment, registration and exam with private evidence',async()=>{
  const base='/applications/'+c.application;
  for(const kind of ['ENROLLMENT','EXAM_REGISTRATION','ACTUAL_EXAM']){
   await faculty.goto('/app/nptel/active-courses/'+c.application+'/enrollment?year='+c.year);
   await faculty.getByLabel('Event',{exact:true}).selectOption(kind);
   await faculty.getByLabel('Event date').fill(c.actualExam);
   await faculty.getByLabel('Evidence reference or context').fill('Disposable participation control for '+kind);
   await faculty.getByLabel('Supporting PDF').setInputFiles(document);
   const endpoint=base+(kind==='ENROLLMENT'?'/enrollment-evidence':'/exam-evidence');
   const [response]=await Promise.all([
    faculty.waitForResponse(r=>r.url().endsWith(endpoint)&&r.request().method()==='POST'),
    faculty.getByRole('button',{name:'Submit participation evidence'}).click()
   ]);
   expect(response.status(),await response.text()).toBe(200);
   const {data:record}=await response.json();
   expect(record.kind).toBe(kind);
   const download=await faculty.request.get('/api/v1/participation-evidence/'+record.id+'/download');
   expect(download.status()).toBe(200);
   expect(download.headers()['content-type']).toContain('application/pdf');
   if(typeof document!=='string')expect(await download.body()).toEqual(document.buffer);
  }
  const participation=await data(faculty,base+'/participation');
  expect(participation.enrolled_on).toBe(c.actualExam);
  expect(participation.exam_registered).toBe(true);
  expect(participation.actual_exam).toBe(c.actualExam);
 });
 await faculty.goto('/app/nptel/active-courses/'+c.application+'/certificate-upload?year='+c.year);
 await faculty.getByLabel('Certificate PDF').setInputFiles(document);
 await faculty.getByLabel('Official certificate verification URL').fill(c.verificationUrl);
 await faculty.getByLabel('Holder name on certificate').fill(c.holder);
 await faculty.getByLabel('Course title on certificate').fill(c.title);
 await faculty.getByLabel('Final score (%)').fill(String(c.score));
 await faculty.getByLabel('Certificate classification').selectOption(c.classification);
 await faculty.getByLabel('Actual examination date').fill(c.actualExam);
 await faculty.getByLabel('Certificate issue date').fill(c.issuedOn);
 await test.step('Submit evidence and check the upload response',async()=>{
  const [res]=await Promise.all([faculty.waitForResponse(r=>r.url().endsWith('/applications/'+c.application+'/certificates')&&r.request().method()==='POST'),faculty.getByRole('button',{name:'Submit for verification'}).click()]);
  expect(res.status(),await res.text()).toBe(200);
 });
 await expect(faculty.getByRole('heading',{name:'Certificate review'})).toBeVisible();
 const id=new URL(faculty.url()).pathname.split('/').at(-1)!;
 expect((await data(faculty,'/certificates/'+id)).may_review).toBe(false);
 expect((await data(reviewer,'/certificates/'+id)).may_review).toBe(true);
 await reviewer.goto('/drc/certificates/'+id+'?year='+c.year);
 expect((await reviewer.request.get('/api/v1/certificates/'+id+'/evidence')).status()).toBe(200);
 await expect(reviewer.getByRole('link',{name:/Open official verification/})).toHaveAttribute('href',c.verificationUrl);
 if(c.synthetic&&c.mappings.length>1){
  const me=await data(reviewer,'/auth/session'),entry=await data(reviewer,'/certificates/'+id);
  const denied=await reviewer.request.post('/api/v1/certificates/'+id+'/verify',{
   headers:{origin:new URL(reviewer.url()).origin,'x-csrf-token':me.csrf,'idempotency-key':crypto.randomUUID()},
   data:{expectedVersion:entry.version,reason:'Holder identity could not be confirmed',checks:{...c.reviewerChecks,name:false,scoreSharing:c.scoreSharing}}
  });
  expect(denied.status()).toBe(422);expect((await data(faculty,'/certificates/'+id)).status).toBe('PENDING_VERIFICATION');
 }
 for(const key of Object.keys(c.reviewerChecks))await reviewer.getByLabel('Confirmed '+key).check();
 await reviewer.getByLabel('Score-sharing assessment').selectOption(c.scoreSharing);
 await reviewer.getByLabel('Verification notes').fill(c.notes);
 await test.step('Authorized reviewer records the first decision',async()=>{
  const [res]=await Promise.all([reviewer.waitForResponse(r=>r.url().endsWith('/certificates/'+id+'/verify')&&r.request().method()==='POST'),reviewer.getByRole('button',{name:'Verify certificate'}).click()]);
  expect(res.status(),await res.text()).toBe(200);
 });
 await expect.poll(async()=>(await data(faculty,'/certificates/'+id)).status).toBe('VERIFIED');
 for(const mapping of c.mappings){
  await reviewer.getByLabel('Subject obligation').selectOption(mapping.id);
  await reviewer.getByLabel('Mapping decision').selectOption('map');
  await reviewer.getByLabel('Academic relevance reason').fill(mapping.reason);
  await reviewer.getByRole('button',{name:'Record mapping review'}).click();
  await expect.poll(async()=>(await data(faculty,'/me/compliance/subjects/'+mapping.id)).satisfied).toBe(true);
 }
 return id;
}
const annual=(page:Page,year:string)=>data(page,'/me/compliance/annual/'+year);
test('single authorized review supplies annual and multiple subject credits',async({browser,baseURL})=>people(browser,baseURL,cases().dual.ownerState,async(f,r)=>{
 const c=cases().dual;expect(c.mappings.length).toBeGreaterThan(1);const id=await verify(f,r,c);expect((await annual(f,c.year)).percent).toBe(100);
 await f.goto('/app/nptel/certificates/'+id+'/history');await expect(f.getByRole('heading',{name:'Version 1'})).toBeVisible();
 if(c.headState)await withPages(browser,baseURL,[c.headState],async(head)=>{
  await head.goto('/hod/certificates/'+id);await expect(head.getByRole('heading',{name:'Certificate review'})).toBeVisible();
  await expect(head.getByRole('button',{name:'Verify certificate'})).toHaveCount(0);
  await head.goto('/hod/certificates/'+id+'/correction');await expect(head.getByLabel('Verified score')).toBeVisible();
 });
}));
test('two distinct four-week certificates progress from zero through fifty to one hundred',async({browser,baseURL})=>people(browser,baseURL,cases().twoFourWeek[0].ownerState,async(f,r)=>{
 const [first,second]=cases().twoFourWeek;expect(first.year).toBe(second.year);
 expect((await annual(f,first.year)).percent).toBe(0);const canonical=new Set<string>();
 for(const [i,c] of [first,second].entries()){const app=await data(f,'/applications/'+c.application);expect(app.weeks).toBe(4);canonical.add(app.canonical_id);
  await verify(f,r,c);expect((await annual(f,c.year)).percent).toBe((i+1)*50);}
 expect(canonical.size).toBe(2);
}));
test('historical buffer verification credits only the original year',async({browser,baseURL})=>people(browser,baseURL,cases().historical.ownerState,async(f,r)=>{
 const c=cases().historical,years=await data(f,'/me/academic-years');
 const original=years.find((y:{id:string})=>y.id===c.year);expect(original.end_date<c.actualExam).toBe(true);
 const before=await data(f,'/me/compliance/annual');expect((await annual(f,c.year)).percent).toBeLessThan(100);
 await verify(f,r,c);expect((await annual(f,c.year)).percent).toBe(100);
 const other=(rows:{academic_year_id:string,percent:number}[])=>rows.filter(y=>y.academic_year_id!==c.year).map(y=>[y.academic_year_id,y.percent]).sort();
 expect(other(await data(f,'/me/compliance/annual'))).toEqual(other(before));
}));
test('manual rejection reverses affected recognition and preserves the consumed origin seat',async({browser,baseURL})=>people(browser,baseURL,cases().reversalStart?.ownerState,async(f,r)=>{
 const {reversalStart:start,reversal}=cases();
 const c=start?{certificate:await verify(f,r,start),application:start.application,year:start.year,obligations:start.mappings.map(m=>m.id),expectedPercent:0,reason:'Reverse synthetic recognition'}:reversal;
 if(!c)throw Error('Missing independent reversal case.');
 const seat=await data(f,'/applications/'+c.application+'/quota');
 expect(seat.state).toBe('CONSUMED');expect((await data(f,'/certificates/'+c.certificate)).status).toBe('VERIFIED');
 for(const id of c.obligations)expect((await data(f,'/me/compliance/subjects/'+id)).satisfied).toBe(true);
 await r.goto('/drc/certificates/'+c.certificate+'?year='+c.year);await r.getByLabel('Rejection reason').fill(c.reason);
 r.once('dialog',dialog=>dialog.accept());await r.getByRole('button',{name:'Reject certificate'}).click();
 await expect.poll(async()=>(await data(f,'/certificates/'+c.certificate)).status).toBe('VERIFICATION_REVERSED');
 expect((await annual(f,c.year)).percent).toBe(c.expectedPercent);
 for(const id of c.obligations)expect((await data(f,'/me/compliance/subjects/'+id)).satisfied).toBe(false);
 const after=await data(f,'/applications/'+c.application+'/quota');expect(after.id).toBe(seat.id);expect(after.state).toBe('CONSUMED');
 if(start?.synthetic)await test.step('Correct timely evidence and retain both private versions',async()=>{
  const path='/certificates/'+c.certificate;
  const before=await data(f,path+'/history');
  await r.goto('/drc'+path+'/correction?year='+c.year);
  const replacement=await r.context().newPage();
  await replacement.setContent('<h1>AKUS synthetic correction</h1><p>Disposable test document. No academic credential.</p>');
  await r.getByLabel('Replacement certificate PDF').setInputFiles({name:'corrected-fixture.pdf',mimeType:'application/pdf',buffer:await replacement.pdf()});
  await replacement.close();
  await r.getByLabel('Reason for attaching this document').fill('Exercise timely replacement of synthetic evidence');
  await r.getByRole('button',{name:'Attach PDF for review'}).click();
  const choice=r.getByLabel('Timely PDF to verify');
  await expect(choice.getByRole('option',{name:/corrected-fixture/})).toHaveCount(1);
  await choice.selectOption({label:await choice.getByRole('option',{name:/corrected-fixture/}).innerText()});
  for(const key of Object.keys(start.reviewerChecks))await r.getByLabel('Confirmed '+key).check();
  await r.getByLabel('Verified score').fill('74.99');
  await r.getByLabel('Classification',{exact:true}).selectOption('ELITE');
  await r.getByLabel('Score-sharing assessment').selectOption('ISSUE');
  await r.getByLabel('Correction reason and source').fill('Synthetic score correction below the Silver threshold');
  const [res]=await Promise.all([r.waitForResponse(r=>r.url().endsWith(path+'/correct')&&r.request().method()==='POST'),r.getByRole('button',{name:'Save corrected evidence and reassess credits'}).click()]);
  expect(res.status(),await res.text()).toBe(200);
  const history=await data(f,path+'/history');
  expect(history).toHaveLength(2);expect(history[1]).toEqual(before[0]);expect(history[0].file_id).not.toBe(before[0].file_id);
  expect((await annual(f,c.year)).percent).toBe(100);
  for(const id of c.obligations)expect((await data(f,'/me/compliance/subjects/'+id)).satisfied).toBe(false);
  expect((await data(f,'/applications/'+c.application+'/quota')).state).toBe('CONSUMED');
  for(const version of [1,2])expect((await f.request.get('/api/v1'+path+'/evidence?version='+version)).status()).toBe(200);
 });
}));
