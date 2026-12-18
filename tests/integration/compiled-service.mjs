import assert from 'node:assert/strict';
import {buildApp} from '../../apps/api/dist/apps/api/src/server.js';

const app=await buildApp();
try{
 const info=(await app.inject('/openapi.json')).json();
 assert.equal(info.openapi,'3.1.0');
 let checked=0;
 for(const [template,operations] of Object.entries(info.paths)){
  if(!template.startsWith('/api/v1/'))continue;
  const url=template.replace(/\{[^}]+\}/g,'11111111-1111-4111-8111-111111111111');
  for(const op of Object.keys(operations)){
   const r=await app.inject({url,method:op.toUpperCase()});
   assert.equal(r.statusCode,401,op+' '+template);
   checked++;
  }
 }
 for(const url of ['/login','/app/home','/principal/overview']){
  const response=await app.inject({url,headers:{accept:'text/html'}});
  assert.equal(response.statusCode,200);assert.match(response.payload,/<div id="root"/);
  const assets=[...response.payload.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)];
  assert.ok(assets.length>=2);for(const asset of assets)assert.equal((await app.inject(asset[1])).statusCode,200);
 }
 assert.equal((await app.inject('/health/live')).json().status,'live');
 assert.equal((await app.inject('/index.html')).statusCode,200);
 for(const url of ['/app/home','/admin/overview']){
  const head=await app.inject({url,method:'HEAD',headers:{accept:'*/*'}});
  assert.equal(head.statusCode,200);assert.match(head.headers['content-type'],/text\/html/);assert.equal(head.body,'');
  assert.equal((await app.inject(url)).statusCode,200);
  assert.equal((await app.inject({url,headers:{accept:'application/json'}})).statusCode,404);
 }
 const icon=await app.inject('/favicon.ico');
 assert.equal(icon.headers.location,'/akus-mark.png');
 const image=await app.inject(icon.headers.location);
 assert.equal(image.statusCode,200);assert.equal(image.headers['content-type'],'image/png');
 assert.equal((await app.inject({url:'/assets/missing.css',headers:{accept:'text/html'}})).statusCode,404);
 for(const url of ['/private-evidence/document.pdf','/.env','/assets/unknown/private.pdf','/api/v1/unknown']){
  const response=await app.inject({url,headers:{accept:'text/html'}});
  assert.equal(response.statusCode,404);assert.match(response.headers['content-type'],/application\/json/);
 }
 const unavailable=await app.inject({url:'/api/v1/me',cookies:{akus_session:'unbound-test-cookie'}});
 assert.equal(unavailable.statusCode,503);assert.equal(unavailable.json().error.code,'HTTP_503');
 assert.equal((await app.inject('/health/ready')).statusCode,503);
 const unconfigured=await app.inject('/auth/google/start');
 assert.equal(unconfigured.statusCode,503);
 assert.equal(unconfigured.headers.location,undefined);
 const incomplete=await app.inject('/auth/google/callback');
 assert.equal(incomplete.statusCode,302);
 assert.equal(incomplete.headers.location,'/access-denied');
 assert.ok(!incomplete.cookies.some(cookie=>cookie.name==='akus_session'));
 console.log('PASS unconfigured OIDC start and incomplete callback issue no institutional login.');
 console.log('PASS compiled Fastify: '+checked+' protected methods require a session, three SPA entry paths serve built assets, liveness responds.');
}finally{await app.close();}
