import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for(const width of [1440,1024,768,390]){
 test('institutional sign-in at '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:900});
  await page.goto('/login');await expect(page.getByRole('heading',{name:'Institutional sign-in'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Sign in with Google'})).toHaveAttribute('href','/auth/google/start');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  expect(report.violations).toEqual([]);
  await page.screenshot({path:info.outputPath('login-'+width+'.png'),fullPage:true});
  if(width===1440)for(const [route,title,action] of [
   ['/auth/processing','Completing sign-in','/app/home'],['/access-denied','Access denied','/login'],
   ['/not-provisioned','Roster record required','/login'],['/service-unavailable','Service unavailable','/app/home'],
   ['/404','Page unavailable','/app/home']
  ])await test.step('Public recovery page '+route,async()=>{
   await page.goto(route);
   await expect(page.getByRole('main').getByRole('heading',{name:title,level:1})).toBeVisible();
   await expect(page.getByRole('main').getByRole('link')).toHaveAttribute('href',action);
   const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
   expect(scan.violations.map(v=>v.id)).toEqual([]);
  });
 });
}
test('unauthenticated user cannot read or mutate institutional records',async({request})=>{
 for(const path of ['/api/v1/applications','/api/v1/subjects','/api/v1/audit']){
  const response=await request.get(path);expect(response.status()).toBe(401);
 }
 const denied=await request.post('/api/v1/staff',{data:{}});expect(denied.status()).toBe(401);
});
