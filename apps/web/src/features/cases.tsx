import {useParams} from 'react-router';
import {FileText} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import {daysBetween,onDay,plural,when,words} from '../lib/format.ts';
import type {Stage,Tone} from '../lib/journey.ts';
import {useData,useWorkspace} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {useConfirm} from '../components/Dialog.tsx';
import {Empty,Notice,Result} from '../components/Feedback.tsx';
import {Form,type Field,type Option} from '../components/Form.tsx';
import {Path,Timeline} from '../components/Journey.tsx';
import {WLink} from '../components/Nav.tsx';
import {Page,Section,Split,type Fact} from '../components/Page.tsx';
import {Findings,Lines,Opener,Said,ToDecision,Verdict,type Finding} from '../components/Record.tsx';
import {Badge,KindIcon} from '../components/Status.tsx';
import {Table,Titled,type Columns} from '../components/Table.tsx';
import {NextCase} from './next-case.tsx';
import {About,seatWord} from './review.tsx';

const person={label:'Faculty member',render:(r:Row)=><Titled title={r.applicant} note={r.employee_id}/>,text:(r:Row)=>[r.applicant,r.employee_id].join(' ')};
type Icon='prior'|'withdrawal'|'integrity'|'separation'|'correction';
type Spec={endpoint:string,icon:Icon,title:string,one:string,about:string,question:string,columns:Columns,facts:(r:Row)=>(Fact|false)[],empty:string,choices:Option[],outcomes:Record<string,[Tone,string]>};
const seatOutcomes:Spec['outcomes']={RELEASED:['good','Seat released'],RETAINED:['info','Seat kept as used']};
const day=onDay;
const queues={
  'prior-outcomes':{endpoint:'/prior-outcome-reviews',icon:'prior',title:'Prior attempts',one:'Prior attempt',question:'What they reported',about:'Confirm how an earlier attempt ended before the faculty member takes the course again.',
    columns:{title:'Course',applicant:person,claim:'Reported outcome',status:'Review',created_at:'Requested'},facts:r=>[{label:'Requested on',value:day(r.created_at)},{label:'Official source',value:r.source}],outcomes:{VERIFIED_FAILURE:['good','Confirmed: did not pass'],VERIFIED_UNCERTIFIED:['good','Confirmed: ended without a certificate'],VERIFIED_CERTIFICATE:['info','Confirmed: a certificate was earned'],REJECTED:['bad','Request rejected']},empty:'No earlier attempt is waiting for review.',
    choices:[{value:'VERIFIED_FAILURE',label:'Did not pass',help:'They can take the course again.'},{value:'VERIFIED_UNCERTIFIED',label:'Ended without a certificate',help:'They can take the course again.'},{value:'VERIFIED_CERTIFICATE',label:'A certificate was earned',help:'The course cannot be repeated. Needs the official link.'},{value:'REJECTED',label:'Reject the request',help:'The evidence does not support it.',tone:'bad'}]},
  withdrawals:{endpoint:'/withdrawal-reviews',icon:'withdrawal',title:'Withdrawals',one:'Withdrawal',question:'Why they withdrew',about:'Someone withdrew after enrolling. Decide what happens to the seat.',
    columns:{title:'Course',applicant:person,requested_on:'Withdrew on',status:'Review'},facts:r=>[{label:'Withdrew on',value:day(r.requested_on)},{label:'Enrolled on',value:day(r.declared_enrollment)},{label:'Course start at that time',value:r.commencement_at_request?day(r.commencement_at_request):'Not announced'}],outcomes:seatOutcomes,empty:'No withdrawal needs a seat decision.',
    choices:[{value:'RELEASE',label:'Release the seat',help:'Another person can use it.',tone:'good'},{value:'RETAIN',label:'Keep the seat as used',help:'The course had started.'}]},
  integrity:{endpoint:'/integrity-reviews',icon:'integrity',title:'Repeated courses',one:'Repeated course',question:'What was found',about:'An earlier certificate conflicts with a newer application for the same course.',
    columns:{title:'Course',applicant:person,status:'Review'},facts:r=>[{label:'Stage before this',value:r.previous_status?words(r.previous_status):'—'}],outcomes:{INVALIDATED:['bad','Newer application cancelled'],UPHELD:['good','Newer application kept']},empty:'No course records conflict.',
    choices:[{value:'INVALIDATE',label:'Cancel the newer application',help:'It closes and its seat is released.',tone:'bad'},{value:'UPHOLD',label:'Keep the newer application',help:'Only after the earlier conflict is resolved.'}]},
  'separation-cases':{endpoint:'/separation-cases',icon:'separation',title:'Staff who left',one:'Seat after separation',question:'Why it needs a decision',about:'Decide whether the seat of a person who left is released or stays used.',
    columns:{title:'Course',applicant:person,separation_date:'Left on',status:'Review'},facts:r=>[{label:'Left on',value:day(r.separation_date)}],outcomes:seatOutcomes,empty:'No seat needs a decision.',
    choices:[{value:'RELEASE',label:'Release the seat',help:'Another person can use it.',tone:'good'},{value:'RETAIN',label:'Keep the seat as used',help:'The course had started.'}]},
  'profile-requests':{endpoint:'/profile-change-requests',icon:'correction',title:'Record corrections',one:'Record correction',question:'Why they asked',about:'The DRC Head or HoD recommends a correction, then Admin applies it from the official source.',
    columns:{applicant:{...person,label:'Staff member'},field:'What to correct',new_value:'Requested value',status:'Status',created_at:'Requested'},facts:r=>[{label:'What to correct',value:words(r.field)},{label:'Effective from',value:day(r.effective_date)},{label:'Requested on',value:day(r.created_at)}],outcomes:{PENDING_ADMIN:['info','Recommended to Admin'],APPLIED:['good','Correction applied'],REJECTED:['bad','Request rejected']},empty:'No correction has been requested.',choices:[]}
} satisfies Record<string,Spec>;
export type Queue=keyof typeof queues;
export const queueKinds=Object.keys(queues) as Queue[];
type Office='drc'|'hod'|'admin';
/** The two steps of a record correction. */
export function correctionPath(r:Row):Stage[]{
  const at=r.status==='PENDING_HOD'?1:r.status==='PENDING_ADMIN'?2:3,state=(i:number)=>i<at?'done':i===at?'now':'next' as const;
  if(r.status==='REJECTED')return [];
  return [{key:'ask',label:'Requested',who:'Staff member',note:day(r.created_at),state:state(0)},{key:'recommend',label:'Recommendation',who:'DRC Head or HoD',state:state(1)},{key:'apply',label:'Applied',who:'Admin',state:state(2)}];
}
export function CaseQueue({kind,office}:{kind:Queue,office:Office}){
  const spec:Spec=queues[kind],query=useData(spec.endpoint),{id}=useParams(),list='/'+office+'/'+kind,row=id?query.data?.find(r=>r.id===id):undefined;
  if(!id)return <Page title={spec.title} about={spec.about}><Result query={query}>{rows=><Table rows={rows} columns={spec.columns} filters={{status:'Review'}} link={r=>list+'/'+r.id} empty={spec.empty}/>}</Result></Page>;
  return row?<CaseRecord key={id} kind={kind} row={row} office={office}/>
    :<Page kicker={spec.one} title={spec.one}><Result query={query}>{()=><Empty title="This case is not available to you." action={<WLink className="button" to={list}>Return to the list</WLink>}/>}</Result></Page>;
}
/** One case: who and what, their reason, what AKUS knows, and the decision beside it. */
function CaseRecord({kind,row,office}:{kind:Queue,row:Row,office:Office}){
  const action=useAction(),confirm=useConfirm(),{user}=useWorkspace(),spec:Spec=queues[kind],admin=office==='admin',correction=kind==='profile-requests',own=row.staff_id===user.id;
  const application=useData<Row>('/applications/'+row.application_id,!!row.application_id&&!admin),events=useData('/applications/'+row.application_id+'/timeline',!!row.application_id&&!admin),a=application.data;
  // A department, employment or teaching correction is applied on its own page first, then linked here.
  const relational=correction&&admin&&row.status==='PENDING_ADMIN'&&['department','teaching','employment'].includes(row.field),changes=useData('/profile-change-requests/'+row.id+'/official-changes',relational);
  const decided=!/^PENDING/.test(row.status),permitted=!own&&(correction?row.status===(admin?'PENDING_ADMIN':'PENDING_HOD'):!decided);
  // A seat decision and a confirmed outcome can be corrected later. The other reviewer is told each time.
  const changeable=!own&&!admin&&decided&&(kind==='withdrawals'||kind==='prior-outcomes'&&row.status!=='REJECTED');
  const current:Record<string,string>={RELEASED:'RELEASE',RETAINED:'RETAIN'},all:Option[]=correction?[{value:'APPROVE',label:admin?'Apply the correction':'Recommend the correction',help:admin?'The official record changes.':'Admin applies it next.',tone:'good'},{value:'REJECT',label:'Reject the request',help:'The record stays as it is.',tone:'bad'}]:spec.choices;
  const choices=changeable?all.filter(c=>c.value!==(current[row.status]??row.status)):all,only=choices.length===1?choices[0]:undefined;
  const fields:Field[]=[...(only?[]:[{key:'decision',label:'Decision',type:'choice' as const,options:choices}]),
    ...(kind==='withdrawals'?[{key:'commencement',label:'Course start date',type:'date' as const,value:row.commencement_at_request??a?.start_date,help:'Check it on the NPTEL page.'}]:[]),
    ...(kind==='prior-outcomes'?[{key:'verificationUrl',label:'Official verification link of the certificate',type:'url' as const,when:(v:Record<string,unknown>)=>v.decision==='VERIFIED_CERTIFICATE'}]:[]),
    ...(relational?[{key:'change',label:'Official change to apply to this request',type:'select' as const,when:(v:Record<string,unknown>)=>v.decision!=='REJECT',options:(changes.data??[]).map(e=>({value:e.event_id,label:words(e.event)+' · '+e.reason+' · '+when(e.recorded_at)}))}]:[]),
    {key:'reason',label:'Reason and evidence',type:'textarea',help:correction?'The staff member sees this.':kind==='separation-cases'?'It is kept with the record.':'The faculty member sees this.'}];
  const other=Object.values(user.review_permissions).includes('HOD')?'DRC Head':'HoD',chosen=(value:unknown)=>choices.find(c=>c.value===value);
  const submit=async(form:FormData)=>{
    const value=only?.value??form.get('decision'),input:Row={reason:form.get('reason'),expectedVersion:row.version};
    if(kind==='integrity')input.uphold=value==='UPHOLD';
    if(kind==='withdrawals')input.commencement=form.get('commencement');
    if(kind==='withdrawals'||kind==='separation-cases')input.release=value==='RELEASE';
    if(correction){input.approve=value==='APPROVE';if(relational&&input.approve&&form.get('change'))input.appliedEventId=form.get('change');}
    if(kind==='prior-outcomes'){input.outcome=value;if(form.get('verificationUrl'))input.officialVerificationUrl=form.get('verificationUrl');}
    if(!await confirm({title:chosen(value)?.label+'?',text:(chosen(value)?.help??'')+' This takes effect at once and stays in the history.',action:'Record decision',danger:chosen(value)?.tone==='bad'}))return;
    return action.run(spec.endpoint+'/'+row.id+'/decision','POST',input,undefined,'Decision recorded.');
  };
  const form=<Form busy={action.busy} label={v=>only?.label??chosen(v.decision)?.label??'Record decision'} danger={v=>(only??chosen(v.decision))?.tone==='bad'} fields={fields} submit={submit}/>;
  const late=kind==='separation-cases'&&a?.start_date?daysBetween(a.start_date,row.separation_date):null,has=(date:unknown)=>a?date?when(date):'Not announced':'…';
  const facts:(Fact|false)[]=[...spec.facts(row),...(row.application_id&&!admin&&kind!=='prior-outcomes'?[kind==='integrity'&&{label:'Length',value:a?a.weeks+' weeks':'…'},kind!=='withdrawals'&&{label:'Course start',value:has(a?.start_date)},kind==='separation-cases'&&{label:'Exam',value:has(a?.scheduled_exam)},{label:'Seat',value:a?a.seat?seatWord(a.seat):'None':'…'}]:[])];
  const outcome=spec.outcomes[row.status],start=row.commencement_at_request,before=start&&row.requested_on?daysBetween(row.requested_on,start):null;
  const notes:(Finding|false)[]=[
    kind==='withdrawals'&&(before===null?{tone:'pending',title:'The course start date was not known when they withdrew.',text:'Find it on the NPTEL page before you decide.'}:before>0?{tone:'good',title:'They withdrew '+plural(before,'day')+' before the course started.',text:'Releasing the seat lets another person use it.'}:{tone:'pending',title:before===0?'They withdrew on the day the course started.':'They withdrew '+plural(-before,'day')+' after the course started.',text:'The seat was probably already used.'}),
    late!==null&&(late<0?{tone:'good',title:'They left '+plural(-late,'day')+' before the course started.',text:'Releasing the seat lets another person use it.'}:{tone:'pending',title:late===0?'They left on the day the course started.':'They left '+plural(late,'day')+' after the course started.',text:'The seat was probably already used.'}),
    kind==='separation-cases'&&!!a&&(a.enrolled_on?{tone:'pending',title:'They enrolled on '+when(a.enrolled_on)+'.'}:{tone:'plain',title:'No enrollment is recorded.'}),
    kind==='integrity'&&{tone:'pending',title:'The newer application is on hold until you decide.',text:'It gives no credit meanwhile. Keep it only if the earlier certificate was recorded by mistake.'},
    kind==='prior-outcomes'&&{tone:'info',title:'They cannot apply for this course again until you decide.',text:'Compare what they reported with the official source below.'}
  ];
  return <Page kicker={spec.one} title={correction?words(row.field)+' of '+row.applicant:row.title} status={<Badge value={row.status}/>} icon={<KindIcon kind={spec.icon} large/>} about={<About row={row} office={office}/>} facts={facts} path={correction&&<Path stages={correctionPath(row)} label="Progress of this request"/>} action={permitted&&<ToDecision/>}>
    {!permitted&&!changeable&&action.feedback}{own&&!decided&&<Notice tone="info">Another authorized person must decide your own case.</Notice>}
    {!permitted&&!own&&correction&&!decided&&<Notice tone="info">{row.status==='PENDING_HOD'?'Waiting for the DRC Head or HoD to recommend it.':'Recommended by your department. Admin applies it next.'}</Notice>}{!permitted&&<NextCase prefix={'/'+office+'/'+kind+'/'}/>}
    <Split side={<>{permitted&&<Section id="decision" title="Your decision" about={admin?undefined:'Your decision is enough. The '+other+' is informed.'} className="decision">{form}{action.feedback}</Section>}
      {outcome&&<Verdict tone={outcome[0]} title={outcome[1]} decision={row.decision}>{changeable&&<details className="fold"><summary>Change this decision</summary><p>The {other} and the faculty member are informed.</p>{form}</details>}{changeable&&action.feedback}</Verdict>}
      {row.application_id&&!admin&&<Section title="History of the application"><Result query={events}>{rows=><Timeline rows={rows}/>}</Result></Section>}</>}>
      {correction&&<Section title="The change"><div className="change"><div><span>Value now</span><strong>{row.old_value??'—'}</strong></div><i aria-hidden="true"/><div><span>Requested value</span><strong>{row.new_value}</strong></div></div></Section>}
      <Section title={spec.question}>{kind==='separation-cases'?<p>This person left while the course was open. Check whether they had enrolled and whether the course had started. If it had, the seat was used.</p>:<Said>{row.claim??row.basis??row.reason??'No reason was recorded.'}</Said>}{correction&&row.source&&<Lines items={[['Official source',row.source]]}/>}</Section>
      {!decided&&notes.some(Boolean)&&<Section title="Before you decide"><Findings items={notes}/></Section>}
      {a&&<Section title="The application"><Opener Icon={FileText} title={a.title} text={[a.external_id,a.weeks&&a.weeks+' weeks',a.start_date&&'starts '+when(a.start_date)].filter(Boolean).join(' · ')} to={'/'+office+'/applications/'+a.id} end={<Badge value={a.status}/>}/></Section>}
      {relational&&<Section title="First, change the official record"><ol className="numbered"><li>Open the {row.field} record and enter the authorized change.</li><li>Come back here and choose “Apply the correction”.</li><li>Select the change you made.</li></ol><WLink className="button" to={row.field==='teaching'?'/admin/teaching-assignments':'/admin/staff/'+row.staff_id+'/'+(row.field==='department'?'transfer':'employment')}>Open official {row.field} record</WLink>
        <Result query={changes}>{records=>records.length?null:<p className="muted">No matching official change has been recorded since this request.</p>}</Result></Section>}</Split></Page>;
}
