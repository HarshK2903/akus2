import {useEffect,useRef,useState} from 'react';
import {BookOpen,CornerDownLeft,FileText,Presentation,Search,UserRound} from 'lucide-react';
import {useNavigate} from 'react-router';
import {scoped} from '../lib/prefetch.ts';
import {holds,useData,useWorkspace,yearPath,type Session} from '../lib/workspace.ts';
import type {SiteGroup} from './sitemap.ts';

type Hit={id:string,label:string,about:string,to:string,Icon:typeof Search};
const categories:Record<string,[string,typeof Search]>={Offering:['Course',BookOpen],'Personal application':['My application',FileText],'Teaching obligation':['My teaching subject',Presentation]};
/** Where this person may look up other people: the staff list to read, and the address of one record. */
function directory(user:Session,year:string):[list:string,record:string]|null{
  const base=user.roles.includes('PRINCIPAL')?'/principal':holds(user,'HOD')?'/hod':holds(user,'DRC_HEAD')?'/drc':'';
  return user.roles.includes('ADMIN')?['/staff','/admin/staff/']:base&&year?[scoped('/oversight/faculty',year),base+'/faculty/']:null;
}
/** Finds any page, course or person by name. Opens with the search button or Ctrl+K. */
export function QuickFind({map,shown,close}:{map:SiteGroup[],shown:boolean,close:()=>void}){
  const box=useRef<HTMLDialogElement>(null),navigate=useNavigate(),{user,year}=useWorkspace(),people=directory(user,year);
  const [text,setText]=useState(''),[asked,setAsked]=useState(''),[at,setAt]=useState(0),term=text.trim().toLowerCase();
  useEffect(()=>{if(shown&&!box.current?.open){box.current?.showModal();}else if(!shown&&box.current?.open)box.current.close();},[shown]);
  useEffect(()=>{const timer=setTimeout(()=>setAsked(term.length>1?term:''),200);return ()=>clearTimeout(timer);},[term]);
  const records=useData('/search?q='+encodeURIComponent(asked),shown&&!!asked);
  const staff=useData(people?.[0]??'',shown&&!!asked&&!!people);
  const every=map.flatMap(group=>group.pages.map(page=>({...page,group:group.title})));
  const terms=term.split(/\s+/),pages:Hit[]=every.filter(page=>!term||terms.every(word=>(page.label+' '+page.about+' '+(page.words??'')+' '+page.group).toLowerCase().includes(word)))
    .sort((a,b)=>Number(b.label.toLowerCase().includes(term))-Number(a.label.toLowerCase().includes(term))).slice(0,term?7:9)
    .map(page=>({id:page.to,label:page.label,about:(page.group?page.group+' · ':'')+page.about,to:page.to,Icon:page.Icon}));
  const persons:Hit[]=term.length>1?(staff.data??[]).filter(r=>(r.name+' '+r.employee_id).toLowerCase().includes(term)).slice(0,6).map(r=>({id:r.id,label:r.name,about:[r.employee_id,r.department].filter(Boolean).join(' · '),to:people![1]+r.id,Icon:UserRound})):[];
  const found:Hit[]=asked===term?(records.data??[]).slice(0,8).map(r=>({id:r.path,label:r.title,about:categories[r.category]?.[0]??r.category,to:r.path,Icon:categories[r.category]?.[1]??BookOpen})):[];
  const hits=[...pages,...persons,...found],active=Math.min(at,hits.length-1);
  function open(hit?:Hit){if(!hit)return;close();void navigate(yearPath(hit.to,year));}
  function keys(event:React.KeyboardEvent){
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      const next=(active+(event.key==='ArrowDown'?1:-1)+hits.length)%Math.max(1,hits.length);
      setAt(next);
      document.getElementById('find-'+next)?.scrollIntoView({block:'nearest'});
    }else if(event.key==='Enter'){event.preventDefault();open(hits[active]);}
  }
  const row=(hit:Hit,i:number)=><li key={hit.id} id={'find-'+i} role="option" aria-selected={i===active} onPointerMove={()=>setAt(i)} onClick={()=>open(hit)}>
    <hit.Icon size={18} aria-hidden="true"/><span><strong>{hit.label}</strong><small>{hit.about}</small></span>{i===active&&<CornerDownLeft size={16} aria-hidden="true"/>}</li>;
  return <dialog ref={box} className="find" aria-label="Find a page, course or person" onClose={()=>{setText('');setAt(0);close();}} onClick={e=>{if(e.target===box.current)close();}}>
    {shown&&<div className="find-body"><div className="find-input"><Search size={20} aria-hidden="true"/>
      <input type="text" role="combobox" aria-label="Find a page, course or person" aria-expanded={hits.length>0} aria-controls="find-list" aria-activedescendant={hits.length?'find-'+active:undefined} aria-autocomplete="list"
        autoFocus autoComplete="off" maxLength={120} placeholder="Type the name of a page, course or person" value={text} onChange={e=>{setText(e.target.value);setAt(0);}} onKeyDown={keys}/>
      <button type="button" className="quiet" onClick={close}>Close</button></div>
      <ul id="find-list" role="listbox" aria-label="Results">{hits.map(row)}</ul>
      {!hits.length&&<p className="find-none" role="status">{records.isFetching||staff.isFetching||asked!==term?'Searching…':'Nothing matches “'+text.trim()+'”.'}</p>}</div>}
  </dialog>;
}
