import {useState} from 'react';
import {useParams} from 'react-router';
import {Page,Result,Table,Details,WLink,Form,useData,useAction,type Row} from './ui.tsx';

const staffSections={
 departments:{title:'Department history',path:'department-history',columns:{department:'Department',start_date:'Effective from',end_date:'End',source:'Official source'}},
 appointments:{title:'Appointment history',path:'appointments',columns:{role:'Role',start_date:'Effective from',end_date:'Exclusive end',source:'Official source'}},
 teaching:{title:'Official teaching allocations',path:'teaching',columns:{name:'Subject',start_date:'Effective from',end_date:'End',source:'Official source'}},
 audit:{title:'Staff record audit',path:'audit',columns:{event:'Action',actor_role:'Acting role',reason:'Reason',recorded_at:'Recorded'}}
};
export type StaffSection=keyof typeof staffSections;
export function StaffHistory({section}:{section:StaffSection}){
 const {id}=useParams(),spec=staffSections[section],q=useData(section==='audit'?'/audit/resources/staff/'+id:'/staff/'+id+'/'+spec.path);
 return <Page title={spec.title}><WLink to={'/admin/staff/'+id}>Staff record</WLink><Result query={q}>{rows=><Table rows={rows} columns={spec.columns} link={section==='teaching'||section==='appointments'?r=>'/admin/'+(section==='teaching'?'teaching-assignments':'appointments')+'/'+r.id:undefined}/>}</Result></Page>;
}
export function Appointment({delegated=false}:{delegated?:boolean}){
 const {id}=useParams(),path='/'+(delegated?'delegations':'appointments')+'/'+id,q=useData<Row>(path),a=useAction();
 return <Page title={delegated?'Delegation record':'Appointment record'}><Result query={q}>{r=><><Details row={r} fields={{staff_id:'Staff record',role:'Authority',start_date:'Start date',end_date:'Exclusive end',source:'Official record',actions:'Delegated actions',reason:'Delegation reference',revoked_at:'Revoked'}}/><WLink to={'/admin/staff/'+r.staff_id}>Staff details</WLink>{!r.revoked_at&&<Form busy={a.busy} label="Revoke authority" fields={[{key:'reason',label:'Revocation reason and source'}]} submit={f=>{if(confirm('End this authority?'))return a.run(path+'/revoke','POST',{reason:f.get('reason')});}}/>}{a.feedback}</>}</Result></Page>;
}
export function SetupChecklist(){
 const q=useData<Row>('/admin/setup');
 return <Page title="Institutional setup readiness"><Result query={q}>{r=><Details row={r} fields={{departments:'Active departments',active_years:'Active academic years',employed_staff:'Current staff',subjects:'Registered subjects',drc_appointments:'Current DRC appointments',hod_appointments:'Current HoD appointments',quota_policies:'Department quotas for the active year'}}/>}</Result></Page>;
}
export function ProviderRecords({history=false}:{history?:boolean}){
 const {id}=useParams(),q=useData(history?'/offerings/'+id+'/metadata-history':'/courses');
 return <Page title={history?'Provider metadata history':'Provider course records'}><Result query={q}>{rows=>history?<Table rows={rows.map(r=>({...r,...r.metadata}))} columns={{version:'Version',title:'Retrieved title',durationWeeks:'Weeks',category:'Category',source:'Provider source',retrieved_at:'Retrieved'}}/>:<Table rows={rows} columns={{provider:'Provider',external_id:'Offering',title:'Course',metadata_version:'Metadata version'}} link={r=>'/admin/providers/offerings/'+r.id+'/history'}/>}</Result></Page>;
}
export function Reconciliation(){
 const a=useAction(),[outcome,setOutcome]=useState(''),q=useData('/admin/operations/work-items');
 return <Page title="Reconciliation"><Form fields={[{key:'reason',label:'Reason for this check'}]} label="Process due work" busy={a.busy} submit={f=>a.run('/admin/operations/reconcile','POST',{reason:f.get('reason')},r=>setOutcome(r.outcome))}/>{a.feedback}{outcome&&<p role="status">Job result · {outcome.toLowerCase()}</p>}<Result query={q}>{rows=><Table rows={rows} columns={{status:'Job status',attempts:'Attempts',last_safe_error:'Last error',available_at:'Next eligible time',completed_at:'Completed'}}/>}</Result></Page>;
}
export function AdminNotifications(){
 const q=useData('/notifications');
 return <Page title="Administrative notifications"><Result query={q}>{rows=><Table rows={rows} columns={{message:'Message',created_at:'Received',read_at:'Read'}} link={r=>'/app/notifications/'+r.id}/>}</Result></Page>;
}

export function YearConfiguration(){
 const {id}=useParams(),q=useData<Row>('/academic-years/'+id),a=useAction();
 return <Page title="Academic year configuration"><Result query={q}>{r=><><Details row={r} fields={{start_date:'Starts',end_date:'Ends',buffer_months:'Buffer in months',status:'Year status'}}/>{r.status==='PLANNED'&&!r.activation_authorized_at?<Form busy={a.busy} label="Save year configuration" fields={[{key:'months',label:'Authorized buffer in calendar months',type:'number',min:0,value:String(r.buffer_months)},{key:'reason',label:'Authorization reference'}]} submit={f=>a.run('/academic-years/'+id+'/configuration','PATCH',{bufferMonths:Number(f.get('months')),reason:f.get('reason'),expectedVersion:r.version})}/>:<p>This configuration has been authorized. Review an individual extension request for eligible outstanding participation.</p>}</>}</Result>{a.feedback}</Page>;
}
export function InstitutionSettings(){
 const q=useData<Row>('/admin/operations/status');
 return <Page title="Institutional settings"><Result query={q}>{r=><Details row={r} fields={{scheduler:'Scheduled processing enabled',timeZone:'Institutional time zone',uploadLimit:'Evidence limit (MB)',googleConfigured:'Google client credentials configured'}}/>}</Result><WLink to="/admin/academic-years">Manage academic year configuration</WLink></Page>;
}
