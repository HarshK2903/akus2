import {withPages} from './sessions.ts';
import fs from 'node:fs';
import {test,expect,type Page,type Browser} from '@playwright/test';
import {z} from 'zod';

const inputPath=process.env.AKUS_E2E_AUTHORITY_CASES;
const cases=z.object({
 timelyApplication:z.uuid(),expiredApplication:z.uuid(),requestedDate:z.iso.date(),
 actingApplication:z.uuid(),hodAppointment:z.uuid(),drc:z.uuid(),today:z.iso.date(),tomorrow:z.iso.date()
});
test.skip(!inputPath,'Supply the dedicated pending, approved and expired application cases.');
function input(){return cases.parse(JSON.parse(fs.readFileSync(inputPath!,'utf8')));}
async function records(page:Page,route:string){
 const response=await page.request.get('/api/v1'+route);expect(response.status()).toBe(200);return (await response.json()).data;
}
async function withPeople(browser:Browser,baseURL:string|undefined,roles:string[],run:(...pages:Page[])=>Promise<void>){
 await withPages(browser,baseURL,roles.map(role=>process.env['AKUS_E2E_'+role+'_STATE']),run);
}
test('timely extension is authorized once and an expired application cannot request another',async({browser,baseURL})=>withPeople(browser,baseURL,['FACULTY','HOD','DRC_HEAD'],async(owner,hod,drc)=>{
 const c=input();
 await owner.goto('/app/nptel/extensions/new/'+c.timelyApplication);
 await owner.getByLabel('Requested completion date').fill(c.requestedDate);
 await owner.getByLabel('Reason',{exact:true}).fill('Documented delay in this isolated case');
 await owner.getByRole('button',{name:'Submit request'}).click();
 await expect(owner.getByRole('heading',{name:'Extension decision'})).toBeVisible();
 const id=new URL(owner.url()).pathname.split('/').at(-1)!;
 expect((await records(owner,'/extensions/'+id)).may_review).toBe(false);
 expect((await records(hod,'/extensions/'+id)).may_review).toBe(true);
 await drc.goto('/drc/extensions/'+id);
 await expect(drc.getByRole('button',{name:'Record extension decision'})).toBeVisible();
 await hod.goto('/hod/extensions/'+id);await hod.getByLabel('Decision',{exact:true}).selectOption('APPROVE');
 await hod.getByLabel('Authorized completion date').fill(c.requestedDate);
 await hod.getByLabel('Reason',{exact:true}).fill('Authorized isolated extension');
 await hod.getByRole('button',{name:'Record extension decision'}).click();
 await expect.poll(async()=>(await records(owner,'/extensions/'+id)).status).toBe('APPROVED');
 expect((await records(owner,'/applications/'+c.timelyApplication)).effective_date).toBe(c.requestedDate);
 expect((await records(owner,'/applications/'+c.timelyApplication+'/deadline-history')).filter((e:{event:string})=>e.event==='APPROVED')).toHaveLength(1);
 await owner.goto('/app/nptel/extensions/new/'+c.expiredApplication);
 await expect(owner.getByText('The deadline has passed.')).toBeVisible();
 await expect(owner.getByRole('button',{name:'Submit request'})).toHaveCount(0);
 const actor=await records(owner,'/auth/session'),expired=await records(owner,'/applications/'+c.expiredApplication);
 const denied=await owner.request.post('/api/v1/applications/'+c.expiredApplication+'/extensions',{
  headers:{origin:baseURL!,'x-csrf-token':actor.csrf,'idempotency-key':crypto.randomUUID()},
  data:{expectedVersion:expired.deadline_version,requestedDate:c.requestedDate,reason:'Expired case boundary'}
 });
 expect(denied.status()).toBe(422);
 if(process.env.AKUS_NATIVE_OFFERING)await test.step('Withdraw the isolated course and settle its original reservation',async()=>{
  const app='/applications/'+c.timelyApplication,seat=await records(owner,app+'/quota');
  expect(seat.state).toBe('CONFIRMED');
  await owner.goto('/app/nptel'+app);
  await owner.getByText('Withdraw application',{exact:true}).click();
  await owner.getByLabel('Withdrawal reason').fill('Faculty withdrew before documented fixture commencement');
  owner.once('dialog',dialog=>dialog.accept());
  await owner.getByRole('button',{name:'Confirm withdrawal'}).click();
  await expect.poll(async()=>(await records(owner,app)).status).toBe('WITHDRAWN');
  const review=(await records(hod,'/withdrawal-reviews')).find((row:{application_id:string})=>row.application_id===c.timelyApplication);
  expect(review.status).toBe('PENDING');
  expect((await records(owner,app+'/quota')).state).toBe('CONFIRMED');
  await hod.goto('/hod/withdrawals/'+review.id);
  await hod.getByLabel('Decision',{exact:true}).selectOption('RELEASE');
  await hod.getByLabel('Confirmed course commencement').fill(c.tomorrow);
  await hod.getByLabel('Decision reason and evidence reference').fill('Isolated chronology confirms withdrawal before commencement');
  hod.once('dialog',dialog=>dialog.accept());
  await hod.getByRole('button',{name:'Record decision'}).click();
  await expect.poll(async()=>(await records(owner,app+'/quota')).state).toBe('RELEASED');
  expect((await records(owner,app+'/quota')).id).toBe(seat.id);
 });
}));
test('DRC recommendation survives delegated HoD final approval with both historical roles',async({browser,baseURL})=>withPeople(browser,baseURL,['DRC_HEAD','ADMIN'],async(reviewer,admin)=>{
 const c=input(),route='/applications/'+c.actingApplication;
 async function decide(office:string,reason:string){
  await reviewer.goto('/'+office+route);
  await reviewer.getByLabel('Decision',{exact:true}).selectOption('APPROVE');
  await reviewer.getByLabel('Academic decision reason').fill(reason);
  const timeline='**/api/v1'+route+'/timeline*';
  let release=()=>{},refreshStarted=false;
  const barrier=new Promise<void>(resolve=>{release=resolve;});
  if(office==='hod')await reviewer.route(timeline,async request=>{
   refreshStarted=true;
   await barrier;
   await request.continue();
  });
  try{
   const [response]=await Promise.all([
    reviewer.waitForResponse(r=>r.url().endsWith(route+'/decisions')&&r.request().method()==='POST'),
    reviewer.getByRole('button',{name:'Record decision'}).click()
   ]);
   expect(response.status(),await response.text()).toBe(200);
   if(office==='hod')await expect.poll(()=>refreshStarted).toBe(true);
   await expect(reviewer.getByText('Decision recorded.',{exact:true})).toBeVisible();
  }finally{
   release();
   if(office==='hod')await reviewer.unrouteAll({behavior:'wait'});
  }
 }
 await decide('drc','Reviewed in the DRC capacity');
 expect((await records(reviewer,route)).status).toBe('PENDING_HOD_REVIEW');
 await admin.goto('/admin/delegations/new');
 await admin.getByLabel('Delegating HoD appointment').selectOption(c.hodAppointment);
 await admin.getByLabel('Acting HoD',{exact:true}).selectOption(c.drc);
 await admin.getByLabel('Effective from').fill(c.today);
 await admin.getByLabel('Exclusive end date').fill(c.tomorrow);
 await admin.getByLabel('Authorization reference and reason').fill('Isolated time-limited application authority');
 await admin.getByLabel('Decide applications, withdrawals and prior outcomes').check();
 const [creation]=await Promise.all([
  admin.waitForResponse(r=>r.url().endsWith('/api/v1/delegations')&&r.request().method()==='POST'),
  admin.getByRole('button',{name:'Record authority'}).click()
 ]);
 expect(creation.status()).toBe(201);
 const {data:grant}=await creation.json();
 let revokedInPortal=false;
 try{
  await expect(admin.getByText('Authority recorded.',{exact:true})).toBeVisible();
  await decide('hod','Final approval in the Acting HoD capacity');
  const events=await records(reviewer,route+'/timeline');
  expect(events.filter((e:{event:string,actor_role:string})=>e.event==='APPROVE').map((e:{actor_role:string})=>e.actor_role).sort()).toEqual(['DRC_HEAD','HOD']);
  expect((await records(reviewer,route+'/quota')).state).toBe('CONFIRMED');
  await admin.goto('/admin/delegations/'+grant.id);
  await admin.getByLabel('Revocation reason and source').fill('End isolated acceptance appointment');
  admin.once('dialog',dialog=>dialog.accept());
  await admin.getByRole('button',{name:'Revoke authority'}).click();
  await expect(admin.getByText('Authority ended.',{exact:true})).toBeVisible();
  await expect(admin.getByRole('button',{name:'Revoke authority'})).toHaveCount(0);
  expect((await records(admin,'/delegations/'+grant.id)).revoked_at).toBeTruthy();
  revokedInPortal=true;
 }finally{if(!revokedInPortal){
  const actor=await records(admin,'/auth/session');
  const revoked=await admin.request.post('/api/v1/delegations/'+grant.id+'/revoke',{headers:{origin:baseURL!,'x-csrf-token':actor.csrf,'idempotency-key':crypto.randomUUID()},data:{reason:'End isolated acceptance appointment'}});
  expect.soft(revoked.status()).toBe(200);
 }}
}));
