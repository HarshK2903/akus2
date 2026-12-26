import type {FastifyInstance} from 'fastify';
import type pg from 'pg';
import {z} from 'zod';
import {identity,problem} from './auth.ts';
import {transaction} from './database.ts';
import {courseAddress,normalizeTitle} from '../../../packages/policy/src/policy.ts';
const text=(value:unknown)=>typeof value==='string' && value.trim()?value.trim():null;
// Owner decision, 25 December 2026: every NPTEL subject area qualifies. Reviewers judge academic relevance on each application.
const eligibleProvider=(host:string)=>host==='onlinecourses.nptel.ac.in';
const record=z.record(z.string(),z.unknown());
const localDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
function calendar(value:unknown){
 if(value==null||value==='')return null;
 const date=z.iso.date().safeParse(value);if(date.success)return date.data;
 const instant=z.iso.datetime({offset:true}).safeParse(value);
 if(!instant.success)throw problem(502,'The provider returned an invalid calendar date.');
 return localDate.format(new Date(instant.data));
}
const plainText=(value:unknown)=>text(text(value)?.replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/\s+/g,' '));
async function fetchMetadata(endpoint:string){
 const timeout=Number(process.env.PROVIDER_TIMEOUT_MS||10000);
 const retries=Math.min(2,Math.max(0,Number(process.env.PROVIDER_MAX_RETRIES||1)));
 for(let attempt=0;attempt<=retries;attempt++){
  try{
   const r=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(timeout),headers:{accept:'application/json'}});
   if(r.status===404)throw problem(422,'The provider has no course at this address. Check the preview link.');
   if(!r.ok || !r.body)throw Error('Provider unavailable');
   const reader=r.body.getReader(),chunks:Uint8Array[]=[];let received=0;
   try{
     for(;;){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>1048576)throw Error('Provider response too large');chunks.push(value);}
   }finally{await reader.cancel();}
   const raw:unknown=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   const envelope=record.parse(raw);
   const payload=record.parse(typeof envelope.payload==='string'?JSON.parse(envelope.payload):envelope.payload??envelope);
   const info=record.parse(payload.course_info??{}),summary=record.parse(payload.sw_course_summary??{});
   const reserved=record.parse(info._reserved??{});
   if(reserved.context_path && reserved.context_path!==new URL(endpoint).searchParams.get('course_id'))throw problem(502,'Course preview identity mismatch.');
   const data=record.parse(info.course??payload.course??payload.data??payload);
   const title=text(data.course_title??data.course_name??data.title);
   if(!title)throw problem(502,'The provider omitted a recognizable course title.');
   const duration=String(data.weeks??summary.weeks??data.duration_weeks??data.duration??'').match(/^(\d{1,2})(?:\s*weeks?)?$/i);
   const categories=data.category_name??data.category??summary.category;
   const category=Array.isArray(categories)?categories.map(text).filter(Boolean).join(', '):text(categories);
   return {title,durationWeeks:duration&&Number(duration[1])>0?Number(duration[1]):null,category,
     description:plainText(data.about??data.description),instructors:Array.isArray(data.instructors)?data.instructors.map(text).filter(Boolean).join(', '):text(data.explorer_instructor_name)||text(data.instructor_name)||text(data.instructor),institution:text(data.instructor_institute??data.institution),
     syllabus:plainText(data.course_layout??data.syllabus),criteria:plainText(data.course_certificate??data.certification_criteria),enrollmentCloses:calendar(data.enrollment_end_date),registrationCloses:calendar(data.exam_registration_end_date),
     start:calendar(data.start_date),end:calendar(data.end_date),exam:calendar(data.exam_date),raw};
  }catch(err){
   if((err as {statusCode?:number}).statusCode)throw err;
   if(attempt>=retries)throw problem(502,(err as Error).name==='TimeoutError'?'The course provider did not respond in time. Nothing was changed. Try again later.':'The course provider is unavailable or returned an unreadable preview. Nothing was changed. Try again later.');
  }
 }
 throw problem(502,'Course provider unavailable.');
}
export function providerRoutes(app:FastifyInstance,pool:pg.Pool){
 app.post('/api/v1/courses/import-url',async req=>{
  const body=z.strictObject({courseUrl:z.url().max(2048)}).parse(req.body);
  let address;try{address=courseAddress(body.courseUrl);}catch{throw problem(422,'Use a supported NPTEL or SWAYAM course preview URL.');}
  const {id,host,url,endpoint}=address;
  const existing=await transaction(pool,async db=>{await identity(db,req);return (await db.query('SELECT * FROM course_offerings WHERE provider=$1 AND external_id=$2',[host,id])).rows[0];},{readOnly:true});
  if(existing)return {data:existing};
  const meta=await fetchMetadata(endpoint);
  return transaction(pool,async db=>{
    const actor=await identity(db,req);
    const {rows:[course]}=await db.query('INSERT INTO canonical_courses(normalized_title,title) VALUES($1,$2) ON CONFLICT(normalized_title,identity_reference) DO UPDATE SET normalized_title=excluded.normalized_title RETURNING id',[normalizeTitle(meta.title),meta.title]);
    const eligible=eligibleProvider(host);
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
  const before=await transaction(pool,async db=>{await identity(db,req);return (await db.query('SELECT * FROM course_offerings WHERE id=$1',[id])).rows[0];},{readOnly:true});
  if(!before)throw problem(404,'Offering unavailable.');
  const source=courseAddress(before.url),metadata=await fetchMetadata(source.endpoint);
  return transaction(pool,async db=>{
   const actor=await identity(db,req);
   return {data:await saveMetadata(db,id,body.expectedVersion,source,metadata,actor,req.id)};
  });
 });
}
async function saveMetadata(db:pg.PoolClient,id:string,expectedVersion:number,source:ReturnType<typeof courseAddress>,metadata:Awaited<ReturnType<typeof fetchMetadata>>,actor:{id:string,department_id:string|null}|null,request:string){
   const {rows:[current]}=await db.query('SELECT o.*,c.normalized_title FROM course_offerings o JOIN canonical_courses c ON c.id=o.canonical_id WHERE o.id=$1 FOR UPDATE OF o',[id]);
   if(current.metadata_version!==expectedVersion)throw problem(409,'Course metadata has changed. Refresh the offering.');
   const {rows:[same]}=await db.query("SELECT (payload-'raw')=($3::jsonb-'raw') AS identical FROM course_metadata_versions WHERE offering_id=$1 AND version=$2",[id,current.metadata_version,JSON.stringify(metadata)]);
   const ambiguous=normalizeTitle(metadata.title)!==current.normalized_title,eligible=!ambiguous&&eligibleProvider(source.host);
   if(same?.identical){
    if(current.eligible===eligible)return current;
    // Reassess an offering stored under an earlier eligibility rule without inventing a new provider version.
    const {rows:[reviewed]}=await db.query('UPDATE course_offerings SET eligible=$2 WHERE id=$1 RETURNING *',[id,eligible]);
    await db.query("SELECT record_event($1,NULL,NULL,$2,'offering',$3,'ELIGIBILITY_REASSESSED',$4,$5,'Current eligibility rule applied to unchanged provider metadata.',$6)",[actor?.id??null,actor?.department_id??null,id,JSON.stringify(current),JSON.stringify(reviewed),request]);
    return reviewed;
   }
   const {rows:[row]}=await db.query('UPDATE course_offerings SET weeks=$2,start_date=$3,end_date=$4,scheduled_exam=$5,eligible=$6,metadata_version=metadata_version+1 WHERE id=$1 RETURNING *',[id,metadata.durationWeeks,metadata.start,metadata.end,metadata.exam,eligible]);
   await db.query('INSERT INTO course_metadata_versions(offering_id,version,source,payload) VALUES($1,$2,$3,$4)',[id,row.metadata_version,source.endpoint,JSON.stringify(metadata)]);
   await db.query("SELECT record_event($1,NULL,NULL,$2,'offering',$3,'REFRESHED',$4,$5,$6,$7)",[actor?.id??null,actor?.department_id??null,id,JSON.stringify(current),JSON.stringify(row),ambiguous?'Provider title changed; canonical identity needs review.':'Provider metadata changed.',request]);
   await db.query("INSERT INTO notifications(staff_id,event_key,message,path) SELECT DISTINCT r.staff_id,$1::text||':metadata:'||$2::text,'Provider metadata changed. Review existing participation.','/app/nptel/offerings/'||$1::text FROM nptel_applications a JOIN current_authority r ON r.department_id=a.responsible_department_id AND r.role IN ('DRC_HEAD','HOD') WHERE a.offering_id=$1::uuid AND a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED') ON CONFLICT DO NOTHING",[id,row.metadata_version]);
   return row;
}

// Claim only one due official offering per tick. A crashed worker's lease expires.
export async function refreshDueOffering(pool:pg.Pool){
 const job=await transaction(pool,async db=>{
  await db.query(`INSERT INTO work_items(job_type,resource_id,idempotency_key)
   SELECT 'PROVIDER_REFRESH',o.id,'provider:'||o.id||':'||today() FROM course_offerings o
   WHERE o.provider IN ('onlinecourses.nptel.ac.in','onlinecourses.swayam2.ac.in')
    AND EXISTS(SELECT FROM nptel_applications a WHERE a.offering_id=o.id AND NOT a.attempt_closed AND a.status IN ('PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED'))
    AND NOT EXISTS(SELECT FROM work_items w WHERE w.job_type='PROVIDER_REFRESH' AND w.resource_id=o.id AND w.status='PENDING')
   ON CONFLICT DO NOTHING`);
  const {rows:[item]}=await db.query(`WITH due AS (SELECT id FROM work_items WHERE job_type='PROVIDER_REFRESH' AND status='PENDING' AND available_at<=now()
   ORDER BY available_at,id LIMIT 1 FOR UPDATE SKIP LOCKED) UPDATE work_items w SET attempts=attempts+1,available_at=now()+interval '5 minutes'
   FROM due,course_offerings o WHERE w.id=due.id AND o.id=w.resource_id RETURNING w.id,w.attempts,o.id AS offering,o.url,o.metadata_version`);
  return item;
 });
 if(!job)return;
 try{
  const source=courseAddress(job.url),metadata=await fetchMetadata(source.endpoint);
  await transaction(pool,async db=>{
   const {rowCount}=await db.query("SELECT FROM work_items WHERE id=$1 AND attempts=$2 AND status='PENDING' FOR UPDATE",[job.id,job.attempts]);
   if(!rowCount)return;
   await saveMetadata(db,job.offering,job.metadata_version,source,metadata,null,'scheduled:'+job.id);
   await db.query("UPDATE work_items SET status='COMPLETED',completed_at=now(),last_safe_error=NULL WHERE id=$1",[job.id]);
  });
 }catch{
  await pool.query(`UPDATE work_items SET status=CASE WHEN attempts>=6 THEN 'FAILED' ELSE 'PENDING' END,
   available_at=now()+make_interval(mins=>1<<least(attempts,6)),last_safe_error='Provider refresh unavailable. Existing metadata retained.'
   WHERE id=$1 AND attempts=$2 AND status='PENDING'`,[job.id,job.attempts]);
 }
}
