import fs from 'node:fs';
import {expect,test} from '@playwright/test';

const spec=fs.readFileSync('docs/MASTER_SPECIFICATION.md','utf8').split('## 23.')[1].split('## 24.')[0];
const workspaces=[['Faculty','FACULTY','/app/nptel'],['DRC','DRC_HEAD','/drc'],['HoD','HOD','/hod'],['Principal','PRINCIPAL','/principal'],['Admin','ADMIN','/admin']];
for(const [name,role,base] of workspaces)test.describe(name+' page inventory',()=>{
 const storageState=process.env['AKUS_E2E_'+role+'_STATE'];
 test.use({storageState});
 test.skip(!storageState&&!process.env.AKUS_REQUIRE_ACCOUNTS,'Authorized role session required.');
 test('reads the specified pages and available detail records',async({page},info)=>{
  test.setTimeout(120000);
  expect(storageState).toBeTruthy();
  const paths=spec.split(name+' `'+base+'/`:')[1].split('```')[1].trim().split(/\s+/).map(route=>base+'/'+route);
  if(role==='FACULTY')for(const match of spec.split('Shared `/app/`: ')[1].split('\n')[0].matchAll(/`([^`]+)`/g))paths.push('/app/'+match[1]);
  const routes=paths.map(template=>({template,pattern:new RegExp('^'+template.replace(/:\w+/g,'[a-f0-9-]{36}')+'$')}));
  const target=new Map(paths.filter(p=>!p.includes(':')).map(p=>[p,p]));
  const failures:string[]=[];
  page.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+new URL(r.url()).pathname);});
  page.on('pageerror',err=>failures.push(err.message));
  for(const [template,address] of target){
   await test.step(template,async()=>{
    await page.goto(address,{waitUntil:'networkidle'});
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main h1')).not.toHaveText(/Page unavailable|Access denied/);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(failures,address).toEqual([]);
    if(template==='/principal/overview'){
     // The department directory may list an empty department first. The faculty
     // directory links to visible people across all departments in the selected year.
     await page.getByRole('navigation',{name:'Principal oversight'}).getByRole('link',{name:'Faculty',exact:true}).click();
     await expect(page.locator('main h1')).toHaveText('Faculty');
     const member=page.locator('main table a[href^="/principal/faculty/"]').first();
     await expect(member).toBeVisible();
     target.set('/principal/faculty/:id',(await member.getAttribute('href'))!);
    }
    if(template==='/principal/faculty/:id'){
     const url=new URL(page.url()),id=url.pathname.split('/').at(-1);
     const year=await page.getByLabel('Academic year',{exact:true}).inputValue();
     expect(url.searchParams.get('year')).toBe(year);
     const response=await page.request.get('/api/v1/oversight/faculty/'+id+'?year='+year);
     expect(response.status()).toBe(200);
     const {data:staff}=await response.json();
     expect(staff.id).toBe(id);
     await expect(page.locator('main dd').filter({hasText:staff.employee_id}).first()).toHaveText(staff.employee_id);
     await expect(page.getByRole('heading',{name:'Annual obligation',exact:true})).toBeVisible();
     await expect(page.getByRole('heading',{name:'Teaching subjects',exact:true})).toBeVisible();
    }
    for(const href of await page.locator('main a[href^="/"]').evaluateAll(links=>links.map(a=>(a as HTMLAnchorElement).pathname))){
     const route=routes.find(r=>r.pattern.test(href));
     if(route&&!target.has(route.template))target.set(route.template,href);
    }
   });
  }
  const remaining=paths.filter(p=>!target.has(p)),file=info.outputPath('route-inventory.json');
  if(role==='PRINCIPAL')expect(remaining).toEqual([]);
  fs.mkdirSync(info.outputDir,{recursive:true});fs.writeFileSync(file,JSON.stringify({visited:[...target.keys()],withoutVisibleRecord:remaining},null,2));
  await info.attach('route-inventory',{path:file,contentType:'application/json'});
  if(remaining.length)console.log(role+' detail routes without a visible record: '+remaining.join(', '));
  console.log(role+' opened '+target.size+'/'+paths.length+' specified routes with the available records.');
 });
});
