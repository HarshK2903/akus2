import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {stagePdf} from '../../apps/api/src/private-file.ts';
test('invalid file content leaves private storage empty',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'akus-evidence-test-'));
 try{
  await assert.rejects(stagePdf(dir,Buffer.from('a non-PDF upload')),e=>(e as {statusCode:number}).statusCode===415);
  await assert.rejects(stagePdf(dir,Buffer.from('%PDF-1.4 incomplete document')),e=>(e as {statusCode:number}).statusCode===415);
  assert.deepEqual(await readdir(dir),[]);
 }finally{await rm(dir,{recursive:true});}
});

test('an exhausted filesystem write removes the partial PDF and reports unavailable storage',{skip:process.platform!=='linux'},async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'akus-evidence-capacity-'));
 try{
  // Limit only the child process. A write beyond this size fails in the real filesystem.
  const source=`
   import {stagePdf,EvidenceServiceError} from './apps/api/src/private-file.ts';
   process.on('SIGXFSZ',()=>{});
   const bytes=Buffer.concat([Buffer.from('%PDF-1.4\\n'),Buffer.alloc(4096),Buffer.from('%%EOF')]);
   try{await stagePdf(process.argv[1],bytes);process.exitCode=1;}
   catch(error){if(!(error instanceof EvidenceServiceError && error.service==='storage' && error.statusCode===503)) throw error;}
  `;
  const {execFile}=await import('node:child_process');
  const {promisify}=await import('node:util');
  await promisify(execFile)('prlimit',['--fsize=1024:1024','--',process.execPath,'--input-type=module','-e',source,dir]);
  assert.deepEqual(await readdir(dir),[]);
 }finally{await rm(dir,{recursive:true});}
});
