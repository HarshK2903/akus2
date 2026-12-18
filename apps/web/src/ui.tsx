import {useForm} from 'react-hook-form';
import React,{createContext,useContext,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link} from 'react-router';
export type Row=Record<string,any>;
export type Session={id:string,name:string,employee_id:string,department_id:string|null,department:string|null,designation:string,official_email:string,roles:string[],review_permissions:Record<string,string>,csrf:string};
export function adminOnly(user:Session){
 return user.roles.length===1 && user.roles[0]==='ADMIN' && !Object.keys(user.review_permissions).length;
}
export class HttpError extends Error{status:number;constructor(status:number,message:string){super(message);this.status=status;}}
export async function request<T>(path:string,method='GET',body?:unknown,csrf?:string,key?:string):Promise<T>{
 const headers:Record<string,string>={accept:'application/json'};
 if(method!=='GET'){headers['x-csrf-token']=csrf||'';headers['idempotency-key']=key||crypto.randomUUID();}
 const form=body instanceof FormData;
 if(body!==undefined && !form)headers['content-type']='application/json';
 async function send(url:string){
 const res=await fetch(url,{method,credentials:'same-origin',headers,body:form?body:body===undefined?undefined:JSON.stringify(body)});
 if(res.status===204)return {data:undefined};
 const payload=await res.json().catch(()=>null);
 if(!res.ok)throw new HttpError(res.status,payload?.error?.message||'Service unavailable. Try again.');
 return payload;
 }
 const url=new URL('/api/v1'+path,window.location.origin);
 const first=await send(url.href);
 if(method==='GET'&&first.pagination&&!url.searchParams.has('page')&&Array.isArray(first.data)){
  const {total,pageSize}=first.pagination;
  for(let page=2;page<=Math.ceil(total/pageSize);page++){
   url.searchParams.set('page',String(page));url.searchParams.set('pageSize',String(pageSize));
   const next=await send(url.href);first.data.push(...next.data);
   if(next.data.length<pageSize)break;
  }
 }
 return first.data;
}
export const Workspace=createContext<{user:Session,year:string,years:Row[]}|null>(null);
export function useWorkspace(){const ctx=useContext(Workspace);if(!ctx)throw Error('Workspace context required.');return ctx;}
export function useData<T=Row[]>(path:string,enabled=true){return useQuery<T,Error>({queryKey:[path],queryFn:()=>request<T>(path),enabled,retry:false});}
export function Message({error}:{error:Error}){return <p role="alert" className="error">{error.message}</p>;}
export function Result<T>({query,children}:{query:ReturnType<typeof useData<T>>,children:(data:T)=>React.ReactNode}){
 if(query.isPending)return <p role="status">Loading records…</p>;if(query.error)return <><Message error={query.error}/><button onClick={()=>void query.refetch()}>Retry</button></>;return <>{children(query.data)}</>;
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
export function WLink({to,children,className}:{to:string,children:React.ReactNode,className?:string}){const {year}=useWorkspace();return <Link className={className} to={yearPath(to,year)}>{children}</Link>;}
const enumColumns=new Set(['status','stage','state','role','actor_role','required_role','event','kind','classification','schedule_status','scan_status','risk','seat']);
export function display(value:unknown,column?:string){
 if(value===null||value===undefined||value==='')return '—';
 if(typeof value==='boolean')return value?'Yes':'No';
 const text=String(value);
 return column && enumColumns.has(column)?text.replaceAll('_',' '):text;
}
export function Details({row,fields}:{row:Row,fields:Record<string,string>}){return <dl className="details">{Object.entries(fields).map(([key,label])=><React.Fragment key={key}><dt>{label}</dt><dd>{display(row[key],key)}</dd></React.Fragment>)}</dl>;}
export function Table({rows,columns,link,empty='No records in this view.'}:{rows:Row[],columns:Record<string,string>,link?:(r:Row)=>string,empty?:string}){
 const [text,setText]=useState(''),[page,setPage]=useState(0),[sort,setSort]=useState(''),[descending,setDescending]=useState(false);
 if(!rows.length)return <p className="empty">{empty}</p>;
 const keys=Object.keys(columns),filtered=rows.filter(r=>keys.some(k=>display(r[k],k).toLowerCase().includes(text.toLowerCase()))).sort((a,b)=>display(a[sort],sort).localeCompare(display(b[sort],sort),undefined,{numeric:true})*(descending?-1:1));
 const last=Math.max(0,Math.ceil(filtered.length/15)-1),active=Math.min(page,last);
 return <><label className="filter">Search records<input type="search" value={text} onChange={e=>{setText(e.target.value);setPage(0);}}/></label><div className="table-scroll"><table><thead><tr>{keys.map(k=><th key={k} aria-sort={k===sort?descending?'descending':'ascending':'none'}><button className="plain" onClick={()=>{setDescending(k===sort?!descending:false);setSort(k);}}>{columns[k]}</button></th>)}{link&&<th>Details</th>}</tr></thead><tbody>{filtered.slice(active*15,active*15+15).map((r,i)=><tr key={r.id??i}>{keys.map(k=><td key={k}>{display(r[k],k)}</td>)}{link&&<td><WLink to={link(r)}>View<span className="sr"> {display(r[keys[0]],keys[0])}</span></WLink></td>}</tr>)}</tbody></table></div>
 <div className="pager"><span>{filtered.length} records</span><button disabled={active===0} onClick={()=>setPage(active-1)}>Previous</button><button disabled={active>=last} onClick={()=>setPage(active+1)}>Next</button></div></>;
}
export function useAction(){
 const {user}=useWorkspace(),client=useQueryClient(),[busy,setBusy]=useState(false),[error,setError]=useState<Error|null>(null),[success,setSuccess]=useState(false);
 const pending=React.useRef(false),retry=React.useRef<{fingerprint:string,key:string}|null>(null);
 async function run(path:string,method:string,body:unknown,done?:(row:Row)=>void){
  if(pending.current)return;pending.current=true;setBusy(true);setError(null);setSuccess(false);
  const fingerprint=path+method+JSON.stringify(body);
  if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,key:crypto.randomUUID()};
  try{
   const row=await request<Row>(path,method,body,user.csrf,retry.current.key);
   retry.current=null;
   setSuccess(true);
   await client.invalidateQueries();
   done?.(row);
   return true;
  }
  catch(e){if(e instanceof HttpError&&e.status===409){retry.current=null;await client.invalidateQueries();}setError(e instanceof Error?e:Error('Action failed.'));return false;}finally{pending.current=false;setBusy(false);}
 }
 return {run,busy,feedback:<div aria-live="polite">{error?<Message error={error}/>:success?'Saved.':null}</div>};
}
export type Field={key:string,label:string,type?:'text'|'number'|'date'|'email'|'url'|'textarea'|'checkbox'|'file'|'select',options?:{value:string,label:string}[],value?:string,required?:boolean,min?:number,step?:string};
export function Form({fields,label,submit,busy,children}:{fields:Field[],label:string,submit:(f:FormData)=>void|Promise<boolean|void>,busy:boolean,children?:React.ReactNode}){
 const form=React.useRef<HTMLFormElement>(null),prefix=React.useId();
 const {register,handleSubmit,reset,formState:{errors,isDirty}}=useForm({mode:'onBlur'});
 React.useEffect(()=>{
  if(!isDirty)return;
  function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue='';}
  window.addEventListener('beforeunload',warn);
  return ()=>window.removeEventListener('beforeunload',warn);
 },[isDirty]);
 const onSubmit=handleSubmit(async values=>{
  if(!busy&&form.current&&await submit(new FormData(form.current))===true)reset(values,{keepValues:true});
 });
 return <form ref={form} onSubmit={onSubmit}><fieldset disabled={busy}>
  {fields.map(f=>{
   const err=errors[f.key],description=prefix+'-'+f.key+'-error';
   const props={...register(f.key,{required:f.required!==false?'Complete this field.':false,min:f.min===undefined?undefined:{value:f.min,message:'Enter '+f.min+' or more.'}}),
    required:f.required!==false,'aria-invalid':!!err,'aria-describedby':err?description:undefined};
   return <div key={f.key} className="form-field"><label htmlFor={prefix+'-'+f.key}>{f.label}</label>
    {f.type==='select'?<select {...props} id={prefix+'-'+f.key} defaultValue={f.value??''}><option value="">Select…</option>{f.options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
     :f.type==='textarea'?<textarea {...props} id={prefix+'-'+f.key} defaultValue={f.value}/>
     :<input {...props} id={prefix+'-'+f.key} type={f.type||'text'} defaultValue={f.type==='file'?undefined:f.value} min={f.min} step={f.step} accept={f.type==='file'?'application/pdf':undefined}/>}
    {err&&<span className="field-error" id={description}>{String(err.message)}</span>}
   </div>;
  })}{children}<button className="primary">{busy?'Saving…':label}</button>
 </fieldset></form>;
}
