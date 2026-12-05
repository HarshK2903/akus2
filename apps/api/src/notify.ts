import {z} from 'zod';
import {reason,type Register} from './routes.ts';
import {problem} from './auth.ts';
export function notificationActions(route:Register){
 route('PATCH','/me/preferences',async c=>{
  const b=z.strictObject({compactTables:z.boolean(),defaultNptel:z.boolean(),expectedVersion:z.number().int().nonnegative()}).parse(c.req.body);
  const preferences=JSON.stringify({compactTables:b.compactTables,defaultNptel:b.defaultNptel});
  const result=b.expectedVersion===0
   ?await c.db.query('INSERT INTO faculty_profile_details(staff_id,preferences) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING preferences,version',[c.actor.id,preferences])
   :await c.db.query('UPDATE faculty_profile_details SET preferences=$2,version=version+1 WHERE staff_id=$1 AND version=$3 RETURNING preferences,version',[c.actor.id,preferences,b.expectedVersion]);
  if(!result.rowCount)throw problem(409,'Refresh preferences.');
  return result.rows[0];
 });
 route('GET','/search',async c=>{
  const term=reason.max(120).parse(c.query.q);
  return (await c.db.query(`SELECT title,'Offering' category,'/app/nptel/offerings/'||o.id path FROM course_offerings o JOIN canonical_courses cc ON cc.id=o.canonical_id WHERE position(lower($2) in lower(cc.title))>0
   UNION ALL SELECT cc.title,'Personal application','/app/nptel/applications/'||a.id FROM nptel_applications a JOIN canonical_courses cc ON cc.id=a.canonical_id WHERE a.staff_id=$1 AND position(lower($2) in lower(cc.title))>0
   UNION ALL SELECT s.name,'Teaching obligation','/app/nptel/compliance/subjects/'||p.id FROM subject_progress p JOIN canonical_subjects s ON s.id=p.subject_id WHERE p.staff_id=$1 AND position(lower($2) in lower(s.name))>0 ORDER BY title LIMIT 100`,[c.actor.id,term])).rows;
 });
}
