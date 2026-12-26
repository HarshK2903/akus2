import {withPages} from './sessions.ts';
import {when} from '../../apps/web/src/format.tsx';
import fs from 'node:fs';
import {test,expect,type Page} from '@playwright/test';
import {z} from 'zod';
const config=z.object({
 departmentCode:z.string(),departmentName:z.string(),subjectCode:z.string(),subjectName:z.string(),year:z.uuid(),
 employeeId:z.string(),staffName:z.string(),email:z.email(),joiningDate:z.iso.date(),designation:z.string(),source:z.string()
});
const file=process.env.AKUS_E2E_PROVISIONING_CASE;
test.skip(!file,'Supply a new authorized isolated staff record and its teaching allocation.');
async function saved(page:Page,resource:string){
 await page.getByRole('button',{name:'Save official record'}).click();
 await expect(page).toHaveURL(new RegExp('/admin/'+resource+'/[0-9a-f-]{36}(?:\\?|$)'));
 return new URL(page.url()).pathname.split('/').at(-1)!;
}
test('Admin provisions department, faculty appointment, subject and teaching with visible obligations',async({browser,baseURL})=>{
 const input=config.parse(JSON.parse(fs.readFileSync(file!,'utf8')));
 await withPages(browser,baseURL,[process.env.AKUS_E2E_ADMIN_STATE,process.env.AKUS_E2E_PRINCIPAL_STATE],async(p,q)=>{
  await p.goto('/admin/departments/new');
  await p.getByLabel('Department code').fill(input.departmentCode);
  await p.getByLabel('Official department name').fill(input.departmentName);
  const department=await saved(p,'departments');
  await p.goto('/admin/staff/new');
  for(const [label,value] of Object.entries({'Official employee ID':input.employeeId,'Official name':input.staffName,'Official cmrit.ac.in email':input.email,Designation:input.designation,'Joining date':input.joiningDate,'Official record reference':input.source}))await p.getByLabel(label,{exact:true}).fill(value);
  await p.getByLabel('Department',{exact:true}).selectOption(department);
  await p.getByLabel('Authorized appointment').selectOption('FACULTY');
  const staff=await saved(p,'staff');
  await p.goto('/admin/subjects/new');await p.getByLabel('Subject code').fill(input.subjectCode);
  await p.getByLabel('Canonical subject name').fill(input.subjectName);
  const subject=await saved(p,'subjects');
  await test.step('Correct a sourced employment date',async()=>{
   await p.goto('/admin/staff/'+staff+'/employment');
   await p.getByText('Correct dates for the period beginning '+when(input.joiningDate)).click();
   const corrected=new Date(input.joiningDate+'T12:00:00Z');corrected.setUTCDate(corrected.getUTCDate()-1);
   const newDate=corrected.toISOString().slice(0,10);
   await p.getByLabel('Corrected joining date').fill(newDate);
   await p.getByLabel('Official source and reason for the date correction').fill('Isolated roster date correction');
   await p.getByRole('button',{name:'Save corrected employment dates'}).click();
   await expect(p.getByText('Correct dates for the period beginning '+when(newDate))).toBeVisible();
   const history=await p.request.get('/api/v1/staff/'+staff+'/employment');
   expect((await history.json()).data[0].joining_date).toBe(newDate);
  });
  await p.goto('/admin/teaching-assignments/new');
  await p.getByLabel('Staff member').selectOption(staff);await p.getByLabel('Canonical subject',{exact:true}).selectOption(subject);
  await p.getByLabel('Academic year starting').selectOption(input.year);await p.getByLabel('First effective teaching date').fill(input.joiningDate);
  await p.getByLabel('Official allocation reference').fill(input.source);const allocation=await saved(p,'teaching-assignments');
  await q.goto('/principal/faculty/'+staff+'?year='+input.year);
  await expect(q.getByRole('heading',{name:'Annual obligation'})).toBeVisible();
  await expect(q.getByRole('cell',{name:input.subjectName,exact:true})).toBeVisible();
  const response=await q.request.get('/api/v1/oversight/faculty/'+staff+'?year='+input.year);
  expect(response.status()).toBe(200);const {data}=await response.json();
  expect(data.department_id).toBe(department);expect(data.annual).toHaveLength(1);expect(data.annual[0].percent).toBe(0);
  expect(data.subjects).toHaveLength(1);expect(data.subjects[0].satisfied).toBe(false);
  await test.step('Admin landing and setup navigation use official records',async()=>{
   await p.goto('/app/home');
   await expect(p).toHaveURL(/\/admin\/overview(?:\?|$)/);
   await expect(p.getByRole('heading',{name:'Institutional administration'})).toBeVisible();
   await expect(p.getByRole('navigation',{name:'Workspace',exact:true}).getByRole('link',{name:'NPTEL',exact:true})).toHaveCount(0);
   await p.getByRole('link',{name:'Open setup checklist'}).click();
   await expect(p.getByRole('heading',{name:'Institutional setup readiness'})).toBeVisible();
   await expect(p.getByRole('link',{name:'Add teaching assignment',exact:true})).toBeVisible();
   await p.goto('/app/settings/preferences');
   await expect(p.getByLabel('Home opens')).toHaveCount(0);
  });
  await test.step('Correct and end an official teaching allocation',async()=>{
   await p.goto('/admin/teaching-assignments/'+allocation);
   await expect(p.getByText(input.staffName,{exact:true})).toBeVisible();
   await p.getByLabel('Correction reason and official source').fill('Isolated revised allocation reference');
   await p.getByRole('button',{name:'Reassess corrected allocation'}).click();
   await expect(p.getByText('Isolated revised allocation reference',{exact:true})).toBeVisible();
   await p.getByLabel('Teaching end date').fill(input.joiningDate);
   await p.getByLabel('Official source',{exact:true}).fill('Isolated allocation closure');
   await p.getByRole('button',{name:'Record end of teaching'}).click();
   await expect(p.getByText('Isolated allocation closure',{exact:true})).toBeVisible();
  });
  await test.step('Appoint and revoke a departmental reviewer',async()=>{
   await p.goto('/admin/appointments/new');
   await p.getByLabel('Staff member',{exact:true}).selectOption(staff);
   await p.getByLabel('Appointment',{exact:true}).selectOption('DRC_HEAD');
   await p.getByLabel('Department (departmental roles only)').selectOption(department);
   await p.getByLabel('Effective from').fill(input.joiningDate);
   await p.getByLabel('Authorization reference and reason').fill(input.source);
   const created=p.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/appointments'));
   await p.getByRole('button',{name:'Record authority'}).click();
   const response=await created;expect(response.status()).toBe(201);
   const {data:appointment}=await response.json();
   await p.goto('/admin/appointments/'+appointment.id);
   await expect(p.getByText(input.staffName,{exact:true})).toBeVisible();
   await p.getByLabel('Revocation reason and source').fill('Isolated end of appointment');
   p.once('dialog',dialog=>dialog.accept());
   await p.getByRole('button',{name:'Revoke authority'}).click();
   await expect(p.getByRole('button',{name:'Revoke authority'})).toHaveCount(0);
  });
  await test.step('Prepare a future July year and authorize its configured buffer',async()=>{
   const years=await p.request.get('/api/v1/academic-years');
   const next=1+Math.max(...(await years.json()).data.map((y:{start_date:string})=>Number(y.start_date.slice(0,4))));
   await p.goto('/admin/academic-years/new');
   await p.getByLabel('Start date (July 1)').fill(next+'-07-01');
   await p.getByLabel('Authorized completion buffer in calendar months').fill('1');
   await p.getByLabel('Authorization reference').fill('Isolated calendar');
   const yearId=await saved(p,'academic-years');
   await p.getByRole('link',{name:'Year configuration'}).click();
   await p.getByLabel('Authorized buffer in calendar months').fill('2');
   await p.getByLabel('Authorization reference').fill('Isolated calendar amendment');
   await p.getByRole('button',{name:'Save year configuration'}).click();
   await expect(p.locator('dd').filter({hasText:/^2$/})).toBeVisible();
   await p.goto('/admin/academic-years/'+yearId);
   await p.getByLabel('Activation reason').fill('Isolated authorization for a future July start');
   await p.getByRole('button',{name:'Authorize activation on or after July 1'}).click();
   await expect(p.getByRole('button',{name:'Authorize activation on or after July 1'})).toHaveCount(0);
   await expect(p.getByText('Planned',{exact:true})).toBeVisible();
  });
 });
});

test('official correction reaches each appointed reviewer and the applicant inbox',async({browser,baseURL})=>{
 const input=config.parse(JSON.parse(fs.readFileSync(file!,'utf8')));
 await withPages(browser,baseURL,['FACULTY','HOD','ADMIN'].map(role=>process.env['AKUS_E2E_'+role+'_STATE']),async(owner,head,admin)=>{
  await owner.goto('/app/settings/requests/new');
  await owner.getByLabel('Official field',{exact:true}).selectOption('designation');
  await owner.getByLabel('Corrected value').fill('Corrected faculty designation');
  await owner.getByLabel('Official effective date').fill(input.joiningDate);
  await owner.getByLabel('Official record reference').fill(input.source);
  await owner.getByLabel('Reason for correction').fill('Match the isolated appointment record');
  const created=owner.waitForResponse(r=>r.url().endsWith('/profile-change-requests')&&r.request().method()==='POST');
  await owner.getByRole('button',{name:'Submit correction request'}).click();
  const response=await created;expect(response.status()).toBe(201);
  const {data:{id}}=await response.json();
  for(const [page,office] of [[head,'hod'],[admin,'admin']] as const){
   const inbox=await page.request.get('/api/v1/notifications');
   const notice=(await inbox.json()).data.find((r:{path:string})=>r.path==='/'+office+'/profile-requests/'+id);
   expect(notice).toBeDefined();
   await page.goto('/app/notifications/'+notice.id);
   await page.getByRole('link',{name:'Open related record'}).click();
   await page.getByLabel('Decision',{exact:true}).selectOption('APPROVE');
   await page.getByLabel('Decision reason and evidence reference').fill(input.source);
   page.once('dialog',d=>d.accept());
   await page.getByRole('button',{name:'Record decision'}).click();
   await expect(page.getByText('Decision recorded.',{exact:true})).toBeVisible();
  }
  await owner.goto('/app/settings/requests/'+id);
  await expect(owner.getByText('Applied',{exact:true})).toBeVisible();
  const session=await owner.request.get('/api/v1/auth/session');
  expect((await session.json()).data.designation).toBe('Corrected faculty designation');
  await owner.goto('/app/notifications');
  await owner.getByRole('button',{name:'Mark all as read'}).click();
  await expect(owner.getByRole('button',{name:'Mark all as read'})).toHaveCount(0);
  const messages=await owner.request.get('/api/v1/notifications');
  expect((await messages.json()).data.every((n:{read_at:string|null})=>!!n.read_at)).toBe(true);
 });
});

test('faculty links a prior outcome to its approved participation and HoD resolves it',async({browser,baseURL})=>{
 const path=process.env.AKUS_E2E_AUTHORITY_CASES;
 expect(path).toBeTruthy();
 const {expiredApplication}=JSON.parse(fs.readFileSync(path!,'utf8'));
 await withPages(browser,baseURL,['FACULTY','HOD'].map(role=>process.env['AKUS_E2E_'+role+'_STATE']),async(owner,head)=>{
  const app=(await (await owner.request.get('/api/v1/applications/'+expiredApplication)).json()).data;
  await owner.goto('/app/nptel/prior-attempts');
  await owner.getByLabel('Canonical course').selectOption(app.canonical_id);
  await owner.getByLabel('Previous AKUS participation, if recorded').selectOption(app.id);
  await owner.getByLabel('Previous outcome').fill('Isolated prior participation ended without certification');
  await owner.getByLabel('Official evidence reference').fill('Disposable acceptance record');
  const created=owner.waitForResponse(r=>r.url().endsWith('/prior-outcome-reviews')&&r.request().method()==='POST');
  await owner.getByRole('button',{name:'Request review'}).click();
  const response=await created;expect(response.status()).toBe(201);const {data:prior}=await response.json();expect(prior.application_id).toBe(app.id);
  await owner.goto('/app/nptel/prior-attempts/'+prior.id);await expect(owner.getByText('Awaiting decision',{exact:true})).toBeVisible();
  await head.goto('/hod/prior-outcomes/'+prior.id);
  await head.getByLabel('Decision',{exact:true}).selectOption('VERIFIED_UNCERTIFIED');
  await head.getByLabel('Decision reason and evidence reference').fill('Reviewed disposable prior participation');
  head.once('dialog',d=>d.accept());await head.getByRole('button',{name:'Record decision'}).click();
  await expect(head.getByText('Decision recorded.',{exact:true})).toBeVisible();
  expect((await (await owner.request.get('/api/v1/applications/'+app.id)).json()).data.attempt_closed).toBe(true);
 });
});

test('HoD resolves a historical integrity case and releases only its originating seat',async({browser,baseURL})=>{
 const c=z.object({integrity:z.uuid(),application:z.uuid()}).parse(JSON.parse(fs.readFileSync(process.env.AKUS_E2E_REVIEW_CASE!,'utf8')));
 await withPages(browser,baseURL,[process.env.AKUS_E2E_HOD_STATE],async(head)=>{
  const seat=async()=>(await (await head.request.get('/api/v1/applications/'+c.application+'/quota')).json()).data;
  const held=await seat();expect(held.state).toBe('HELD');
  await head.goto('/hod/integrity/'+c.integrity);
  await head.getByLabel('Decision',{exact:true}).selectOption('INVALIDATE');
  await head.getByLabel('Decision reason and evidence reference').fill('Isolated duplicate participation reviewed');
  head.once('dialog',d=>d.accept());await head.getByRole('button',{name:'Record decision'}).click();
  await expect(head.getByText('Decision recorded.',{exact:true})).toBeVisible();
  const released=await seat();expect(released.id).toBe(held.id);expect(released.state).toBe('RELEASED');
 });
});
