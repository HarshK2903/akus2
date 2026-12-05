import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,readdir,rm,unlink} from 'node:fs/promises';
import path from 'node:path';
import {stagePdf} from '../apps/api/src/private-file.ts';

async function main(){
 const control=process.argv[2];
 if(!control)throw Error('Supply the path to the ClamAV test package clam.pdf.');
 const sample=await readFile(control);
 const storage=path.resolve(process.env.EVIDENCE_STORAGE_PATH||'private-evidence');
 await mkdir(storage,{recursive:true,mode:0o700});
 const probe=await mkdtemp(path.join(storage,'.scanner-check-'));
 try{
  const clean=Buffer.from('%PDF-1.4\n% AKUS scanner acceptance control\n%%EOF\n');
  const stored=await stagePdf(probe,clean);
  assert.deepEqual(await readFile(stored.file),clean);
  await unlink(stored.file);
  await assert.rejects(stagePdf(probe,sample),{
   statusCode:415,message:'The scanner rejected this document.'
  });
  assert.deepEqual(await readdir(probe),[]);
  console.log('PASS clean PDF accepted, ClamAV test PDF rejected by the scanner, rejected file removed.');
 }finally{await rm(probe,{recursive:true,force:true});}
}
main().catch(error=>{console.error('Scanner check failed.',error.message);process.exitCode=1;});
