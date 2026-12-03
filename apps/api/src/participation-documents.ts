import path from 'node:path';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import type pg from 'pg';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import {identity,problem} from './auth.ts';
import {transaction} from './database.ts';
import {visibleApplication} from './academic.ts';
import {stagePdf} from './private-file.ts';
import {uuid,date,version,reason,type Register} from './routes.ts';
const root=path.resolve(process.env.EVIDENCE_STORAGE_PATH||'private-evidence');
const data=z.strictObject({kind:z.enum(['ENROLLMENT','EXAM_REGISTRATION','ACTUAL_EXAM','RESCHEDULE']),actualDate:date,expectedVersion:version,note:reason});
export function participationDocuments(app:FastifyInstance,pool:pg.Pool,route:Register){
 for(const kind of ['enrollment','exam']){
  app.post('/api/v1/applications/:id/'+kind+'-evidence',async req=>{
   const id=uuid.parse((req.params as {id:string}).id);
   const authorize=async(db:pg.PoolClient)=>{
    const actor=await identity(db,req);
    const {rowCount}=await db.query("SELECT FROM nptel_applications WHERE id=$1 AND staff_id=$2 AND NOT attempt_closed AND status IN ('DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED')",[id,actor.id]);if(!rowCount)throw problem(404,'Open application unavailable.');
    return actor;
   };
   await transaction(pool,authorize);
   let bytes:Buffer|undefined,metadata:unknown,filename='';
   for await(const part of req.parts()){
    if(part.type==='file'&&part.fieldname==='pdf'&&!bytes){bytes=await part.toBuffer();filename=path.basename(part.filename).replace(/[\x00-\x1f\x7f]/g,'').slice(0,200);}
    else if(part.type==='field'&&part.fieldname==='metadata'&&typeof part.value==='string'&&metadata===undefined){try{metadata=JSON.parse(part.value);}catch{throw problem(422,'Invalid event metadata.');}}
    else throw problem(422,'Include one PDF and its event details.');
   }
   if(!bytes)throw problem(422,'An evidence PDF is required.');
   const b=data.parse(metadata);if((b.kind==='ENROLLMENT')!==(kind==='enrollment'))throw problem(422,'Choose the correct evidence category.');
   const f=await stagePdf(root,bytes);
   try{
    return await transaction(pool,async db=>{
     await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[f.key]);
     const actor=await authorize(db);
     const {rows:[prior]}=await db.query(`SELECT p.* FROM participation_evidence p JOIN evidence_files e ON e.id=p.file_id WHERE p.application_id=$1 AND p.kind=$2 AND p.actual_date=$3 AND p.note=$4 AND e.sha256=$5`,[id,b.kind,b.actualDate,b.note,f.digest]);
     if(prior)return {data:prior};
     const {rows:[file]}=await db.query("INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES($1,$2,$3,$4,$5,'CLEAN') RETURNING id",[actor.id,f.key,filename||'evidence.pdf',f.size,f.digest]);
     const {rows:[doc]}=await db.query('SELECT * FROM record_participation_document($1,$2,$3,$4,$5,$6,$7,$8)',[actor.id,id,b.expectedVersion,file.id,b.kind,b.actualDate,b.note,req.id]);return {data:doc};
    });
   }finally{await discardUnreferenced(pool,f.key,f.file);}
  });
 }
 route('GET','/applications/:id/participation-documents',async c=>{const a=await visibleApplication(c);if(a.historical)throw problem(403,'Current participation evidence unavailable.');return (await c.db.query('SELECT id,kind,actual_date,note,recorded_at FROM participation_evidence WHERE application_id=$1 ORDER BY recorded_at DESC',[c.id])).rows;});
 app.get('/api/v1/participation-evidence/:id/download',async(req,reply)=>{
  const id=uuid.parse((req.params as {id:string}).id);
  const f=await transaction(pool,async db=>{
   const actor=await identity(db,req);
   const {rows:[file]}=await db.query("SELECT e.storage_key,p.application_id FROM participation_evidence p JOIN evidence_files e ON e.id=p.file_id AND e.scan_status='CLEAN' WHERE p.id=$1",[id]);
   if(!file || (await visibleApplication({actor,db,req,id:file.application_id,query:{}})).historical)throw problem(404,'Evidence unavailable.');return file;
  });
  return reply.header('Content-Disposition','attachment; filename="participation.pdf"').type('application/pdf').send(createReadStream(path.join(root,uuid.parse(f.storage_key))));
 });
}
export async function discardUnreferenced(pool:pg.Pool,key:string,file:string){
 const db=await pool.connect().catch(()=>null);if(!db)return;
 try{
  await db.query('BEGIN ISOLATION LEVEL READ COMMITTED');
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[key]);
  const {rowCount}=await db.query('SELECT id FROM evidence_files WHERE storage_key=$1',[key]);
  if(rowCount===0)await fs.unlink(file);
  await db.query('COMMIT');
 }catch{await db.query('ROLLBACK').catch(()=>{});}finally{db.release();}
}
