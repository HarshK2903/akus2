import {useQueryClient} from '@tanstack/react-query';
import {Tasks,NotificationDetail,HelpPolicies,Search} from './shared.tsx';
import {Principal} from './oversight.tsx';
import React,{useEffect,useRef,useState} from 'react';
import {Link,Navigate,Route,Routes,useLocation,useNavigate,useSearchParams} from 'react-router';
import {Bell,BookOpen,Menu,X,GraduationCap,UserRound} from 'lucide-react';
import {adminOnly,useData,Workspace,useWorkspace,HttpError,Message,Result,Page,WLink,Table,yearPath,request,useAction,type Session,type Row} from './ui.tsx';
import {Academic} from './nptel.tsx';
import {Administration} from './admin.tsx';
import {Settings} from './settings.tsx';
import './style.css';
const publicPages:Record<string,[string,string]>={'/login':['Institutional sign-in','Use your CMRIT Google account to access your academic workspace.'],'/access-denied':['Access denied','Sign in with a verified cmrit.ac.in account.'],'/not-provisioned':['Roster record required','Contact the institutional Admin to check your official email and active employment record.'],'/service-unavailable':['Service unavailable','Contact the institutional Admin or retry when service is restored.'],'/auth/processing':['Completing sign-in','Continue to your workspace to check your session.'],'/404':['Page unavailable','Return to the workspace to find an available page.']};
function Public(){const {pathname}=useLocation(),[title,description]=publicPages[pathname]??publicPages['/404'];return <div className="public"><header><GraduationCap aria-hidden="true"/> AKUS</header><main><p className="institution">CMR Institute of Technology</p><h1>{title}</h1><p>{description}</p><a className="button primary" href={pathname==='/login'?'/auth/google/start':pathname==='/access-denied'||pathname==='/not-provisioned'?'/login':'/app/home'}>{pathname==='/login'?'Sign in with Google':pathname==='/access-denied'||pathname==='/not-provisioned'?'Return to sign-in':'Open workspace'}</a></main></div>;}
function AccountMenu({logout}:{logout:()=>void}){
 const menu=useRef<HTMLDetailsElement>(null),location=useLocation();
 useEffect(()=>{if(menu.current)menu.current.open=false;},[location.pathname]);
 return <details className="account-menu" ref={menu} onKeyDown={e=>{if(e.key==='Escape'&&menu.current){menu.current.open=false;menu.current.querySelector('summary')?.focus();}}}
  onBlur={e=>{if(menu.current&&!e.currentTarget.contains(e.relatedTarget as Node|null))menu.current.open=false;}}>
  <summary aria-label="Account options"><UserRound aria-hidden="true"/></summary><div>
  <WLink to="/app/settings/profile">My profile</WLink><WLink to="/app/settings/preferences">Preferences</WLink><button onClick={logout}>Sign out</button>
  </div></details>;
}
const adminLabels:Record<string,string>={setup:'Setup checklist',staff:'Staff directory',departments:'Departments','academic-years':'Academic years',subjects:'Teaching subjects','teaching-assignments':'Teaching assignments',imports:'Imports',appointments:'Appointments',delegations:'Delegations',operations:'Service operations','profile-requests':'Official corrections','identity-links':'Google identities',providers:'Providers'};
function Breadcrumb({pathname}:{pathname:string}){
 const parts=pathname.split('/').filter(Boolean);
 if(parts[0]!=='admin')return <div className="crumb"><WLink to="/app/home">Home</WLink> / {parts.slice(1,-1).join(' / ')||'Workspace'}</div>;
 const section=parts[1];
 return <nav className="crumb" aria-label="Breadcrumb"><WLink to="/admin/overview">Administration</WLink>{parts.length>2&&adminLabels[section]&&<> / <WLink to={section==='setup'?'/admin/setup/checklist':'/admin/'+section}>{adminLabels[section]}</WLink></>}</nav>;
}
function Shell(){
 const client=useQueryClient();
 const session=useData<Session>('/auth/session'),years=useData<Row[]>('/me/academic-years',!!session.data),profile=useData<Row>('/me/profile-details',!!session.data);
 const [params,setParams]=useSearchParams(),loc=useLocation(),nav=useNavigate(),drawer=useRef<HTMLDialogElement>(null),[open,setOpen]=useState(true);
 useEffect(()=>{drawer.current?.close();},[loc.pathname]);
 if(session.error instanceof HttpError && session.error.status===401)return <Navigate to="/login" replace/>;
 if(session.error)return <main><Message error={session.error}/><button onClick={()=>void session.refetch()}>Retry</button></main>;
 if(years.error)return <main><Message error={years.error}/><button onClick={()=>void years.refetch()}>Retry</button></main>;
 if(!session.data||!years.data)return <main role="status">Loading institutional workspace…</main>;
 const user=session.data,choices=years.data,historyYear=loc.pathname.match(/^\/app\/nptel\/history\/([^/]+)$/)?.[1],asked=historyYear??params.get('year'),year=asked&&choices.some(y=>y.id===asked)?asked:choices.find(y=>y.status==='ACTIVE')?.id??choices[0]?.id??'';
 const administrative=adminOnly(user);
 const links=administrative?[['Administration','/admin/overview'],['Setup checklist','/admin/setup/checklist'],['Staff directory','/admin/staff'],['Institutional imports','/admin/imports'],['Notifications','/app/notifications'],['Settings','/app/settings'],['Help & Support','/app/help']]:[['Home','/app/home'],['My tasks','/app/tasks'],['Search','/app/search'],['NPTEL','/app/nptel/overview'],['Technical Talks','/app/technical-talks'],['External Events','/app/external-events'],['Notifications','/app/notifications'],['Settings','/app/settings'],['Help & Support','/app/help']];
 for(const [role,label,to] of [['DRC_HEAD','DRC review','/drc/overview'],['HOD','Department office','/hod/overview'],['PRINCIPAL','Principal oversight','/principal/overview'],['ADMIN','Administration','/admin/overview']])if(!administrative && ((role==='HOD'||role==='DRC_HEAD')?Object.values(user.review_permissions).includes(role):user.roles.includes(role)))links.push([label,to]);
 const sidebar=<><div className="profile"><span className="avatar">{user.name.split(/\s+/).map((s:string)=>s[0]).slice(0,2).join('')}</span><div><strong>{user.name}</strong><small>{[user.designation,user.department].filter(Boolean).join(' · ')}</small></div></div><nav aria-label="Workspace">{links.map(([label,to])=><WLink key={to} className={loc.pathname===to||label==='NPTEL'&&loc.pathname.startsWith('/app/nptel/')?'selected':''} to={to}>{label}</WLink>)}</nav></>;
 return <Workspace.Provider value={{user,year,years:choices}}><a className="skip" href="#content">Skip to content</a><header><button aria-label="Toggle navigation" onClick={()=>matchMedia('(max-width: 767px)').matches?drawer.current?.showModal():setOpen(!open)}><Menu/></button><Link className="brand" to={yearPath('/app/home',year)}>AKUS</Link><div className="right"><label className="sr" htmlFor="workspace-year">Academic year</label><select id="workspace-year" value={year} onChange={e=>{if(historyYear){nav(yearPath('/app/nptel/history/'+e.target.value,e.target.value));}else{params.set('year',e.target.value);setParams(params);}}}>{!choices.length&&<option value="">{administrative?'Year not set':'No eligible year'}</option>}{choices.map(y=><option key={y.id} value={y.id}>{y.start_date.slice(0,4)}–{y.end_date.slice(0,4)}{y.status==='ENDED'?' · historical':''}</option>)}</select><WLink to="/app/notifications"><Bell aria-label="Notifications"/></WLink><AccountMenu logout={()=>void request('/auth/logout','POST',undefined,user.csrf).then(()=>{client.clear();nav('/login');}).catch(()=>nav('/service-unavailable'))}/></div></header>
 <div className={profile.data?.preferences?.compactTables?'layout compact':'layout'}>{open&&<aside>{sidebar}</aside>}<dialog ref={drawer} aria-label="Workspace navigation"><button aria-label="Close navigation" onClick={()=>drawer.current?.close()}><X/></button>{sidebar}</dialog>
 <main id="content" tabIndex={-1}><Breadcrumb pathname={loc.pathname}/>{asked&&asked!==year&&<p role="status">The requested year is unavailable. Showing an authorized year.</p>}
 <WorkspaceRoutes defaultNptel={!!profile.data?.preferences?.defaultNptel}/></main></div></Workspace.Provider>;
}
export function WorkspaceRoutes({defaultNptel=false}:{defaultNptel?:boolean}){const {year,user}=useWorkspace();return <Routes><Route path="/app" element={<Navigate to={yearPath('/app/home',year)} replace/>}/><Route path="/app/home" element={adminOnly(user)?<Navigate to={yearPath('/admin/overview',year)} replace/>:defaultNptel?<Navigate to={yearPath('/app/nptel/overview',year)} replace/>:<Home/>}/><Route path="/app/search" element={<Search/>}/>{adminOnly(user)&&<Route path="/app/nptel/overview" element={<Navigate to={yearPath('/admin/overview',year)} replace/>}/>}<Route path="/app/nptel/*" element={<Academic/>}/><Route path="/:office/*" element={<Office/>}/><Route path="/app/settings/*" element={<Settings/>}/><Route path="/app/tasks" element={<Tasks/>}/><Route path="/app/help/policies" element={<HelpPolicies/>}/><Route path="/app/notifications/:id" element={<NotificationDetail/>}/><Route path="/app/notifications" element={<Notifications/>}/><Route path="/app/help" element={<Page title="Help & support"><p>{adminOnly(user)?'Use the setup checklist to manage the institutional calendar, appointments and official records.':'Contact your institutional Admin for roster or sign-in corrections. Your current departmental reviewer handles academic decisions.'}</p>{adminOnly(user)&&<p><WLink to="/admin/setup/checklist">Institutional setup checklist</WLink></p>}<WLink to="/app/help/policies">Read academic policies</WLink></Page>}/>{['technical-talks','external-events'].map((p,i)=><Route key={p} path={'/app/'+p} element={<Page title={['Technical Talks','External Events'][i]}><p>This module is reserved for a future release.</p></Page>}/>)}</Routes>;}
function Home(){const {user}=useWorkspace();return <Page title="Academic workspace"><p className="intro">{user.name} · {user.designation}</p><section className="module"><BookOpen size={28}/><div><h2>NPTEL</h2><p>Course applications, certificates and academic obligations.</p><WLink to="/app/nptel/overview">Open NPTEL workspace →</WLink></div></section></Page>;}
function Notifications(){
 const q=useData('/notifications'),a=useAction();
 return <Page title="Notifications"><Result query={q}>{rows=><>
 {rows.some(r=>!r.read_at)&&<button disabled={a.busy} onClick={()=>void a.run('/notifications/read-all','POST',{})}>Mark all as read</button>}
 <Table rows={rows.map(r=>({...r,read_status:r.read_at?'Read':'Unread'}))} columns={{message:'Message',read_status:'Read status',created_at:'Received'}} link={r=>'/app/notifications/'+r.id}/>
 </>}</Result>{a.feedback}</Page>;
}
function Office(){const {user}=useWorkspace(),p=useLocation().pathname.split('/')[1],role:Record<string,string>={admin:'ADMIN',principal:'PRINCIPAL',hod:'HOD',drc:'DRC_HEAD'};if(!role[p])return <Public/>;if(!((p==='hod'||p==='drc')?Object.values(user.review_permissions).includes(role[p]):user.roles.includes(role[p])))return <Page title="Access denied"><p>A current appointment is required for this workspace.</p></Page>;return p==='admin'?<Administration/>:p==='principal'?<Principal/>:<Academic office={p}/>;}
export function App(){return <Routes>{Object.keys(publicPages).map(p=><Route key={p} path={p} element={<Public/>}/>)}<Route path="/" element={<Navigate to="/app/home" replace/>}/><Route path="*" element={<Shell/>}/></Routes>;}
