import {useCallback,useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Navigate,useLocation,useNavigate,useNavigationType,useSearchParams} from 'react-router';
import {Bell,ChevronDown,LifeBuoy,Menu,Search,X} from 'lucide-react';
import {HttpError,request,type Row} from '../lib/api.ts';
import {yearName} from '../lib/format.ts';
import {recordsFor} from '../lib/prefetch.ts';
import {Announce,useData,Workspace,yearPath,type Session} from '../lib/workspace.ts';
import {ConfirmProvider} from '../components/Dialog.tsx';
import {Loading,Message,Notice} from '../components/Feedback.tsx';
import {WLink} from '../components/Nav.tsx';
import {Pick} from '../components/Pick.tsx';
import {Avatar} from '../components/Status.tsx';
import {QuickFind} from './QuickFind.tsx';
import {rolesOf,Sidebar} from './Sidebar.tsx';
import {placeOf,siteMap,type SiteGroup} from './sitemap.ts';
import {WorkspaceRoutes} from './routes.tsx';

function Brand(){
  return <WLink className="brand" to="/app/home" label="AKUS home"><img src="/akus-mark.png" alt="" width="36" height="36"/><span>AKUS<small>CMR Institute of Technology</small></span></WLink>;
}
function AccountMenu({user,logout}:{user:Session,logout:()=>void}){
  const menu=useRef<HTMLDetailsElement>(null),{pathname}=useLocation();
  useEffect(()=>{if(menu.current)menu.current.open=false;},[pathname]);
  return <details className="account" ref={menu}
    onKeyDown={e=>{if(e.key==='Escape'&&menu.current){menu.current.open=false;menu.current.querySelector('summary')?.focus();}}}
    onBlur={e=>{if(menu.current&&!e.currentTarget.contains(e.relatedTarget as Node|null))menu.current.open=false;}}>
    <summary aria-label="Account options"><Avatar name={user.name}/><ChevronDown size={16} aria-hidden="true"/></summary>
    <div><p><strong>{user.name}</strong><small>{user.official_email}</small><small>{rolesOf(user).join(', ')}</small></p>
      <WLink to="/app/settings/profile">My profile</WLink><WLink to="/app/settings/preferences">Preferences</WLink><button onClick={logout}>Sign out</button></div></details>;
}
/** Where the open page sits in the menu. The title below names the page itself. */
function Trail({map,pathname}:{map:SiteGroup[],pathname:string}){
  const place=placeOf(pathname,map);
  if(!place||pathname==='/app/home'||pathname==='/admin/overview')return null;
  const {group,page}=place,deeper=pathname!==page.to;
  return <nav className="trail" aria-label="Breadcrumb"><WLink to={map[0].pages[0].to}>{map[0].pages[0].label==='Home'?'Home':'Administration'}</WLink>
    {group.title&&!group.key.startsWith('admin')&&group.key!=='support'&&<><span aria-hidden="true">/</span><span>{group.title}</span></>}
    {deeper&&<><span aria-hidden="true">/</span><WLink to={page.to}>{page.label}</WLink></>}</nav>;
}
export function Shell(){
  const client=useQueryClient();
  // These open together. Access is still decided by the session.
  const session=useData<Session>('/auth/session'),years=useData<Row[]>('/me/academic-years'),profile=useData<Row>('/me/profile-details');
  const summary=useQuery<Row,Error>({queryKey:['/me/summary'],queryFn:()=>request<Row>('/me/summary'),refetchInterval:60000});
  const decides=!!session.data&&(Object.keys(session.data.review_permissions).length>0||session.data.roles.includes('ADMIN'));
  const tasks=useData('/me/tasks',decides);
  const [params,setParams]=useSearchParams(),location=useLocation(),navigate=useNavigate(),movement=useNavigationType();
  const drawer=useRef<HTMLDialogElement>(null),visited=useRef(location.pathname);
  const [menu,setMenu]=useState(true),[finding,setFinding]=useState(false),[note,setNote]=useState({text:'',at:0});
  // The opening page asks for its records at the same time as the session.
  useEffect(()=>{for(const path of recordsFor(location.pathname,params.get('year')??''))void client.prefetchQuery({queryKey:[path],queryFn:()=>request(path),retry:false});},[]);// eslint-disable-line react-hooks/exhaustive-deps
  const announce=useCallback((text:string)=>setNote({text,at:Date.now()}),[]);
  const stopFinding=useCallback(()=>setFinding(false),[]);
  useEffect(()=>{if(!note.text)return;const timer=setTimeout(()=>setNote({text:'',at:0}),5000);return ()=>clearTimeout(timer);},[note]);
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]:not(.find)')){e.preventDefault();setFinding(open=>!open);}}
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[]);
  useEffect(()=>{
    drawer.current?.close();
    if(visited.current===location.pathname)return;
    visited.current=location.pathname;
    // A new page starts at its top, with keyboard and screen reader focus on its content. Back keeps its place.
    if(movement!=='POP')window.scrollTo(0,0);
    document.getElementById('content')?.focus({preventScroll:true});
  },[location.pathname,movement]);
  if(session.error instanceof HttpError&&session.error.status===401)return <Navigate to="/login" replace state={{ended:!!session.data}}/>;
  const stopped=session.error&&!session.data?session:session.data&&years.error&&!years.data?years:null;
  if(stopped)return <main className="opening"><Message error={stopped.error!}/><button onClick={()=>void stopped.refetch()}>Retry</button></main>;
  if(!session.data||!years.data)return <main className="opening"><p className="brand"><img src="/akus-mark.png" alt="" width="36" height="36"/><span>AKUS</span></p><Loading label="Loading institutional workspace…"/></main>;

  const user=session.data,choices=years.data;
  const historyYear=location.pathname.match(/^\/app\/nptel\/history\/([^/]+)$/)?.[1],asked=historyYear??params.get('year');
  const active=choices.find(y=>y.status==='ACTIVE'),year=asked&&choices.some(y=>y.id===asked)?asked:active?.id??choices[0]?.id??'';
  const chosen=choices.find(y=>y.id===year),map=siteMap(user),place=placeOf(location.pathname,map)?.page,unread=summary.data?.unread??0;
  function chooseYear(id:string){
    if(historyYear)void navigate(yearPath('/app/nptel/history/'+id,id));
    else{params.set('year',id);setParams(params);}
  }
  const logout=()=>void request('/auth/logout','POST',undefined,user.csrf).then(()=>{client.clear();void navigate('/login');}).catch(()=>void navigate('/service-unavailable'));
  const sidebar=<Sidebar map={map} user={user} open={place} summary={summary.data} tasks={tasks.data??[]}/>;
  return <Workspace.Provider value={{user,year,years:choices}}><Announce.Provider value={announce}><ConfirmProvider>
    <a className="skip" href="#content">Skip to content</a>
    <div className={'shell'+(menu?'':' menu-closed')+(profile.data?.preferences?.compactTables?' compact':'')}>
      {menu&&<aside className="sidebar" aria-label="Main menu"><Brand/>{sidebar}</aside>}
      <div className="frame">
        <header className="topbar">
          <button className="icon-button" aria-label="Toggle navigation" aria-expanded={menu} onClick={()=>window.matchMedia('(max-width: 899px)').matches?drawer.current?.showModal():setMenu(!menu)}><Menu size={20} aria-hidden="true"/></button>
          <span className="topbar-brand"><Brand/></span>
          <button className="find-button" aria-label="Find a page, course or person" onClick={()=>setFinding(true)}><Search size={18} aria-hidden="true"/><span>Find a page, course or person</span><kbd aria-hidden="true">Ctrl K</kbd></button>
          <div className="topbar-end">
            <Pick className="year" label="Academic year" value={year} change={chooseYear}>
              {!choices.length&&<option value="">{user.roles.includes('ADMIN')?'Year not set':'No open year'}</option>}
              {choices.map(y=><option key={y.id} value={y.id}>{yearName(y as never)}{y.status==='ENDED'?' (ended)':y.status==='PLANNED'?' (planned)':''}</option>)}</Pick>
            <WLink className="icon-button help-link" to="/app/help" label="How AKUS works"><LifeBuoy size={20} aria-hidden="true"/></WLink>
            <WLink className="icon-button" to="/app/notifications" label={unread?'Notifications, '+unread+' unread':'Notifications'}><Bell size={20} aria-hidden="true"/>{unread>0&&<span className="bell-count" aria-hidden="true">{unread>99?'99+':unread}</span>}</WLink>
            <AccountMenu user={user} logout={logout}/></div>
        </header>
        <main id="content" tabIndex={-1}>
          <Trail map={map} pathname={location.pathname}/>
          {asked&&asked!==year&&<Notice tone="pending" live>The requested year is unavailable. Showing an authorized year.</Notice>}
          {chosen&&active&&chosen.id!==active.id&&!historyYear&&<Notice tone="info" title={'You are viewing '+yearName(chosen as never)+(chosen.status==='PLANNED'?', which has not started.':', which has ended.')}
            action={<button onClick={()=>chooseYear(active.id)}>Go to {yearName(active as never)}</button>}/>}
          <WorkspaceRoutes defaultNptel={!!profile.data?.preferences?.defaultNptel}/>
        </main>
      </div>
      <dialog ref={drawer} className="drawer" aria-label="Workspace navigation" onClick={e=>{if(e.target===drawer.current)drawer.current.close();}}>
        <div className="drawer-body"><div className="drawer-head"><Brand/><button className="icon-button" aria-label="Close navigation" onClick={()=>drawer.current?.close()}><X size={20}/></button></div>{sidebar}</div></dialog>
    </div>
    <QuickFind map={map} shown={finding} close={stopFinding}/>
    <div className="toast" role="status" aria-live="polite">{note.text&&<span key={note.at}>{note.text}</span>}</div>
  </ConfirmProvider></Announce.Provider></Workspace.Provider>;
}
