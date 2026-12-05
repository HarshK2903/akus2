import {pageOf} from '../../../packages/policy/src/policy.ts';
import type { FastifyInstance,FastifyRequest } from 'fastify';
import type pg from 'pg';
import {z} from 'zod';
import {hash,identity,problem} from './auth.ts';
import {transaction} from './database.ts';
export const uuid=z.uuid(),reason=z.string().trim().min(1).max(3000),date=z.iso.date(),version=z.number().int().positive();
export type Actor=Awaited<ReturnType<typeof identity>>;
export type Context={db:pg.PoolClient,actor:Actor,req:FastifyRequest,id:string,query:Record<string,string>};
type Handler=(ctx:Context)=>Promise<unknown>;
export function api(app:FastifyInstance,pool:pg.Pool){
 return (method:'GET'|'POST'|'PATCH',path:string,handler:Handler)=>{
   app.route({method,url:'/api/v1'+path,handler:async(req,reply)=>{
     const result=await transaction(pool,async db=>{
       const actor=await identity(db,req),params=req.params as {id?:string};
       const ctx={db,actor,req,id:params.id?uuid.parse(params.id):'',query:req.query as Record<string,string>};
       if(method==='GET')return handler(ctx);
       const key=z.string().uuid().parse(req.headers['idempotency-key']);
       const op=method+' '+req.url.split('?')[0];
       const fingerprint=hash(JSON.stringify({query:req.query,body:req.body??null}));
       const authority=hash(JSON.stringify([actor.employment_id,actor.department_id,[...actor.roles].sort(),actor.review_permissions]));
       // Claim the unique key before the mutation. Concurrent writers serialize on this row.
       const claim=await db.query("INSERT INTO idempotency_records(staff_id,operation,key,fingerprint,result,authorization_hash) VALUES($1,$2,$3,$4,'null',$5) ON CONFLICT DO NOTHING RETURNING key",[actor.id,op,key,fingerprint,authority]);
       if(!claim.rowCount){
        const {rows:[old]}=await db.query('SELECT fingerprint,result,authorization_hash FROM idempotency_records WHERE staff_id=$1 AND operation=$2 AND key=$3',[actor.id,op,key]);
        if(!old||old.fingerprint!==fingerprint||old.authorization_hash!==authority)throw problem(409,'The request payload or authority has changed. Refresh before starting a new action.');
        if(ctx.id && ['applications','certificates','extensions'].includes(path.split('/')[1])){
         const kind=path.split('/')[1];
         const action=kind==='applications'?'APPLICATION':kind==='certificates'?'CERTIFICATE':'EXTENSION';
         const {rowCount}=await db.query(`SELECT FROM nptel_applications a WHERE a.id=CASE $3::text WHEN 'APPLICATION' THEN $2::uuid
           WHEN 'CERTIFICATE' THEN (SELECT application_id FROM certificate_submissions WHERE id=$2) ELSE (SELECT application_id FROM extension_requests WHERE id=$2) END
           AND case_access($1,a.staff_id,a.responsible_department_id,$3)`,[actor.id,ctx.id,action]);
         if(!rowCount)throw problem(403,'The record is outside your current scope.');
        }
        return old.result;
       }
       const out=await handler(ctx);
       await db.query('UPDATE idempotency_records SET result=$4 WHERE staff_id=$1 AND operation=$2 AND key=$3',[actor.id,op,key,JSON.stringify(out)]);
       return out;
     });
     // The batch failure and its replay result have committed before the conflict is returned.
     if(result && typeof result==='object' && 'recordedConflict' in result && typeof result.recordedConflict==='string')throw problem(409,result.recordedConflict);
     if(method==='GET'&&Array.isArray(result)){
      const paging=z.object({page:z.coerce.number().int().positive().max(2147483647).default(1),pageSize:z.coerce.number().int().min(1).max(200).default(50)}).parse(req.query);
      return reply.send(pageOf(result,paging.page,paging.pageSize));
     }
     const creates=['/departments','/staff','/subjects','/academic-years','/teaching-assignments','/applications/drafts','/profile-change-requests','/prior-outcome-reviews','/delegations','/staff/:id/employment','/staff/:id/appointments','/applications/:id/extensions'];
     return reply.code(method==='POST'&&creates.includes(path)?201:200).send({data:result});
   }});
 };
}
export type Register=ReturnType<typeof api>;
export async function audit(ctx:Context,resource:string,row:{id:string},event:string,why:string,previous:unknown=null){
 await ctx.db.query('SELECT record_event($1,a.role,a.id,a.department_id,$2,$3,$4,$5,$6,$7,$8) FROM current_authority a WHERE a.staff_id=$1 AND a.role=$9 LIMIT 1',
 [ctx.actor.id,resource,row.id,event,JSON.stringify(previous),JSON.stringify(row),why,ctx.req.id,'ADMIN']);
}
