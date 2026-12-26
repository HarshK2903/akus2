import React,{useEffect} from 'react';
import {Value} from './Status.tsx';
import type {Row} from '../lib/api.ts';

/**
 * One page: what it is, what it is for, and its main action.
 * `kicker` names the kind of page when the title is the name of a record.
 */
export function Page({title,kicker,about,status,action,children}:{
  title:string,kicker?:string,about?:React.ReactNode,status?:React.ReactNode,action?:React.ReactNode,children:React.ReactNode
}){
  const name=(kicker?kicker+': ':'')+title;
  useEffect(()=>{
    const previous=document.title;
    document.title=name+' · AKUS';
    return ()=>{document.title=previous;};
  },[name]);
  return <>
    <div className="page-head">
      <div className="page-name">{kicker&&<p className="kicker">{kicker}</p>}<div className="page-title"><h1>{title}</h1>{status}</div>{about&&<p className="page-about">{about}</p>}</div>
      {action&&<div className="page-actions">{action}</div>}
    </div>
    {children}
  </>;
}
/** A titled block of a page. */
export function Section({title,about,action,children,flush=false,id,className=''}:{
  title?:React.ReactNode,about?:React.ReactNode,action?:React.ReactNode,children:React.ReactNode,flush?:boolean,id?:string,className?:string
}){
  return <section id={id} className={'panel '+(flush?'flush ':'')+className}>
    {title&&<div className="panel-head"><div><h2>{title}</h2>{about&&<p>{about}</p>}</div>{action&&<div className="panel-action">{action}</div>}</div>}
    <div className="panel-body">{children}</div>
  </section>;
}
/** Main content with supporting facts or a decision beside it. The side column follows on small screens. */
export function Split({children,side,sticky=false,first=false}:{children:React.ReactNode,side?:React.ReactNode,sticky?:boolean,first?:boolean}){
  if(!side)return <div className="stack">{children}</div>;
  return <div className={'split'+(first?' side-first':'')}><div className="split-main">{children}</div><div className={sticky?'split-side sticky':'split-side'}>{side}</div></div>;
}
export type FactValue=string|{label:string,value:React.ReactNode};
/** Named values of one record. */
export function Details({row,fields,columns}:{row:Row,fields:Record<string,FactValue>,columns?:1|2|3}){
  return <dl className={'facts'+(columns?' facts-'+columns:'')}>{Object.entries(fields).map(([key,field])=><div key={key}>
    <dt>{typeof field==='string'?field:field.label}</dt><dd>{typeof field==='string'?<Value value={row[key]} column={key}/>:field.value}</dd></div>)}</dl>;
}
