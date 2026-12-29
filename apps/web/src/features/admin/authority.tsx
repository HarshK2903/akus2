import {useNavigate,useParams,useSearchParams} from 'react-router';
import type {Row} from '../../lib/api.ts';
import {staffChoices} from '../../lib/directory.ts';
import {onDay,when,words} from '../../lib/format.ts';
import {useData,useWorkspace,yearPath} from '../../lib/workspace.ts';
import {useAction} from '../../components/action.tsx';
import {useConfirm} from '../../components/Dialog.tsx';
import {Empty,Result} from '../../components/Feedback.tsx';
import {Form,type Field} from '../../components/Form.tsx';
import {WLink} from '../../components/Nav.tsx';
import {Page,Section,Split} from '../../components/Page.tsx';
import {Lines} from '../../components/Record.tsx';
import {Avatar,Badge} from '../../components/Status.tsx';
import {Table,Titled} from '../../components/Table.tsx';
import {ByDepartment,chosenRows} from '../by-department.tsx';

const roles=['FACULTY','DRC_HEAD','HOD','PRINCIPAL','ADMIN'].map(value=>({value,label:words(value)})),departmental=['FACULTY','DRC_HEAD','HOD'];
const delegable:Record<string,string>={APPLICATION:'Decide applications, withdrawals and prior attempts',CERTIFICATE:'Verify and correct certificates',EXTENSION:'Decide deadline extensions',QUOTA:'Set seat limits',CORRECTION:'Recommend record corrections',SEPARATION:'Decide seats of staff who left'};
/** Whether an authority applies today. Dates come from the institutional calendar. */
export function authorityState(r:Row){return r.revoked_at||r.end_date&&r.end_date<=r.institutional_date?'Ended':r.start_date>r.institutional_date?'Scheduled':'Current';}
const person=(r:Row)=><Titled title={r.staff_name} note={r.employee_id}/>;
const rolesInOrder=['PRINCIPAL','ADMIN','HOD','DRC_HEAD','FACULTY'];
export function Authorities({delegated=false}:{delegated?:boolean}){
  const path=delegated?'delegations':'appointments',query=useData('/'+path);
  return <Page title={delegated?'Acting HoD':'Role appointments'} about={delegated?'Hand over a HoD’s work for a set period, such as leave.':'Who holds each role, and from when.'} action={<WLink className="button primary" to={'/admin/'+path+'/new'}>{delegated?'Appoint an acting HoD':'New appointment'}</WLink>}><Result query={query}>{all=><ByDepartment rows={all}>{department=><Table rows={[...chosenRows(all,department)].sort((a,b)=>rolesInOrder.indexOf(a.role)-rolesInOrder.indexOf(b.role)).map(r=>({...r,state:authorityState(r)}))} filters={delegated?{state:'State'}:{role:'Role',state:'State'}} link={r=>'/admin/'+path+'/'+r.id}
    columns={delegated?{staff_name:{label:'Acting HoD',render:person,text:r=>r.staff_name},head_name:'Acting for',...(!department&&{department_name:'Department'}),state:'State',start_date:'From',end_date:'Ends before'}:{staff_name:{label:'Name',render:person,text:r=>r.staff_name+' '+r.employee_id},role:'Role',...(!department&&{department_name:'Department'}),state:'State',start_date:'From',end_date:'Ends before'}}
    empty={delegated?'Nobody is acting for a HoD. Use this when a HoD is away.':'No appointments have been recorded. Choose a staff member and give them a role.'}/>}</ByDepartment>}</Result></Page>;
}
export function NewAuthority({delegated=false}:{delegated?:boolean}){
  const [params]=useSearchParams(),navigate=useNavigate(),{user,year}=useWorkspace(),path=delegated?'delegations':'appointments',staff=useData('/staff'),departments=useData('/departments',!delegated),appointments=useData('/appointments',delegated),action=useAction();
  const pending=[staff,delegated?appointments:departments].find(query=>!query.isSuccess),people=(staff.data??[]).filter(r=>r.employed!==false&&r.id!==user.id),heads=(appointments.data??[]).filter(r=>r.role==='HOD'&&(!r.end_date||r.end_date>r.institutional_date));
  const pick=(key:string,label:string,rows:Row[],text:(r:Row)=>string,extra:Partial<Field>={}):Field=>({key,label,type:'select',options:rows.map(r=>({value:r.id,label:text(r)})),...extra}),person=(key:string,label:string,value?:string):Field=>({key,label,type:'select',options:staffChoices(people),value});
  const fields:Field[]=[...(delegated?[pick('appointmentId','Delegating HoD appointment',heads,r=>r.staff_name+' · '+r.department_name+' · since '+when(r.start_date)),person('delegateId','Acting HoD')]
    :[person('staffId','Staff member',params.get('staff')??undefined),{key:'role',label:'Role',type:'select' as const,half:true,options:roles,value:params.get('role')??undefined},pick('departmentId','Department',(departments.data??[]).filter(d=>!d.archived),r=>r.name,{half:true,value:(departments.data??[]).find(d=>d.name===params.get('department'))?.id,when:v=>departmental.includes(String(v.role))})]),
    {key:'startDate',label:'Effective from',type:'date',half:true},{key:'endDate',label:'Ends before',type:'date',half:true,required:delegated,help:'The authority stops at the start of this day.'},{key:'reason',label:'Authorization reference and reason'},
    ...(delegated?Object.entries(delegable).map(([key,label],i):Field=>({key,label,type:'checkbox',required:false,section:i?undefined:'What the acting HoD may do'})):[])];
  return <Page title={delegated?'Appoint an acting HoD':'New appointment'}>{pending?<Result query={pending}>{()=>null}</Result>:!people.length||delegated&&!heads.length?<Empty title={delegated?'A HoD and another staff member are needed first.':'Add the person to the staff directory first.'} action={<WLink className="button primary" to={delegated?'/admin/appointments':'/admin/staff'}>{delegated?'Review appointments':'Staff directory'}</WLink>}/>
    :<Split side={<Section title="Good to know"><ul className="points">{(delegated?['The acting HoD decides only what you select, only on these dates.','The HoD keeps every other matter.','Nobody can decide their own case.']:['A department has one HoD and one DRC Head at a time.','End the current appointment before you record a successor.','A DRC Head keeps the Faculty role as well.']).map(text=><li key={text}>{text}</li>)}</ul></Section>}><Section><Form fields={fields} busy={action.busy} label="Record authority" cancel={{to:'/admin/'+path}} submit={f=>{
      const body=delegated?{appointmentId:f.get('appointmentId'),delegateId:f.get('delegateId'),startDate:f.get('startDate'),endDate:f.get('endDate'),actions:Object.keys(delegable).filter(k=>f.has(k)),reason:f.get('reason')}:{role:f.get('role'),departmentId:f.get('departmentId')||null,startDate:f.get('startDate'),endDate:f.get('endDate')||null,source:f.get('reason')};
      return action.run(delegated?'/delegations':'/staff/'+f.get('staffId')+'/appointments','POST',body,()=>void navigate(yearPath('/admin/'+path,year)),'Authority recorded.');}}/>{action.feedback}</Section></Split>}</Page>;
}
export function AuthorityRecord({delegated=false}:{delegated?:boolean}){
  const {user}=useWorkspace(),{id}=useParams(),path='/'+(delegated?'delegations':'appointments')+'/'+id,query=useData<Row>(path),action=useAction(),confirm=useConfirm(),r=query.data;
  return <Page kicker={delegated?'Acting HoD':'Role appointment'} title={r?.staff_name??'Appointment'} icon={r&&<Avatar name={r.staff_name} large/>} about={r&&<><WLink to={'/admin/staff/'+r.staff_id}>Open the staff record</WLink> · {r.employee_id}</>}
    facts={r&&[r.department_name&&{label:'Department',value:r.department_name},delegated&&{label:'Acting for',value:r.head_name},{label:'From',value:when(r.start_date)},{label:'Ends before',value:r.end_date?when(r.end_date):'No end date'},r.revoked_at&&{label:'Ended early on',value:onDay(r.revoked_at)}]} status={r&&<>{!delegated&&<span className="badge info">{words(r.role)}</span>}<Badge value={authorityState(r)}/></>}><Result query={query}>{r=><><Section title={delegated?'What they may do':'Official record'}>{delegated&&<ul className="points">{String(r.actions).replace(/[{}"]/g,'').split(',').filter(Boolean).map(a=><li key={a}>{delegable[a.trim()]??words(a)}</li>)}</ul>}<Lines items={[['Official record',r.source??r.reason]]}/></Section>
    {r.staff_id!==user.id&&!r.revoked_at&&(!r.end_date||r.end_date>r.institutional_date)&&<details className="fold"><summary>End this authority</summary><p>It stops today. Earlier decisions stay on record.</p><Form danger busy={action.busy} label="End authority" fields={[{key:'reason',label:'Reason and official source'}]} submit={async f=>{if(await confirm({title:'End this authority?',text:r.staff_name+' loses it today.',action:'End authority',danger:true}))return action.run(path+'/revoke','POST',{reason:f.get('reason')},undefined,'Authority ended.');}}/></details>}{action.feedback}</>}</Result></Page>;
}
