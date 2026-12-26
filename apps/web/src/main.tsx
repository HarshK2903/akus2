import {useQuery,useQueryClient} from '@tanstack/react-query';
import {NotificationDetail,HelpPolicies,Search} from './shared.tsx';
import {Principal} from './oversight.tsx';
import {Home,Tasks} from './dashboard.tsx';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Link,Navigate,Route,Routes,useLocation,useNavigate,useNavigationType,useSearchParams} from 'react-router';
import {Bell,Menu,X,GraduationCap,UserRound} from 'lucide-react';
import {adminOnly,Announce,hasPersonalArea,Loading,useData,Workspace,useWorkspace,HttpError,Message,Result,Page,WLink,Table,yearPath,request,useAction,type Session,type Row} from './ui.tsx';
import {yearName} from './format.tsx';
import {recordsFor} from './prefetch.ts';
import {Academic} from './nptel.tsx';
import {Administration} from './admin.tsx';
import {Settings} from './settings.tsx';
import './style.css';
const publicPages:Record<string,[string,string]>={'/login':['Institutional sign-in','Use your CMRIT Google account to access your academic workspace.'],'/access-denied':['Access denied','Sign in with a verified cmrit.ac.in account.'],'/not-provisioned':['Roster record required','Contact the institutional Admin to check your official email and active employment record.'],'/service-unavailable':['Service unavailable','Contact the institutional Admin or retry when service is restored.'],'/auth/processing':['Completing sign-in','Continue to your workspace to check your session.'],'/404':['Page unavailable','Return to the workspace to find an available page.']};
function Public(){const {pathname,state}=useLocation(),[title,description]=publicPages[pathname]??publicPages['/404'];return <div className="public"><header><GraduationCap aria-hidden="true"/> AKUS</header><main><p className="institution">CMR Institute of Technology</p><h1>{title}</h1>{pathname==='/login'&&state?.ended&&<p role="status" className="notice pending">Your session has ended. Sign in again to continue.</p>}<p>{description}</p><a className="button primary" href={pathname==='/login'?'/auth/google/start':pathname==='/access-denied'||pathname==='/not-provisioned'?'/login':'/app/home'}>{pathname==='/login'?'Sign in with Google':pathname==='/access-denied'||pathname==='/not-provisioned'?'Return to sign-in':'Open workspace'}</a></main></div>;}
function AccountMenu({logout}:{logout:()=>void}){
 const menu=useRef<HTMLDetailsElement>(null),location=useLocation();
 useEffect(()=>{if(menu.current)menu.current.open=false;},[location.pathname]);
 return <details className="account-menu" ref={menu} onKeyDown={e=>{if(e.key==='Escape'&&menu.current){menu.current.open=false;menu.current.querySelector('summary')?.focus();}}}
  onBlur={e=>{if(menu.current&&!e.currentTarget.contains(e.relatedTarget as Node|null))menu.current.open=false;}}>
  <summary aria-label="Account options"><UserRound aria-hidden="true"/></summary><div>
  <WLink to="/app/settings/profile">My profile</WLink><WLink to="/app/settings/preferences">Preferences</WLink><button onClick={logout}>Sign out</button>
  </div></details>;
}
const areas:[string,string,string][]=[['/app/nptel','NPTEL','/app/nptel/overview'],['/app/settings','Settings','/app/settings/profile'],['/app/notifications','Notifications','/app/notifications'],['/app/help','Help & support','/app/help'],['/drc','DRC review','/drc/overview'],['/hod','Department office','/hod/overview'],['/principal','Principal oversight','/principal/overview'],['/admin','Administration','/admin/overview']];
const sections:Record<string,string>={explore:'Explore courses',applications:'Applications',certificates:'Certificates',extensions:'Extensions','active-courses':'Active courses',compliance:'Compliance','prior-attempts':'Prior attempts',history:'History',requests:'Correction requests',
 quotas:'Quotas',faculty:'Faculty',courses:'Courses','prior-outcomes':'Prior outcomes','separation-cases':'Separation',withdrawals:'Withdrawals',integrity:'Integrity','profile-requests':'Official corrections',reports:'Reports',
 setup:'Setup checklist',staff:'Staff directory',departments:'Departments','academic-years':'Academic years',subjects:'Teaching subjects','teaching-assignments':'Teaching assignments',imports:'Imports',appointments:'Appointments',delegations:'Delegations',operations:'Service operations','identity-links':'Google identities',providers:'Providers'};
/** Area, then section. The page title below names the open record. */
function Breadcrumb({pathname}:{pathname:string}){
 const area=areas.find(([path])=>pathname===path||pathname.startsWith(path+'/')),trail:[string,string][]=[];
 if(!pathname.startsWith('/admin'))trail.push(['Home','/app/home']);
 if(area){
  if(pathname!==area[2])trail.push([area[1],area[2]]);
  const [part,...deeper]=pathname.slice(area[0].length+1).split('/'),personalCourse=area[0]==='/app/nptel'&&['courses','offerings'].includes(part),section=personalCourse?'explore':part;
  const page=area[0]+'/'+(section==='setup'?'setup/checklist':section);
  if(deeper.length>0&&sections[section]&&page!==pathname&&section!=='compliance'||personalCourse)trail.push([sections[section],page]);
 }
 return <nav className="crumb" aria-label="Breadcrumb">{pathname==='/app/home'||pathname==='/admin/overview'?<span>CMR Institute of Technology</span>:trail.map(([label,to],i)=><React.Fragment key={to}>{i>0&&<span aria-hidden="true"> / </span>}<WLink to={to}>{label}</WLink></React.Fragment>)}</nav>;
}
type NavLink=[string,string,number?];
function sidebarLinks(user:Session,summary?:Row):[string,NavLink[]][]{
 const support:NavLink[]=[['Notifications','/app/notifications',summary?.unread],['Settings','/app/settings'],['Help & Support','/app/help']];
 if(adminOnly(user))return [['Administration',[['Administration','/admin/overview'],['Setup checklist','/admin/setup/checklist'],['Staff directory','/admin/staff'],['Institutional imports','/admin/imports'],['Official corrections','/admin/profile-requests',summary?.tasks]]],['Support',support]];
 const authority=Object.values(user.review_permissions),office:NavLink[]=[];
 if(authority.includes('DRC_HEAD'))office.push(['DRC review','/drc/overview']);
 if(authority.includes('HOD'))office.push(['Department office','/hod/overview']);
 if(user.roles.includes('PRINCIPAL'))office.push(['Principal oversight','/principal/overview']);
 if(user.roles.includes('ADMIN'))office.push(['Administration','/admin/overview']);
 return [['Workspace',[['Home','/app/home'],['My tasks','/app/tasks',summary?.tasks],['Search','/app/search']]],...(office.length?[['Review and office',office] as [string,NavLink[]]]:[]),
  [hasPersonalArea(user)?'Personal academic work':'Modules',[...(hasPersonalArea(user)?[['NPTEL','/app/nptel/overview'] as NavLink]:[]),['Technical Talks','/app/technical-talks'],['External Events','/app/external-events']]],['Support',support]];
}
function Shell(){
 const client=useQueryClient();
 // These open together. Access is still decided by the session.
 const session=useData<Session>('/auth/session'),years=useData<Row[]>('/me/academic-years'),profile=useData<Row>('/me/profile-details');
 const summary=useQuery<Row,Error>({queryKey:['/me/summary'],queryFn:()=>request<Row>('/me/summary'),refetchInterval:60000});
 const [params,setParams]=useSearchParams(),loc=useLocation(),nav=useNavigate(),movement=useNavigationType(),drawer=useRef<HTMLDialogElement>(null),[open,setOpen]=useState(true),[note,setNote]=useState({text:'',at:0}),visited=useRef(loc.pathname);
 // The opening page asks for its records at the same time as the session.
 useEffect(()=>{for(const path of recordsFor(loc.pathname,params.get('year')??''))void client.prefetchQuery({queryKey:[path],queryFn:()=>request(path),retry:false});},[]);// eslint-disable-line react-hooks/exhaustive-deps
 const announce=useCallback((text:string)=>setNote({text,at:Date.now()}),[]);
 useEffect(()=>{if(!note.text)return;const timer=setTimeout(()=>setNote({text:'',at:0}),5000);return ()=>clearTimeout(timer);},[note]);
 useEffect(()=>{
  drawer.current?.close();
  if(visited.current===loc.pathname)return;
  visited.current=loc.pathname;
  // A new page starts at its top, with keyboard and screen reader focus on its content. Back keeps its place.
  if(movement!=='POP')window.scrollTo(0,0);
  document.getElementById('content')?.focus({preventScroll:true});
 },[loc.pathname,movement]);
 if(session.error instanceof HttpError && session.error.status===401)return <Navigate to="/login" replace state={{ended:!!session.data}}/>;
 if(session.error&&!session.data)return <main><Message error={session.error}/><button onClick={()=>void session.refetch()}>Retry</button></main>;
 if(session.data&&years.error&&!years.data)return <main><Message error={years.error}/><button onClick={()=>void years.refetch()}>Retry</button></main>;
 if(!session.data||!years.data)return <><header><span className="brand">AKUS</span></header><main className="opening"><Loading label="Loading institutional workspace…"/></main></>;
 const user=session.data,choices=years.data,historyYear=loc.pathname.match(/^\/app\/nptel\/history\/([^/]+)$/)?.[1],asked=historyYear??params.get('year'),year=asked&&choices.some(y=>y.id===asked)?asked:choices.find(y=>y.status==='ACTIVE')?.id??choices[0]?.id??'';
 const administrative=adminOnly(user),unread=summary.data?.unread??0,groups=sidebarLinks(user,summary.data);
 const selected=(to:string)=>loc.pathname===to||to==='/app/settings'&&loc.pathname.startsWith(to)||to==='/app/notifications'&&loc.pathname.startsWith(to)||/overview$/.test(to)&&!administrative&&loc.pathname.startsWith(to.replace(/overview$/,''))||administrative&&!to.endsWith('overview')&&loc.pathname.startsWith(to+'/');
 const sidebar=<><div className="profile"><span className="avatar" aria-hidden="true">{user.name.split(/\s+/).map((s:string)=>s[0]).slice(0,2).join('')}</span><div><strong>{user.name}</strong><small>{[user.designation,user.department].filter(Boolean).join(' · ')}</small></div></div><nav aria-label="Workspace">{groups.map(([title,links])=><div key={title} className="nav-group"><p>{title}</p>{links.map(([label,to,count])=><WLink key={to} className={selected(to)?'selected':''} current={selected(to)} to={to}>{label}{!!count&&<span className="count">{count}<span className="sr"> waiting</span></span>}</WLink>)}</div>)}</nav></>;
 return <Workspace.Provider value={{user,year,years:choices}}><Announce.Provider value={announce}><a className="skip" href="#content">Skip to content</a><header><button aria-label="Toggle navigation" aria-expanded={open} onClick={()=>matchMedia('(max-width: 767px)').matches?drawer.current?.showModal():setOpen(!open)}><Menu/></button><Link className="brand" to={yearPath('/app/home',year)}>AKUS</Link><div className="right"><label className="sr" htmlFor="workspace-year">Academic year</label><select id="workspace-year" value={year} onChange={e=>{if(historyYear){nav(yearPath('/app/nptel/history/'+e.target.value,e.target.value));}else{params.set('year',e.target.value);setParams(params);}}}>{!choices.length&&<option value="">{administrative?'Year not set':'No open year'}</option>}{choices.map(y=><option key={y.id} value={y.id}>{yearName(y as never)}{y.status==='ENDED'?' · historical':y.status==='PLANNED'?' · planned':''}</option>)}</select><WLink to="/app/notifications" label={unread?'Notifications, '+unread+' unread':'Notifications'}><Bell aria-hidden="true"/>{unread>0&&<span className="bell-count" aria-hidden="true">{unread>99?'99+':unread}</span>}</WLink><AccountMenu logout={()=>void request('/auth/logout','POST',undefined,user.csrf).then(()=>{client.clear();nav('/login');}).catch(()=>nav('/service-unavailable'))}/></div></header>
 <div className={profile.data?.preferences?.compactTables?'layout compact':'layout'}>{open&&<aside>{sidebar}</aside>}<dialog ref={drawer} aria-label="Workspace navigation" onClick={e=>{if(e.target===drawer.current)drawer.current.close();}}><button aria-label="Close navigation" onClick={()=>drawer.current?.close()}><X/></button>{sidebar}</dialog>
 <main id="content" tabIndex={-1}><Breadcrumb pathname={loc.pathname}/>{asked&&asked!==year&&<p role="status" className="notice pending">The requested year is unavailable. Showing an authorized year.</p>}
 <WorkspaceRoutes defaultNptel={!!profile.data?.preferences?.defaultNptel}/></main></div><div className="toast" role="status" aria-live="polite">{note.text&&<span key={note.at}>{note.text}</span>}</div></Announce.Provider></Workspace.Provider>;
}
export function WorkspaceRoutes({defaultNptel=false}:{defaultNptel?:boolean}){const {year,user}=useWorkspace();return <Routes><Route path="/app" element={<Navigate to={yearPath('/app/home',year)} replace/>}/><Route path="/app/home" element={adminOnly(user)?<Navigate to={yearPath('/admin/overview',year)} replace/>:defaultNptel&&hasPersonalArea(user)?<Navigate to={yearPath('/app/nptel/overview',year)} replace/>:<Home/>}/><Route path="/app/search" element={<Search/>}/>{adminOnly(user)&&<Route path="/app/nptel/overview" element={<Navigate to={yearPath('/admin/overview',year)} replace/>}/>}<Route path="/app/nptel/*" element={<Academic/>}/><Route path="/:office/*" element={<Office/>}/><Route path="/app/settings/*" element={<Settings/>}/><Route path="/app/tasks" element={<Tasks/>}/><Route path="/app/help/policies" element={<HelpPolicies/>}/><Route path="/app/notifications/:id" element={<NotificationDetail/>}/><Route path="/app/notifications" element={<Notifications/>}/><Route path="/app/help" element={<Help/>}/>{['technical-talks','external-events'].map((p,i)=><Route key={p} path={'/app/'+p} element={<Page title={['Technical Talks','External Events'][i]}><p className="empty">This module is reserved for a future release. Nothing is recorded here yet.</p></Page>}/>)}<Route path="/app/*" element={<Page title="Page unavailable"><p>This address does not match a page in your workspace.</p><WLink to="/app/home">Return to Home</WLink></Page>}/></Routes>;}
function Help(){
 const {user}=useWorkspace(),administrative=adminOnly(user);
 return <Page title="Help & support"><p>{administrative?'Use the setup checklist to manage the institutional calendar, appointments and official records.':'Contact your institutional Admin for roster or sign-in corrections. Your current departmental reviewer handles academic decisions.'}</p>
  <ul className="links">{administrative?<li><WLink to="/admin/setup/checklist">Institutional setup checklist</WLink></li>:<li><WLink to="/app/settings/requests/new">Request a correction to your official record</WLink></li>}<li><WLink to="/app/help/policies">Read academic policies</WLink></li></ul></Page>;
}
function Notifications(){
 const q=useData('/notifications'),a=useAction();
 return <Page title="Notifications"><Result query={q}>{rows=><>
 {rows.some(r=>!r.read_at)&&<button disabled={a.busy} onClick={()=>void a.run('/notifications/read-all','POST',{},undefined,'All notifications are marked as read.')}>Mark all as read</button>}
 <Table rows={rows.map(r=>({...r,read_status:r.read_at?'Read':'Unread'}))} columns={{message:'Message',read_status:'Read status',created_at:'Received'}} link={r=>'/app/notifications/'+r.id} empty="No notifications yet. Decisions, deadlines and record changes addressed to you appear here."/>
 </>}</Result>{a.feedback}</Page>;
}
function Office(){const {user}=useWorkspace(),p=useLocation().pathname.split('/')[1],role:Record<string,string>={admin:'ADMIN',principal:'PRINCIPAL',hod:'HOD',drc:'DRC_HEAD'};if(!role[p])return <Public/>;if(!((p==='hod'||p==='drc')?Object.values(user.review_permissions).includes(role[p]):user.roles.includes(role[p])))return <Page title="Access denied"><p>A current appointment is required for this workspace.</p><WLink to="/app/home">Return to Home</WLink></Page>;return p==='admin'?<Administration/>:p==='principal'?<Principal/>:<Academic office={p}/>;}
export function App(){return <Routes>{Object.keys(publicPages).map(p=><Route key={p} path={p} element={<Public/>}/>)}<Route path="/" element={<Navigate to="/app/home" replace/>}/><Route path="*" element={<Shell/>}/></Routes>;}
