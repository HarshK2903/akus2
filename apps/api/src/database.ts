import pg from 'pg';
import {setTimeout as delay} from 'node:timers/promises';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
export const schema = process.env.DATABASE_SCHEMA || 'akus';
if (!/^[a-z][a-z0-9_]{0,47}$/.test(schema) || /^(pg_|public$|information_schema$)/.test(schema)) throw Error('Invalid AKUS database schema.');
export function connection(value: string | undefined): pg.PoolConfig {
  if (!value) throw Error('Supply DATABASE_URL in the private environment.');
  const url = new URL(value);
  if (!['postgresql:','postgres:'].includes(url.protocol)) throw Error('Use a PostgreSQL URL.');
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  const secure = !local || ['require','verify-full','verify-ca'].includes(url.searchParams.get('sslmode') || '');
  // Supply the TLS object directly. A driver-parsed sslmode must never replace it.
  if ([...url.searchParams.keys()].some(k => k !== 'sslmode')) throw Error('Unsupported database URL option.');
  url.search='';
  const max = Number(process.env.DATABASE_POOL_MAX || 5);
  if (!Number.isInteger(max) || max<1 || max>50) throw Error('Invalid database pool limit.');
  // The hosted peer may keep a closing TLS socket alive after a client is released.
  // A drained service or a completed administration command can exit with idle sockets.
  return {connectionString:url.href,max,allowExitOnIdle:true,ssl:secure ? {rejectUnauthorized:true}:false,connectionTimeoutMillis:6000,
    application_name:'akus',options:'-c timezone=Asia/Kolkata -c search_path='+schema+',pg_catalog'};
}
export function migrations() {
  return fs.readdirSync('database/migrations').sort().map(id=>{
    if (!/^\d{3}_[a-z_]+\.sql$/.test(id)) throw Error('Invalid migration filename.');
    const sql=fs.readFileSync('database/migrations/'+id,'utf8');
    return {id,sql,checksum:createHash('sha256').update(sql).digest('hex')};
  });
}
export async function transaction<T>(pool:pg.Pool, work:(db:pg.PoolClient)=>Promise<T>):Promise<T>{
  for(let attempt=0;;attempt++){
    let db:pg.PoolClient;
    try{db=await pool.connect();}
    catch(cause){throw Object.assign(new Error('The institutional database is unavailable. Retry after service is restored.',{cause}),{statusCode:503});}
    try {
      await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      const result=await work(db);
      await db.query('COMMIT');
      return result;
    } catch(error){
      await db.query('ROLLBACK').catch(()=>{});
      if(attempt>=4 || !['40001','40P01'].includes((error as pg.DatabaseError).code || '')) throw error;
    } finally {db.release();}
    // Stagger serialization retries after releasing the connection.
    await delay((1+Math.random())*10*(2**attempt));
  }
}
