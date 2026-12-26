import React from 'react';
import {Inbox,type LucideIcon} from 'lucide-react';
import {HttpError} from '../lib/api.ts';
import {useWorkspace,type Query} from '../lib/workspace.ts';
import type {Tone} from '../lib/journey.ts';
import {ToneIcon} from './Status.tsx';
import {WLink} from './Nav.tsx';

export function Message({error}:{error:Error}){
  return <p role="alert" className="notice bad"><ToneIcon tone="bad"/><span>{error.message}</span></p>;
}
export function Loading({label='Loading records…'}:{label?:string}){
  return <div className="skeleton" role="status"><span className="sr">{label}</span><i/><i/><i/></div>;
}
/** Shows records once they arrive. Earlier records stay on screen when an update fails. */
export function Result<T>({query,children,loading}:{query:Query<T>,children:(data:T)=>React.ReactNode,loading?:React.ReactNode}){
  const refused=query.error instanceof HttpError&&query.error.status<500;
  if(query.data!==undefined&&!refused)return <>
    {query.error&&<Notice tone="pending" live>These records could not be updated just now. <button className="link" onClick={()=>void query.refetch()}>Try again</button></Notice>}
    {children(query.data)}</>;
  if(query.error)return <div className="failed"><Message error={query.error}/><button onClick={()=>void query.refetch()}>Retry</button></div>;
  return query.fetchStatus==='idle'?null:loading??<Loading/>;
}
/** One important fact about the page, with an icon for its tone and an optional action. */
export function Notice({tone='info',title,children,action,live=false}:{
  tone?:Tone,title?:React.ReactNode,children?:React.ReactNode,action?:React.ReactNode,live?:boolean
}){
  return <div className={'notice '+tone} role={live?'status':undefined}><ToneIcon tone={tone}/>
    <div className="notice-text">{title&&<strong>{title}</strong>}{title&&children?' ':''}{children}</div>{action&&<div className="notice-action">{action}</div>}</div>;
}
/** Shown where records would be, with the reason and what to do about it. */
export function Empty({title,children,action,Icon=Inbox}:{title?:React.ReactNode,children?:React.ReactNode,action?:React.ReactNode,Icon?:LucideIcon}){
  return <div className="empty"><Icon size={28} aria-hidden="true"/>{title&&<strong>{title}</strong>}{children&&<div>{children}</div>}{action&&<div className="empty-action">{action}</div>}</div>;
}
/** Guidance in place of records that need an academic year. */
export function NoYear(){
  const {user}=useWorkspace(),admin=user.roles.includes('ADMIN');
  return <Empty title="No academic year is open yet." action={admin?<WLink className="button primary" to="/admin/setup/checklist">Open setup guide</WLink>:<WLink className="button" to="/app/help">See how AKUS works</WLink>}>
    {admin?'Add the current academic year and authorize its activation.':'Applications, completion records and reports appear once your Admin activates the current academic year.'}</Empty>;
}
