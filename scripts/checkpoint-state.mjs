// The numbered checkpoint is the durable intent; publish the latest pointer last.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
export const readJson=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const json=value=>JSON.stringify(value,null,2)+'\n';
const latest='.agent/latest-checkpoint.json';
const registry='.agent/task-registry.json';
const nextId=id=>String(Number(id)+1).padStart(4,'0');
const fileFor=id=>'docs/checkpoints/'+id+'.json';
function write(file,contents,exclusive=false){
 const temp=file+'.'+randomUUID()+'.tmp';
 fs.writeFileSync(temp,contents,{flag:'wx',flush:true});
 try{
  if(exclusive)fs.linkSync(temp,file);
  else fs.renameSync(temp,file);
  const directory=fs.openSync(path.dirname(file),'r');
  try{fs.fsyncSync(directory);}finally{fs.closeSync(directory);}
 }finally{fs.rmSync(temp,{force:true});}
}
function appendEntry(file,id,entry){
 const log=fs.readFileSync(file,'utf8');
 if(!log.split('\n').some(line=>line.startsWith(id+' · ')))write(file,log+'\n'+id+' · '+entry+'\n');
}
function project(cp){
 const tasks=readJson(registry).map(task=>cp.taskUpdates[task.taskId]?{...task,...cp.taskUpdates[task.taskId],lastCheckpoint:cp.id}:task);
 write(registry,json(tasks));
 write('.agent/implementation-state.json',json({checkpoint:cp.id,phase:cp.phase,release:'NO-GO',nextAction:cp.nextAction}));
 write('docs/CURRENT_STATE.md','# Current state\n\nCheckpoint '+cp.id+' · '+cp.phase+'\n\n'+cp.completed.join('\n\n')+'\n\nNext action — '+cp.nextAction+'\n');
 appendEntry('docs/IMPLEMENTATION_PROGRESS.md',cp.id,cp.timestamp+' · '+cp.phase+' · '+cp.completed.join(' '));
 appendEntry('docs/TEST_RESULTS.md',cp.id,[...cp.tests,...cp.failures].join('\n\n'));
 write(latest,json(cp));
}
export function recover(){
 let current=readJson(latest);
 while(fs.existsSync(fileFor(nextId(current.id)))){
  const cp=readJson(fileFor(nextId(current.id)));
  if(cp.id!==nextId(current.id)||cp.previousCheckpoint!==current.id||!cp.taskUpdates)throw Error('Unrecognized interrupted checkpoint. Inspect the numbered file before proceeding.');
  project(cp);
  current=cp;
 }
 return current;
}
export function migrationFiles(){
 return fs.readdirSync('database/migrations').sort().map(file=>({file,sha256:createHash('sha256').update(fs.readFileSync('database/migrations/'+file)).digest('hex')}));
}
export function checkpoint(change){
 const prior=recover(),id=nextId(prior.id),tasks=readJson(registry);
 const {updates={},...fields}=change;
 if(!fields.nextAction?.trim()||!Array.isArray(fields.tests)||!Array.isArray(fields.completed))throw Error('Provide completed work, test evidence and an exact next action.');
 for(const key of Object.keys(updates))if(!tasks.some(t=>t.taskId===key))throw Error('Unknown task '+key);
 const cp={...prior,...fields,id,previousCheckpoint:prior.id,taskUpdates:updates,timestamp:new Date().toISOString(),migrationsOnDisk:migrationFiles()};
 cp.incomplete=tasks.filter(t=>(updates[t.taskId]?.status??t.status)!=='VERIFIED').map(t=>t.taskId+' '+t.title);
 write(fileFor(id),json(cp),true);
 project(cp);
 return cp;
}
