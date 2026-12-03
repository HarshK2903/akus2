import {recover,migrationFiles,readJson as read} from './checkpoint-state.mjs';
import { execFileSync } from 'node:child_process';
const cp = recover();
const tasks = read('.agent/task-registry.json');
const snapshot = read('.agent/implementation-state.json');
if (snapshot.checkpoint !== cp.id || tasks.some(t => !t.nextAction || !t.acceptanceCriteria.length)) throw Error('Inspect manifests and latest durable checkpoint.');
console.log(cp.id, cp.phase, cp.timestamp);
try { console.log(execFileSync('git',['status','--short','--branch'],{stdio:['ignore','pipe','ignore']}).toString()); }
catch { console.log('Git metadata unavailable'); }
console.table(tasks.map(t => ({task:t.taskId, status:t.status, title:t.title})));
console.log('Last observed migration state:', cp.migrationStatus);
console.log('Blockers:', cp.blockers.join(' | '));
console.log('Next:', cp.nextAction);
console.log('Inspect:', cp.inspect.join(', '));

if(cp.migrationsOnDisk){
 const recorded=new Map(cp.migrationsOnDisk.map(m=>[m.file,m.sha256]));
 for(const m of migrationFiles()){if(!recorded.has(m.file))console.log('Migration added since checkpoint:',m.file);else if(recorded.get(m.file)!==m.sha256)console.log('Migration digest changed:',m.file);recorded.delete(m.file);}
 for(const name of recorded.keys())console.log('Migration missing from disk:',name);
}
