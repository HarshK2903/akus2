import {Navigate,Route,Routes,useLocation} from 'react-router';
import {Mic} from 'lucide-react';
import {adminOnly,hasPersonalArea,useWorkspace,yearPath} from '../lib/workspace.ts';
import {Page} from '../components/Page.tsx';
import {Empty} from '../components/Feedback.tsx';
import {WLink} from '../components/Nav.tsx';
import {Home,Tasks} from '../features/home.tsx';
import {MyNptel} from '../features/my-nptel.tsx';
import {Department} from '../features/office.tsx';
import {Principal} from '../features/principal.tsx';
import {Administration} from '../features/admin/routes.tsx';
import {Settings} from '../features/settings.tsx';
import {Help,Rules} from '../features/help.tsx';
import {NotificationDetail,Notifications,SearchPage} from '../features/notices.tsx';
import {Missing} from './Missing.tsx';
import {Public} from './Public.tsx';

function Office(){
  const {user}=useWorkspace(),area=useLocation().pathname.split('/')[1];
  const role:Record<string,string>={admin:'ADMIN',principal:'PRINCIPAL',hod:'HOD',drc:'DRC_HEAD'};
  if(!role[area])return <Public/>;
  const allowed=area==='hod'||area==='drc'?Object.values(user.review_permissions).includes(role[area]):user.roles.includes(role[area]);
  if(!allowed)return <Page title="Access denied"><Empty title="Your current role does not include this area." action={<WLink className="button primary" to="/app/home">Return to Home</WLink>}>A current appointment is required. Your Admin records appointments.</Empty></Page>;
  return area==='admin'?<Administration/>:area==='principal'?<Principal/>:<Department office={area as 'hod'|'drc'}/>;
}
export function WorkspaceRoutes({defaultNptel=false}:{defaultNptel?:boolean}){
  const {year,user}=useWorkspace(),administrative=adminOnly(user),to=(path:string)=><Navigate to={yearPath(path,year)} replace/>;
  return <Routes>
    <Route path="/app" element={to('/app/home')}/>
    <Route path="/app/home" element={administrative?to('/admin/overview'):defaultNptel&&hasPersonalArea(user)?to('/app/nptel/overview'):<Home/>}/>
    <Route path="/app/tasks" element={<Tasks/>}/>
    <Route path="/app/search" element={<SearchPage/>}/>
    {administrative&&<Route path="/app/nptel/overview" element={to('/admin/overview')}/>}
    <Route path="/app/nptel/*" element={<MyNptel/>}/>
    <Route path="/app/notifications" element={<Notifications/>}/>
    <Route path="/app/notifications/:id" element={<NotificationDetail/>}/>
    <Route path="/app/settings/*" element={<Settings/>}/>
    <Route path="/app/help" element={<Help/>}/>
    <Route path="/app/help/policies" element={<Rules/>}/>
    {[['technical-talks','Technical Talks'],['external-events','External Events']].map(([path,title])=><Route key={path} path={'/app/'+path}
      element={<Page title={title}><Empty Icon={Mic} title="Planned for a future release.">Nothing is recorded here yet.</Empty></Page>}/>)}
    <Route path="/app/*" element={<Missing/>}/>
    <Route path="/:office/*" element={<Office/>}/>
  </Routes>;
}
