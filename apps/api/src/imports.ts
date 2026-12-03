import type pg from 'pg';
import {csvCell} from '../../../packages/policy/src/policy.ts';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import {parse} from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import yauzl from 'yauzl';
import {identity,requireAdmin,problem,hash} from './auth.ts';
import {transaction} from './database.ts';
import {rosterEntry,addStaff} from './institution.ts';
import {uuid,reason,date,version,audit,type Register,type Context} from './routes.ts';
const kinds=z.enum(['departments','roster','teaching','appointments']);
type Kind=z.infer<typeof kinds>;
type Input=Record<string,string>;
const headers:Record<Kind,string[]>={
 departments:['code','name'], roster:['employeeId','name','email','designation','departmentCode','joiningDate','role','source'],
 teaching:['employeeId','subjectCode','departmentCode','yearStart','startDate','source'],
 appointments:['employeeId','departmentCode','role','startDate','endDate','source']
};
async function inspectArchive(data:Buffer){
 await new Promise<void>((resolve,reject)=>yauzl.fromBuffer(data,{lazyEntries:true},(error,zip)=>{
  if(error||!zip)return reject(problem(415,'Invalid workbook archive.'));
  let bytes=0,entries=0;
  zip.on('error',()=>reject(problem(415,'Invalid workbook archive.')));
  zip.on('entry',entry=>{
   bytes+=entry.uncompressedSize;entries++;
   if(bytes>32*1024*1024||entries>500||entry.generalPurposeBitFlag&1||/vbaProject|externalLinks|oleObjects/i.test(entry.fileName)){zip.close();reject(problem(415,'Workbook contains unsupported or oversized content.'));return;}
   zip.readEntry();
  });zip.on('end',resolve);zip.readEntry();
 }));
}
async function parseRows(bytes:Buffer,filename:string,kind:Kind):Promise<Input[]>{
 let rows:string[][];
 if(filename.toLowerCase().endsWith('.csv')){
   try{rows=parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes),{bom:true,skip_empty_lines:true,max_record_size:65536});}
   catch{throw problem(422,'Use valid UTF-8 CSV with consistent columns.');}
 }else if(filename.toLowerCase().endsWith('.xlsx')){
   await inspectArchive(bytes);
   const book=new ExcelJS.Workbook();await book.xlsx.load(bytes as Parameters<typeof book.xlsx.load>[0]);
   if(book.worksheets.length!==1)throw problem(422,'Supply one worksheet per import.');
   rows=[];book.worksheets[0].eachRow(row=>{
    if(row.number>5001 || row.cellCount>30)throw problem(413,'Split the workbook into smaller batches.');
    const values:string[]=[];
    for(let i=1;i<=row.cellCount;i++){const v=row.getCell(i).value;if(v && typeof v==='object' && !(v instanceof Date))throw problem(422,'Use plain cell values, without formulas or external references.');values.push(v instanceof Date?v.toISOString().slice(0,10):String(v??''));}
    rows.push(values);
   });
 }else throw problem(415,'Choose a CSV or XLSX file.');
 const columns=rows.shift()?.map(v=>v.trim())??[],expected=headers[kind];
 if(columns.length!==expected.length || !expected.every(k=>columns.includes(k)))throw problem(422,'Expected columns: '+expected.join(', '));
 if(!rows.length || rows.length>5000)throw problem(422,'Supply between one and 5,000 data rows.');
 return rows.map(cells=>Object.fromEntries(columns.map((column,i)=>[column,(cells[i]??'').trim()])));
}
async function applyRow(ctx:Context,kind:Kind,r:Input):Promise<string>{
 const {db}=ctx;
 if(kind==='departments'){
  const b=z.strictObject({code:reason.max(40),name:reason.max(200)}).parse(r);
  const old=(await db.query('SELECT * FROM departments WHERE code=$1 FOR UPDATE',[b.code])).rows[0];
  if(old?.name===b.name)return 'UNCHANGED';
  const {rows:[row]}=await db.query('INSERT INTO departments(code,name) VALUES($1,$2) ON CONFLICT(code) DO UPDATE SET name=excluded.name,version=departments.version+1 RETURNING *',[b.code,b.name]);
  await audit(ctx,'department',row,'IMPORTED','Confirmed departmental import',old??null);return old?'UPDATED':'NEW';
 }
 const dept=(await db.query('SELECT id FROM departments WHERE code=$1 AND NOT archived',[r.departmentCode])).rows[0];
 const person=(await db.query('SELECT * FROM staff_members WHERE employee_id=$1',[r.employeeId])).rows[0];
 if(kind==='roster'){
  if(!dept)throw problem(422,'Department code is unavailable.');
  const {departmentCode,...values}=r;const staff=rosterEntry.parse({...values,departmentId:dept.id});
  if(person){
   const same=(await db.query('SELECT FROM employment_periods e JOIN department_assignments d ON d.employment_id=e.id JOIN role_appointments a ON a.employment_id=e.id WHERE e.staff_id=$1 AND e.joining_date=$2 AND d.department_id=$3 AND a.role=$4 AND d.start_date=$2 AND a.start_date=$2',[person.id,staff.joiningDate,dept.id,staff.role])).rowCount;
   if(same && person.official_email===staff.email && person.name===staff.name && person.designation===staff.designation)return 'UNCHANGED';
   throw problem(422,'Existing identity differs. Resolve the official record or transfer before importing.');
  }
  await addStaff(ctx,staff);return 'NEW';
 }
 if(!person)throw problem(422,'Official employee ID is unavailable.');
 const start=date.parse(r.startDate),source=reason.parse(r.source);
 const emp=(await db.query("SELECT * FROM employment_periods WHERE staff_id=$1 AND daterange(joining_date,separation_date,'[)') @> $2::date",[person.id,start])).rows[0];
 if(!emp)throw problem(422,'No employment covers the effective date.');
 if(kind==='appointments'){
  if(person.id===ctx.actor.id)throw problem(403,'An independent Admin must change your authority.');
  const role=z.enum(['FACULTY','DRC_HEAD','HOD','PRINCIPAL','ADMIN']).parse(r.role);
  const global=['PRINCIPAL','ADMIN'].includes(role);
  if(!global&&!dept || global&&r.departmentCode)throw problem(422,'Check appointment scope and department code.');
  const end=r.endDate?date.parse(r.endDate):null;
  if(end&&end<=start)throw problem(422,'The exclusive end date must follow the start date.');
  if(!global && !(await db.query("SELECT FROM department_assignments WHERE employment_id=$1 AND department_id=$2 AND daterange(start_date,end_date,'[)') @> $3::date",[emp.id,dept.id,start])).rowCount)throw problem(422,'Department appointment conflicts with the official assignment.');
  const exists=await db.query('SELECT FROM role_appointments WHERE staff_id=$1 AND role=$2 AND department_id IS NOT DISTINCT FROM $3 AND start_date=$4 AND end_date IS NOT DISTINCT FROM $5',[person.id,role,dept?.id??null,start,end]);if(exists.rowCount)return 'UNCHANGED';
  const {rows:[row]}=await db.query('INSERT INTO role_appointments(staff_id,employment_id,role,department_id,start_date,end_date,source) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[person.id,emp.id,role,dept?.id??null,start,end,source]);
  await audit(ctx,'appointment',row,'APPOINTED',source);return 'NEW';
 }
 if(!dept)throw problem(422,'Department code is unavailable.');
 const {rows:[entry]}=await db.query(`SELECT s.id subject_id,y.id year_id FROM canonical_subjects s JOIN academic_years y ON y.start_date=$2 AND $3::date BETWEEN y.start_date AND y.end_date WHERE s.code=$1 AND NOT s.archived AND EXISTS(SELECT FROM department_assignments WHERE employment_id=$4 AND department_id=$5 AND daterange(start_date,end_date,'[)') @> $3::date)`,[r.subjectCode,date.parse(r.yearStart),start,emp.id,dept.id]);
 if(!entry)throw problem(422,'Subject, department or year does not match this allocation.');
 const found=await db.query('SELECT FROM teaching_assignments WHERE staff_id=$1 AND subject_id=$2 AND start_date=$3 AND academic_year_id=$4 AND department_id=$5',[person.id,entry.subject_id,start,entry.year_id,dept.id]);if(found.rowCount)return 'UNCHANGED';
 const {rows:[row]}=await db.query('INSERT INTO teaching_assignments(staff_id,employment_id,department_id,subject_id,academic_year_id,start_date,source) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[person.id,emp.id,dept.id,entry.subject_id,entry.year_id,start,source]);
 await audit(ctx,'teaching-assignment',row,'IMPORTED',source);return 'NEW';
}
async function validateRows(ctx:Context,kind:Kind,rows:Input[]){
 const db=ctx.db;
    const results:{values:Input,errors:string[],outcome:string}[]=[],seen=new Set<string>();
    await db.query('SAVEPOINT preview');
    for(const values of rows){
     await db.query('SAVEPOINT preview_row');
     const key=kind==='departments'?values.code:kind==='roster'?values.employeeId:JSON.stringify(values);
     try{if(seen.has(key))throw problem(422,'Duplicate row in this file.');seen.add(key);const outcome=await applyRow(ctx,kind,values);results.push({values,errors:[],outcome});}
     catch(e){await db.query('ROLLBACK TO preview_row');const err=e as Error & {statusCode?:number};results.push({values,errors:[err.statusCode?err.message:'Invalid fields, identity conflict or overlapping official record.'],outcome:'INVALID'});}
     await db.query('RELEASE SAVEPOINT preview_row');
    }
    await db.query('ROLLBACK TO preview');
 return results;
}
export function importRoutes(app:FastifyInstance,pool:pg.Pool,route:Register){
 route('GET','/imports',async ctx=>{requireAdmin(ctx.actor);return (await ctx.db.query('SELECT * FROM import_batches ORDER BY created_at DESC')).rows;});
 app.post('/api/v1/imports',async req=>{
  await transaction(pool,async db=>requireAdmin(await identity(db,req)));
  const kind=kinds.parse((req.query as {kind:string}).kind),part=await req.file({limits:{fileSize:Math.min(40,Number(process.env.MAX_IMPORT_UPLOAD_MB||10))*1048576}});
  if(!part)throw problem(422,'Select an import file.');
  const bytes=await part.toBuffer(),digest=hash(bytes.toString('base64')),rows=await parseRows(bytes,part.filename,kind);
  return transaction(pool,async db=>{
    const actor=await identity(db,req);requireAdmin(actor);
    const ctx={req,db,actor,id:'',query:{}};
    const prior=(await db.query('SELECT * FROM import_batches WHERE actor_id=$1 AND kind=$2 AND file_hash=$3',[actor.id,kind,digest])).rows[0];if(prior)return {data:prior};
    const results=await validateRows(ctx,kind,rows);
    const {rows:[batch]}=await db.query('INSERT INTO import_batches(actor_id,kind,file_hash,status) VALUES($1,$2,$3,$4) RETURNING *',[actor.id,kind,digest,results.some(r=>r.errors.length)?'VALIDATION_FAILED':'AWAITING_CONFIRMATION']);
    for(const [i,row] of results.entries())await db.query('INSERT INTO import_rows VALUES($1,$2,$3,$4,$5)',[batch.id,i+2,JSON.stringify(row.values),JSON.stringify(row.errors),row.outcome]);
    await audit(ctx,'import',batch,'PREVIEWED','Validated official import');return {data:batch};
  });
 });
 app.get('/api/v1/imports/:id/errors/export',async(req,reply)=>{
  const id=uuid.parse((req.params as {id:string}).id);
  const lines=await transaction(pool,async db=>{
   requireAdmin(await identity(db,req));
   if(!(await db.query('SELECT FROM import_batches WHERE id=$1',[id])).rowCount)throw problem(404,'Import unavailable.');
   return (await db.query("SELECT row_number,errors FROM import_rows WHERE batch_id=$1 AND outcome='INVALID' ORDER BY row_number",[id])).rows;
  });
  const csv=[['File row','Error'],...lines.map(r=>[r.row_number,r.errors.join(' ')])].map(row=>row.map(csvCell).join(',')).join('\r\n');
  return reply.type('text/csv; charset=utf-8').header('Content-Disposition','attachment; filename="import-errors.csv"').send(csv);
 });
 for(const suffix of ['', '/preview','/results'])route('GET','/imports/:id'+suffix,async ctx=>{requireAdmin(ctx.actor);const batch=(await ctx.db.query('SELECT * FROM import_batches WHERE id=$1',[ctx.id])).rows[0];if(!batch)throw problem(404,'Import unavailable.');
 return {...batch,rows:(await ctx.db.query('SELECT * FROM import_rows WHERE batch_id=$1 ORDER BY row_number',[ctx.id])).rows};});
 route('POST','/imports/:id/validate',async ctx=>{
  requireAdmin(ctx.actor);const b=z.strictObject({expectedVersion:version}).parse(ctx.req.body);
  const batch=(await ctx.db.query('SELECT * FROM import_batches WHERE id=$1 FOR UPDATE',[ctx.id])).rows[0];
  if(!batch||batch.version!==b.expectedVersion||batch.status==='COMMITTED')throw problem(409,'Only an open current batch can be revalidated.');
  const rows=(await ctx.db.query('SELECT values FROM import_rows WHERE batch_id=$1 ORDER BY row_number',[ctx.id])).rows;
  const result=await validateRows(ctx,kinds.parse(batch.kind),rows.map(r=>r.values));
  for(const [i,r] of result.entries())await ctx.db.query('UPDATE import_rows SET errors=$3,outcome=$4 WHERE batch_id=$1 AND row_number=$2',[ctx.id,i+2,JSON.stringify(r.errors),r.outcome]);
  return (await ctx.db.query('UPDATE import_batches SET status=$2,version=version+1 WHERE id=$1 RETURNING *',[ctx.id,result.some(r=>r.errors.length)?'VALIDATION_FAILED':'AWAITING_CONFIRMATION'])).rows[0];
 });
 route('POST','/imports/:id/commit',async ctx=>{
  requireAdmin(ctx.actor);const b=z.strictObject({expectedVersion:version}).parse(ctx.req.body);
  const batch=(await ctx.db.query('SELECT * FROM import_batches WHERE id=$1 FOR UPDATE',[ctx.id])).rows[0];if(!batch)throw problem(404,'Import unavailable.');
  if(batch.status==='COMMITTED')return batch;if(batch.version!==b.expectedVersion||batch.status!=='AWAITING_CONFIRMATION')throw problem(409,'Resolve all blocking rows before confirming the import.');
  for(const r of (await ctx.db.query('SELECT * FROM import_rows WHERE batch_id=$1 ORDER BY row_number',[ctx.id])).rows){
   const outcome=await applyRow(ctx,kinds.parse(batch.kind),r.values);
   if(outcome!==r.outcome)throw problem(409,'Institutional records changed after preview. Review a new preview before committing.');
  }
  await ctx.db.query('SELECT reconcile_obligations()');
  const {rows:[row]}=await ctx.db.query("UPDATE import_batches SET status='COMMITTED',version=version+1,committed_at=now() WHERE id=$1 RETURNING *",[ctx.id]);await audit(ctx,'import',row,'COMMITTED','Explicit import confirmation',batch);return row;
 });
}
