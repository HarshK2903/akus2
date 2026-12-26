import {discardUnreferenced} from './participation-documents.ts';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {stagePdf} from './private-file.ts';
import type pg from 'pg';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import {certificateAddress} from '../../../packages/policy/src/policy.ts';
import {identity,problem} from './auth.ts';
import {transaction} from './database.ts';
import {date,uuid,version,reason,type Register} from './routes.ts';
import {visibleApplication} from './academic.ts';
import {certificateCase} from './review.ts';
const metadata=z.strictObject({verificationUrl:z.string().max(2048),holder:reason.max(200),title:reason.max(500),score:z.number().min(0).max(100).multipleOf(0.01),classification:z.enum(['PASS','ELITE','ELITE_SILVER','ELITE_GOLD']),actualExam:date,issuedOn:date,replaces:version.optional(),reason:reason.optional()}).refine(b=>(b.replaces===undefined)===(b.reason===undefined),'Give the reason for replacing the certificate.');
const checklist=z.strictObject({authenticity:z.boolean(),name:z.boolean(),course:z.boolean(),score:z.boolean(),classification:z.boolean(),timeliness:z.boolean(),scoreSharing:z.enum(['CONFIRMED','ISSUE','UNAVAILABLE'])});
const privateRoot=path.resolve(process.env.EVIDENCE_STORAGE_PATH||'private-evidence');
export function evidenceRoutes(app:FastifyInstance,pool:pg.Pool,route:Register){
 app.post('/api/v1/applications/:id/certificates',async req=>{
  const applicationId=uuid.parse((req.params as {id:string}).id);
  const authorize=async(db:pg.PoolClient,exam:string|null=null)=>{
    const actor=await identity(db,req);
    const {rows:[row]}=await db.query("SELECT a.staff_id,a.responsible_department_id,a.status,r.actor_role,r.appointment_id FROM nptel_applications a JOIN completion_deadlines d ON d.application_id=a.id LEFT JOIN LATERAL reviewer($2,a.responsible_department_id,ARRAY['DRC_HEAD','HOD']::role_code[],'CERTIFICATE') r ON a.staff_id<>$2 WHERE a.id=$1 AND ((a.staff_id=$2 AND a.status='APPROVED' AND today()<=d.effective_date) OR historical_submission_allowed($2,a.id,$3))",[applicationId,actor.id,exam]);
    if(!row){
      const {rows:[own]}=await db.query('SELECT a.status,today()>d.effective_date AS late FROM nptel_applications a JOIN completion_deadlines d ON d.application_id=a.id WHERE a.id=$1 AND a.staff_id=$2',[applicationId,actor.id]);
      throw problem(403,own?.status==='APPROVED'&&own.late?'The completion deadline has passed. Only the DRC Head or HoD can correct a certificate that was submitted on time.':own?'Certificates can be uploaded only for an approved application.':'A timely approved participation or authorized pre-separation examination record is required.');
    }
    return {actor,applicant:row};
  };
  await transaction(pool,authorize,{readOnly:true});
  let bytes:Buffer|undefined,info:unknown,filename='';
  for await(const part of req.parts()){
    if(part.type==='file' && part.fieldname==='pdf' && !bytes){
      filename=path.basename(part.filename).replace(/[\x00-\x1f\x7f]/g,'').slice(0,200);
      bytes=await part.toBuffer();
      if(part.file.truncated)throw problem(413,'PDF exceeds the upload limit.');
    }else if(part.type==='field' && part.fieldname==='metadata' && info===undefined && typeof part.value==='string'){
      try{info=JSON.parse(part.value);}catch{throw problem(422,'Invalid certificate metadata.');}
    }else throw problem(422,'Upload one PDF and its certificate details.');
  }
  if(!bytes || !bytes.subarray(0,5).equals(Buffer.from('%PDF-')) || !bytes.subarray(-1024).includes(Buffer.from('%%EOF')))throw problem(415,'Upload a complete PDF certificate.');
  const b=metadata.parse(info);
  let link:string;try{link=certificateAddress(b.verificationUrl);}catch{throw problem(422,'Enter the official NPTEL certificate verification URL.');}
  const {key,file,digest,size}=await stagePdf(privateRoot,bytes);
  // Serialize the cleanup check with the original transaction, including a lost COMMIT reply.
  try {
   const result=await transaction(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[key]);
    const {actor,applicant}=await authorize(db,b.actualExam);
    const validity=await db.query('SELECT $1::date<=$2::date AND $2::date<=today() AND $2::date<=effective_date AS ok FROM completion_deadlines WHERE application_id=$3 FOR SHARE',[b.actualExam,b.issuedOn,applicationId]);
    if(!validity.rows[0]?.ok)throw problem(422,'Check the actual exam date, certificate issue date and completion deadline.');
    const {rows:[old]}=await db.query('SELECT c.*,f.sha256,v.verification_url,v.holder,v.title,v.score,v.classification,v.actual_exam,v.issued_on FROM certificate_submissions c JOIN certificate_versions v ON v.certificate_id=c.id AND v.version=c.evidence_version JOIN evidence_files f ON f.id=v.file_id WHERE c.application_id=$1',[applicationId]);
    if(old){
      const same=old.sha256===digest && old.verification_url===link && old.holder===b.holder && old.title===b.title && Number(old.score)===b.score && old.classification===b.classification && old.actual_exam===b.actualExam && old.issued_on===b.issuedOn;
      // A repeated request returns its own result. After a rejection, the same document may be deliberately resubmitted.
      if(same && (old.version!==b.replaces || old.status==='PENDING_VERIFICATION'))return {data:{id:old.id,status:old.status,version:old.version}};
      if(!b.replaces)throw problem(409,'A certificate is already submitted. Open it from Certificates to replace or correct it.');
    }else if(b.replaces)throw problem(409,'There is no earlier certificate to replace. Refresh the application.');
    const {rows:[f]}=await db.query("INSERT INTO evidence_files(staff_id,storage_key,original_name,size,sha256,scan_status) VALUES($1,$2,$3,$4,$5,'CLEAN') RETURNING id",[applicant.staff_id,key,filename||'certificate.pdf',size,digest]);
    if(old)return {data:(await db.query('SELECT * FROM replace_certificate($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',[actor.id,old.id,b.replaces,f.id,link,b.holder,b.title,b.score,b.classification,b.actualExam,b.issuedOn,b.reason,req.id])).rows[0]};
    const {rows:[c]}=await db.query('INSERT INTO certificate_submissions(application_id) VALUES($1) RETURNING *',[applicationId]);
    await db.query('INSERT INTO certificate_versions(certificate_id,version,file_id,verification_url,holder,title,score,classification,actual_exam,issued_on,reason,recorded_by) VALUES($1,1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[c.id,f.id,link,b.holder,b.title,b.score,b.classification,b.actualExam,b.issuedOn,'Initial submission',actor.id]);
    await db.query("SELECT record_event($1,$6,$7,$2,'certificate',$3,'SUBMITTED',NULL,$4,$8,$5)",[actor.id,applicant.responsible_department_id,c.id,JSON.stringify(c),req.id,applicant.actor_role,applicant.appointment_id,applicant.status==='CLOSED_SEPARATION'?'Timely historical evidence received after separation':'PDF and official verification link']);
    return {data:c};
   });
   return result;
  } finally {
   await discardUnreferenced(pool,key,file);
  }
 });
 app.get('/api/v1/certificates/:id/evidence',async(req,reply)=>{
  const certId=uuid.parse((req.params as {id:string}).id);
  const selected=z.strictObject({version:z.coerce.number().int().positive().optional()}).parse(req.query);
  const row=await transaction(pool,async db=>{
    const actor=await identity(db,req);
    const {rows:[info]}=await db.query("SELECT c.application_id,f.storage_key FROM certificate_submissions c JOIN certificate_versions v ON v.certificate_id=c.id AND v.version=coalesce($2::int,c.evidence_version) JOIN evidence_files f ON f.id=v.file_id AND f.scan_status='CLEAN' WHERE c.id=$1",[certId,selected.version??null]);
    if(!info)throw problem(404,'Evidence unavailable.');
    if((await visibleApplication({actor,db,req,id:info.application_id,query:{}},info.application_id,'CERTIFICATE')).historical)throw problem(403,'Evidence belongs to the current department.');return info;
  },{readOnly:true});
  return reply.header('Content-Disposition','attachment; filename="certificate.pdf"').type('application/pdf').send(createReadStream(path.join(privateRoot,uuid.parse(row.storage_key))));
 });
 route('GET','/certificates/:id/history',async ctx=>{
  return (await Promise.all([ctx.db.query('SELECT version,file_id,verification_url,holder,title,score,classification,actual_exam,issued_on,reason,recorded_at FROM certificate_versions WHERE certificate_id=$1 ORDER BY version DESC',[ctx.id]),certificateCase(ctx)]))[0].rows;
 });
 for(const action of ['verify','reject']){
  route('POST','/certificates/:id/'+action,async ctx=>{
   const b=z.strictObject({expectedVersion:version,reason,checks:checklist.optional(),mappings:z.array(z.strictObject({obligation_id:uuid,reason})).default([])}).parse(ctx.req.body);
   if(action==='verify' && !b.checks)throw problem(422,'Complete the certificate verification checklist.');
   return (await ctx.db.query('SELECT * FROM decide_certificate($1,$2,$3,$4,$5,$6,$7,$8)',[ctx.actor.id,ctx.id,b.expectedVersion,action==='verify',JSON.stringify(b.checks??{}),JSON.stringify(b.mappings),b.reason,ctx.req.id])).rows[0];
  });
 }
}
