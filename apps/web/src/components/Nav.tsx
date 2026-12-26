import React,{useRef} from 'react';
import {Link,useLocation,useNavigate} from 'react-router';
import {useQueryClient} from '@tanstack/react-query';
import {request} from '../lib/api.ts';
import {recordsFor} from '../lib/prefetch.ts';
import {unsaved,useWorkspace,yearPath} from '../lib/workspace.ts';
import {useConfirm} from './Dialog.tsx';

/**
 * A link inside the workspace. It keeps the chosen academic year, loads the next page's records early,
 * and asks before typed details are lost.
 */
export function WLink({to,children,className,current,label,opened,...rest}:{
  to:string,children:React.ReactNode,className?:string,current?:boolean,label?:string,opened?:()=>void
}&Pick<React.AnchorHTMLAttributes<HTMLAnchorElement>,'title'|'tabIndex'|'role'|'id'>){
  const {year}=useWorkspace(),client=useQueryClient(),timer=useRef(0),confirm=useConfirm(),navigate=useNavigate();
  const address=yearPath(to,year);
  function load(){
    for(const path of recordsFor(to.split('?')[0],year))
      void client.prefetchQuery({queryKey:[path],queryFn:()=>request(path),staleTime:15000,retry:false});
  }
  function click(event:React.MouseEvent){
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.button>0)return;
    if(!unsaved.size){opened?.();return;}
    event.preventDefault();
    void confirm({title:'Leave this page?',text:'The details you entered have not been saved.',action:'Leave page',cancel:'Keep editing'})
      .then(yes=>{if(yes){unsaved.clear();opened?.();void navigate(address);}});
  }
  return <Link {...rest} className={className} to={address} aria-current={current?'page':undefined} aria-label={label} onClick={click}
    onFocus={load} onPointerEnter={()=>{timer.current=window.setTimeout(load,60);}} onPointerLeave={()=>window.clearTimeout(timer.current)}
    onPointerDown={load}>{children}</Link>;
}

export function Count({n}:{n?:number}){
  return n?<span className="count">{n>99?'99+':n}<span className="sr"> waiting</span></span>:null;
}

export type Tab=[to:string,label:string,count?:number];
/** Pages that belong to one record or section. The open page is marked. */
export function Tabs({label,items}:{label:string,items:Tab[]}){
  const {pathname}=useLocation();
  const open=items.filter(([to])=>pathname===to||pathname.startsWith(to+'/')).sort((a,b)=>b[0].length-a[0].length)[0];
  return <nav className="tabs" aria-label={label}>
    {items.map(tab=><WLink key={tab[0]} to={tab[0]} current={tab===open}>{tab[1]}<Count n={tab[2]}/></WLink>)}
  </nav>;
}
