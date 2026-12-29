import React from 'react';
import {useLocation,useNavigate,useParams} from 'react-router';
import {ArrowLeftRight,CalendarOff,Presentation,UserCheck} from 'lucide-react';
import type {Row} from '../../lib/api.ts';
import {dayOf,onDay,when,wordList,words} from '../../lib/format.ts';
import {useData,useWorkspace,yearPath} from '../../lib/workspace.ts';
import {useAction} from '../../components/action.tsx';
import {useConfirm} from '../../components/Dialog.tsx';
import {Empty,Notice,Result} from '../../components/Feedback.tsx';
import {Form} from '../../components/Form.tsx';
import {Timeline} from '../../components/Journey.tsx';
import {Tabs,WLink} from '../../components/Nav.tsx';
import {Page,Section,Split} from '../../components/Page.tsx';
import {Lines,Opener} from '../../components/Record.tsx';
import {Avatar,Badge} from '../../components/Status.tsx';
import {Table,Titled} from '../../components/Table.tsx';
import {ByDepartment,chosenRows} from '../by-department.tsx';

const roles=['FACULTY','DRC_HEAD','HOD','PRINCIPAL','ADMIN'].map(value=>({value,label:words(value)}));
/** Breaks after the @ on a narrow screen, never inside a word. */
const Email=({address}:{address:string})=><>{address.replace(/@.*/,'@')}<wbr/>{address.replace(/.*@/,'')}</>;
/** One staff record: the same name and tabs on each of its pages. */
function StaffFrame({children,action}:{children:(staff:Row)=>React.ReactNode,action?:React.ReactNode}){
  const {id}=useParams(),query=useData<Row>('/staff/'+id),account=useData<Row>('/admin/identity-links/'+id),employment=useData('/staff/'+id+'/employment'),base='/admin/staff/'+id,r=query.data,linked=useLocation().pathname.startsWith('/admin/identity-links');
  const current=employment.data?.find(p=>p.active)??employment.data?.[0];
  return <Page kicker={r?.department?<WLink to={'/admin/staff?department='+encodeURIComponent(r.department)}>{r.department}</WLink>:<WLink to="/admin/staff">Staff directory</WLink>} title={r?.name??'Staff member'} action={r&&action} icon={r&&<Avatar name={r.name} large/>} about={r&&[r.designation,r.employee_id].filter(Boolean).join(' · ')} status={r&&<>{wordList(r.roles).map(role=><span key={role} className="badge info">{role}</span>)}{!r.employed&&<Badge value="ENDED" label="Not currently employed"/>}</>}
    facts={r&&[{label:'Department',value:r.department??'None'},{label:'Official email',value:r.official_email?<Email address={r.official_email}/>:'—'},current&&(current.separation_date?{label:'Left on',value:when(current.separation_date)}:{label:'Joined on',value:when(current.joining_date)}),account.data&&{label:'Google account',value:account.data.bound_at?'Linked':'Not signed in yet',note:account.data.bound_at&&'since '+onDay(account.data.bound_at)}]}
    tabs={r&&<Tabs label="Staff record sections" items={[[base,'Profile'],[base+'/appointments','Roles'],[base+'/teaching','Teaching'],[base+'/employment','Employment'],[base+'/departments','Departments'],[linked?'/admin/identity-links/'+id:base+'/provisioning','Google account'],[base+'/audit','Changes']]}/>}>
    <Result query={query}>{staff=><>{children(staff)}</>}</Result></Page>;
}
const Independent=({what}:{what:string})=><Notice tone="info" title={'Another Admin must '+what+'.'} action={<WLink to="/app/settings/requests/new">Request a correction</WLink>}>Nobody changes their own official record.</Notice>;
export function StaffRecord(){
  const {id}=useParams(),{user}=useWorkspace(),base='/admin/staff/'+id,own=user.id===id,roles=useData('/staff/'+id+'/appointments'),teaching=useData('/staff/'+id+'/teaching'),today=dayOf(),now=(r:Row)=>r.start_date<=today&&(!r.end_date||r.end_date>today);
  return <StaffFrame action={!own&&<WLink className="button" to={base+'/edit'}>Correct this record</WLink>}>{r=><>{r.employed&&!r.roles&&<Notice tone="pending" title="This person has no role." action={!own&&<WLink className="button primary" to={'/admin/appointments/new?staff='+id}>Record an appointment</WLink>}>They can sign in but cannot use any workspace.</Notice>}
    {own&&<Independent what="change your record"/>}
    <Split side={!own&&<Section title="Record a change"><div className="openers one"><Opener Icon={UserCheck} title="Give a role" text="Faculty, DRC Head, HoD, Principal or Admin." to={'/admin/appointments/new?staff='+id}/><Opener Icon={Presentation} title="Add teaching" text="Starts the Silver deadline for a subject." to={'/admin/teaching-assignments/new?staff='+id}/><Opener Icon={ArrowLeftRight} title="Move to another department" text="Their courses and seats stay where they began." to={base+'/transfer'}/><Opener Icon={CalendarOff} title="Leaving or rejoining" text="Ends access, or starts a new period." to={base+'/employment'}/></div></Section>}>
      <Section title="Roles now" action={<WLink to={base+'/appointments'}>All roles</WLink>}><Result query={roles}>{rows=>{const held=rows.filter(now);return held.length?<ul className="subject-list">{held.map(x=><li key={x.id}><span><WLink to={'/admin/appointments/'+x.id}>{words(x.role)}</WLink><small>Since {when(x.start_date)}{x.end_date&&' · ends before '+when(x.end_date)}</small></span></li>)}</ul>:<p className="muted">No role is held today.</p>;}}</Result></Section>
      <Section title="Teaching now" action={<WLink to={base+'/teaching'}>All teaching</WLink>}><Result query={teaching}>{rows=>{const held=rows.filter(now);return held.length?<ul className="subject-list">{held.map(x=><li key={x.id}><span><WLink to={'/admin/teaching-assignments/'+x.id}>{x.name}</WLink><small>Since {when(x.start_date)}</small></span></li>)}</ul>:<p className="muted">No subject is recorded for today.</p>;}}</Result></Section></Split></>}</StaffFrame>;
}
export function EditStaff(){
  const {user}=useWorkspace(),{id}=useParams(),action=useAction();
  return <StaffFrame>{r=>id===user.id?<Independent what="correct your record"/>:<Section title="Correct the official record" about="If the email changes, unlink the old Google account as well."><Form busy={action.busy} label="Apply official correction" cancel={{to:'/admin/staff/'+id}} fields={[{key:'name',label:'Official full name',value:r.name,half:true},{key:'employeeId',label:'Official employee ID',value:r.employee_id,half:true},{key:'designation',label:'Designation',value:r.designation,half:true},{key:'officialEmail',label:'Official institutional email',type:'email',value:r.official_email,half:true},{key:'reason',label:'Reason and official source',type:'textarea'}]}
    submit={f=>action.run('/staff/'+id,'PATCH',{...Object.fromEntries(f),expectedVersion:r.version},undefined,'Official record corrected.')}/>{action.feedback}</Section>}</StaffFrame>;
}
export function Transfer(){
  const {user,year}=useWorkspace(),navigate=useNavigate(),{id}=useParams(),departments=useData('/departments'),action=useAction();
  return <StaffFrame>{s=>id===user.id?<Independent what="record your transfer"/>:<Section title="Move to another department"><ul className="points"><li>Applications waiting for review move to the new department.</li><li>Approved courses keep their seat in the original department.</li><li>A HoD or DRC Head role ends. The person continues as Faculty.</li><li>Record any other new role separately.</li></ul>
    <Result query={departments}>{rows=><Form busy={action.busy} label="Record transfer" cancel={{to:'/admin/staff/'+id}} fields={[{key:'departmentId',label:'Destination department',type:'select',half:true,options:rows.filter(r=>!r.archived&&r.name!==s.department).map(r=>({value:r.id,label:r.name}))},{key:'effectiveDate',label:'Effective date',type:'date',half:true,help:'Record a transfer on the day it takes effect.'},{key:'source',label:'Official transfer reference'}]}
      submit={f=>action.run('/staff/'+id+'/transfers','POST',{...Object.fromEntries(f),expectedVersion:s.version},()=>void navigate(yearPath('/admin/staff/'+id,year)),'Transfer recorded.')}/>}</Result>{action.feedback}</Section>}</StaffFrame>;
}
export function Employment(){
  const {id}=useParams(),{user}=useWorkspace(),history=useData('/staff/'+id+'/employment'),departments=useData('/departments'),action=useAction(),confirm=useConfirm(),own=id===user.id;
  return <StaffFrame>{person=><Result query={history}>{periods=><><Section title="Employment periods" flush><Table brief rows={periods} columns={{joining_date:'Joined',separation_date:'Left',source:'Official reference'}}/></Section>{action.feedback}
    {own?<Independent what="change your employment"/>:<>{periods.some(p=>p.active)?<details className="fold"><summary>Record that this person has left</summary><p>Sign-in stops and current roles end. Verified certificates and their credit are kept.</p>
        <Form fields={[{key:'effectiveDate',label:'Effective separation date',type:'date',half:true},{key:'reason',label:'Official reference and reason'}]} danger label="Record separation" busy={action.busy} submit={async form=>{if(await confirm({title:'End employment for '+person.name+'?',text:'They lose access to AKUS and their current roles end.',action:'Record separation',danger:true}))return action.run('/staff/'+id+'/separation','POST',{...Object.fromEntries(form),expectedVersion:person.version},undefined,'Separation recorded.');}}/></details>
      :periods.some(p=>!p.separation_date)?<Notice tone="info">An employment period is scheduled.</Notice>
      :<Section title="Record rejoining"><Result query={departments}>{rows=><Form busy={action.busy} label="Add employment period" fields={[{key:'joiningDate',label:'New joining date',type:'date',half:true},{key:'departmentId',label:'Department',type:'select',half:true,options:rows.filter(r=>!r.archived).map(r=>({value:r.id,label:r.name}))},{key:'role',label:'Role on rejoining',type:'select',half:true,value:'FACULTY',options:roles},{key:'source',label:'Official reappointment reference'}]} submit={form=>action.run('/staff/'+id+'/employment','POST',Object.fromEntries(form),undefined,'Rejoining recorded.')}/>}</Result></Section>}
      {periods.map(period=><details key={period.id+'-'+period.version} className="fold"><summary>Correct dates for the period beginning {when(period.joining_date)}</summary><p>Use the official record. AKUS works out the requirements again and keeps earlier decisions.</p>
        <Form label="Save corrected dates" busy={action.busy} fields={[{key:'joiningDate',label:'Corrected joining date',type:'date',half:true,value:period.joining_date},...(period.separation_date?[{key:'separationDate',label:'Corrected separation date',type:'date' as const,half:true,value:period.separation_date}]:[]),{key:'source',label:'Official source and reason for the date correction',type:'textarea'}]}
          submit={f=>action.run('/employment-periods/'+period.id,'PATCH',{joiningDate:f.get('joiningDate'),separationDate:f.get('separationDate'),source:f.get('source'),expectedVersion:period.version},undefined,'Employment dates corrected.')}/></details>)}</>}</>}</Result>}</StaffFrame>;
}
const sections={
  departments:{title:'Departments over time',path:'department-history',columns:{department:'Department',start_date:'From',end_date:'Until',source:'Official source'},empty:'No department is recorded.'},
  appointments:{title:'Roles over time',path:'appointments',columns:{role:'Role',start_date:'From',end_date:'Ends before',source:'Official source'},empty:'No role has been recorded.'},
  teaching:{title:'Teaching over time',path:'teaching',columns:{name:'Subject',start_date:'From',end_date:'Until',source:'Official source'},empty:'No teaching has been recorded.'}
};
export type StaffSection=keyof typeof sections;
export function StaffHistory({section}:{section:StaffSection}){
  const {id}=useParams(),spec=sections[section],query=useData('/staff/'+id+'/'+spec.path),{user}=useWorkspace(),add=user.id===id?null:section==='appointments'?['/admin/appointments/new?staff='+id,'Give a role']:section==='teaching'?['/admin/teaching-assignments/new?staff='+id,'Add teaching']:section==='departments'?['/admin/staff/'+id+'/transfer','Move to another department']:null;
  return <StaffFrame>{()=><Section title={spec.title} flush action={add&&<WLink className="button" to={add[0]}>{add[1]}</WLink>}><Result query={query}>{rows=><Table brief rows={rows} columns={spec.columns} empty={spec.empty} link={section==='departments'?undefined:r=>'/admin/'+(section==='teaching'?'teaching-assignments':'appointments')+'/'+r.id}/>}</Result></Section>}</StaffFrame>;
}
export function StaffChanges(){
  const {id}=useParams(),query=useData('/audit/resources/staff/'+id);
  return <StaffFrame>{()=><Section title="Changes to this record"><Result query={query}>{rows=><Timeline rows={rows}/>}</Result></Section>}</StaffFrame>;
}
/** The Google account a person signs in with, and how to unlink it. */
function GoogleLink(){
  const {id}=useParams(),query=useData<Row>('/admin/identity-links/'+id),action=useAction(),confirm=useConfirm(),{user}=useWorkspace();
  return <><Result query={query}>{s=>s.bound_at?<><Section title="Linked Google account"><Lines items={[['Google account',s.bound_email],['First sign-in',when(s.bound_at)],['Official email now',s.official_email]]}/></Section>
      {id===user.id?<Notice tone="info">Another Admin must review changes to your own Google account.</Notice>:<details className="fold"><summary>Unlink this Google account</summary><p>Do this when the college email changes or the wrong account was linked. The person is signed out and links again at the next sign-in.</p><Form fields={[{key:'reason',label:'Reason and how you checked their identity',type:'textarea'}]} busy={action.busy} danger label="Unlink Google account" submit={async f=>{
        if(await confirm({title:'Unlink the Google account of '+s.name+'?',text:'They are signed out everywhere and must sign in again.',action:'Unlink account',danger:true}))return action.run('/admin/identity-links/'+id+'/reset','POST',{expectedVersion:s.version,reason:f.get('reason')},undefined,'The Google account is unlinked.');}}/></details>}</>
    :<Empty title="No Google account is linked yet.">It links by itself when this person first signs in as {s.official_email}.</Empty>}</Result>{action.feedback}</>;
}
export function StaffGoogle(){return <StaffFrame>{()=><GoogleLink/>}</StaffFrame>;}
export function GoogleAccounts(){
  const query=useData('/admin/identity-links'),staff=useData('/staff'),home=new Map((staff.data??[]).map(r=>[r.id,r.department]));
  return <Page title="Google accounts" about="Each person’s Google account is linked when they first sign in."><Result query={query}>{links=>{const rows:Row[]=links.map(r=>({...r,department:home.get(r.id)??null,linked:r.bound_at?'Linked':'Not signed in yet'}));return <ByDepartment rows={rows}>{department=><Table rows={chosenRows(rows,department)} filters={{linked:'Sign-in'}} columns={{name:{label:'Name',render:r=><Titled title={r.name} note={r.employee_id}/>,text:r=>r.name+' '+r.employee_id},official_email:'Official email',linked:{label:'Sign-in',render:r=><Badge value={r.bound_at?'VERIFIED':'NONE'} label={r.linked}/>},bound_at:'First sign-in'}} link={r=>'/admin/identity-links/'+r.id}/>}</ByDepartment>;}}</Result></Page>;
}
