import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {checkpoint,recover} from '../../scripts/checkpoint-state.mjs';

test('resume replays an interrupted checkpoint without duplicating progress or losing task edits',()=>{
 const cwd=process.cwd(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'akus-resume-'));
 try{
  for(const d of ['.agent','docs/checkpoints','database/migrations'])fs.mkdirSync(path.join(dir,d),{recursive:true});
  for(const file of ['.agent/latest-checkpoint.json','.agent/task-registry.json','docs/IMPLEMENTATION_PROGRESS.md','docs/TEST_RESULTS.md'])fs.copyFileSync(path.join(cwd,file),path.join(dir,file));
  process.chdir(dir);
  const before=fs.readFileSync('.agent/latest-checkpoint.json'),oldTasks=fs.readFileSync('.agent/task-registry.json');
  const cp=checkpoint({phase:'Recovery test',tests:['Observed fixture'],completed:['Isolated write'],failures:[],nextAction:'Resume fixture',updates:{T01:{nextAction:'Recovered task'}}});
  fs.writeFileSync('.agent/latest-checkpoint.json',before);
  fs.writeFileSync('.agent/task-registry.json',oldTasks);
  fs.unlinkSync('.agent/implementation-state.json');
  assert.equal(recover().id,cp.id);
  assert.equal(JSON.parse(fs.readFileSync('.agent/task-registry.json','utf8')).find(t=>t.taskId==='T01').nextAction,'Recovered task');
  assert.equal(JSON.parse(fs.readFileSync('.agent/implementation-state.json','utf8')).checkpoint,cp.id);
  assert.equal(recover().id,cp.id);
  for(const file of ['docs/IMPLEMENTATION_PROGRESS.md','docs/TEST_RESULTS.md'])assert.equal(fs.readFileSync(file,'utf8').split('\n').filter(line=>line.startsWith(cp.id+' · ')).length,1);
 }finally{process.chdir(cwd);fs.rmSync(dir,{recursive:true,force:true});}
});
