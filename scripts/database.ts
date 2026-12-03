import pg from 'pg';
import {connection,migrations,schema} from '../apps/api/src/database.ts';

async function inspectLedger(db:pg.PoolClient,plan:ReturnType<typeof migrations>){
 const {rows:[state]}=await db.query('SELECT to_regclass($1) AS ledger,to_regnamespace($2) AS namespace',[schema+'.migration_history',schema]);
 if(state.namespace&&!state.ledger)throw Error('Unrecognized existing namespace; inspect ownership and recovery before migration.');
 const applied=state.ledger?(await db.query<{id:string,checksum:string}>('SELECT id,checksum FROM migration_history ORDER BY id')).rows:[];
 if(applied.some((r,i)=>r.id!==plan[i]?.id||r.checksum!==plan[i]?.checksum))throw Error('Migration ledger differs from disk. Inspect the database before proceeding.');
 return {state,applied};
}
async function main(){
 const mode=process.argv[2];
 if(!['check','status','migrate'].includes(mode))throw Error('Invalid database command.');
 const plan=migrations(),pool=new pg.Pool(connection(process.env.DATABASE_URL));
 const db=await pool.connect();
 try{
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const {rows:[info]}=await db.query("SELECT current_setting('server_version') AS postgres,has_database_privilege(current_database(),'CREATE') AS can_create_schema");
  const inventory=await db.query("SELECT table_schema,table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_schema,table_name");
  const {applied}=await inspectLedger(db,plan);
  console.log(JSON.stringify({server:info,tables:inventory.rows,applied,pending:plan.slice(applied.length).map(m=>m.id)},null,2));
  await db.query('COMMIT');
  if(mode!=='migrate')return;
  await db.query('BEGIN ISOLATION LEVEL READ COMMITTED');
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['akus.migration.'+schema]);
  // A concurrent migrator may have finished while this process waited for the lock.
  const live=await inspectLedger(db,plan);
  if(live.applied.length<applied.length)throw Error('Previously observed migrations are missing. Inspect the database before continuing.');
  if(!live.state.namespace)await db.query('CREATE SCHEMA '+schema);
  if(!live.state.ledger)await db.query('CREATE TABLE migration_history(id text PRIMARY KEY,checksum char(64) NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())');
  for(const migration of plan.slice(live.applied.length)){
   await db.query(migration.sql);
   await db.query('INSERT INTO migration_history(id,checksum) VALUES($1,$2)',[migration.id,migration.checksum]);
  }
  const committed=await inspectLedger(db,plan);
  if(committed.applied.length!==plan.length)throw Error('Incomplete migration ledger.');
  await db.query('COMMIT');
  console.log('Migration transaction committed. Verified ledger entries:',committed.applied.length);
 }finally{await db.query('ROLLBACK').catch(()=>{});db.release();await pool.end();}
}
main().catch(e=>{console.error(e instanceof TypeError?'Invalid database configuration.':/^[a-z\d]{5}$/i.test(e.code||'')?'Database command failed ('+e.code+').':String(e.message).replace(/postgres(?:ql)?:\/\/\S+/gi,'[private URL]'));process.exitCode=1;});
