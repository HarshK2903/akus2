import React from 'react';
import {useLocation,useNavigate,useSearchParams} from 'react-router';
import type {Row} from '../lib/api.ts';
import {useWorkspace,yearPath} from '../lib/workspace.ts';
import {WLink} from '../components/Nav.tsx';
import {Pick} from '../components/Pick.tsx';

export type RailItem={to:string,label:string,count:number,current:boolean,apart?:boolean};
/** Departments beside a list. One press moves to another department. On a phone it is a drop-down. */
export function Rail({items,children}:{items:RailItem[],children:React.ReactNode}){
  const navigate=useNavigate(),{year}=useWorkspace(),current=items.find(i=>i.current);
  return <div className="by-department"><nav className="rail" aria-label="Departments"><ul>{items.map(i=><li key={i.to} className={i.apart?'apart':''}><WLink to={i.to} current={i.current}><span>{i.label}</span><small>{i.count}</small></WLink></li>)}</ul></nav>
    <Pick className="rail-pick" label="Department" value={current?.to??''} change={to=>void navigate(yearPath(to,year))}>{items.map(i=><option key={i.to} value={i.to}>{i.label} ({i.count})</option>)}</Pick>
    <div className="rail-content" key={current?.to}>{children}</div></div>;
}
const nameOf=(r:Row):string=>r.department??r.department_name??'';
const nowhere='-';
export function chosenRows(rows:Row[],department:string){return department?rows.filter(r=>nameOf(r)===(department===nowhere?'':department)):rows;}
/** Splits any list by department. The open department is part of the address, so Back and shared links keep it. */
export function ByDepartment({rows,children}:{rows:Row[],children:(department:string)=>React.ReactNode}){
  const [params]=useSearchParams(),{pathname}=useLocation(),names=[...new Set(rows.map(nameOf))].sort((a,b)=>Number(!a)-Number(!b)||a.localeCompare(b));
  const asked=params.get('department')??'',chosen=names.includes(asked===nowhere?'':asked)?asked:'';
  if(names.length<2)return <>{children('')}</>;
  return <Rail items={[{to:pathname,label:'All departments',count:rows.length,current:!chosen},...names.map(name=>({to:pathname+'?department='+encodeURIComponent(name||nowhere),label:name||'No department',count:rows.filter(r=>nameOf(r)===name).length,current:chosen===(name||nowhere),apart:!name}))]}>{children(chosen)}</Rail>;
}
