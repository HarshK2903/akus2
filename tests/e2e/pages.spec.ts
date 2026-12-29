import fs from 'node:fs';
import {expect,test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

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
  const requireAdminInventory=role==='ADMIN'&&process.env.AKUS_REQUIRE_ADMIN_INVENTORY==='1';
  const failures:string[]=[];
  const accessibility:{route:string,rule:string,elements:unknown[]}[]=[];
  page.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+new URL(r.url()).pathname);});
  page.on('pageerror',err=>failures.push(err.message));
  for(const [template,address] of target){
   await test.step(template,async()=>{
    await page.goto(address,{waitUntil:'networkidle'});
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main h1')).not.toHaveText(/Page unavailable|Access denied/);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(failures,address).toEqual([]);
    if(requireAdminInventory){
     const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
     for(const violation of audit.violations)accessibility.push({route:template,rule:violation.id,elements:violation.nodes.map(n=>n.target)});
    }
    if(requireAdminInventory&&template==='/admin/staff'){
     const session=await page.request.get('/api/v1/auth/session');
     expect(session.status()).toBe(200);
     const {data:actor}=await session.json();
     // An Admin's own record intentionally has no direct edit or transfer actions.
     await page.goto('/admin/staff?view=everyone',{waitUntil:'networkidle'});
     const links=await page.locator('main table a[href^="/admin/staff/"]').evaluateAll(items=>items.map(a=>(a as HTMLAnchorElement).pathname));
     const otherStaff=links.find(href=>href!=='/admin/staff/'+actor.id);
     expect(otherStaff,'A visible independent staff record is required to verify Admin actions').toBeTruthy();
     target.set('/admin/staff/:id',otherStaff!);
    }
    if(template==='/principal/overview'){
     // The department directory may list an empty department first. The faculty
     // directory links to visible people across all departments in the selected year.
     await page.getByRole('navigation',{name:'Workspace',exact:true}).getByRole('link',{name:'Faculty',exact:true}).click();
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
     await expect(page.locator('main')).toContainText(staff.employee_id);
     await expect(page.getByRole('heading',{name:'Yearly requirement',exact:true})).toBeVisible();
     await expect(page.getByRole('heading',{name:'Teaching subjects',exact:true})).toBeVisible();
    }
    for(const href of await page.locator('main a[href^="/"]').evaluateAll(links=>links.map(a=>(a as HTMLAnchorElement).pathname))){
     const route=routes.find(r=>r.pattern.test(href));
     if(route&&!target.has(route.template))target.set(route.template,href);
    }
   });
  }
  const remaining=paths.filter(p=>!target.has(p)),file=info.outputPath('route-inventory.json');
  fs.mkdirSync(info.outputDir,{recursive:true});fs.writeFileSync(file,JSON.stringify({visited:[...target.keys()],withoutVisibleRecord:remaining,...(requireAdminInventory?{accessibilityViolations:accessibility}:{})},null,2));
  await info.attach('route-inventory',{path:file,contentType:'application/json'});
  if(role==='PRINCIPAL'||requireAdminInventory)expect(remaining).toEqual([]);
  expect(accessibility).toEqual([]);
  if(remaining.length)console.log(role+' detail routes without a visible record: '+remaining.join(', '));
  console.log(role+' opened '+target.size+'/'+paths.length+' specified routes with the available records.');
 });
});
