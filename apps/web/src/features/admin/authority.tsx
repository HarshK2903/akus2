import {useNavigate,useParams} from 'react-router';
import type {Row} from '../../lib/api.ts';
import {when,words} from '../../lib/format.ts';
import {useData,useWorkspace,yearPath} from '../../lib/workspace.ts';
import {useAction} from '../../components/action.tsx';
import {useConfirm} from '../../components/Dialog.tsx';
import {Empty,Result} from '../../components/Feedback.tsx';
import {Form,type Field} from '../../components/Form.tsx';
import {WLink} from '../../components/Nav.tsx';
import {Details,Page,Section,Split} from '../../components/Page.tsx';
import {Badge} from '../../components/Status.tsx';
import {Table,Titled} from '../../components/Table.tsx';

const roles=['FACULTY','DRC_HEAD','HOD','PRINCIPAL','ADMIN'].map(value=>({value,label:words(value)})),departmental=['FACULTY','DRC_HEAD','HOD'];
const delegable:Record<string,string>={APPLICATION:'Decide applications, withdrawals and prior attempts',CERTIFICATE:'Verify and correct certificates',EXTENSION:'Decide deadline extensions',QUOTA:'Set seat limits',CORRECTION:'Recommend record corrections',SEPARATION:'Decide seats of staff who left'};
/** Whether an authority applies today. Dates come from the institutional calendar. */
export function authorityState(r:Row){return r.revoked_at||r.end_date&&r.end_date<=r.institutional_date?'Ended':r.start_date>r.institutional_date?'Scheduled':'Current';}
const person=(r:Row)=><Titled title={r.staff_name} note={r.employee_id}/>;
export function Authorities({delegated=false}:{delegated?:boolean}){
  const path=delegated?'delegations':'appointments',query=useData('/'+path);
  return <Page title={delegated?'Acting HoD':'Role appointments'} about={delegated?'Hand over a HoD’s work for a set period, such as leave.':'Who holds each role, and from when.'} action={<WLink className="button primary" to={'/admin/'+path+'/new'}>{delegated?'Appoint an acting HoD':'New appointment'}</WLink>}><Result query={query}>{rows=><Table rows={rows.map(r=>({...r,state:authorityState(r)}))} filters={delegated?{state:'State'}:{role:'Role',department_name:'Department',state:'State'}} link={r=>'/admin/'+path+'/'+r.id}
    columns={delegated?{staff_name:{label:'Acting HoD',render:person,text:r=>r.staff_name},head_name:'Acting for',department_name:'Department',state:'State',start_date:'From',end_date:'Ends before'}:{staff_name:{label:'Name',render:person,text:r=>r.staff_name+' '+r.employee_id},role:'Role',department_name:'Department',state:'State',start_date:'From',end_date:'Ends before'}}
    empty={delegated?'Nobody is acting for a HoD. Use this when a HoD is away.':'No appointments have been recorded. Choose a staff member and give them a role.'}/>}</Result></Page>;
}
export function NewAuthority({delegated=false}:{delegated?:boolean}){
  const navigate=useNavigate(),{user,year}=useWorkspace(),path=delegated?'delegations':'appointments',staff=useData('/staff'),departments=useData('/departments',!delegated),appointments=useData('/appointments',delegated),action=useAction();
  const pending=[staff,delegated?appointments:departments].find(query=>!query.isSuccess),people=(staff.data??[]).filter(r=>r.employed!==false&&r.id!==user.id),heads=(appointments.data??[]).filter(r=>r.role==='HOD'&&(!r.end_date||r.end_date>r.institutional_date));
  const pick=(key:string,label:string,rows:Row[],text:(r:Row)=>string,extra:Partial<Field>={}):Field=>({key,label,type:'select',options:rows.map(r=>({value:r.id,label:text(r)})),...extra}),name=(r:Row)=>r.name+' · '+r.employee_id;
  const fields:Field[]=[...(delegated?[pick('appointmentId','Delegating HoD appointment',heads,r=>r.staff_name+' · '+r.department_name+' · since '+when(r.start_date)),pick('delegateId','Acting HoD',people,name)]
    :[pick('staffId','Staff member',people,name),{key:'role',label:'Role',type:'select' as const,half:true,options:roles},pick('departmentId','Department',(departments.data??[]).filter(d=>!d.archived),r=>r.name,{half:true,when:v=>departmental.includes(String(v.role))})]),
    {key:'startDate',label:'Effective from',type:'date',half:true},{key:'endDate',label:'Ends before',type:'date',half:true,required:delegated,help:'The authority stops at the start of this day.'},{key:'reason',label:'Authorization reference and reason'},
    ...(delegated?Object.entries(delegable).map(([key,label],i):Field=>({key,label,type:'checkbox',required:false,section:i?undefined:'What the acting HoD may do'})):[])];
  return <Page title={delegated?'Appoint an acting HoD':'New appointment'}>{pending?<Result query={pending}>{()=>null}</Result>:!people.length||delegated&&!heads.length?<Empty title={delegated?'A HoD and another staff member are needed first.':'Add the person to the staff directory first.'} action={<WLink className="button primary" to={delegated?'/admin/appointments':'/admin/staff'}>{delegated?'Review appointments':'Staff directory'}</WLink>}/>
    :<Split side={<Section title="Good to know"><ul className="points">{(delegated?['The acting HoD decides only what you select, only on these dates.','The HoD keeps every other matter.','Nobody can decide their own case.']:['A department has one HoD and one DRC Head at a time.','End the current appointment before you record a successor.','A DRC Head keeps the Faculty role as well.']).map(text=><li key={text}>{text}</li>)}</ul></Section>}><Section><Form fields={fields} busy={action.busy} label="Record authority" cancel={{to:'/admin/'+path}} submit={f=>{
      const body=delegated?{appointmentId:f.get('appointmentId'),delegateId:f.get('delegateId'),startDate:f.get('startDate'),endDate:f.get('endDate'),actions:Object.keys(delegable).filter(k=>f.has(k)),reason:f.get('reason')}:{role:f.get('role'),departmentId:f.get('departmentId')||null,startDate:f.get('startDate'),endDate:f.get('endDate')||null,source:f.get('reason')};
      return action.run(delegated?'/delegations':'/staff/'+f.get('staffId')+'/appointments','POST',body,()=>void navigate(yearPath('/admin/'+path,year)),'Authority recorded.');}}/>{action.feedback}</Section></Split>}</Page>;
}
export function AuthorityRecord({delegated=false}:{delegated?:boolean}){
  const {user}=useWorkspace(),{id}=useParams(),path='/'+(delegated?'delegations':'appointments')+'/'+id,query=useData<Row>(path),action=useAction(),confirm=useConfirm(),r=query.data;
  return <Page kicker={delegated?'Acting HoD':'Role appointment'} title={r?.staff_name??'Appointment'} about={r&&[r.employee_id,r.department_name].filter(Boolean).join(' · ')} status={r&&<>{!delegated&&<span className="badge info">{words(r.role)}</span>}<Badge value={authorityState(r)}/></>}><Result query={query}>{r=><><Section title="Recorded authority"><Details row={r} fields={{...(delegated&&{head_name:'Acting for'}),start_date:'From',end_date:{label:'Ends before',value:r.end_date?when(r.end_date):'No end date'},...(delegated?{actions:'May do',reason:'Reference'}:{source:'Official record'}),...(r.revoked_at&&{revoked_at:'Ended early on'})}}/><WLink to={'/admin/staff/'+r.staff_id}>Open the staff record</WLink></Section>
    {r.staff_id!==user.id&&!r.revoked_at&&(!r.end_date||r.end_date>r.institutional_date)&&<details className="fold"><summary>End this authority</summary><p>It stops today. Earlier decisions stay on record.</p><Form danger busy={action.busy} label="End authority" fields={[{key:'reason',label:'Reason and official source'}]} submit={async f=>{if(await confirm({title:'End this authority?',text:r.staff_name+' loses it today.',action:'End authority',danger:true}))return action.run(path+'/revoke','POST',{reason:f.get('reason')},undefined,'Authority ended.');}}/></details>}{action.feedback}</>}</Result></Page>;
}
