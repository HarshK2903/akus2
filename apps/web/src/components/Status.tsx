import React from 'react';
import {AlertTriangle,Armchair,Award,BookMarked,Building2,CalendarClock,CalendarDays,CheckCircle2,Clock,FileText,GraduationCap,History,Info,LogOut,PenLine,ShieldAlert,UserMinus,XCircle,type LucideIcon} from 'lucide-react';
import {display,initials,statusColumns,words} from '../lib/format.ts';
import type {Tone} from '../lib/journey.ts';

const tones:[RegExp,Tone][]=[
  [/^(APPROVED|VERIFIED|VERIFIED_CERTIFICATE|ACTIVE|APPLIED|COMMITTED|CONFIRMED|COMPLETED|UPHELD|Current)$/,'good'],
  [/^(PENDING.*|HELD|AWAITING_CONFIRMATION|INTEGRITY_REVIEW|Completion due.*|Integrity review|Unread|VALIDATED|COMMITTING)$/,'pending'],
  [/^(REJECTED|FAILED|INVALIDATED|VERIFICATION_REVERSED|VERIFIED_FAILURE|EXPIRED_UNDECIDED|VALIDATION_FAILED|COMMIT_FAILED|INVALID|Completion overdue)$/,'bad'],
  [/^(CONSUMED|In progress|Upcoming|NEW|UPDATED|Scheduled)$/,'info']
];
export function Badge({value,label}:{value:string,label?:string}){
  return <span className={'badge '+(tones.find(([pattern])=>pattern.test(value))?.[1]??'plain-badge')}>{label??words(value)}</span>;
}
/** A value in a table cell or record. Statuses carry a word and a color, percentages a bar. */
export function Value({value,column}:{value:unknown,column?:string}){
  if(column&&statusColumns.has(column)&&value)return <Badge value={String(value)}/>;
  if((column==='percent'||column==='annual_percent')&&value!=null)return <Meter value={Number(value)} label={display(value,column)}/>;
  if(typeof value==='boolean')return <span className={value?'yes':'no'}>{value?'Yes':'No'}</span>;
  const text=display(value,column);
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value))?<span className="whole">{text}</span>:<>{text}</>;
}

/** A share of a whole. The number is always written next to the bar. */
export function Meter({value,label,name,tone}:{value:number,label?:string,name?:string,tone?:Tone}){
  const share=Math.max(0,Math.min(100,value));
  return <span className={'meter '+(tone??(share>=100?'good':'info'))}>
    <progress max={100} value={share} aria-label={name??label??share+'%'}/>{label!==undefined&&<span className="meter-label">{label}</span>}</span>;
}

/** The headline share of a page, drawn as a ring with its number inside. */
export function Ring({value,label,size=112}:{value:number|null,label:string,size?:number}){
  const share=value===null?0:Math.max(0,Math.min(100,value)),radius=46,around=2*Math.PI*radius;
  return <div className={'ring '+(share>=100?'good':'info')} {...(value===null?{role:'img','aria-label':label+': none due'}:{role:'progressbar','aria-label':label,'aria-valuenow':share,'aria-valuemin':0,'aria-valuemax':100})}>
    <svg viewBox="0 0 112 112" width={size} height={size} aria-hidden="true">
      <circle cx="56" cy="56" r={radius} className="ring-track"/>
      {share>0&&<circle cx="56" cy="56" r={radius} className="ring-fill" strokeDasharray={share/100*around+' '+around} transform="rotate(-90 56 56)"/>}
    </svg>
    <strong aria-hidden="true">{value===null?'—':share+'%'}</strong>
  </div>;
}

type Kind='application'|'certificate'|'extension'|'correction'|'prior'|'withdrawal'|'integrity'|'separation'|'done'|'course'|'seat'|'department'|'subject'|'year';
const kinds:Record<Kind,[LucideIcon,string]>={
  application:[FileText,'blue'],certificate:[Award,'violet'],extension:[CalendarClock,'amber'],correction:[PenLine,'slate'],
  prior:[History,'slate'],withdrawal:[LogOut,'slate'],integrity:[ShieldAlert,'red'],separation:[UserMinus,'slate'],done:[CheckCircle2,'green'],
  course:[GraduationCap,'blue'],seat:[Armchair,'slate'],department:[Building2,'blue'],subject:[BookMarked,'violet'],year:[CalendarDays,'blue']
};
/** Each kind of record keeps one icon and one tint on every page. */
export function KindIcon({kind,large=false}:{kind:Kind,large?:boolean}){
  const [Icon,tint]=kinds[kind];
  return <span className={'kind '+tint+(large?' large':'')} aria-hidden="true"><Icon size={large?26:20}/></span>;
}
export function kindOf(path:string):Kind{
  return path.includes('/certificates/')?'certificate':path.includes('/extensions/')?'extension':path.includes('/profile-requests/')?'correction'
    :path.includes('/prior-')?'prior':path.includes('/withdrawals/')?'withdrawal':path.includes('/integrity/')?'integrity'
    :path.includes('/separation-cases/')?'separation':'application';
}
export function ToneIcon({tone,size=20}:{tone:Tone,size?:number}){
  const Icon={bad:XCircle,pending:AlertTriangle,info:Info,good:CheckCircle2}[tone];
  return <Icon className={'tone-icon '+tone} size={size} aria-hidden="true"/>;
}
export function WaitIcon(){return <Clock className="tone-icon wait" size={20} aria-hidden="true"/>;}

export function Avatar({name,large=false}:{name:string,large?:boolean}){
  return <span className={large?'avatar large':'avatar'} aria-hidden="true">{initials(name)}</span>;
}
