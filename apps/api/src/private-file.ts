import {mkdir,open,unlink} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const execute=promisify(execFile);
export type StagedDocument={key:string,file:string,digest:string,size:number};

export class EvidenceServiceError extends Error {
 readonly statusCode=503;
 readonly service:'storage'|'scanner';
 constructor(service:'storage'|'scanner'){
  super(service==='storage'?'Private document storage is unavailable. Retry after service is restored.':'The document scanner is unavailable. Retry after service is restored.');
  this.service=service;
 }
}

export async function stagePdf(root:string,bytes:Buffer):Promise<StagedDocument>{
 if(bytes.subarray(0,5).toString('ascii')!=='%PDF-' || !bytes.subarray(-1024).includes('%%EOF'))throw Object.assign(Error('Upload a complete PDF document.'),{statusCode:415});
 const key=randomUUID(),file=path.join(root,key);
 let created=false;
 try{
  await mkdir(root,{recursive:true,mode:0o700});
  const handle=await open(file,'wx',0o600);
  created=true;
  try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}
  const config=process.env.CLAMDSCAN_CONFIG;
  try{await execute('clamdscan',[...(config?['--config-file='+config]:[]),'--fdpass','--no-summary','--',file],{timeout:30000});}
  catch(error){
   if((error as {code?:number}).code===1)throw Object.assign(Error('The scanner rejected this document.'),{statusCode:415});
   throw new EvidenceServiceError('scanner');
  }
  const directory=await open(root,'r');try{await directory.sync();}finally{await directory.close();}
  return {key,file,digest:createHash('sha256').update(bytes).digest('hex'),size:bytes.length};
 }catch(error){
  if(created)try{await unlink(file);}catch(cleanup){if((cleanup as NodeJS.ErrnoException).code!=='ENOENT')throw new EvidenceServiceError('storage');}
  if(error instanceof EvidenceServiceError || (error as {statusCode?:number}).statusCode===415)throw error;
  throw new EvidenceServiceError('storage');
 }
}
