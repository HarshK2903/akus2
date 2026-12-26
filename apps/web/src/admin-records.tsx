import {useState} from 'react';
import {useParams} from 'react-router';
import {Page,Result,Table,Details,WLink,Form,useData,useAction,useWorkspace,type Row} from './ui.tsx';
import {words} from './format.tsx';

const staffSections={
 departments:{title:'Department history',path:'department-history',columns:{department:'Department',start_date:'Effective from',end_date:'End',source:'Official source'}},
 appointments:{title:'Appointment history',path:'appointments',columns:{role:'Role',start_date:'Effective from',end_date:'Exclusive end',source:'Official source'}},
 teaching:{title:'Official teaching allocations',path:'teaching',columns:{name:'Subject',start_date:'Effective from',end_date:'End',source:'Official source'}},
 audit:{title:'Staff record audit',path:'audit',columns:{event:'Action',actor:'By',actor_role:'Acting as',reason:'Reason',recorded_at:'Recorded'}}
};
/** Whether an authority applies today. Dates come from the institutional calendar. */
export function authorityState(r:Row){return r.revoked_at||r.end_date&&r.end_date<=r.institutional_date?'Ended':r.start_date>r.institutional_date?'Scheduled':'Current';}
export type StaffSection=keyof typeof staffSections;
export function StaffHistory({section}:{section:StaffSection}){
 const {id}=useParams(),spec=staffSections[section],q=useData(section==='audit'?'/audit/resources/staff/'+id:'/staff/'+id+'/'+spec.path);
 return <Page title={spec.title} action={<WLink to={'/admin/staff/'+id}>Staff record</WLink>}><Result query={q}>{rows=><Table brief rows={rows} columns={spec.columns} link={section==='teaching'||section==='appointments'?r=>'/admin/'+(section==='teaching'?'teaching-assignments':'appointments')+'/'+r.id:undefined}/>}</Result></Page>;
}
export function Appointment({delegated=false}:{delegated?:boolean}){
 const {user}=useWorkspace(),{id}=useParams(),path='/'+(delegated?'delegations':'appointments')+'/'+id,q=useData<Row>(path),a=useAction();
 return <Page title={delegated?'Delegation record':'Appointment record'}><Result query={q}>{r=><><Details row={{...r,state:authorityState(r)}} fields={delegated?{staff_name:'Acting HoD',employee_id:'Employee ID',department_name:'Department',head_name:'Acting for',state:'State',start_date:'Start date',end_date:'Ends before',actions:'Delegated actions',reason:'Delegation reference',revoked_at:'Revoked'}:{staff_name:'Staff member',employee_id:'Employee ID',department_name:'Department',role:'Authority',state:'State',start_date:'Start date',end_date:'Ends before',source:'Official record'}}/><WLink to={'/admin/staff/'+r.staff_id}>Staff details</WLink>{r.staff_id!==user.id&&!r.revoked_at&&(!r.end_date||r.end_date>r.institutional_date)&&<section><h2>End this authority</h2><p>It stops today. Earlier decisions stay on record.</p><Form danger busy={a.busy} label="Revoke authority" fields={[{key:'reason',label:'Revocation reason and source'}]} submit={f=>{if(confirm('End this authority?'))return a.run(path+'/revoke','POST',{reason:f.get('reason')},undefined,'Authority ended.');}}/></section>}{a.feedback}</>}</Result></Page>;
}
export function ProviderRecords({history=false}:{history?:boolean}){
 const {id}=useParams(),q=useData(history?'/offerings/'+id+'/metadata-history':'/courses');
 return <Page title={history?'Provider metadata history':'Provider course records'}><Result query={q}>{rows=>history?<Table rows={rows.map(r=>({...r,...r.metadata}))} columns={{version:'Version',title:'Retrieved title',durationWeeks:'Weeks',category:'Category',source:'Provider source',retrieved_at:'Retrieved'}}/>:<Table rows={rows} empty="No provider offerings have been retrieved. Course records appear when a faculty member imports an official preview." columns={{provider:'Provider',external_id:'Offering',title:'Course',metadata_version:'Metadata version'}} link={r=>'/admin/providers/offerings/'+r.id+'/history'}/>}</Result></Page>;
}
export function Reconciliation(){
 const a=useAction(),[outcome,setOutcome]=useState(''),q=useData('/admin/operations/work-items');
 return <Page title="Reconciliation"><Form fields={[{key:'reason',label:'Reason for this check'}]} label="Process due work" busy={a.busy} submit={f=>a.run('/admin/operations/reconcile','POST',{reason:f.get('reason')},r=>setOutcome(r.outcome),'Check finished.')}/>{a.feedback}{outcome&&<p role="status">Job result · {words(outcome).toLowerCase()}</p>}<Result query={q}>{rows=><Table rows={rows} columns={{status:'Job status',attempts:'Attempts',last_safe_error:'Last error',available_at:'Next eligible time',completed_at:'Completed'}}/>}</Result></Page>;
}
export function AdminNotifications(){
 const q=useData('/notifications');
 return <Page title="Administrative notifications"><Result query={q}>{rows=><Table rows={rows.map(r=>({...r,read_status:r.read_at?'Read':'Unread'}))} empty="No administrative notifications. Setup and review notices addressed to you will appear here." columns={{message:'Message',read_status:'Read status',created_at:'Received'}} link={r=>'/app/notifications/'+r.id}/>}</Result></Page>;
}

export function YearConfiguration(){
 const {id}=useParams(),q=useData<Row>('/academic-years/'+id),a=useAction();
 return <Page title="Academic year configuration"><Result query={q}>{r=><><Details row={r} fields={{start_date:'Starts',end_date:'Ends',buffer_months:'Buffer in months',status:'Year status'}}/>{r.status==='PLANNED'&&!r.activation_authorized_at?<Form busy={a.busy} label="Save year configuration" fields={[{key:'months',label:'Authorized buffer in calendar months',type:'number',min:0,value:String(r.buffer_months)},{key:'reason',label:'Authorization reference'}]} submit={f=>a.run('/academic-years/'+id+'/configuration','PATCH',{bufferMonths:Number(f.get('months')),reason:f.get('reason'),expectedVersion:r.version},undefined,'Year configuration saved.')}/>:<p>This configuration has been authorized. Review an individual extension request for eligible outstanding participation.</p>}</>}</Result>{a.feedback}</Page>;
}
export function InstitutionSettings(){
 const q=useData<Row>('/admin/operations/status');
 return <Page title="Institutional settings"><Result query={q}>{r=><Details row={r} fields={{scheduler:'Scheduled processing enabled',timeZone:'Institutional time zone',uploadLimit:'Evidence limit (MB)',googleConfigured:'Google sign-in configured'}}/>}</Result><WLink to="/admin/academic-years">Manage academic year configuration</WLink></Page>;
}
