import React from 'react';
import {ArrowRight,ExternalLink,MinusCircle,type LucideIcon} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import {when,words} from '../lib/format.ts';
import type {Tone} from '../lib/journey.ts';
import {useWorkspace} from '../lib/workspace.ts';
import {WLink} from './Nav.tsx';
import {Avatar,ToneIcon} from './Status.tsx';

/** A person with a second line. The whole block opens their record when there is one to open. */
export function Person({name,note,to,badge}:{name:string,note?:React.ReactNode,to?:string,badge?:React.ReactNode}){
  const inside=<><Avatar name={name}/><span className="person-text"><strong>{name}</strong>{note&&<small>{note}</small>}</span>{badge}</>;
  return to?<WLink className="person-card" to={to}>{inside}<ArrowRight size={16} aria-hidden="true"/></WLink>:<div className="person-card">{inside}</div>;
}
/** Someone's own words, set apart from facts that AKUS states. */
export function Said({children,label}:{children:React.ReactNode,label?:string}){
  return <figure className="said">{label&&<figcaption>{label}</figcaption>}<blockquote>{children}</blockquote></figure>;
}
export type Finding={tone:Tone|'plain',title:React.ReactNode,text?:React.ReactNode,action?:React.ReactNode};
const spoken:Record<Finding['tone'],string>={good:'In order: ',pending:'Take note: ',bad:'Problem: ',info:'',plain:''};
/** Points that AKUS has already checked, so a reviewer does not work them out by hand. */
export function Findings({items}:{items:(Finding|false|null|undefined)[]}){
  return <ul className="findings">{(items.filter(i=>!!i) as Finding[]).map((f,i)=><li key={i} className={f.tone}>{f.tone==='plain'?<MinusCircle className="tone-icon plain" size={20} aria-hidden="true"/>:<ToneIcon tone={f.tone}/>}
    <div><strong><span className="sr">{spoken[f.tone]}</span>{f.title}</strong>{f.text&&<p>{f.text}</p>}</div>{f.action}</li>)}</ul>;
}
/** Named values in one column, with the name on the left and the value on the right. */
export function Lines({items}:{items:([label:string,value:React.ReactNode]|false|null|undefined)[]}){
  return <dl className="lines">{(items.filter(i=>!!i) as [string,React.ReactNode][]).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??'—'}</dd></div>)}</dl>;
}
/** The decision on a record: what was decided, by whom, when and why. `children` can hold a way to change it. */
export function Verdict({tone,title,decision,children}:{tone:Tone,title:string,decision?:Row|null,children?:React.ReactNode}){
  const {user}=useWorkspace();
  return <section className={'panel verdict-card '+tone} aria-label="Decision"><div className="verdict-head"><ToneIcon tone={tone} size={26}/><div><p>Decision</p><h2>{title}</h2></div></div>
    <div className="panel-body">{decision&&<><p className="verdict-by"><strong>{decision.actor===user.name?'You':decision.actor??'AKUS'}</strong>{decision.role&&' · '+words(decision.role)}<time dateTime={decision.recorded_at}>{when(decision.recorded_at)}</time></p>{decision.reason&&<Said label="Reason given">{decision.reason}</Said>}</>}{children}</div></section>;
}
/** A document or page to open, with what it is for. */
export function Opener({title,text,Icon,href,to,outside=false,end}:{title:React.ReactNode,text?:React.ReactNode,Icon:LucideIcon,href?:string,to?:string,outside?:boolean,end?:React.ReactNode}){
  const inside=<><span className="kind blue" aria-hidden="true"><Icon size={20}/></span><span><strong>{title}</strong>{text&&<small>{text}</small>}</span>{end??(outside?<ExternalLink size={17} aria-hidden="true"/>:<ArrowRight size={17} aria-hidden="true"/>)}</>;
  return to?<WLink className="opener" to={to}>{inside}</WLink>:<a className="opener" href={href} {...(outside&&{target:'_blank',rel:'noreferrer'})}>{inside}</a>;
}
/** Dates in the order they fall, so it is clear which comes first. */
export function DateLine({points}:{points:{date?:string|null,label:string,note?:React.ReactNode,mark?:'asked'}[]}){
  const known=points.filter(p=>p.date).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  return <ol className="date-line">{known.map(p=><li key={p.label} className={p.mark}><span className="dot" aria-hidden="true"/><strong>{when(p.date)}</strong><span>{p.label}</span>{p.note&&<small>{p.note}</small>}</li>)}</ol>;
}
/** On a narrow screen the decision comes after the facts. This button goes straight to it. */
export function ToDecision({label='Decide'}:{label?:string}){
  function go(){
    const place=document.getElementById('decision');
    place?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    place?.querySelector<HTMLElement>('input,textarea,select,summary')?.focus({preventScroll:true});
  }
  return <button type="button" className="primary to-decision" onClick={go}>{label}</button>;
}
