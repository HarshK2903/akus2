import {Route,Routes,useNavigate,useParams} from 'react-router';
import type {Row} from '../lib/api.ts';
import {words} from '../lib/format.ts';
import {adminOnly,hasPersonalArea,useData,useWorkspace,yearPath} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Result} from '../components/Feedback.tsx';
import {Form} from '../components/Form.tsx';
import {Tabs,WLink} from '../components/Nav.tsx';
import {Details,Page,Section,Split} from '../components/Page.tsx';
import {Avatar,Badge} from '../components/Status.tsx';
import {Table} from '../components/Table.tsx';
import {rolesOf} from '../app/Sidebar.tsx';
import {Missing} from '../app/Missing.tsx';

const NewCorrection=()=><WLink className="button" to="/app/settings/requests/new">Request a correction</WLink>;
const SettingsTabs=()=><Tabs label="Settings sections" items={[['/app/settings/profile','My profile'],['/app/settings/preferences','Preferences'],['/app/settings/requests','Record corrections']]}/>;
function Profile(){
  const {user}=useWorkspace(),administrative=adminOnly(user),query=useData<Row>('/me/profile-details',!administrative),action=useAction();
  return <Page title="My profile"><SettingsTabs/><Section title="Official staff record" about="Only Admin can change this. If something is wrong, request a correction." action={<NewCorrection/>}><div className="person"><Avatar name={user.name} large/><div><strong>{user.name}</strong><small>{rolesOf(user).join(', ')}</small></div></div><Details row={user} fields={{employee_id:'Employee ID',designation:'Designation',department:'Department',official_email:'Official email'}}/></Section>
    {!administrative&&<Section title="Skills and interests" about="You write this yourself. It does not affect any approval."><Result query={query}>{r=><Form label="Save profile" busy={action.busy} fields={[{key:'skills',label:'Teaching skills',value:r.skills,type:'textarea',required:false},{key:'interests',label:'Research interests',value:r.interests,type:'textarea',required:false}]} submit={f=>action.run('/me/profile-details','PATCH',{...Object.fromEntries(f),expectedVersion:r.version},undefined,'Profile saved.')}/>}</Result>{action.feedback}</Section>}</Page>;
}
function Preferences(){
  const {user}=useWorkspace(),query=useData<Row>('/me/profile-details'),action=useAction(),mine=hasPersonalArea(user);
  return <Page title="Preferences"><SettingsTabs/><Section><Result query={query}>{r=><Form busy={action.busy} label="Save preferences" fields={[{key:'density',label:'Table spacing',type:'choice',value:r.preferences.compactTables?'compact':'standard',options:[{value:'standard',label:'Standard',help:'Easier to read.'},{value:'compact',label:'Compact',help:'More rows on the screen.'}]},
    ...(mine?[{key:'landing',label:'Page that opens after sign-in',type:'choice' as const,value:r.preferences.defaultNptel?'nptel':'workspace',options:[{value:'workspace',label:'Home',help:'What needs your attention.'},{value:'nptel',label:'My courses',help:'Your own NPTEL courses.'}]}]:[])]}
    submit={f=>action.run('/me/preferences','PATCH',{compactTables:f.get('density')==='compact',defaultNptel:mine?f.get('landing')==='nptel':!!r.preferences.defaultNptel,expectedVersion:r.version},undefined,'Preferences saved.')}/>}</Result>{action.feedback}</Section></Page>;
}
function Requests(){
  const {user}=useWorkspace(),query=useData('/profile-change-requests');
  return <Page title="Record corrections" about="Your requests to correct your official staff record." action={<WLink className="button primary" to="/app/settings/requests/new">Request a correction</WLink>}><SettingsTabs/><Result query={query}>{rows=><Table brief rows={rows.filter(r=>r.staff_id===user.id)} link={r=>'/app/settings/requests/'+r.id} columns={{field:'What to correct',new_value:'Requested value',status:'Status',created_at:'Requested'}} empty="You have not requested a correction."/>}</Result></Page>;
}
function RequestRecord(){
  const {id}=useParams(),query=useData<Row>('/profile-change-requests/'+id);
  return <Page kicker="Correction request" title={query.data?words(query.data.field):'Correction'} status={query.data&&<Badge value={query.data.status}/>}><Result query={query}>{r=><Section><div className="change"><div><span>Value now</span><strong>{r.old_value??'—'}</strong></div><i aria-hidden="true"/><div><span>Requested value</span><strong>{r.new_value}</strong></div></div><Details row={r} fields={{effective_date:'Effective from',source:'Official record reference',reason:'Reason',created_at:'Requested'}}/></Section>}</Result></Page>;
}
const correctable=[['name','Name'],['employee_id','Employee ID'],['designation','Designation'],['official_email','Official email'],['department','Department'],['employment','Employment dates'],['teaching','Teaching assignment']].map(([value,label])=>({value,label}));
function NewRequest(){
  const action=useAction(),navigate=useNavigate(),{year}=useWorkspace();
  return <Page title="Request a correction" about="Ask for a change to your official staff record."><Split side={<Section title="What happens next"><ol className="numbered"><li>Your HoD checks the request.</li><li>Admin applies it from the official record.</li><li>You are notified in AKUS.</li></ol></Section>}><Section title="What is wrong?"><Form busy={action.busy} label="Submit correction request" cancel={{to:'/app/settings/requests'}} fields={[{key:'field',label:'Official field',type:'select',options:correctable},{key:'newValue',label:'Corrected value',help:'For a department, employment or teaching correction, describe the correct official record.'},{key:'effectiveDate',label:'Official effective date',type:'date',half:true},{key:'source',label:'Official record reference',help:'For example: appointment letter number and date.'},{key:'reason',label:'Reason for correction',type:'textarea'}]}
    submit={f=>action.run('/profile-change-requests','POST',Object.fromEntries(f),r=>void navigate(yearPath('/app/settings/requests/'+r.id,year)),'Correction requested.')}/>{action.feedback}</Section></Split></Page>;
}
export function Settings(){
  return <Routes><Route index element={<Profile/>}/><Route path="profile" element={<Profile/>}/><Route path="skills" element={<Profile/>}/><Route path="preferences" element={<Preferences/>}/><Route path="requests" element={<Requests/>}/><Route path="requests/new" element={<NewRequest/>}/><Route path="requests/:id" element={<RequestRecord/>}/><Route path="*" element={<Missing/>}/></Routes>;
}
