import * as XLSX from 'xlsx';
import type pg from 'pg';
import {csvCell} from '../../../packages/policy/src/policy.ts';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import {parse} from 'csv-parse/sync';
import yauzl from 'yauzl';
import {identity,requireAdmin,problem,hash} from './auth.ts';
import {transaction} from './database.ts';
import {rosterEntry} from './institution.ts';
import {explain} from './messages.ts';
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
  let text:string;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw problem(422,'Save the file as “CSV UTF-8” in your spreadsheet program and select it again.');}
  try{
   const records=z.array(z.object({record:z.array(z.string()),info:z.object({lines:z.number()})})).parse(parse(text,{bom:true,record_delimiter:['\r\n','\n','\r'],skip_empty_lines:true,max_record_size:65536,info:true}));
   rows=records.map(({record,info})=>({cells:record,rowNumber:info.lines-record.reduce((n,v)=>n+(v.match(/\r\n|\r|\n/g)?.length??0),0)}));
  }catch(error){
   const line=(error as {lines?:number}).lines;
   throw problem(422,(line?'Line '+line+' of the file':'The file')+' could not be read. Every row needs the same number of columns, and text containing commas needs quotation marks.');
  }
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
const rowRules:Record<Kind,z.ZodType>={
 departments:z.strictObject({code:reason.max(40),name:reason.max(200)}),
 roster:rosterEntry.omit({departmentId:true}).extend({departmentCode:reason}),
 teaching:z.strictObject({employeeId:reason,subjectCode:reason,departmentCode:reason,yearStart:date,startDate:date,source:reason}),
 appointments:z.strictObject({employeeId:reason,departmentCode:z.string(),role:z.enum(['FACULTY','DRC_HEAD','HOD','PRINCIPAL','ADMIN']),startDate:date,endDate:z.union([z.literal(''),date]),source:reason})
};
type RowResult={rowNumber:number,values:Input,errors:string[],outcome:string,previewVersion:number|null};
async function applyRows(ctx:Context,kind:Kind,rows:FileRow[]):Promise<RowResult[]>{
 const seen=new Set<string>(),ready:FileRow[]=[],results=new Map<number,RowResult>();
 for(const {rowNumber,values} of rows){
  const key=kind==='departments'?values.code:kind==='roster'?values.employeeId:JSON.stringify(values),checked=rowRules[kind].safeParse(values);
  const problem=seen.has(key)?'Duplicate row in this file.':checked.success?'':explain(checked.error)!;
  seen.add(key);
  results.set(rowNumber,{rowNumber,values,errors:problem?[problem]:[],outcome:'INVALID',previewVersion:null});
  if(checked.success&&!problem)ready.push({rowNumber,values:checked.data as Input});
 }
 const {rows:applied}=await ctx.db.query('SELECT * FROM apply_import_rows($1,$2,$3,$4)',[ctx.actor.id,kind,JSON.stringify(ready),ctx.req.id]);
 for(const r of applied){
  const result=results.get(r.row_number)!;
  result.outcome=r.outcome;result.previewVersion=r.preview_version;
  if(r.outcome==='INVALID')result.errors=[r.code.startsWith('P0')?r.problem:explain(Object.assign(new Error(r.problem),{code:r.code,constraint:r.rule}))??'Check these values against the official record.'];
 }
 return [...results.values()];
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
 await db.query('SAVEPOINT preview');
 const results=await applyRows(ctx,kind,rows);
 await db.query('SELECT reconcile_obligations()');
 const after=await obligationState(db);
 await db.query('ROLLBACK TO preview');
 return {results,annual:changes(before.annual,after.annual),subject:changes(before.subject,after.subject)};
}
async function finishPreview(ctx:Context,id:string,kind:Kind,rows:FileRow[]){
 const {results,annual,subject}=await validateRows(ctx,kind,rows);
 await ctx.db.query(`INSERT INTO import_rows(batch_id,row_number,values,errors,outcome,preview_version)
  SELECT $1,x."rowNumber",x."values",x.errors,x.outcome,x."previewVersion" FROM jsonb_to_recordset($2) x("rowNumber" integer,"values" jsonb,errors jsonb,outcome text,"previewVersion" integer)
  ON CONFLICT(batch_id,row_number) DO UPDATE SET errors=excluded.errors,outcome=excluded.outcome,preview_version=excluded.preview_version`,[id,JSON.stringify(results)]);
 const invalid=results.some(r=>r.errors.length);
 if(!invalid)await ctx.db.query("UPDATE import_batches SET status='VALIDATED' WHERE id=$1",[id]);
 return (await ctx.db.query('UPDATE import_batches SET status=$2,new_annual=$3,new_subject=$4,revised_annual=$5,revised_subject=$6,commit_error=NULL,version=version+1 WHERE id=$1 RETURNING *',[id,invalid?'VALIDATION_FAILED':'AWAITING_CONFIRMATION',annual.added,subject.added,annual.revised,subject.revised])).rows[0];
}
export function importRoutes(app:FastifyInstance,pool:pg.Pool,route:Register){
 route('GET','/imports',async ctx=>{requireAdmin(ctx.actor);return (await ctx.db.query('SELECT * FROM import_batches ORDER BY created_at DESC')).rows;});
 app.post('/api/v1/imports',async req=>{
  await transaction(pool,async db=>requireAdmin(await identity(db,req)),{readOnly:true});
  const kind=kinds.parse((req.query as {kind:string}).kind),part=await req.file({limits:{fileSize:Math.min(40,Number(process.env.MAX_IMPORT_UPLOAD_MB||10))*1048576}});
  if(!part)throw problem(422,'Select an import file.');
  const bytes=await part.toBuffer(),digest=hash(bytes.toString('base64')),rows=await parseRows(bytes,part.filename,kind);
  return transaction(pool,async db=>{
    const actor=await identity(db,req);requireAdmin(actor);
    const ctx={req,db,actor,id:'',query:{}};
    const {rows:[created]}=await db.query("INSERT INTO import_batches(actor_id,kind,file_hash,status) VALUES($1,$2,$3,'UPLOADED') ON CONFLICT(actor_id,kind,file_hash) DO NOTHING RETURNING *",[actor.id,kind,digest]);
    if(!created){
     const {rows:[prior]}=await db.query('SELECT * FROM import_batches WHERE actor_id=$1 AND kind=$2 AND file_hash=$3',[actor.id,kind,digest]);
     return {data:{...prior,reopened:true}};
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
  },{readOnly:true});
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
   const preview=(await ctx.db.query('SELECT * FROM import_rows WHERE batch_id=$1 ORDER BY row_number',[ctx.id])).rows;
   const applied=await applyRows(ctx,kind,preview.map(r=>({rowNumber:r.row_number,values:r.values})));
   if(applied.some((r,i)=>r.outcome!==preview[i].outcome||r.previewVersion!==preview[i].preview_version))throw problem(409,'The records changed after preview.');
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
