import {useParams} from 'react-router';
import type {Row} from '../lib/api.ts';
import {when,words} from '../lib/format.ts';
import {useData,useWorkspace} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {useConfirm} from '../components/Dialog.tsx';
import {Empty,Notice,Result} from '../components/Feedback.tsx';
import {Form,type Field,type Option} from '../components/Form.tsx';
import {WLink} from '../components/Nav.tsx';
import {Details,Page,Section,Split,type FactValue} from '../components/Page.tsx';
import {Avatar,Badge} from '../components/Status.tsx';
import {Table,Titled,type Columns} from '../components/Table.tsx';
import {NextCase} from './next-case.tsx';

const person={label:'Faculty member',render:(r:Row)=><Titled title={r.applicant} note={r.employee_id}/>,text:(r:Row)=>[r.applicant,r.employee_id].join(' ')};
type Spec={endpoint:string,title:string,one:string,about:string,columns:Columns,facts:Record<string,FactValue>,empty:string,choices:Option[]};
const queues={
  'prior-outcomes':{endpoint:'/prior-outcome-reviews',title:'Prior attempts',one:'Prior attempt',about:'Confirm how an earlier attempt ended before the faculty member takes the course again.',
    columns:{title:'Course',applicant:person,claim:'Reported outcome',status:'Review',created_at:'Requested'},facts:{claim:'Reported outcome',source:'Official source',created_at:'Requested'},empty:'No earlier attempt is waiting for review.',
    choices:[{value:'VERIFIED_FAILURE',label:'Did not pass',help:'They can take the course again.'},{value:'VERIFIED_UNCERTIFIED',label:'Ended without a certificate',help:'They can take the course again.'},{value:'VERIFIED_CERTIFICATE',label:'A certificate was earned',help:'The course cannot be repeated. Needs the official link.'},{value:'REJECTED',label:'Reject the request',help:'The evidence does not support it.',tone:'bad'}]},
  withdrawals:{endpoint:'/withdrawal-reviews',title:'Withdrawals',one:'Withdrawal',about:'Someone withdrew after enrolling. Decide what happens to the seat.',
    columns:{title:'Course',applicant:person,requested_on:'Withdrew on',status:'Review'},facts:{requested_on:'Withdrew on',declared_enrollment:'Enrolled on',commencement_at_request:'Course start at that time'},empty:'No withdrawal needs a seat decision.',
    choices:[{value:'RELEASE',label:'Release the seat',help:'Another person can use it.',tone:'good'},{value:'RETAIN',label:'Keep the seat as used',help:'The course had started.'}]},
  integrity:{endpoint:'/integrity-reviews',title:'Repeated courses',one:'Repeated course',about:'An earlier certificate conflicts with a newer application for the same course.',
    columns:{title:'Course',applicant:person,status:'Review'},facts:{},empty:'No course records conflict.',
    choices:[{value:'INVALIDATE',label:'Cancel the newer application',help:'It closes and its seat is released.',tone:'bad'},{value:'UPHOLD',label:'Keep the newer application',help:'Only after the earlier conflict is resolved.'}]},
  'separation-cases':{endpoint:'/separation-cases',title:'Staff who left',one:'Seat after separation',about:'Decide whether the seat of a person who left is released or stays used.',
    columns:{title:'Course',applicant:person,separation_date:'Left on',status:'Review'},facts:{separation_date:'Left on'},empty:'No seat needs a decision.',
    choices:[{value:'RELEASE',label:'Release the seat',help:'Another person can use it.',tone:'good'},{value:'RETAIN',label:'Keep the seat as used',help:'The course had started.'}]},
  'profile-requests':{endpoint:'/profile-change-requests',title:'Record corrections',one:'Record correction',about:'The HoD recommends a correction, then Admin applies it from the official source.',
    columns:{applicant:{...person,label:'Staff member'},field:'What to correct',new_value:'Requested value',status:'Status',created_at:'Requested'},facts:{field:'What to correct',old_value:'Value now',new_value:'Requested value',effective_date:'Effective from',source:'Official source',created_at:'Requested'},empty:'No correction has been requested.',choices:[]}
} satisfies Record<string,Spec>;
export type Queue=keyof typeof queues;
export const queueKinds=Object.keys(queues) as Queue[];
export function CaseQueue({kind,office}:{kind:Queue,office:'hod'|'admin'}){
  const spec:Spec=queues[kind],query=useData(spec.endpoint),{id}=useParams(),list='/'+office+'/'+kind,row=id?query.data?.find(r=>r.id===id):undefined;
  if(!id)return <Page title={spec.title} about={spec.about}><Result query={query}>{rows=><Table rows={rows} columns={spec.columns} filters={{status:'Review'}} link={r=>list+'/'+r.id} empty={spec.empty}/>}</Result></Page>;
  return <Page kicker={spec.one} title={row?kind==='profile-requests'?words(row.field)+' of '+row.applicant:row.title:spec.one} status={row&&<Badge value={row.status}/>}><Result query={query}>{()=>row?<CaseDecision key={id} kind={kind} row={row} office={office}/>:<Empty title="This case is not available to you." action={<WLink className="button" to={list}>Return to the list</WLink>}/>}</Result></Page>;
}
function CaseDecision({kind,row,office}:{kind:Queue,row:Row,office:'hod'|'admin'}){
  const action=useAction(),confirm=useConfirm(),{user}=useWorkspace(),spec:Spec=queues[kind],admin=office==='admin',correction=kind==='profile-requests';
  // A department, employment or teaching correction is applied on its own page first, then linked here.
  const relational=correction&&admin&&row.status==='PENDING_ADMIN'&&['department','teaching','employment'].includes(row.field),changes=useData('/profile-change-requests/'+row.id+'/official-changes',relational);
  const choices:Option[]=correction?[{value:'APPROVE',label:admin?'Apply the correction':'Recommend the correction',help:admin?'The official record changes.':'Admin applies it next.',tone:'good'},{value:'REJECT',label:'Reject the request',help:'The record stays as it is.',tone:'bad'}]:spec.choices;
  const fields:Field[]=[{key:'decision',label:'Decision',type:'choice',options:choices},
    ...(kind==='withdrawals'?[{key:'commencement',label:'Confirmed course commencement',type:'date' as const,value:row.commencement_at_request,help:'The day the course started.'}]:[]),
    ...(kind==='prior-outcomes'?[{key:'verificationUrl',label:'Official verification URL for a certified outcome',type:'url' as const,when:(v:Record<string,unknown>)=>v.decision==='VERIFIED_CERTIFICATE'}]:[]),
    ...(relational?[{key:'change',label:'Official change to apply to this request',type:'select' as const,when:(v:Record<string,unknown>)=>v.decision!=='REJECT',options:(changes.data??[]).map(e=>({value:e.event_id,label:words(e.event)+' · '+e.reason+' · '+when(e.recorded_at)}))}]:[]),
    {key:'reason',label:'Decision reason and evidence reference',type:'textarea'}];
  const permitted=row.staff_id!==user.id&&(correction?row.status===(admin?'PENDING_ADMIN':'PENDING_HOD'):kind==='prior-outcomes'?row.status!=='REJECTED':row.status==='PENDING');
  const waiting=permitted?'':row.staff_id===user.id?'Another authorized person must decide your own case.':correction&&row.status==='PENDING_HOD'?'Waiting for the HoD’s recommendation.':correction&&row.status==='PENDING_ADMIN'&&!admin?'You recommended this correction. Admin applies it next.':'';
  return <>{!permitted&&action.feedback}{waiting&&<Notice tone="info">{waiting}</Notice>}{!permitted&&<NextCase prefix={'/'+office+'/'+kind+'/'}/>}
    <Split sticky={permitted} side={permitted&&<Section title="Your decision" className="decision"><Form busy={action.busy} label="Record decision" fields={fields} submit={async form=>{
      const value=form.get('decision'),input:Row={reason:form.get('reason'),expectedVersion:row.version};
      if(kind==='integrity')input.uphold=value==='UPHOLD';
      if(kind==='withdrawals')input.commencement=form.get('commencement');
      if(kind==='withdrawals'||kind==='separation-cases')input.release=value==='RELEASE';
      if(correction){input.approve=value==='APPROVE';if(relational&&input.approve&&form.get('change'))input.appliedEventId=form.get('change');}
      if(kind==='prior-outcomes'){input.outcome=value;if(form.get('verificationUrl'))input.officialVerificationUrl=form.get('verificationUrl');}
      if(!await confirm({title:'Record this decision?',text:'“'+(choices.find(c=>c.value===value)?.label??'')+'” takes effect at once and stays in the history.',action:'Record decision',danger:choices.find(c=>c.value===value)?.tone==='bad'}))return;
      return action.run(spec.endpoint+'/'+row.id+'/decision','POST',input,undefined,'Decision recorded.');
    }}/>{action.feedback}</Section>}>
      <Section title="The case" about={spec.about}><div className="person"><Avatar name={row.applicant}/><div><strong>{row.applicant}</strong><small>{row.employee_id}</small></div></div>
        <Details row={row} fields={{...spec.facts,...(row.basis!==undefined&&{basis:'Why it needs a decision'}),...(row.reason&&{reason:'Reason given'})}}/>
        {row.application_id&&!admin&&<WLink to={'/hod/applications/'+row.application_id}>Open the application</WLink>}</Section>
      {relational&&<Section title="First, change the official record"><ol className="numbered"><li>Open the {row.field} record and enter the authorized change.</li><li>Come back here and choose “Apply the correction”.</li><li>Select the change you made.</li></ol><WLink className="button" to={row.field==='teaching'?'/admin/teaching-assignments':'/admin/staff/'+row.staff_id+'/'+(row.field==='department'?'transfer':'employment')}>Open official {row.field} record</WLink>
        <Result query={changes}>{records=>records.length?null:<p className="muted">No matching official change has been recorded since this request.</p>}</Result></Section>}</Split></>;
}
