import pg from 'pg';
import fs from 'node:fs';
import {z} from 'zod';
import {connection,transaction} from '../apps/api/src/database.ts';
const input=z.strictObject({employeeId:z.string().trim().min(1),officialName:z.string().trim().min(1),email:z.email().endsWith('@cmrit.ac.in'),designation:z.string().trim().min(1),joiningDate:z.iso.date(),authorityReference:z.string().trim().min(1)});
async function main(){
 const pool=new pg.Pool(connection(process.env.DATABASE_URL));
 try{
  const b=input.parse(JSON.parse(fs.readFileSync(0,'utf8')));
  await transaction(pool,async db=>{
   await db.query("SELECT pg_advisory_xact_lock(hashtext('AKUS_INITIAL_ADMIN'))");
   if((await db.query("SELECT FROM role_appointments WHERE role='ADMIN' LIMIT 1")).rowCount)throw Error('An Admin has already been bootstrapped.');
   const {rows:[s]}=await db.query('INSERT INTO staff_members(employee_id,name,official_email,designation) VALUES($1,$2,lower($3),$4) RETURNING id',[b.employeeId,b.officialName,b.email,b.designation]);
   const {rows:[e]}=await db.query('INSERT INTO employment_periods(staff_id,joining_date,source) VALUES($1,$2,$3) RETURNING id',[s.id,b.joiningDate,b.authorityReference]);
   const {rows:[a]}=await db.query("INSERT INTO role_appointments(staff_id,employment_id,role,start_date,source) VALUES($1,$2,'ADMIN',$3,$4) RETURNING id",[s.id,e.id,b.joiningDate,b.authorityReference]);
   await db.query("SELECT record_event($1,'ADMIN',$2,NULL,'staff',$1,'BOOTSTRAP',NULL,NULL,$3,'native-bootstrap')",[s.id,a.id,b.authorityReference]);
  });console.log('Initial authorized Admin provisioned.');
 } finally {await pool.end();}
}
main().catch(()=>{console.error('Bootstrap failed. Check private input, migration status and existing Admin history.');process.exitCode=1;});
