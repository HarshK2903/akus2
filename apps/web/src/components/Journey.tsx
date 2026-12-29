import React from 'react';
import {ArrowRight,Check} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import {when,words} from '../lib/format.ts';
import {stagesOf,type Stage,type Step} from '../lib/journey.ts';
import {ToneIcon,WaitIcon} from './Status.tsx';
import {WLink} from './Nav.tsx';

const spoken={done:'Completed: ',now:'Current: ',next:'Next: '};
/** Where a course stands, from application to verified certificate, and who acts at each stage. */
export function Journey({application}:{application:Row}){return <Path stages={stagesOf(application)} label="Progress of this application"/>;}
export function Path({stages,label}:{stages:Stage[],label:string}){
  if(!stages.length)return null;
  return <ol className="journey" aria-label={label}>{stages.map((s,i)=>
    <li key={s.key} className={s.state+(s.problem?' problem':'')} aria-current={s.state==='now'?'step':undefined}>
      <span className="dot" aria-hidden="true">{s.state==='done'?<Check size={16}/>:i+1}</span>
      <span className="stage"><span className="sr">{spoken[s.state]}</span><strong>{s.label}</strong><small>{s.note??s.who}</small></span></li>)}</ol>;
}
/** The same path in one line, for lists and cards. */
export function MiniJourney({application}:{application:Row}){
  const stages=stagesOf(application),now=stages.find(s=>s.state==='now'),done=stages.filter(s=>s.state==='done').length;
  if(!stages.length)return null;
  const text=now?'Step '+(done+1)+' of '+stages.length+': '+now.label:'Complete';
  return <span className="mini"><span className="mini-bar" aria-hidden="true">{stages.map(s=><i key={s.key} className={s.state+(s.problem?' problem':'')}/>)}</span><small>{text}</small></span>;
}
/** Numbered steps of a guided task, such as applying or importing. */
export function Wizard({steps,at,label}:{steps:string[],at:number,label:string}){
  return <ol className="wizard" aria-label={label}>{steps.map((step,i)=>
    <li key={step} className={i<at?'done':i===at?'now':'next'} aria-current={i===at?'step':undefined}><span className="dot" aria-hidden="true">{i<at?<Check size={15}/>:i+1}</span>
      <span><span className="sr">{spoken[i<at?'done':i===at?'now':'next']}</span>{step}</span></li>)}</ol>;
}
/** The one thing to do now, with its button. */
export function DoNow({step,label='Do this now'}:{step:Step,label?:string}){
  return <section className={'do-now '+step.tone} aria-label={label}><ToneIcon tone={step.tone} size={24}/><div><p className="do-now-label">{label}</p><h2>{step.title}</h2><p>{step.text}</p></div>
    {step.to&&<WLink className="button primary" to={step.to}>{step.action} <ArrowRight size={17} aria-hidden="true"/></WLink>}</section>;
}
export function StepList({steps,waiting=false}:{steps:Step[],waiting?:boolean}){
  return <ul className="step-list">{steps.map(s=><li key={s.key+s.text}>{waiting?<WaitIcon/>:<ToneIcon tone={s.tone}/>}<div><strong>{s.title}</strong><p>{s.text}</p></div>
    {s.to&&<WLink className="button" to={s.to}>{s.action}<span className="sr"> · {s.title}</span></WLink>}</li>)}</ul>;
}
const eventTone=(event:string)=>/^(APPROVE|VERIFIED|APPLIED|CORRECTED)/.test(event)?'good':/REJECT|REVERSED|INVALID|EXPIRED|REVOKED/.test(event)?'bad':'plain';
/** What happened, who did it, in which role, and why. The latest entry comes first. */
export function Timeline({rows,empty='Nothing has been recorded yet.'}:{rows:Row[],empty?:string}){
  if(!rows.length)return <p className="muted">{empty}</p>;
  return <ol className="timeline">{[...rows].sort((a,b)=>String(b.recorded_at).localeCompare(String(a.recorded_at))).map((r,i)=><li key={r.recorded_at+r.event+i} className={eventTone(r.event)}>
    <strong>{words(r.event)}</strong><span className="timeline-by">{r.actor??'AKUS'}{r.actor_role&&' · '+words(r.actor_role)}<time dateTime={r.recorded_at}>{when(r.recorded_at)}</time></span>{r.reason&&<p>{r.reason}</p>}</li>)}</ol>;
}
