import {agree,choose,withPages} from './sessions.ts';
import fs from 'node:fs';
import {test,expect,type Page} from '@playwright/test';

function setting(name:string){
 const value=process.env[name];
 if(!value)throw Error('Supply '+name+' for the isolated institutional acceptance suite.');
 return value;
}
type Scenario={preview:string,purpose:string,recommendation:string,finalReason:string,rejectionReason:string};
function scenario(name:string):Scenario{
 const source=JSON.parse(fs.readFileSync(setting('AKUS_E2E_WORKFLOW_INPUT'),'utf8'))[name];
 for(const field of ['preview','purpose','recommendation','finalReason','rejectionReason'])if(typeof source?.[field]!=='string'||!source[field].trim())throw Error('Missing private workflow input '+name+'.'+field);
 return source;
}
async function record(page:Page,id:string,child=''){
 const response=await page.request.get('/api/v1/applications/'+id+child);
 expect(response.status()).toBe(200);
 return (await response.json()).data;
}
async function decide(page:Page,office:string,id:string,decision:'APPROVE'|'REJECT',reason:string){
 await page.goto('/'+office+'/applications/'+id);
 // An approved application is rejected on the same page. A waiting one shows two choices.
 if((await record(page,id)).status==='APPROVED')await page.getByText('Reject this application now',{exact:true}).click();
 else await choose(page,decision==='APPROVE'?'Approve':'Reject');
 await page.getByLabel('Academic decision reason').fill(reason);
 const action=decision==='APPROVE'?'Approve application':'Reject application';
 await page.getByRole('button',{name:action,exact:true}).click();
 if(decision==='REJECT')await agree(page,action);
 await expect(page.getByText(decision==='REJECT'?'Application rejected.':'Application approved.',{exact:true})).toBeVisible();
}
/** Whether this person was told about a decision on the application. */
async function told(page:Page,office:string,id:string,word:RegExp){
 const response=await page.request.get('/api/v1/notifications');expect(response.status()).toBe(200);
 return (await response.json()).data.some((n:{path:string,message:string})=>n.path==='/'+office+'/applications/'+id&&word.test(n.message));
}
for(const direct of [false,true])test(direct?'DRC personal application reaches the HoD alone and releases the seat on rejection':'faculty submits, the DRC Head approves alone, the HoD is told and can still reject',async({browser,baseURL})=>{
 const input=scenario(direct?'direct':'ordinary');
 await withPages(browser,baseURL,['FACULTY','DRC_HEAD','HOD'].map(r=>setting('AKUS_E2E_'+r+'_STATE')),async(faculty,drc,hod)=>{
  const owner=direct?drc:faculty;
  if(process.env.AKUS_NATIVE_OFFERING&&process.env.AKUS_TEST_PROVIDER!=='1'){
   await owner.goto('/app/nptel/offerings/'+process.env.AKUS_NATIVE_OFFERING);
  }else{
   await owner.goto('/app/nptel/explore/import');
   await owner.getByLabel('Course preview URL').fill(input.preview);
   await owner.getByRole('button',{name:'Retrieve course'}).click();
  }
  await owner.getByRole('link',{name:'Apply for this course'}).click();
  await owner.getByLabel('Academic purpose and relevance to teaching').fill(input.purpose);
  await owner.getByRole('checkbox',{name:/share|sharing/i}).check();
  await owner.getByRole('button',{name:'Save and continue'}).click();
  await expect(owner.getByRole('listitem').and(owner.locator('[aria-current=step]'))).toContainText('Review and submit');
  const id=new URL(owner.url()).pathname.split('/').at(-2)!;
  expect(await record(owner,id,'/quota')).toBeNull();
  if(!direct){
   await owner.getByRole('link',{name:'Edit details'}).click();
   await owner.getByLabel('Academic purpose and relevance to teaching').fill(input.purpose+' (checked)');
   await owner.getByRole('button',{name:'Save and continue'}).click();
   await expect(owner.getByText(input.purpose+' (checked)',{exact:true})).toBeVisible();
  }
  await owner.getByRole('button',{name:'Submit application',exact:true}).click();
  await expect.poll(async()=>(await record(owner,id)).status).toBe(direct?'PENDING_HOD_REVIEW':'PENDING_DRC_REVIEW');
  const held=await record(owner,id,'/quota');expect(held.state).toBe('HELD');
  // The case is a task for each reviewer who may decide it, and the applicant sees who it is waiting for.
  for(const [page,office] of direct?[[hod,'hod']] as const:[[drc,'drc'],[hod,'hod']] as const){
   await page.goto('/app/tasks');await page.locator('main a[href*="/'+office+'/applications/'+id+'"]').first().click();
   await expect(page.getByRole('heading',{name:'Your decision'})).toBeVisible();
   await expect(page.getByRole('listitem').and(page.locator('[aria-current=step]'))).toContainText(direct?/Approval\s*HoD/:/Approval\s*DRC Head or HoD/);
  }
  await owner.goto('/app/home');await expect(owner.getByText(direct?'Waiting for the HoD to approve it. Your seat is held.':'Waiting for the DRC Head or HoD to approve it. Your seat is held.').first()).toBeVisible();
  if(direct){
   await drc.goto('/drc/applications/'+id);
   await expect(drc.getByText('This is your own application.')).toBeVisible();
   await expect(drc.getByRole('radio')).toHaveCount(0);
  }else{
   // The HoD's page is still open when the DRC Head approves.
   await choose(hod,'Approve');
   await hod.getByLabel('Academic decision reason').fill(input.finalReason);
   await test.step('The DRC Head approves',()=>decide(drc,'drc',id,'APPROVE',input.recommendation));
   expect((await record(owner,id)).status).toBe('APPROVED');
   const confirmed=await record(owner,id,'/quota');
   expect(confirmed.state).toBe('CONFIRMED');expect(confirmed.id).toBe(held.id);
   expect(await told(hod,'hod',id,/approved/i)).toBe(true);
   const conflict=hod.waitForResponse(r=>r.url().endsWith('/decisions')&&r.request().method()==='POST');
   await hod.getByRole('button',{name:'Approve application'}).click();
   expect((await conflict).status()).toBe(409);
   await expect(hod.getByRole('alert')).toContainText(/refresh|changed/i);
   expect((await record(owner,id,'/timeline')).filter((r:{event:string})=>r.event==='APPROVE')).toHaveLength(1);
   await hod.goto('/hod/applications/'+id);
   await expect(hod.getByRole('region',{name:'Decision',exact:true})).toContainText(input.recommendation);
   await expect(hod.getByRole('heading',{name:'Your decision'})).toHaveCount(0);
  }
  await decide(hod,'hod',id,'REJECT',input.rejectionReason);
  if(!direct)expect(await told(drc,'drc',id,/rejected/i)).toBe(true);
  expect((await record(owner,id)).status).toBe('REJECTED');
  const released=await record(owner,id,'/quota');
  expect(released.state).toBe('RELEASED');expect(released.quota_id).toBe(held.quota_id);
  const timeline=await record(owner,id,'/timeline');
  expect(timeline.some((r:{event:string,reason:string})=>r.event==='REJECT'&&r.reason===input.rejectionReason)).toBe(true);
 });
});
