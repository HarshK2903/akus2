import {withPages} from './sessions.ts';
import {when} from '../../apps/web/src/format.tsx';
import fs from 'node:fs';
import {test,expect,type Page} from '@playwright/test';
import {z} from 'zod';

async function read(page:Page,url:string){
 const response=await page.request.get('/api/v1'+url);expect(response.status()).toBe(200);return (await response.json()).data;
}
const transfer=z.object({application:z.uuid(),staff:z.uuid(),destination:z.uuid(),date:z.iso.date(),source:z.string(),destinationHodState:z.string(),separationApplication:z.uuid().optional(),ownerState:z.string(),separateAfterTransfer:z.boolean().default(false)});
const rollover=z.object({pending:z.uuid().optional(),oldYear:z.uuid(),nextYear:z.uuid(),oldApplication:z.uuid(),reference:z.string()});
test('transferred pending application is decided by the destination and releases the original seat',async({browser,baseURL})=>{
 const path=process.env.AKUS_E2E_TRANSFER_CASE;test.skip(!path,'Isolated pending recommendation and independent destination HoD are required.');
 const c=transfer.parse(JSON.parse(fs.readFileSync(path!,'utf8')));
 await withPages(browser,baseURL,[process.env.AKUS_E2E_ADMIN_STATE,c.ownerState,c.destinationHodState],async(admin,owner,head)=>{
  const route='/applications/'+c.application;
  const prior=await read(owner,route),seat=await read(owner,route+'/quota');
  expect(prior.status).toBe('PENDING_HOD_REVIEW');expect(seat.state).toBe('HELD');
  const originalRecommendation=(await read(owner,route+'/timeline')).find((r:{event:string,actor_role:string})=>r.event==='APPROVE'&&r.actor_role==='DRC_HEAD');
  expect(originalRecommendation).toBeDefined();
  await admin.goto('/admin/staff/'+c.staff+'/transfer');
  await admin.getByLabel('Destination department').selectOption(c.destination);
  await admin.getByLabel('Effective date').fill(c.date);await admin.getByLabel('Official transfer reference').fill(c.source);
  await admin.getByRole('button',{name:'Record transfer'}).click();
  await expect.poll(async()=>(await read(owner,route)).responsible_department_id).toBe(c.destination);
  await head.goto('/hod/applications/'+c.application);
  await head.getByLabel('Decision',{exact:true}).selectOption('REJECT');
  await head.getByLabel('Academic decision reason').fill(c.source);
  head.once('dialog',d=>d.accept());await head.getByRole('button',{name:'Record decision'}).click();
  await expect.poll(async()=>(await read(owner,route)).status).toBe('REJECTED');
  const released=await read(owner,route+'/quota'),history=await read(owner,route+'/timeline');
  expect(released.quota_id).toBe(seat.quota_id);expect(released.id).toBe(seat.id);expect(released.state).toBe('RELEASED');
  expect(history).toContainEqual(originalRecommendation);expect(history.some((r:{event:string,department_id:string})=>r.event==='REJECT'&&r.department_id===c.destination)).toBe(true);
  if(c.separateAfterTransfer){
   await admin.goto('/admin/staff/'+c.staff+'/employment');
   await expect(admin.getByRole('button',{name:'Add employment period'})).toHaveCount(0);
   await admin.getByLabel('Effective separation date').fill(c.date);
   await admin.getByLabel('Official reference and reason').fill(c.source);
   admin.once('dialog',dialog=>dialog.accept());
   await admin.getByRole('button',{name:'Record separation'}).click();
   await expect(admin.getByRole('button',{name:'Add employment period'})).toBeVisible();
   await expect(admin.getByRole('button',{name:'Record separation'})).toHaveCount(0);
   expect((await owner.request.get('/api/v1/auth/session')).status()).toBe(401);
   expect((await owner.request.get('/api/v1'+route)).status()).toBe(401);
   const periods=await read(admin,'/staff/'+c.staff+'/employment');
   expect(periods.some((period:{active:boolean})=>period.active)).toBe(false);
   expect((await read(head,route+'/quota')).id).toBe(seat.id);
   expect((await read(head,route+'/quota')).state).toBe('RELEASED');
   if(c.separationApplication){
    const cases=await read(head,'/separation-cases');
    const item=cases.find((row:{application_id:string})=>row.application_id===c.separationApplication);
    expect(item.status).toBe('PENDING');
    const original=await read(head,'/applications/'+c.separationApplication+'/quota');
    await head.goto('/hod/separation-cases/'+item.id);
    await head.getByLabel('Decision',{exact:true}).selectOption('RETAIN');
    await head.getByLabel('Decision reason and evidence reference').fill('Unknown commencement chronology, retain originating seat');
    head.once('dialog',d=>d.accept());await head.getByRole('button',{name:'Record decision'}).click();
    await expect(head.getByText('Decision recorded.',{exact:true})).toBeVisible();
    const after=await read(head,'/applications/'+c.separationApplication+'/quota');
    expect(after.id).toBe(original.id);expect(after.state).toBe('CONSUMED');
   }
   const nextDay=new Date(c.date+'T12:00:00Z');nextDay.setUTCDate(nextDay.getUTCDate()+1);
   const rejoining=nextDay.toISOString().slice(0,10);
   await admin.getByLabel('New joining date').fill(rejoining);
   await admin.getByLabel('Department',{exact:true}).selectOption(c.destination);
   await admin.getByLabel('Official reappointment reference').fill(c.source);
   await admin.getByRole('button',{name:'Add employment period'}).click();
   await expect(admin.getByText('An employment period is scheduled.')).toBeVisible();
   await admin.reload();
   await expect(admin.getByRole('cell',{name:when(rejoining),exact:true})).toBeVisible();
   expect((await read(admin,'/staff/'+c.staff+'/employment')).length).toBe(periods.length+1);
   expect((await owner.request.get('/api/v1/auth/session')).status()).toBe(401);
  }
 });
});
test('effective year activation preserves buffered participation and establishes an independent new obligation',async({browser,baseURL})=>{
 const path=process.env.AKUS_E2E_ROLLOVER_CASE;test.skip(!path,'Supply a separately prepared isolated database at an effective year transition.');
 const c=rollover.parse(JSON.parse(fs.readFileSync(path!,'utf8')));
 await withPages(browser,baseURL,[process.env.AKUS_E2E_ADMIN_STATE,process.env.AKUS_E2E_FACULTY_STATE],async(admin,owner)=>{
  const route='/applications/'+c.oldApplication,prior=await read(owner,route),seat=await read(owner,route+'/quota');
  expect(prior.academic_year_id).toBe(c.oldYear);expect(prior.status).toBe('APPROVED');
  expect(prior.completion_days).toBeGreaterThanOrEqual(0);
  const old=await read(owner,'/me/compliance/annual/'+c.oldYear);
  await admin.goto('/admin/academic-years/'+c.nextYear);
  await admin.getByLabel('Activation reason').fill(c.reference);
  await admin.getByRole('button',{name:'Authorize activation on or after July 1'}).click();
  await expect.poll(async()=>(await read(admin,'/academic-years/'+c.nextYear)).status).toBe('ACTIVE');
  if(c.pending){
   const target='/applications/'+c.pending,held=await read(owner,target+'/quota');
   expect(held.state).toBe('HELD');
   await admin.goto('/hod'+target+'?year='+c.nextYear);
   await admin.getByLabel('Decision',{exact:true}).selectOption('APPROVE');
   await admin.getByLabel('Academic decision reason').fill('Eligible outstanding participation within original buffer');
   await admin.getByRole('button',{name:'Record decision'}).click();
   await expect.poll(async()=>(await read(owner,target)).status).toBe('APPROVED');
   expect((await read(owner,target)).academic_year_id).toBe(c.oldYear);
   const confirmed=await read(owner,target+'/quota');expect(confirmed.id).toBe(held.id);expect(confirmed.state).toBe('CONFIRMED');
  }
  await owner.goto('/app/nptel/compliance/annual');
  await expect(owner.getByLabel('Academic year',{exact:true})).toHaveValue(c.nextYear);
  await owner.getByLabel('Academic year',{exact:true}).selectOption(c.oldYear);
  await owner.goto('/app/nptel/applications/'+c.oldApplication+'?year='+c.oldYear);
  await expect(owner.getByRole('link',{name:'Request extension'})).toBeVisible();
  expect((await read(owner,route+'/quota')).id).toBe(seat.id);
  expect((await read(owner,route)).effective_date).toBe(prior.effective_date);
  expect((await read(owner,'/me/compliance/annual/'+c.oldYear)).percent).toBe(old.percent);
  await owner.goto('/app/nptel/extensions/new/'+c.oldApplication+'?year='+c.nextYear);
  await expect(owner.getByLabel('Academic year',{exact:true})).toHaveValue(c.nextYear);
  const later=new Date(prior.effective_date+'T00:00:00Z');later.setUTCDate(later.getUTCDate()+1);
  await owner.getByLabel('Requested completion date').fill(later.toISOString().slice(0,10));
  await owner.getByLabel('Reason',{exact:true}).fill('Provider certificate issuance delay in the prior academic year');
  await owner.getByRole('button',{name:'Submit request'}).click();
  await expect(owner.getByRole('heading',{name:'Extension decision'})).toBeVisible();
  const extension=await read(owner,'/extensions/'+new URL(owner.url()).pathname.split('/').at(-1));
  expect(extension.application_id).toBe(c.oldApplication);expect(extension.previous_date).toBe(prior.effective_date);
  expect((await read(owner,route)).academic_year_id).toBe(c.oldYear);
  const fresh=await read(owner,'/me/compliance/annual/'+c.nextYear);expect(fresh.id).not.toBe(old.id);expect(fresh.percent).toBe(0);
 });
});
