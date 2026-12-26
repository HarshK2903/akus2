import {useForm} from 'react-hook-form';
import React,{createContext,useContext,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link,useLocation} from 'react-router';
import {display,Value} from './format.tsx';
import {recordsFor} from './prefetch.ts';
export type Row=Record<string,any>;
export type Session={id:string,name:string,employee_id:string,department_id:string|null,department:string|null,designation:string,official_email:string,roles:string[],review_permissions:Record<string,string>,csrf:string,personal_record?:boolean};
export function adminOnly(user:Session){
 return user.roles.length===1 && user.roles[0]==='ADMIN' && !Object.keys(user.review_permissions).length;
}
/** Only a current Faculty member or DRC Head takes courses. A HoD or Principal keeps earlier records only. */
export function canApply(user:Session){return !user.roles.includes('HOD')&&user.roles.some(r=>r==='FACULTY'||r==='DRC_HEAD');}
export function hasPersonalArea(user:Session){return canApply(user)||!!user.personal_record;}
export class HttpError extends Error{status:number;constructor(status:number,message:string){super(message);this.status=status;}}
export async function request<T>(path:string,method='GET',body?:unknown,csrf?:string,key?:string):Promise<T>{
 const headers:Record<string,string>={accept:'application/json'};
 if(method!=='GET'){headers['x-csrf-token']=csrf||'';headers['idempotency-key']=key||crypto.randomUUID();}
 const form=body instanceof FormData;
 if(body!==undefined && !form)headers['content-type']='application/json';
 async function send(url:string){
  let res:Response;
  try{res=await fetch(url,{method,credentials:'same-origin',headers,body:form?body:body===undefined?undefined:JSON.stringify(body)});}
  catch{throw new HttpError(503,'AKUS could not be reached. Check your connection and try again.');}
  if(res.status===204)return {data:undefined};
  const payload=await res.json().catch(()=>null);
  if(!res.ok)throw new HttpError(res.status,payload?.error?.message||'Service unavailable. Try again.');
  return payload;
 }
 const url=new URL('/api/v1'+path,window.location.origin);
 if(method==='GET')url.searchParams.set('pageSize','200');
 const first=await send(url.href);
 if(method==='GET'&&first.pagination&&Array.isArray(first.data)){
  const {total,pageSize}=first.pagination,pages=Math.ceil(total/pageSize);
  const rest=await Promise.all(Array.from({length:Math.max(0,pages-1)},(_,i)=>{const next=new URL(url);next.searchParams.set('page',String(i+2));return send(next.href);}));
  for(const page of rest)first.data.push(...page.data);
 }
 return first.data;
}
export const Workspace=createContext<{user:Session,year:string,years:Row[]}|null>(null);
export function useWorkspace(){const ctx=useContext(Workspace);if(!ctx)throw Error('Workspace context required.');return ctx;}
/** Shows a short confirmation that stays visible while the next page opens. */
export const Announce=createContext<(text:string)=>void>(()=>{});
export function useData<T=Row[]>(path:string,enabled=true){return useQuery<T,Error>({queryKey:[path],queryFn:()=>request<T>(path),enabled});}
export function Message({error}:{error:Error}){return <p role="alert" className="error">{error.message}</p>;}
export function Loading({label='Loading records…'}:{label?:string}){return <div className="skeleton" role="status"><span className="sr">{label}</span><i/><i/><i/></div>;}
export function Result<T>({query,children}:{query:ReturnType<typeof useData<T>>,children:(data:T)=>React.ReactNode}){
 const refused=query.error instanceof HttpError&&query.error.status<500;
 if(query.data!==undefined&&!refused)return <>{query.error&&<p role="status" className="notice pending">These records could not be updated just now. <button className="link" onClick={()=>void query.refetch()}>Try again</button></p>}{children(query.data)}</>;
 if(query.error)return <><Message error={query.error}/><button onClick={()=>void query.refetch()}>Retry</button></>;
 return query.fetchStatus==='idle'?null:<Loading/>;
}
/** Guidance in place of records that need an academic year. */
export function NoYear(){
 const {user}=useWorkspace();
 return <div className="empty"><strong>No academic year is open yet.</strong><p>{user.roles.includes('ADMIN')?<>Add the current academic year and authorize its activation. <Link to="/admin/setup/checklist">Open setup checklist</Link></>:'Applications, completion records and reports appear once your Admin activates the current academic year.'}</p></div>;
}
export function Page({title,children,action}:{title:string,children:React.ReactNode,action?:React.ReactNode}){
 React.useEffect(()=>{
  const previous=document.title;
  document.title=title+' · AKUS';
  return ()=>{document.title=previous;};
 },[title]);
 return <><div className="title"><h1>{title}</h1>{action}</div>{children}</>;
}
export function yearPath(path:string,year:string){return path+(year?(path.includes('?')?'&':'?')+'year='+encodeURIComponent(year):'');}
// Forms with typed details that have not been saved.
const unsaved=new Set<string>();
function mayLeave(event:React.MouseEvent){
 if(!unsaved.size||event.ctrlKey||event.metaKey||event.shiftKey)return;
 if(window.confirm('Leave this page? The details you entered have not been saved.'))unsaved.clear();else event.preventDefault();
}
export function WLink({to,children,className,current,label,opened}:{to:string,children:React.ReactNode,className?:string,current?:boolean,label?:string,opened?:()=>void}){
 const {year}=useWorkspace(),client=useQueryClient(),timer=React.useRef(0);
 const load=()=>{for(const path of recordsFor(to.split('?')[0],year))void client.prefetchQuery({queryKey:[path],queryFn:()=>request(path),staleTime:15000,retry:false});};
 return <Link className={className} to={yearPath(to,year)} aria-current={current?'page':undefined} aria-label={label} onClick={e=>{mayLeave(e);if(!e.defaultPrevented)opened?.();}} onFocus={load}
  onPointerEnter={()=>{timer.current=window.setTimeout(load,60);}} onPointerLeave={()=>window.clearTimeout(timer.current)} onPointerDown={load}>{children}</Link>;
}
export type Tab=[to:string,label:string,count?:number];
/** Section navigation. The open page is marked, and less frequent pages stay in one menu. */
export function Tabs({label,items,groups=[],more='More'}:{label:string,items:Tab[],groups?:[string,Tab[]][],more?:string}){
 const {pathname}=useLocation(),menu=React.useRef<HTMLDetailsElement>(null);
 const grouped=groups.flatMap(([,links])=>links),open=[...items,...grouped].filter(([to])=>pathname===to||pathname.startsWith(to+'/')).sort((a,b)=>b[0].length-a[0].length)[0];
 const shown=open&&!items.includes(open)?[...items,open]:items;
 React.useEffect(()=>{if(menu.current)menu.current.open=false;},[pathname]);
 const count=(n?:number)=>n?<span className="count">{n}<span className="sr"> waiting</span></span>:null;
 return <nav className="tabs" aria-label={label}>{shown.map(tab=><WLink key={tab[0]} to={tab[0]} current={tab===open}>{tab[1]}{count(tab[2])}</WLink>)}
  {groups.length>0&&<details ref={menu} onKeyDown={e=>{if(e.key==='Escape'&&menu.current){menu.current.open=false;menu.current.querySelector('summary')?.focus();}}}
   onBlur={e=>{if(menu.current&&e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget as Node))menu.current.open=false;}}>
   <summary>{more}{count(grouped.reduce((n,tab)=>n+(shown.includes(tab)?0:tab[2]??0),0))}</summary><div className="tab-menu">{groups.map(([title,links])=><div key={title}><strong>{title}</strong>{links.map(tab=><WLink key={tab[0]} to={tab[0]} current={tab===open}>{tab[1]}{count(tab[2])}</WLink>)}</div>)}</div></details>}
 </nav>;
}
export function Details({row,fields}:{row:Row,fields:Record<string,string>}){return <dl className="details">{Object.entries(fields).map(([key,label])=><React.Fragment key={key}><dt>{label}</dt><dd><Value value={row[key]} column={key}/></dd></React.Fragment>)}</dl>;}
type View={text:string,page:number,sort:string,descending:boolean};
// Search, sort and page are kept for each history entry, so Back returns to the same place in a list.
const views=new Map<string,View>();
const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
const size=15;
export function Table({rows,columns,link,empty='No records in this view.',brief=false}:{rows:Row[],columns:Record<string,string>,link?:(r:Row)=>string,empty?:React.ReactNode,brief?:boolean}){
 const keys=Object.keys(columns),place=typeof window.history.state?.key==='string'?window.history.state.key+keys.join():'';
 const [{text,page,sort,descending},setView]=useState<View>(()=>views.get(place)??{text:'',page:0,sort:'',descending:false});
 function change(next:Partial<View>){const view={text,page,sort,descending,...next};setView(view);if(place){if(views.size>200)views.clear();views.set(place,view);}}
 if(!rows.length)return <div className="empty">{empty}</div>;
 const term=text.trim().toLowerCase(),filtered=rows.filter(r=>keys.some(k=>display(r[k],k).toLowerCase().includes(term)||String(r[k]??'').toLowerCase().includes(term)));
 if(sort)filtered.sort((a,b)=>{const x=a[sort],y=b[sort];if((x??'')==='')return (y??'')===''?0:1;if((y??'')==='')return -1;return collator.compare(String(x),String(y))*(descending?-1:1);});
 const last=Math.max(0,Math.ceil(filtered.length/size)-1),active=Math.min(page,last);
 return <>{!brief&&<label className="filter">Search records<input type="search" value={text} onChange={e=>change({text:e.target.value,page:0})}/></label>}
 <div className="table-scroll" role="region" aria-label="Records" tabIndex={0}><table><thead><tr>{keys.map(k=><th key={k} scope="col" aria-sort={k===sort?descending?'descending':'ascending':'none'}><button className="plain" onClick={()=>change({sort:k,descending:k===sort&&!descending})}>{columns[k]}</button></th>)}{link&&<th scope="col">Details</th>}</tr></thead>
 <tbody>{filtered.slice(active*size,active*size+size).map((r,i)=><tr key={r.id??i} className={link?'opens':undefined} onClick={link?e=>{if(!(e.target as Element).closest('a,button')&&!String(window.getSelection()))e.currentTarget.querySelector('a')?.click();}:undefined}>{keys.map(k=><td key={k}><Value value={r[k]} column={k}/></td>)}{link&&<td><WLink to={link(r)}>View<span className="sr"> {display(r[keys[0]],keys[0])}</span></WLink></td>}</tr>)}
 {!filtered.length&&<tr><td colSpan={keys.length+(link?1:0)}>Nothing matches “{text.trim()}”. <button className="link" onClick={()=>change({text:'',page:0})}>Clear search</button></td></tr>}</tbody></table></div>
 {(!brief||last>0)&&<div className="pager"><span aria-live="polite">{filtered.length} {filtered.length===1?'record':'records'}{last>0&&' · page '+(active+1)+' of '+(last+1)}</span>{last>0&&<><button disabled={active===0} onClick={()=>change({page:active-1})}>Previous</button><button disabled={active>=last} onClick={()=>change({page:active+1})}>Next</button></>}</div>}</>;
}
function Problem({error}:{error:Error}){
 const place=React.useRef<HTMLDivElement>(null);
 React.useEffect(()=>{place.current?.scrollIntoView?.({block:'center',behavior:'smooth'});},[error]);
 return <div ref={place}><Message error={error}/></div>;
}
export function useAction(){
 const {user}=useWorkspace(),client=useQueryClient(),announce=useContext(Announce),[busy,setBusy]=useState(false),[error,setError]=useState<Error|null>(null);
 const pending=React.useRef(false),retry=React.useRef<{fingerprint:string,key:string}|null>(null);
 async function run(path:string,method:string,body:unknown,done?:(row:Row)=>void,saved='Saved.'){
  if(pending.current)return;pending.current=true;setBusy(true);setError(null);
  const fingerprint=path+method+(body instanceof FormData?[...body].map(([k,v])=>k+'='+(v instanceof File?v.name+v.size+v.lastModified:v)).join('&'):JSON.stringify(body));
  if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,key:crypto.randomUUID()};
  try{
   const row=await request<Row>(path,method,body,user.csrf,retry.current.key);
   retry.current=null;
   if(saved)announce(saved);
   // The saved change is confirmed at once. The next page opens while its records are read again.
   await client.invalidateQueries({refetchType:'none'});
   // Remembered copies of the changed record are dropped, so no page opens with its earlier value.
   const changed=[...path.match(/[0-9a-f-]{36}/g)??[],row?.id,row?.application_id].filter(Boolean);
   client.removeQueries({type:'inactive',predicate:q=>changed.some(id=>String(q.queryKey[0]).includes(id))});
   done?.(row);
   await new Promise(resolve=>setTimeout(resolve));
   await client.refetchQueries({type:'active',stale:true},{cancelRefetch:false});
   return true;
  }
  catch(e){
   if(e instanceof HttpError&&[401,403,409].includes(e.status)){retry.current=null;void client.invalidateQueries();}
   setError(e instanceof Error?e:Error('Action failed.'));return false;
  }finally{pending.current=false;setBusy(false);}
 }
 return {run,busy,feedback:<div aria-live="polite">{error&&<Problem error={error}/>}</div>};
}
export type Field={key:string,label:string,type?:'text'|'number'|'date'|'email'|'url'|'textarea'|'checkbox'|'file'|'select',options?:{value:string,label:string}[],value?:string,required?:boolean,min?:number|string,max?:number|string,step?:string,help?:string};
export function Form({fields,label,submit,busy,children,clear=false,working='Saving…',danger=false}:{fields:Field[],label:string,submit:(f:FormData)=>void|Promise<boolean|void>,busy:boolean,children?:React.ReactNode,clear?:boolean,working?:string,danger?:boolean}){
 const form=React.useRef<HTMLFormElement>(null),prefix=React.useId();
 const {register,handleSubmit,reset,formState:{errors,isDirty}}=useForm({mode:'onBlur'});
 React.useEffect(()=>{
  if(!isDirty)return;
  unsaved.add(prefix);
  function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue='';}
  window.addEventListener('beforeunload',warn);
  return ()=>{unsaved.delete(prefix);window.removeEventListener('beforeunload',warn);};
 },[isDirty,prefix]);
 const onSubmit=handleSubmit(async values=>{
  if(!busy&&form.current&&await submit(new FormData(form.current))===true){if(clear)reset();else reset(values,{keepValues:true});}
 });
 const limit=(value:number|string|undefined,word:string)=>value===undefined?undefined:{value,message:typeof value==='number'?'Enter '+value+' or '+word+'.':'Choose '+display(value)+' or '+(word==='more'?'later':'earlier')+'.'};
 return <form ref={form} onSubmit={onSubmit}><fieldset disabled={busy}>
  {fields.map(f=>{
   const err=errors[f.key],control=prefix+'-'+f.key,description=[err?control+'-error':'',f.help?control+'-help':''].filter(Boolean).join(' ');
   const props={...register(f.key,{required:f.required!==false?f.type==='checkbox'?'Confirm this before continuing.':f.type==='file'?'Choose a file.':'Complete this field.':false,min:limit(f.min,'more') as never,max:limit(f.max,'less') as never}),
    id:control,required:f.required!==false,'aria-invalid':!!err,'aria-describedby':description||undefined};
   const labelled=<label htmlFor={control}>{f.label}{f.required===false&&f.type!=='checkbox'&&<span className="optional" aria-hidden="true"> (optional)</span>}</label>;
   const input=f.type==='select'?<select {...props} defaultValue={f.value??''}><option value="">Select…</option>{f.options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
    :f.type==='textarea'?<textarea {...props} defaultValue={f.value}/>
    :<input {...props} type={f.type||'text'} defaultValue={f.type==='file'?undefined:f.value} min={f.min} max={f.max} step={f.step} accept={f.type==='file'?'application/pdf':undefined}/>;
   return <div key={f.key} className={f.type==='checkbox'?'form-field check':'form-field'}>{f.type==='checkbox'?<>{input}{labelled}</>:<>{labelled}{input}</>}
    {f.help&&<span className="help" id={control+'-help'}>{f.help}</span>}{err&&<span className="field-error" id={control+'-error'}>{String(err.message)}</span>}
   </div>;
  })}{children}<button className={danger?'danger':'primary'}>{busy?working:label}</button>
 </fieldset></form>;
}
