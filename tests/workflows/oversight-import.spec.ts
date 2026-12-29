import {randomUUID} from 'node:crypto';
import {test,expect,type Page} from '@playwright/test';
import {choose} from './sessions.ts';

function required(name:string){
 const value=process.env[name];
 if(!value)throw Error('Supply '+name+' for isolated acceptance.');
 return value;
}

async function departmentCount(page:Page,code:string){
 let count=0;
 for(let n=1;;n++){
  const response=await page.request.get('/api/v1/departments?page='+n+'&pageSize=200');
  expect(response.status()).toBe(200);
  const {data,pagination}=await response.json();
  count+=data.filter((row:{code:string})=>row.code===code).length;
  if(n*pagination.pageSize>=pagination.total)return count;
 }
}

test('Admin previews one official department, confirms it and reimports the same file',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,storageState:required('AKUS_E2E_ADMIN_STATE')});
 try{
  const page=await context.newPage();
  const file=required('AKUS_E2E_DEPARTMENT_FILE'),code=required('AKUS_E2E_DEPARTMENT_CODE');
  async function upload(opens='Import preview'){
   await page.goto('/admin/imports/new');
   await choose(page,'Departments');
   await page.getByLabel('Institutional record file').setInputFiles(file);
   await page.getByRole('button',{name:'Check the file'}).click();
   await expect(page.getByText(opens,{exact:true})).toBeVisible();
   return new URL(page.url()).pathname.split('/').at(-2)!;
  }
  expect(await departmentCount(page,code),'Use one new authorized department in the isolated database.').toBe(0);
  const id=await upload();
  await expect(page.getByText('The row is correct.')).toBeVisible();
  for(const total of ['1 New','0 Changed','0 No change','0 Needs correction'])await expect(page.getByRole('listitem').filter({hasText:new RegExp('^'+total+'$')})).toBeVisible();
  expect(await departmentCount(page,code)).toBe(0);
  await page.getByRole('button',{name:'Check again'}).click();
  await expect(page.getByText('Rows checked again.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Confirm and save'}).click();
  await expect(page.getByText('Import results',{exact:true})).toBeVisible();
  expect(await departmentCount(page,code)).toBe(1);
  expect(await upload('Import results')).toBe(id);
  await expect(page.getByText('This file was uploaded before. Its existing record is open.')).toBeVisible();
  await expect(page.getByText('These records are saved.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Confirm and save'})).toHaveCount(0);
  expect(await departmentCount(page,code)).toBe(1);
 }finally{await context.close();}
});

test('Principal drills into an authorized faculty report and cannot change an official record',async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,storageState:required('AKUS_E2E_PRINCIPAL_STATE')});
 try{
  const page=await context.newPage();
  const department=required('AKUS_E2E_REPORT_DEPARTMENT'),staff=required('AKUS_E2E_REPORT_STAFF'),year=required('AKUS_E2E_REPORT_YEAR');
  const faculty=await page.request.get('/api/v1/oversight/faculty/'+staff+'?year='+encodeURIComponent(year));
  expect(faculty.status()).toBe(200);
  const {data:member}=await faculty.json();
  expect(member.department_id).toBe(department);
  await page.goto('/principal/departments?year='+encodeURIComponent(year));
  await expect(page.getByRole('heading',{name:'Departments',exact:true})).toBeVisible();
  const departmentLink=page.locator('a[href*="/principal/departments/'+department+'?"]');
  await page.getByLabel('Search records').fill(member.department);
  await departmentLink.click();
  await expect(page.getByRole('heading',{level:1,name:member.department,exact:true})).toBeVisible();
  await page.getByLabel('Search records').fill(member.employee_id);
  await page.locator('a[href*="/principal/faculty/'+staff+'?"]').click();
  await expect(page.getByRole('heading',{level:1,name:member.name,exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Yearly requirement'})).toBeVisible();
  const session=await page.request.get('/api/v1/auth/session');
  expect(session.status()).toBe(200);
  const {data:actor}=await session.json();
  expect(actor.roles).toContain('PRINCIPAL');expect(actor.roles).not.toContain('ADMIN');
  // A nonexistent target also keeps the permission check independent of any mutable live row.
  const denied=await page.request.patch('/api/v1/departments/'+randomUUID(),{
   headers:{origin:baseURL!,'x-csrf-token':actor.csrf,'idempotency-key':randomUUID()},
   data:{name:'Acceptance',archived:false,expectedVersion:1,reason:'Scoped permission acceptance'}
  });
  expect(denied.status()).toBe(403);
  expect((await denied.json()).error.message).toContain('Admin');
 }finally{await context.close();}
});
