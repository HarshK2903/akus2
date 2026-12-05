import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {spawn} from 'node:child_process';
import pg from 'pg';
import {connection,schema} from '../apps/api/src/database.ts';
type Entry={name:string,sha256:string,size:number};
async function digest(root:string,name:string):Promise<Entry>{
 const hash=createHash('sha256'),file=path.join(root,name);let size=0;
 const st=await fs.lstat(file);if(!st.isFile())throw Error('Backup contains an unsupported file.');
 for await(const bytes of createReadStream(file)){hash.update(bytes);size+=bytes.length;}return {name,sha256:hash.digest('hex'),size};
}
async function pgTool(command:string,args:string[],value:string){
 const url=new URL(value);
 connection(value); // Validate the same supported URL and TLS options as the service.
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 const env={...process.env,PGHOST:url.hostname.replace(/^\[|\]$/g,''),PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:decodeURIComponent(url.pathname.slice(1)),PGSSLMODE:local&&!url.searchParams.has('sslmode')?'prefer':'verify-full'};
 await new Promise<void>((resolve,reject)=>{const p=spawn(command,args,{env,stdio:['ignore','ignore','ignore']});p.once('error',reject);p.once('exit',code=>code===0?resolve():reject(Error(command+' failed. Check PostgreSQL client version, TLS and target privileges.')));});
}
async function backup(){
 const url=process.env.DATABASE_URL||'',pool=new pg.Pool(connection(url));
 const parent=path.resolve(process.env.BACKUP_PATH||'backups');await fs.mkdir(parent,{recursive:true,mode:0o700});
 const root=await fs.mkdtemp(path.join(parent,'pending-')),evidence=path.resolve(process.env.EVIDENCE_STORAGE_PATH||'private-evidence');
 const db=await pool.connect();try{
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const snapshot=(await db.query('SELECT pg_export_snapshot() AS snapshot')).rows[0].snapshot;
  const ledger=(await db.query('SELECT id,checksum FROM migration_history ORDER BY id')).rows;
  const files=(await db.query('SELECT storage_key,sha256,size FROM evidence_files ORDER BY storage_key')).rows;
  await pgTool('pg_dump',['--format=custom','--schema='+schema,'--extension=btree_gist','--snapshot='+snapshot,'--file='+path.join(root,'database.dump')],url);
  await fs.mkdir(path.join(root,'evidence'),{mode:0o700});
  const entries:Entry[]=[await digest(root,'database.dump')];
  for(const r of files){const name='evidence/'+r.storage_key;await fs.copyFile(path.join(evidence,r.storage_key),path.join(root,name));const item=await digest(root,name);if(item.sha256!==r.sha256||item.size!==Number(r.size))throw Error('Evidence differs from its recorded hash.');entries.push(item);}
  await fs.writeFile(path.join(root,'manifest.json'),JSON.stringify({format:1,schema,capturedAt:new Date().toISOString(),ledger,entries},null,2),{mode:0o600});
  await db.query('COMMIT');const destination=path.join(parent,'akus-'+Date.now());await fs.rename(root,destination);console.log('Verified backup written to',destination);
 }finally{await db.query('ROLLBACK').catch(()=>{});db.release();await pool.end();}
}
async function restore(){
 const operational=process.env.DATABASE_URL,test=process.env.TEST_DATABASE_URL;
 if(!operational||!test)throw Error('Separate operational and isolated test connection settings are required.');
 const source=new URL(operational),target=new URL(test);if(source.hostname===target.hostname && (source.port||'5432')===(target.port||'5432') && source.pathname===target.pathname)throw Error('Restore drill refuses the operational target.');
 if(!process.argv[3])throw Error('Specify the completed backup directory.');
 const root=path.resolve(process.argv[3]),manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8'));
 if(manifest.format!==1||manifest.schema!==schema || !Array.isArray(manifest.entries) || !manifest.entries.some((e:Entry)=>e.name==='database.dump'))throw Error('Unsupported backup manifest.');
 for(const item of manifest.entries as Entry[]){if(!/^(database\.dump|evidence\/[0-9a-f-]{36})$/.test(item.name))throw Error('Unexpected backup entry.');const actual=await digest(root,item.name);if(actual.sha256!==item.sha256||actual.size!==item.size)throw Error('Backup integrity check failed.');}
 // Create an entirely new database. An existing database is never used as a restore destination.
 const dbname='akus_restore_'+randomUUID().replaceAll('-','');
 const admin=new pg.Pool(connection(test));
 try{await admin.query('CREATE DATABASE '+dbname+' TEMPLATE template0');}finally{await admin.end();}
 target.pathname='/'+dbname;
 await pgTool('pg_restore',['--no-owner','--no-privileges','--exit-on-error','--single-transaction','--dbname='+dbname,path.join(root,'database.dump')],target.href);
 const check=new pg.Pool(connection(target.href));
 try{const ledger=(await check.query('SELECT id,checksum FROM migration_history ORDER BY id')).rows;if(JSON.stringify(ledger)!==JSON.stringify(manifest.ledger))throw Error('Restored migration ledger mismatch.');
 const files=(await check.query('SELECT storage_key,sha256,size FROM evidence_files')).rows;
 const destination=await fs.mkdtemp(path.join(path.dirname(root),'restore-evidence-'));
 for(const f of files){await fs.copyFile(path.join(root,'evidence',f.storage_key),path.join(destination,f.storage_key));const d=await digest(destination,f.storage_key);if(d.sha256!==f.sha256||d.size!==Number(f.size))throw Error('Restored evidence failed verification.');}
 await check.query('SELECT occupied,available FROM quota_usage');await check.query('SELECT percent FROM annual_progress');
 const receipt=path.join(root,'.restore-'+randomUUID());
 await fs.writeFile(receipt,new Date().toISOString(),{mode:0o600,flag:'wx'});
 await fs.rename(receipt,path.join(root,'restore-verified'));
 console.log('Restore drill verified in',dbname,'with evidence in',destination);
 }finally{await check.end();}
}
process.umask(0o077);
const task=process.argv[2]==='backup'?backup:process.argv[2]==='restore'?restore:undefined;
if(!task)throw Error('Choose backup or restore.');
task().catch(()=>{console.error('Recovery operation failed. Inspect the private backup, native PostgreSQL tools, TLS and target privileges. Incomplete directories and isolated databases are retained.');process.exitCode=1;});
