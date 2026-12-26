import {useState} from 'react';
import {ChevronDown} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import type {Session} from '../lib/workspace.ts';
import {words} from '../lib/format.ts';
import {Avatar} from '../components/Status.tsx';
import {Count,WLink} from '../components/Nav.tsx';
import type {SiteGroup,SitePage} from './sitemap.ts';

const memory='akus.menu';
function remembered():Record<string,boolean>{try{return JSON.parse(localStorage.getItem(memory)??'{}');}catch{return {};}}
/** The roles a person holds today. A delegate is named as acting HoD. */
export function rolesOf(user:Session):string[]{
  const acting=!user.roles.includes('HOD')&&Object.values(user.review_permissions).includes('HOD');
  const held=user.roles.includes('DRC_HEAD')?user.roles.filter(role=>role!=='FACULTY'):user.roles;
  return [...held.map(words),...(acting?['Acting HoD']:[])];
}
export function Sidebar({map,user,open,summary,tasks}:{map:SiteGroup[],user:Session,open?:SitePage,summary?:Row,tasks:Row[]}){
  const [folds,setFolds]=useState(remembered);
  const waiting=(page:SitePage)=>page.count==='tasks'?summary?.tasks:page.count==='unread'?summary?.unread
    :page.count==='section'?tasks.filter(task=>task.path.startsWith(page.to+'/')).length:0;
  function fold(key:string,shown:boolean){
    const next={...folds,[key]:shown};
    setFolds(next);
    try{localStorage.setItem(memory,JSON.stringify(next));}catch{/* The menu works without remembering. */}
  }
  return <>
    <div className="profile"><Avatar name={user.name}/><div><strong>{user.name}</strong><small>{user.designation}</small>{user.department&&<small>{user.department}</small>}
      <span className="roles">{rolesOf(user).map(role=><span key={role}>{role}</span>)}</span></div></div>
    <nav aria-label="Workspace" className="menu">{map.map(group=>{
      const inside=group.pages.some(page=>page===open),total=group.pages.reduce((sum,page)=>sum+(waiting(page)||0),0);
      const shown=!group.title||inside||(folds[group.key]??(!group.folded||total>0));
      return <div key={group.key} className="menu-group">
        {group.title&&<button type="button" className="menu-title" aria-expanded={shown} aria-controls={'menu-'+group.key} disabled={inside} onClick={()=>fold(group.key,!shown)}>
          {group.title}{!shown&&<Count n={total}/>}<ChevronDown size={15} aria-hidden="true"/></button>}
        <div id={'menu-'+group.key} hidden={!shown}>{group.pages.map(page=><WLink key={page.to} to={page.to} current={page===open}>
          <page.Icon size={18} aria-hidden="true"/><span>{page.label}</span><Count n={waiting(page)}/></WLink>)}</div></div>;
    })}</nav>
  </>;
}
