import fs from 'node:fs/promises';
import path from 'node:path';
import {z} from 'zod';

export async function backupStatus(directory=process.env.BACKUP_PATH||'backups'){
 try{
  const entries=await fs.readdir(directory,{withFileTypes:true});
  const latest=entries.filter(e=>e.isDirectory()&&/^akus-\d{13}$/.test(e.name)).map(e=>e.name).sort().at(-1);
  if(!latest)return {backupStatus:'No completed backup'};
  const root=path.join(directory,latest);
  const manifest=z.object({format:z.literal(1),capturedAt:z.iso.datetime()}).parse(JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8')));
  let restoredAt:string|null=null;
  try{restoredAt=z.iso.datetime().parse((await fs.readFile(path.join(root,'restore-verified'),'utf8')).trim());}
  catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  return {backupStatus:'Completed backup',backupAt:manifest.capturedAt,restoredAt};
 }catch(e){return {backupStatus:(e as NodeJS.ErrnoException).code==='ENOENT'?'No completed backup':'Backup status unavailable'};}
}
