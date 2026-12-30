import {EvidenceServiceError} from './private-file.ts';
import {correctionFiles} from './correction-files.ts';
import {adminOperations} from './admin-operations.ts';
import Fastify,{LogController,type FastifyReply} from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import serve from '@fastify/static';
import pg from 'pg';
import {z} from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {authRoutes,problem} from './auth.ts';
import {migrations,serviceConnection} from './database.ts';
import {explain} from './messages.ts';
import {api} from './routes.ts';
import {academicRoutes} from './academic.ts';
import {institutionRoutes} from './institution.ts';
import {providerRoutes} from './provider.ts';
import {evidenceRoutes} from './evidence.ts';
import {operationsRoutes} from './operations.ts';
import {notificationActions} from './notify.ts';
import {participationDocuments} from './participation-documents.ts';
import {oversightRoutes} from './oversight.ts';
import {readModels} from './read-models.ts';
import {documentRoutes} from './openapi.ts';
import {reviewRoutes} from './review.ts';
import {lifecycleRoutes} from './lifecycle.ts';
import {importRoutes} from './imports.ts';
pg.types.setTypeParser(1082,value=>value);
export async function buildApp(){
 const pool=new pg.Pool(serviceConnection(process.env.DATABASE_URL));
 const app=Fastify({logger:{level:process.env.LOG_LEVEL||'info'},logController:new LogController({disableRequestLogging:true}),genReqId:()=>randomUUID(),bodyLimit:1024*1024});
 // The network can cut a connection at any time, also while a request holds it. Without a listener on every connection Node ends the service.
 pool.on('connect',client=>{client.on('error',()=>app.log.error('Database connection interrupted.'));});
 // The pool repeats the same event for a connection nobody holds, and replaces it.
 pool.on('error',()=>{});
 await app.register(cookie);
 app.addHook('onRequest',async req=>{
  if(req.routeOptions.url?.startsWith('/api/v1/') && !req.cookies.akus_session)throw problem(401,'Sign in with your institutional Google account.');
 });
 await app.register(rateLimit,{global:false});
 const maxMB=z.coerce.number().int().min(1).max(40).parse(process.env.MAX_CERTIFICATE_UPLOAD_MB||10);
 await app.register(multipart,{limits:{fileSize:maxMB*1024*1024,files:1,fields:1,parts:2,fieldSize:32768}});
 app.addHook('onSend',async(req,reply,payload)=>{
   reply.headers({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
   'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
   if(!reply.hasHeader('Cache-Control'))reply.header('Cache-Control','no-store');
   app.log.info({requestId:req.id,method:req.method,route:req.routeOptions.url,status:reply.statusCode},'request');return payload;
 });
 app.setErrorHandler(async(error,req,reply)=>{
  if(error instanceof EvidenceServiceError){
   app.log.error({requestId:req.id,service:error.service},'Private evidence intake unavailable.');
   try{
    await pool.query("INSERT INTO notifications(staff_id,event_key,message,path) SELECT a.staff_id,'evidence:'||$1::text||':'||today()::text,$2,'/admin/operations' FROM current_authority a WHERE a.role='ADMIN' ON CONFLICT DO NOTHING",
     [error.service,error.message]);
   }catch{app.log.error({requestId:req.id},'Could not record evidence service alert.');}
  }
  const err=error as Error & {statusCode?:number,code?:string};
  const mapped:Record<string,number>={'23505':409,'23503':422,'23514':422,'23P01':409,'22P02':422,'40001':409,'40P01':409,ECONNREFUSED:503,ETIMEDOUT:503,ENOTFOUND:503,EAI_AGAIN:503,ENOSPC:503};
  const domain=/^P0(403|404|409|422)$/.test(err.code||'');
  const status=error instanceof z.ZodError?422:domain?Number(err.code!.slice(2)):mapped[err.code||'']??err.statusCode??500;
  if(status>=500)app.log.error({requestId:req.id,route:req.routeOptions.url,status,code:err.code},'Request could not be completed.');
  const safe=domain||(!err.code && err.statusCode)?err.message:explain(err)??(status===413?'Upload exceeds the configured limit.':status===429?'Too many attempts. Wait a minute, then try again.':status===503?'The service is temporarily unavailable. Try again in a moment.':'The request could not be completed.');
  return reply.code(status).send({error:{code:domain?err.code:'HTTP_'+status,message:safe,requestId:req.id,fieldErrors:error instanceof z.ZodError?z.flattenError(error).fieldErrors:{}}});
 });
 documentRoutes(app);
 app.get('/health/live',async()=>({status:'live'}));
 const expectedMigrations=migrations();
 app.get('/health/ready',async(_req,reply)=>{
  try{
   const {rows}=await pool.query('SELECT id,checksum FROM migration_history ORDER BY id');
   const ready=rows.length===expectedMigrations.length&&rows.every((r,i)=>r.id===expectedMigrations[i].id&&r.checksum===expectedMigrations[i].checksum);
   return ready?{status:'ready'}:reply.code(503).send({status:'migration-required'});
  }catch{return reply.code(503).send({status:'database-unavailable'});}
 });
 const route=api(app,pool);
 adminOperations(route);
 correctionFiles(app,pool,route);
 authRoutes(app,pool);institutionRoutes(route);academicRoutes(route);providerRoutes(app,pool);evidenceRoutes(app,pool,route);
 importRoutes(app,pool,route);
 lifecycleRoutes(route);
 reviewRoutes(route);
 readModels(route);
 oversightRoutes(route);
 participationDocuments(app,pool,route);
 notificationActions(route);
 const stopScheduler=operationsRoutes(route,pool,app.log);
 if(fs.existsSync('apps/web/dist/index.html')){
  const webRoot=path.resolve('apps/web/dist');
  await app.register(serve,{root:webRoot,serve:false});
  // The file sender receives only names from the build. It never resolves a request URL.
  for(const asset of fs.readdirSync(path.join(webRoot,'assets'),{withFileTypes:true})){
   if(!asset.isFile()||!/^[a-zA-Z0-9_.-]+$/.test(asset.name))continue;
   const file='assets/'+asset.name;
   // Built names contain a content hash, so a browser may keep them until the next release.
   app.get('/'+file,(_req,reply)=>reply.sendFile(file,{maxAge:'1y',immutable:true}));
  }
  app.get('/index.html',(_req,reply)=>page(reply));
  app.get('/akus-mark.png',(_req,reply)=>reply.sendFile('akus-mark.png',{maxAge:'1d'}));
  app.get('/favicon.ico',(_req,reply)=>reply.redirect('/akus-mark.png'));
  const page=(reply:FastifyReply)=>reply.header('Cache-Control','no-cache').sendFile('index.html',{cacheControl:false});
  const publicPages=new Set(['/','/login','/access-denied','/not-provisioned','/service-unavailable','/auth/processing','/404']);
  app.setNotFoundHandler((req,reply)=>{
   const pathname=req.url.split('?')[0];
   const workspace=/^\/(?:app|admin|drc|hod|principal)(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(pathname);
   const accepts=(req.headers.accept??'*/*').split(',').map(item=>item.trim().split(';')[0]);
   if((req.method==='GET'||req.method==='HEAD') && (publicPages.has(pathname)||workspace)
      && (accepts.includes('text/html')||accepts.includes('*/*')))return page(reply);
   return reply.code(404).send({error:{code:'NOT_FOUND',message:'Resource unavailable.',requestId:req.id,fieldErrors:{}}});
  });
 }
 app.addHook('onClose',async()=>{await stopScheduler();await pool.end();});
 return app;
}
async function main(){
 const app=await buildApp();
 process.once('SIGTERM',()=>void app.close());process.once('SIGINT',()=>void app.close());
 await app.listen({host:process.env.APP_HOST||'127.0.0.1',port:z.coerce.number().int().min(1).max(65535).parse(process.env.APP_PORT||3000)});
}
if(import.meta.main)main().catch(error=>{const code=typeof error?.code==='string'?error.code:'STARTUP_FAILED';console.error('AKUS could not start ('+code+'). Check configuration and listener permissions.');process.exitCode=1;});
