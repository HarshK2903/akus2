import type {Row} from './api.ts';

export type Unit={id?:string,code:string,name:string,archived:boolean,hod:Row[],drc:Row[],groups:{title:string,people:Row[]}[],people:Row[]};
export type Directory={units:Unit[],office:Row[],unplaced:Row[],left:Row[]};
const has=(r:Row,role:string)=>String(r.roles??'').split(/[^A-Z_]+/).includes(role);
const byName=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
/** Titles in the order a college lists them. Any other title follows. */
const rank=(title:string)=>/assistant prof/i.test(title)?3:/associate prof/i.test(title)?2:/prof/i.test(title)?1:4;
/**
 * Everyone in the staff list, placed where people look for them: the institution office, each department from its HoD down,
 * people who still need a department, and people who have left. Nobody is left out.
 */
export function arrange(staff:Row[],departments:Row[]):Directory{
  const employed=staff.filter(r=>r.employed),known=new Map(departments.map(d=>[d.name as string,d])),names=new Set([...departments.filter(d=>!d.archived).map(d=>d.name as string),...employed.map(r=>r.department as string).filter(Boolean)]);
  const units=[...names].sort(byName.compare).map((name):Unit=>{
    const people=employed.filter(r=>r.department===name).sort((a,b)=>byName.compare(a.name,b.name)),hod=people.filter(r=>has(r,'HOD')),drc=people.filter(r=>has(r,'DRC_HEAD')&&!has(r,'HOD')),rest=people.filter(r=>!hod.includes(r)&&!drc.includes(r));
    const titles=[...new Set(rest.map(r=>String(r.designation||'Other staff')))].sort((a,b)=>rank(a)-rank(b)||byName.compare(a,b)),d=known.get(name);
    return {id:d?.id,code:d?.code??'',name,archived:!!d?.archived,hod,drc,people,groups:titles.map(title=>({title,people:rest.filter(r=>String(r.designation||'Other staff')===title)}))};
  });
  const office=employed.filter(r=>has(r,'PRINCIPAL')||has(r,'ADMIN')).sort((a,b)=>Number(has(b,'PRINCIPAL'))-Number(has(a,'PRINCIPAL'))||byName.compare(a.name,b.name));
  return {units,office,unplaced:employed.filter(r=>!r.department&&!office.includes(r)),left:staff.filter(r=>!r.employed)};
}
/** People to choose from in a form, under their department. */
export function staffChoices(staff:Row[]){
  const none='No department',place=(r:Row)=>String(r.department||none);
  return [...staff].sort((a,b)=>Number(place(a)===none)-Number(place(b)===none)||byName.compare(place(a),place(b))||byName.compare(a.name,b.name)).map(r=>({value:String(r.id),label:[r.name,r.employee_id].filter(Boolean).join(' · '),group:place(r)}));
}
/** People whose name, employee ID, email, title or department contains every word typed. */
export function findPeople(staff:Row[],text:string):Row[]{
  const wanted=text.toLowerCase().split(/\s+/).filter(Boolean);
  return staff.filter(r=>{const all=[r.name,r.employee_id,r.official_email,r.designation,r.department].join(' ').toLowerCase();return wanted.every(word=>all.includes(word));});
}
