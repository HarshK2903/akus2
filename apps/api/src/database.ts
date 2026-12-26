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
  const max = Number(process.env.DATABASE_POOL_MAX || 10);
  if (!Number.isInteger(max) || max<1 || max>50) throw Error('Invalid database pool limit.');
  // The hosted peer may keep a closing TLS socket alive after a client is released.
  // A drained service or a completed administration command can exit with idle sockets.
  return {connectionString:url.href,max,allowExitOnIdle:true,ssl:secure ? {rejectUnauthorized:true}:false,connectionTimeoutMillis:6000,
    // Compiling a plan costs far more than running any AKUS query at institutional size.
    application_name:'akus',options:'-c timezone=Asia/Kolkata -c jit=off -c search_path='+schema+',pg_catalog'};
}
/** Settings for the running service: warm connections, with consecutive statements sharing a network round trip. */
export function serviceConnection(value: string | undefined): pg.PoolConfig {
  const settings=connection(value);
  return {...settings,pipeline:true,min:Math.min(2,settings.max!),idleTimeoutMillis:600_000,keepAlive:true,keepAliveInitialDelayMillis:10_000};
}
export function migrations() {
  return fs.readdirSync('database/migrations').sort().map(id=>{
    if (!/^\d{3}_[a-z_]+\.sql$/.test(id)) throw Error('Invalid migration filename.');
    const sql=fs.readFileSync('database/migrations/'+id,'utf8');
    return {id,sql,checksum:createHash('sha256').update(sql).digest('hex')};
  });
}
const unavailable=(message:string,cause:unknown)=>Object.assign(new Error(message,{cause}),{statusCode:503});
function disconnected(error:unknown){
  const {code='',message=''}=error as {code?:string,message?:string};
  return /^(08...|57P0[123]|ECONN\w+|EPIPE|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH)$/.test(code) || /^(Connection terminated|Query read timeout|Client has encountered a connection error)/.test(message);
}
/**
 * Writes run serializably and commit before returning. A read uses one consistent snapshot and needs no commit reply.
 * A connection lost before COMMIT was sent has saved nothing, so the work is repeated on a new connection.
 */
export async function transaction<T>(pool:pg.Pool, work:(db:pg.PoolClient)=>Promise<T>, {readOnly=false}:{readOnly?:boolean}={}):Promise<T>{
  for(let attempt=0;;attempt++){
    let db:pg.PoolClient;
    try{db=await pool.connect();}
    catch(cause){throw unavailable('The institutional database is unavailable. Retry after service is restored.',cause);}
    let committing=false,lost=false;
    try {
      // An idle connection may have been dropped silently, for example while this computer slept.
      const opened=db.query({text:readOnly?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN ISOLATION LEVEL SERIALIZABLE',query_timeout:4000} as pg.QueryConfig);
      const working=work(db);
      working.catch(()=>{});
      await opened;
      const result=await working;
      committing=true;
      const closed=db.query('COMMIT');
      if(readOnly)closed.catch(()=>{});
      // PostgreSQL answers ROLLBACK when an earlier statement failed and nobody waited for it.
      else if((await closed).command!=='COMMIT')throw Object.assign(new Error('The change was not saved.'),{code:'40001'});
      return result;
    } catch(error){
      lost=disconnected(error);
      if(lost && committing)throw unavailable('The connection was interrupted while saving. Retry the same action. It will not be recorded twice.',error);
      if(lost && attempt>=2)throw unavailable('The institutional database connection was interrupted. Retry in a moment.',error);
      if(!lost)db.query('ROLLBACK').catch(()=>{});
      if(!lost && (attempt>=4 || !['40001','40P01'].includes((error as pg.DatabaseError).code || '')))throw error;
    } finally {db.release(lost);}
    // Stagger serialization retries after releasing the connection.
    await delay((1+Math.random())*10*(2**attempt));
  }
}
