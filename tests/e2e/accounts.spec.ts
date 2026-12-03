import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({trace:'off'});

const workspaces=[
 {role:'ADMIN',page:'/admin/setup/checklist',title:'Institutional setup readiness',read:'/admin/setup'},
 {role:'FACULTY',page:'/app/nptel/applications',title:'Applications',read:'/applications?scope=personal'},
 {role:'DRC_HEAD',page:'/drc/overview',title:'DRC review',read:'/me/tasks'},
 {role:'HOD',page:'/hod/overview',title:'Department office',read:'/me/tasks'},
 {role:'PRINCIPAL',page:'/principal/departments',title:'Departments',read:'/me/academic-years'}
];
for(const workspace of workspaces)test.describe(workspace.role+' institutional session',()=>{
 const storageState=process.env['AKUS_E2E_'+workspace.role+'_STATE'];
 // Capture this state through the normal Google login on the isolated acceptance host.
 test.use({storageState});
 test.skip(!storageState&&!process.env.AKUS_REQUIRE_ACCOUNTS,'Private account-holder session required.');
 test('opens the authorized workspace and its real records',async({page,request},info)=>{
  expect(storageState,'Supply AKUS_E2E_'+workspace.role+'_STATE').toBeTruthy();
  const me=await request.get('/api/v1/auth/session');
  expect(me.status(),'Institutional sign-in expired or unavailable').toBe(200);
  const actor=(await me.json()).data;
  expect(actor.roles).toContain(workspace.role);
  expect((await request.get('/api/v1'+workspace.read)).status()).toBe(200);
  if(!actor.roles.includes('ADMIN'))expect((await request.get('/api/v1/admin/setup')).status()).toBe(403);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.name));
  for(const width of [1440,1024,768,390]){
   await page.setViewportSize({width,height:900});
   await page.goto(workspace.page);
   await expect(page.getByRole('heading',{name:workspace.title,exact:true})).toBeVisible();
   await expect(page.getByText('Loading records…',{exact:true})).toHaveCount(0);
   await expect(page.getByRole('alert')).toHaveCount(0);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
   const issues=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
   expect(issues.violations.map(v=>v.id)).toEqual([]);
   await page.screenshot({path:info.outputPath(workspace.role+'-'+width+'.png'),fullPage:true});
  }
  const toggle=page.getByRole('button',{name:'Toggle navigation'});
  await toggle.click();
  await expect(page.getByRole('dialog',{name:'Workspace navigation'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  expect(errors).toEqual([]);
 });
});
