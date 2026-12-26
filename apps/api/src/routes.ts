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
// The last identity seen for each session. It only lets a read start early. The current identity is always checked.
const recent=new Map<string,Actor>();
async function read(db:pg.PoolClient,req:FastifyRequest,work:(actor:Actor)=>Promise<unknown>){
 const session=hash(req.cookies.akus_session??''),known=recent.get(session);
 const identified=identity(db,req);identified.catch(()=>{});
 // The records and the identity are read from the same snapshot in one network round trip.
 const early=known&&Promise.allSettled([work(known)]);
 let actor:Actor;
 try{actor=await identified;}catch(error){recent.delete(session);await early;throw error;}
 if(recent.size>500)recent.clear();
 recent.set(session,actor);
 if(!early)return work(actor);
 const [result]=await early;
 // The person's authority changed since the last request, so the read is repeated with the current authority.
 if(JSON.stringify(known)!==JSON.stringify(actor))throw Object.assign(new Error('Authority changed.'),{code:'40001'});
 if(result.status==='rejected')throw result.reason;
 return result.value;
}
export function api(app:FastifyInstance,pool:pg.Pool){
 return (method:'GET'|'POST'|'PATCH',path:string,handler:Handler)=>{
   const readOnly=method==='GET';
   app.route({method,url:'/api/v1'+path,handler:async(req,reply)=>{
     const result=await transaction(pool,async db=>{
       const params=req.params as {id?:string},id=params.id?uuid.parse(params.id):'',query=req.query as Record<string,string>;
       if(readOnly)return read(db,req,actor=>handler({db,actor,req,id,query}));
       const key=z.string().uuid().parse(req.headers['idempotency-key']);
       const op=method+' '+req.url.split('?')[0];
       const fingerprint=hash(JSON.stringify({query:req.query,body:req.body??null}));
       // The identity check and the key claim share one network round trip. A refused identity rolls the claim back.
       const identified=identity(db,req);
       // Claim the unique key before the mutation. Concurrent writers serialize on this row.
       const claimed=db.query("INSERT INTO idempotency_records(staff_id,operation,key,fingerprint,result,authorization_hash) SELECT staff_id,$2,$3,$4,'null','' FROM sessions WHERE token_hash=$1 ON CONFLICT DO NOTHING RETURNING key",[hash(req.cookies.akus_session??''),op,key,fingerprint]);
       claimed.catch(()=>{});
       const actor=await identified,claim=await claimed,ctx={db,actor,req,id,query};
       const authority=hash(JSON.stringify([actor.employment_id,actor.department_id,[...actor.roles].sort(),actor.review_permissions]));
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
       // Sent together with COMMIT. If this statement fails, the database refuses the commit.
       db.query('UPDATE idempotency_records SET result=$4,authorization_hash=$5 WHERE staff_id=$1 AND operation=$2 AND key=$3',[actor.id,op,key,JSON.stringify(out),authority]).catch(()=>{});
       return out;
     },{readOnly});
     // The batch failure and its replay result have committed before the conflict is returned.
     if(result && typeof result==='object' && 'recordedConflict' in result && typeof result.recordedConflict==='string')throw problem(409,result.recordedConflict);
     if(readOnly&&Array.isArray(result)){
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
