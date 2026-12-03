import type {FastifyInstance} from 'fastify';
import type pg from 'pg';
import {z} from 'zod';
import {identity,problem} from './auth.ts';
import {transaction} from './database.ts';
import {courseAddress,normalizeTitle} from '../../../packages/policy/src/policy.ts';
const text=(value:unknown)=>typeof value==='string' && value.trim()?value.trim():null;
function eligibleProvider(host:string,category:string|null){return host==='onlinecourses.nptel.ac.in' && !!category && /engineering|computer science|mathematics|physics|chemistry/i.test(category);}
function calendar(value:unknown){const d=z.iso.date().safeParse(value);return d.success?d.data:null;}
async function fetchMetadata(endpoint:string){
 const timeout=Number(process.env.PROVIDER_TIMEOUT_MS||10000);
 const retries=Math.min(2,Math.max(0,Number(process.env.PROVIDER_MAX_RETRIES||1)));
 for(let attempt=0;attempt<=retries;attempt++){
  try{
   const r=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(timeout),headers:{accept:'application/json'}});
   if(!r.ok || !r.body)throw Error('Provider unavailable');
   const reader=r.body.getReader(),chunks:Uint8Array[]=[];let received=0;
   try{
     for(;;){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>1048576)throw Error('Provider response too large');chunks.push(value);}
   }finally{await reader.cancel();}
   const raw:unknown=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   const envelope=z.record(z.string(),z.unknown()).parse(raw);
   const data=z.record(z.string(),z.unknown()).parse(envelope.course??envelope.data??envelope);
   const title=text(data.course_title??data.course_name??data.title);
   if(!title)throw problem(502,'The provider omitted a recognizable course title.');
   const duration=String(data.duration_weeks??data.duration??'').match(/^(\d{1,2})(?:\s*weeks?)?$/i);
   const category=Array.isArray(data.category)?data.category.join(', '):text(data.category);
   return {title,durationWeeks:duration&&Number(duration[1])>0?Number(duration[1]):null,category,
     description:text(data.description),instructors:Array.isArray(data.instructors)?data.instructors.map(text).filter(Boolean).join(', '):text(data.instructor),institution:text(data.institution),
     syllabus:text(data.syllabus),criteria:text(data.certification_criteria),enrollmentCloses:calendar(data.enrollment_end_date),registrationCloses:calendar(data.exam_registration_end_date),
     start:calendar(data.start_date),end:calendar(data.end_date),exam:calendar(data.exam_date),raw};
  }catch(err){if(attempt>=retries || (err as {statusCode?:number}).statusCode)throw problem(502,'Course metadata is unavailable. Existing records are preserved. Retry the official preview later.');}
 }
 throw problem(502,'Course provider unavailable.');
}
export function providerRoutes(app:FastifyInstance,pool:pg.Pool){
 app.post('/api/v1/courses/import-url',async req=>{
  const body=z.strictObject({courseUrl:z.url().max(2048)}).parse(req.body);
  let address;try{address=courseAddress(body.courseUrl);}catch{throw problem(422,'Use a supported NPTEL or SWAYAM course preview URL.');}
  const {id,host,url,endpoint}=address;
  const existing=await transaction(pool,async db=>{await identity(db,req);return (await db.query('SELECT * FROM course_offerings WHERE provider=$1 AND external_id=$2',[host,id])).rows[0];});
  if(existing)return {data:existing};
  const meta=await fetchMetadata(endpoint);
  return transaction(pool,async db=>{
    const actor=await identity(db,req);
    const {rows:[course]}=await db.query('INSERT INTO canonical_courses(normalized_title,title) VALUES($1,$2) ON CONFLICT(normalized_title) DO UPDATE SET normalized_title=excluded.normalized_title RETURNING id',[normalizeTitle(meta.title),meta.title]);
    const eligible=eligibleProvider(host,meta.category);
    const inserted=await db.query(`INSERT INTO course_offerings(canonical_id,provider,external_id,url,weeks,start_date,end_date,scheduled_exam,eligible)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(provider,external_id) DO NOTHING RETURNING *`,[course.id,host,id,url,meta.durationWeeks,meta.start,meta.end,meta.exam,eligible]);
    if(!inserted.rowCount)return {data:(await db.query('SELECT * FROM course_offerings WHERE provider=$1 AND external_id=$2',[host,id])).rows[0]};
    const row=inserted.rows[0];
    await db.query('INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES($1,1,$2,$3)',[row.id,endpoint,JSON.stringify(meta)]);
    await db.query("SELECT record_event($1,NULL,NULL,$2,'offering',$3,'IMPORTED',NULL,$4,'Provider preview',$5)",[actor.id,actor.department_id,row.id,JSON.stringify(row),req.id]);
    return {data:row};
  });
 });
 app.post('/api/v1/offerings/:id/refresh',async req=>{
  const id=z.uuid().parse((req.params as {id:string}).id),body=z.strictObject({expectedVersion:z.number().int().positive()}).parse(req.body);
  const before=await transaction(pool,async db=>{await identity(db,req);return (await db.query('SELECT * FROM course_offerings WHERE id=$1',[id])).rows[0];});
  if(!before)throw problem(404,'Offering unavailable.');
  const source=courseAddress(before.url),metadata=await fetchMetadata(source.endpoint);
  return transaction(pool,async db=>{
   const actor=await identity(db,req);
   const {rows:[current]}=await db.query('SELECT o.*,c.normalized_title FROM course_offerings o JOIN canonical_courses c ON c.id=o.canonical_id WHERE o.id=$1 FOR UPDATE OF o',[id]);
   if(current.metadata_version!==body.expectedVersion)throw problem(409,'Course metadata has changed. Refresh the offering.');
   const {rows:[same]}=await db.query('SELECT payload=$3::jsonb AS identical FROM course_metadata_versions WHERE offering_id=$1 AND version=$2',[id,current.metadata_version,JSON.stringify(metadata)]);
   if(same?.identical)return {data:current};
   const ambiguous=normalizeTitle(metadata.title)!==current.normalized_title,eligible=!ambiguous&&eligibleProvider(source.host,metadata.category);
   const {rows:[row]}=await db.query('UPDATE course_offerings SET weeks=$2,start_date=$3,end_date=$4,scheduled_exam=$5,eligible=$6,metadata_version=metadata_version+1 WHERE id=$1 RETURNING *',[id,metadata.durationWeeks,metadata.start,metadata.end,metadata.exam,eligible]);
   await db.query('INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES($1,$2,$3,$4)',[id,row.metadata_version,source.endpoint,JSON.stringify(metadata)]);
   await db.query("SELECT record_event($1,NULL,NULL,$2,'offering',$3,'REFRESHED',$4,$5,$6,$7)",[actor.id,actor.department_id,id,JSON.stringify(current),JSON.stringify(row),ambiguous?'Provider title changed; canonical identity needs review.':'Provider metadata changed.',req.id]);
   await db.query("INSERT INTO notifications(staff_id,event_key,message,path) SELECT DISTINCT r.staff_id,$1::text||':metadata:'||$2::text,'Provider metadata changed. Review existing participation.','/app/nptel/offerings/'||$1::text FROM nptel_applications a JOIN current_authority r ON r.department_id=a.responsible_department_id AND r.role IN ('DRC_HEAD','HOD') WHERE a.offering_id=$1::uuid AND a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED') ON CONFLICT DO NOTHING",[id,row.metadata_version]);
   return {data:row};
  });
 });
}
