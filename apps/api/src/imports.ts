import * as XLSX from 'xlsx';
import type pg from 'pg';
import {csvCell} from '../../../packages/policy/src/policy.ts';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import {parse} from 'csv-parse/sync';
import yauzl from 'yauzl';
import {identity,requireAdmin,problem,hash} from './auth.ts';
import {transaction} from './database.ts';
import {rosterEntry,addStaff} from './institution.ts';
import {uuid,reason,date,version,audit,type Register,type Context} from './routes.ts';
const kinds=z.enum(['departments','roster','teaching','appointments']);
type Kind=z.infer<typeof kinds>;
type Input=Record<string,string>;
type FileRow={rowNumber:number,values:Input};
const headers:Record<Kind,string[]>={
 departments:['code','name'], roster:['employeeId','name','email','designation','departmentCode','joiningDate','role','source'],
 teaching:['employeeId','subjectCode','departmentCode','yearStart','startDate','source'],
 appointments:['employeeId','departmentCode','role','startDate','endDate','source']
};
async function inspectArchive(data:Buffer){
 await new Promise<void>((resolve,reject)=>yauzl.fromBuffer(data,{lazyEntries:true},(error,zip)=>{
  if(error||!zip)return reject(problem(415,'Invalid workbook archive.'));
  let bytes=0,entries=0;const parts=new Set<string>();
  zip.on('error',()=>reject(problem(415,'Invalid workbook archive.')));
  zip.on('entry',entry=>{
   bytes+=entry.uncompressedSize;entries++;parts.add(entry.fileName);
   if(bytes>32*1024*1024||entries>500||entry.generalPurposeBitFlag&1||/vbaProject|externalLinks|oleObjects/i.test(entry.fileName)){zip.close();reject(problem(415,'Workbook contains unsupported or oversized content.'));return;}
   zip.readEntry();
  });zip.on('end',()=>{if(parts.has('xl/workbook.xml')&&parts.has('[Content_Types].xml'))resolve();else reject(problem(415,'Choose an XLSX workbook.'));});zip.readEntry();
 }));
}
async function parseRows(bytes:Buffer,filename:string,kind:Kind):Promise<FileRow[]>{
 let rows:{rowNumber:number,cells:string[]}[]=[];
 if(filename.toLowerCase().endsWith('.csv')){
  try{
   const records=z.array(z.object({record:z.array(z.string()),info:z.object({lines:z.number()})})).parse(parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes),{bom:true,skip_empty_lines:true,max_record_size:65536,info:true}));
   rows=records.map(({record,info})=>({cells:record,rowNumber:info.lines-record.reduce((n,v)=>n+(v.match(/\r\n|\r|\n/g)?.length??0),0)}));
  }catch{throw problem(422,'Use valid UTF-8 CSV with consistent columns.');}
 }else if(filename.toLowerCase().endsWith('.xlsx')){
  await inspectArchive(bytes);
  let book:XLSX.WorkBook;
  try{book=XLSX.read(bytes,{type:'buffer',cellDates:true,cellFormula:true,cellHTML:false,UTC:true,sheetRows:5002});}
  catch{throw problem(422,'The workbook could not be read. Supply a valid XLSX file.');}
  if(book.SheetNames.length!==1)throw problem(422,'Supply one worksheet per import.');
  const sheet=book.Sheets[book.SheetNames[0]],range=XLSX.utils.decode_range(sheet['!fullref']??sheet['!ref']??'A1');
  if(range.e.r>=5001||range.e.c>=30)throw problem(413,'Split the workbook into smaller batches.');
  for(let row=0;row<=range.e.r;row++){
   const cells:string[]=[];
   for(let col=0;col<=range.e.c;col++){
    const cell:XLSX.CellObject|undefined=sheet[XLSX.utils.encode_cell({r:row,c:col})];
    if(cell && (cell.f!==undefined||cell.F||cell.l||cell.t==='e'))throw problem(422,'Use plain cell values, without formulas, errors or external references.');
    const value=cell?.v;
    cells.push(value instanceof Date?value.toISOString().slice(0,10):String(value??''));
   }
   if(cells.some(v=>v.trim()!==''))rows.push({rowNumber:row+1,cells});
  }
 }else throw problem(415,'Choose a CSV or XLSX file.');
 const columns=rows.shift()?.cells.map(v=>v.trim())??[],expected=headers[kind];
 if(columns.length!==expected.length || !expected.every(k=>columns.includes(k)))throw problem(422,'Expected columns: '+expected.join(', '));
 if(!rows.length || rows.length>5000)throw problem(422,'Supply between one and 5,000 data rows.');
 return rows.map(({rowNumber,cells})=>({rowNumber,values:Object.fromEntries(columns.map((column,i)=>[column,(cells[i]??'').trim()]))}));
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
   const same=(await db.query('SELECT FROM employment_periods e JOIN department_assignments d ON d.employment_id=e.id JOIN role_appointments a ON a.employment_id=e.id WHERE e.staff_id=$1 AND e.joining_date=$2 AND d.department_id=$3 AND a.role=$4 AND (a.department_id=d.department_id OR a.role IN (\'ADMIN\',\'PRINCIPAL\')) AND d.start_date=$2 AND a.start_date=$2',[person.id,staff.joiningDate,dept.id,staff.role])).rowCount;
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
async function departmentVersion(db:pg.PoolClient,kind:Kind,values:Input):Promise<number|null>{
 if(kind!=='departments')return null;
 return (await db.query('SELECT version FROM departments WHERE code=$1 FOR UPDATE',[values.code])).rows[0]?.version??null;
}
async function obligationState(db:pg.PoolClient){
 const annual=await db.query('SELECT id,eligibility_date::text AS start,applicable FROM annual_obligations');
 const subject=await db.query('SELECT id,start_date::text AS start,first_assignment_id,applicable FROM subject_obligations');
 const snapshot=(rows:pg.QueryResultRow[])=>new Map(rows.map(r=>[r.id as string,JSON.stringify(r)]));
 return {annual:snapshot(annual.rows),subject:snapshot(subject.rows)};
}
function changes(before:Map<string,string>,after:Map<string,string>){
 let added=0,revised=0;
 for(const [id,value] of after){if(!before.has(id))added++;else if(before.get(id)!==value)revised++;}
 return {added,revised};
}
async function validateRows(ctx:Context,kind:Kind,rows:FileRow[]){
 const db=ctx.db,before=await obligationState(db);
    const results:{rowNumber:number,values:Input,errors:string[],outcome:string,previewVersion:number|null}[]=[],seen=new Set<string>();
    await db.query('SAVEPOINT preview');
    for(const {values,rowNumber} of rows){
     await db.query('SAVEPOINT preview_row');
     const key=kind==='departments'?values.code:kind==='roster'?values.employeeId:JSON.stringify(values);
     try{if(seen.has(key))throw problem(422,'Duplicate row in this file.');seen.add(key);const previewVersion=await departmentVersion(db,kind,values);const outcome=await applyRow(ctx,kind,values);results.push({rowNumber,values,errors:[],outcome,previewVersion});}
     catch(e){
      const err=e as Error & {statusCode?:number,code?:string};
      if(err.code==='40001'||err.code==='40P01')throw e;
      await db.query('ROLLBACK TO preview_row');
      results.push({rowNumber,values,errors:[err.statusCode?err.message:'Invalid fields, identity conflict or overlapping official record.'],outcome:'INVALID',previewVersion:null});
     }
     await db.query('RELEASE SAVEPOINT preview_row');
    }
    await db.query('SELECT reconcile_obligations()');
    const after=await obligationState(db);
    await db.query('ROLLBACK TO preview');
    await db.query('RELEASE SAVEPOINT preview');
 return {results,annual:changes(before.annual,after.annual),subject:changes(before.subject,after.subject)};
}
async function finishPreview(ctx:Context,id:string,kind:Kind,rows:FileRow[]){
 const {results,annual,subject}=await validateRows(ctx,kind,rows);
 for(const r of results){
  await ctx.db.query(`INSERT INTO import_rows(batch_id,row_number,values,errors,outcome,preview_version) VALUES($1,$2,$3,$4,$5,$6)
   ON CONFLICT(batch_id,row_number) DO UPDATE SET errors=excluded.errors,outcome=excluded.outcome,preview_version=excluded.preview_version`,[id,r.rowNumber,JSON.stringify(r.values),JSON.stringify(r.errors),r.outcome,r.previewVersion]);
 }
 const invalid=results.some(r=>r.errors.length);
 if(!invalid)await ctx.db.query("UPDATE import_batches SET status='VALIDATED' WHERE id=$1",[id]);
 return (await ctx.db.query('UPDATE import_batches SET status=$2,new_annual=$3,new_subject=$4,revised_annual=$5,revised_subject=$6,commit_error=NULL,version=version+1 WHERE id=$1 RETURNING *',[id,invalid?'VALIDATION_FAILED':'AWAITING_CONFIRMATION',annual.added,subject.added,annual.revised,subject.revised])).rows[0];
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
    const {rows:[created]}=await db.query("INSERT INTO import_batches(actor_id,kind,file_hash,status) VALUES($1,$2,$3,'UPLOADED') ON CONFLICT(actor_id,kind,file_hash) DO NOTHING RETURNING *",[actor.id,kind,digest]);
    if(!created){
     const {rows:[prior]}=await db.query('SELECT * FROM import_batches WHERE actor_id=$1 AND kind=$2 AND file_hash=$3',[actor.id,kind,digest]);
     return {data:prior};
    }
    await db.query("UPDATE import_batches SET status='PARSED' WHERE id=$1",[created.id]);
    const batch=await finishPreview(ctx,created.id,kind,rows);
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
 return {...batch,history:(await ctx.db.query('SELECT status,recorded_at FROM import_status_history WHERE batch_id=$1 ORDER BY sequence',[ctx.id])).rows,rows:(await ctx.db.query('SELECT * FROM import_rows WHERE batch_id=$1 ORDER BY row_number',[ctx.id])).rows};});
 route('POST','/imports/:id/validate',async ctx=>{
  requireAdmin(ctx.actor);const b=z.strictObject({expectedVersion:version}).parse(ctx.req.body);
  const batch=(await ctx.db.query('SELECT * FROM import_batches WHERE id=$1 FOR UPDATE',[ctx.id])).rows[0];
  if(!batch||batch.version!==b.expectedVersion||batch.status==='COMMITTED')throw problem(409,'Only an open current batch can be revalidated.');
  const rows=(await ctx.db.query('SELECT row_number,values FROM import_rows WHERE batch_id=$1 ORDER BY row_number',[ctx.id])).rows;
  return finishPreview(ctx,ctx.id,kinds.parse(batch.kind),rows.map(r=>({rowNumber:r.row_number,values:r.values})));
 });
 route('POST','/imports/:id/commit',async ctx=>{
  requireAdmin(ctx.actor);const b=z.strictObject({expectedVersion:version}).parse(ctx.req.body);
  const batch=(await ctx.db.query('SELECT * FROM import_batches WHERE id=$1 FOR UPDATE',[ctx.id])).rows[0];if(!batch)throw problem(404,'Import unavailable.');
  if(batch.status==='COMMITTED')return batch;if(batch.version!==b.expectedVersion||batch.status!=='AWAITING_CONFIRMATION')throw problem(409,'Resolve all blocking rows before confirming the import.');
  const kind=kinds.parse(batch.kind);
  await ctx.db.query("UPDATE import_batches SET status='COMMITTING' WHERE id=$1",[ctx.id]);
  await ctx.db.query('SAVEPOINT applying_import');
  try{
   const before=await obligationState(ctx.db);
   for(const r of (await ctx.db.query('SELECT * FROM import_rows WHERE batch_id=$1 ORDER BY row_number',[ctx.id])).rows){
    if(await departmentVersion(ctx.db,kind,r.values)!==r.preview_version || await applyRow(ctx,kind,r.values)!==r.outcome)
     throw problem(409,'The records changed after preview.');
   }
   await ctx.db.query('SELECT reconcile_obligations()');
   const after=await obligationState(ctx.db);
   const annual=changes(before.annual,after.annual),subject=changes(before.subject,after.subject);
   if(annual.added!==batch.new_annual || subject.added!==batch.new_subject || annual.revised!==batch.revised_annual || subject.revised!==batch.revised_subject)
    throw problem(409,'The affected obligations changed after preview.');
  }catch(error){
   const e=error as {code?:string,statusCode?:number};
   if(!(e.statusCode && e.statusCode>=400 && e.statusCode<500) && !['23','P0'].includes(e.code?.slice(0,2)??''))throw error;
   await ctx.db.query('ROLLBACK TO applying_import');
   const message='Institutional records changed after preview. Revalidate the rows before confirming.';
   const failed=(await ctx.db.query("UPDATE import_batches SET status='COMMIT_FAILED',commit_error=$2,version=version+1 WHERE id=$1 RETURNING *",[ctx.id,message])).rows[0];
   await audit(ctx,'import',failed,'COMMIT_FAILED',message,batch);
   return {recordedConflict:message};
  }
  const {rows:[row]}=await ctx.db.query("UPDATE import_batches SET status='COMMITTED',version=version+1,committed_at=now() WHERE id=$1 RETURNING *",[ctx.id]);await audit(ctx,'import',row,'COMMITTED','Explicit import confirmation',batch);return row;
 });
}
