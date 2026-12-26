import type {FastifyInstance,FastifyRequest} from 'fastify';
import type pg from 'pg';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {identity,problem} from './auth.ts';
import {uuid,reason,type Register} from './routes.ts';
import {transaction} from './database.ts';
import {discardUnreferenced} from './participation-documents.ts';
import {stagePdf} from './private-file.ts';

const root=path.resolve(process.env.EVIDENCE_STORAGE_PATH||'private-evidence');
async function authorize(db:pg.PoolClient,req:FastifyRequest,id:string){
 const actor=await identity(db,req);
 const {rows:[record]}=await db.query(`SELECT a.staff_id,a.responsible_department_id,r.actor_role,r.appointment_id,today()>d.effective_date AS deadline_passed,(c.submitted_at AT TIME ZONE 'Asia/Kolkata')::date<=d.effective_date AS on_time
 FROM certificate_submissions c JOIN nptel_applications a ON a.id=c.application_id JOIN completion_deadlines d ON d.application_id=a.id
 CROSS JOIN LATERAL reviewer($1,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE') r
 WHERE c.id=$2 AND a.staff_id<>$1 AND a.status IN ('APPROVED','CLOSED_SEPARATION')`,[actor.id,id]);
 if(!record)throw problem(404,'No current independent certificate review is available for this record.');
 return {actor,record};
}
export function correctionFiles(app:FastifyInstance,pool:pg.Pool,route:Register){
 route('GET','/certificates/:id/correction-files',async c=>{
  const {record}=await authorize(c.db,c.req,c.id);
  const {rows}=await c.db.query('SELECT file_id,original_name,uploaded_at,timely FROM certificate_review_files WHERE certificate_id=$1 ORDER BY uploaded_at,file_id',[c.id]);
  return {canUpload:record.on_time,deadlinePassed:record.deadline_passed,files:rows};
 });
 app.get('/api/v1/certificates/:id/correction-files/:file',async(req,reply)=>{
  const {id,file}=z.object({id:uuid,file:uuid}).parse(req.params);
  const key=await transaction(pool,async db=>{
   await authorize(db,req,id);
   const {rows:[row]}=await db.query('SELECT e.storage_key FROM certificate_review_files f JOIN evidence_files e ON e.id=f.file_id WHERE f.certificate_id=$1 AND f.file_id=$2',[id,file]);
   if(!row)throw problem(404,'Evidence unavailable.');
   return uuid.parse(row.storage_key);
  },{readOnly:true});
  return reply.header('Content-Disposition','attachment; filename="correction.pdf"').type('application/pdf').send(createReadStream(path.join(root,key)));
 });
 app.post('/api/v1/certificates/:id/correction-files',async req=>{
  const {id}=z.object({id:uuid}).parse(req.params);
  const submittedOnTime=async(db:pg.PoolClient)=>{
   const context=await authorize(db,req,id);
   if(!context.record.on_time)throw problem(409,'This certificate was not submitted by its completion deadline.');
   return context;
  };
  await transaction(pool,submittedOnTime,{readOnly:true});
  let data:Buffer|undefined,name='',note='';
  for await(const part of req.parts()){
   if(part.type==='file'&&part.fieldname==='pdf'&&!data){
    data=await part.toBuffer();
    if(part.file.truncated)throw problem(413,'PDF exceeds the upload limit.');
    name=path.basename(part.filename).replace(/[\x00-\x1f\x7f]/g,'').slice(0,200)||'correction.pdf';
   }else if(part.type==='field'&&part.fieldname==='reason'&&!note)note=reason.parse(part.value);
   else throw problem(422,'Supply a PDF and the reason for attaching it.');
  }
  if(!data||!note)throw problem(422,'Supply a PDF and a correction reason.');
  const staged=await stagePdf(root,data);
  try{
   return await transaction(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[staged.key]);
    const {actor,record}=await submittedOnTime(db);
    await db.query('SELECT id FROM certificate_submissions WHERE id=$1 FOR UPDATE',[id]);
    const {rows:[prior]}=await db.query('SELECT file_id FROM certificate_review_files WHERE certificate_id=$1 AND sha256=$2 LIMIT 1',[id,staged.digest]);
    if(prior)return {data:prior};
    const {rows:[file]}=await db.query("INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES($1,$2,$3,$4,$5,'CLEAN') RETURNING id",[record.staff_id,staged.key,name,staged.size,staged.digest]);
    await db.query('INSERT INTO certificate_correction_files(certificate_id,file_id,actor_id,reason) VALUES($1,$2,$3,$4)',[id,file.id,actor.id,note]);
    await db.query("SELECT record_event($1,$2,$3,$4,'certificate',$5,'CORRECTION_FILE_RECEIVED',NULL,$6,$7,$8)",[actor.id,record.actor_role,record.appointment_id,record.responsible_department_id,id,JSON.stringify({fileId:file.id,afterDeadline:record.deadline_passed}),note,req.id]);
    return {data:{file_id:file.id}};
   });
  }finally{await discardUnreferenced(pool,staged.key,staged.file);}
 });
}
