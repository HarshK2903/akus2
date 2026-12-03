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
 await page.getByLabel('Decision',{exact:true}).selectOption(decision);
 await page.getByLabel('Academic decision reason').fill(reason);
 if(decision==='REJECT')page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Record decision'}).click();
 await expect(page.getByText('Saved.',{exact:true})).toBeVisible();
}
for(const direct of [false,true])test(direct?'DRC personal application reaches the HoD directly and releases the seat on rejection':'faculty submits, DRC recommends, HoD confirms and manual rejection releases the origin seat',async({browser,baseURL})=>{
 const input=scenario(direct?'direct':'ordinary');
 const states=await Promise.all(['FACULTY','DRC_HEAD','HOD'].map(role=>browser.newContext({baseURL,storageState:setting('AKUS_E2E_'+role+'_STATE')})));
 try{
  const [faculty,drc,hod]=await Promise.all(states.map(state=>state.newPage()));
  const owner=direct?drc:faculty;
  await owner.goto('/app/nptel/explore/import');
  await owner.getByLabel('Course preview URL').fill(input.preview);
  await owner.getByRole('button',{name:'Retrieve course'}).click();
  await owner.getByRole('link',{name:'Create draft'}).click();
  await owner.getByLabel('Academic purpose and relevance to teaching').fill(input.purpose);
  await owner.getByRole('checkbox',{name:/share|sharing/i}).check();
  await owner.getByRole('button',{name:'Save draft'}).click();
  await expect(owner.getByRole('heading',{name:'Check eligibility'})).toBeVisible();
  const id=new URL(owner.url()).pathname.split('/').at(-2)!;
  expect(await record(owner,id,'/quota')).toBeNull();
  await owner.getByRole('link',{name:'Review and submit',exact:true}).click();
  await owner.getByRole('button',{name:'Submit application',exact:true}).click();
  await expect.poll(async()=>(await record(owner,id)).status).toBe(direct?'PENDING_HOD_REVIEW':'PENDING_DRC_REVIEW');
  const held=await record(owner,id,'/quota');expect(held.state).toBe('HELD');
  if(direct){
   await drc.goto('/drc/applications/'+id);
   await expect(drc.getByRole('heading',{name:'Review application'})).toBeVisible();
   await expect(drc.getByRole('button',{name:'Record decision'})).toHaveCount(0);
  }else{
   await decide(drc,'drc',id,'APPROVE',input.recommendation);
   expect((await record(owner,id)).status).toBe('PENDING_HOD_REVIEW');
   await decide(hod,'hod',id,'APPROVE',input.finalReason);
   const confirmed=await record(owner,id,'/quota');
   expect(confirmed.state).toBe('CONFIRMED');expect(confirmed.id).toBe(held.id);
  }
  await decide(hod,'hod',id,'REJECT',input.rejectionReason);
  expect((await record(owner,id)).status).toBe('REJECTED');
  const released=await record(owner,id,'/quota');
  expect(released.state).toBe('RELEASED');expect(released.quota_id).toBe(held.quota_id);
  const timeline=await record(owner,id,'/timeline');
  expect(timeline.some((r:{event:string,reason:string})=>r.event==='REJECT'&&r.reason===input.rejectionReason)).toBe(true);
 }finally{await Promise.all(states.map(state=>state.close()));}
});
