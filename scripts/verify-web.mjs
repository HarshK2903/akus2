// Check the compiled public routes and the accessibility rules that a DOM implementation can evaluate.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {JSDOM}=require('jsdom');
const axe=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const root=path.resolve(process.argv[2]||'apps/web/dist');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const src=html.match(/src="([^"]+\.js)"/)?.[1];
assert.ok(src,'A Vite production entry point is required.');
const script=fs.readFileSync(path.join(root,src),'utf8');
const rules=['document-title','html-has-lang','html-lang-valid','link-name','heading-order','page-has-heading-one','landmark-one-main','region'];
for(const [route,title,href] of [
 ['/login','Institutional sign-in','/auth/google/start'],['/access-denied','Access denied','/login'],
 ['/not-provisioned','Roster record required','/login'],['/service-unavailable','Service unavailable','/app/home'],
 ['/auth/processing','Completing sign-in','/app/home'],['/404','Page unavailable','/app/home']
]){
 const dom=new JSDOM(html,{url:'http://localhost:3000'+route,runScripts:'outside-only'});
 try{
  dom.window.TextEncoder=TextEncoder;dom.window.TextDecoder=TextDecoder;
  dom.window.eval(script);
  const deadline=Date.now()+2000;
  while(!dom.window.document.querySelector('main h1')&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(dom.window.document.querySelector('main h1')?.textContent,title);
  assert.equal(dom.window.document.querySelector('main a')?.getAttribute('href'),href);
  dom.window.eval(axe);
  const result=await dom.window.axe.run(dom.window.document,{runOnly:{type:'rule',values:rules}});
  assert.equal(result.violations.length,0,result.violations.map(v=>v.id).join(", "));
  console.log('PASS',route,'DOM and axe:',result.passes.length,'passed,',result.incomplete.length,'incomplete,',result.inapplicable.length,'inapplicable');
 }finally{dom.window.close();}
}
