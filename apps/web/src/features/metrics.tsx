import {Award,CalendarClock,Target,Users,type LucideIcon} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import {plural} from '../lib/format.ts';
import {Meter} from '../components/Status.tsx';
import {WLink} from '../components/Nav.tsx';

export const ratio=(part:unknown,whole:unknown)=>Number(whole)?Math.round(100*Number(part)/Number(whole)):null;
export const percent=(part:unknown,whole:unknown)=>{const share=ratio(part,whole);return share===null?'None due':share+'%';};
/** One headline number with what it means and where to see it in detail. */
export function Tile({label,value,note,share,to,Icon,tint}:{label:string,value:string|number,note:string,share?:number|null,to?:string,Icon:LucideIcon,tint:string}){
  const content=<><span className={'kind '+tint} aria-hidden="true"><Icon size={20}/></span><span className="tile-label">{label}</span><strong>{value}</strong>{share!=null&&<Meter value={share} name={label}/>}<span className="tile-note">{note}</span></>;
  return to?<WLink className="tile" to={to}>{content}</WLink>:<div className="tile">{content}</div>;
}
/** Completion, seats and open work for one department, or for all of them together. */
export function Tiles({rows,base}:{rows:Row[],base:string}){
  const sum=(key:string)=>rows.reduce((n,r)=>n+Number(r[key]??0),0),late=sum('overdue')+sum('subject_overdue'),waiting=sum('certificates_pending');
  return <div className="tiles">
    <Tile label="Annual completion" value={percent(sum('annual_fulfilled'),sum('annual_required'))} share={ratio(sum('annual_fulfilled'),sum('annual_required'))} note={sum('annual_fulfilled')+' of '+sum('annual_required')+' staff have completed'} to={base+'/compliance/annual'} Icon={Target} tint="green"/>
    <Tile label="Subject Silver" value={percent(sum('subject_fulfilled'),sum('subject_required'))} share={ratio(sum('subject_fulfilled'),sum('subject_required'))} note={sum('subject_fulfilled')+' of '+sum('subject_required')+' teaching subjects done'} to={base+'/compliance/subjects'} Icon={Award} tint="violet"/>
    <Tile label="Seats in use" value={sum('occupied')+(sum('seats')?' of '+sum('seats'):'')} note={plural(sum('pending'),'application')+' in review'} to={base+(base==='/drc'?'/applications':'/quotas')} Icon={Users} tint="blue"/>
    <Tile label="Needs attention" value={late+waiting} note={plural(waiting,'certificate')+' to verify, '+late+' overdue'} to={base+(base==='/principal'?'/risks':'/certificates')} Icon={CalendarClock} tint={late?'red':'amber'}/></div>;
}
