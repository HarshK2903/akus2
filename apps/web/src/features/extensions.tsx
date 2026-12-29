import {useNavigate,useParams} from 'react-router';
import {FileText} from 'lucide-react';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {daysBetween,onDay,plural,when} from '../lib/format.ts';
import {useData,useWorkspace,yearPath} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Empty,Notice,Result} from '../components/Feedback.tsx';
import {Form} from '../components/Form.tsx';
import {Timeline} from '../components/Journey.tsx';
import {Page,Section,Split} from '../components/Page.tsx';
import {DateLine,Findings,Opener,Said,ToDecision,Verdict} from '../components/Record.tsx';
import {Badge,KindIcon} from '../components/Status.tsx';
import {NextCase} from './next-case.tsx';
import {About} from './review.tsx';

const dayAfter=(date?:string)=>date?new Date(Date.parse(date)+86400000).toISOString().slice(0,10):undefined;
function DeadlineHistory({application}:{application?:string}){
  const history=useData('/applications/'+application+'/deadline-history',!!application);
  return <Section title="Deadline history"><Result query={history}>{rows=><Timeline rows={rows} empty="No extension has been requested for this course."/>}</Result></Section>;
}
export function RequestExtension(){
  const {id}=useParams(),query=useData<Row>('/applications/'+id),action=useAction(),navigate=useNavigate(),{year}=useWorkspace();
  return <Page kicker="Request extension" title={query.data?.title??'Course'} about="Ask for more time to finish the exam and upload the certificate." icon={query.data&&<KindIcon kind="extension" large/>} facts={query.data&&[{label:'Exam',value:query.data.scheduled_exam?when(query.data.scheduled_exam):'Not announced'},{label:'Current deadline',value:when(query.data.effective_date),note:countdown(query.data.completion_days),tone:query.data.completion_days<0?'bad':undefined}]}><Result query={query}>{r=><Split side={<><Section title="How it works"><ol className="numbered"><li>Give a new date and your reason.</li><li>Your DRC Head or HoD decides before the current deadline.</li><li>Until then, the current deadline stays in effect.</li></ol></Section><DeadlineHistory application={id}/></>}>
    {r.completion_days<0?<Empty title="The deadline has passed.">Extensions can be requested only before the completion deadline. It passed on {when(r.effective_date)}.</Empty>
      :<Section title="Your request"><Form label="Submit request" busy={action.busy} cancel={{to:'/app/nptel/active-courses/'+id}} fields={[{key:'date',label:'Requested completion date',type:'date',half:true,min:dayAfter(r.effective_date),help:'It must be after '+when(r.effective_date)+'.'},{key:'reason',label:'Reason',type:'textarea',help:'For example: the exam was moved to a later date.'}]}
        submit={f=>action.run('/applications/'+id+'/extensions','POST',{requestedDate:f.get('date'),reason:f.get('reason'),expectedVersion:r.deadline_version},row=>void navigate(yearPath('/app/nptel/extensions/'+row.id,year)),'Extension requested.')}/></Section>}{action.feedback}</Split>}</Result></Page>;
}
const outcomes:Record<string,['good'|'bad'|'pending',string]>={APPROVED:['good','New deadline approved'],REJECTED:['bad','Not approved'],EXPIRED_UNDECIDED:['bad','The deadline passed before a decision']};
/** One request for more time: why, how the dates compare, and the decision. */
export function ExtensionRecord({office}:{office?:string}){
  const {id}=useParams(),query=useData<Row>('/extensions/'+id),r=query.data,action=useAction(),application=r?.application_id,{user}=useWorkspace(),extra=r?daysBetween(r.previous_date,r.requested_date):0;
  const open=r?.status==='PENDING'&&r.completion_days>=0,decides=!!office&&open&&r!.may_review,approves=(v:Record<string,unknown>)=>v.decision!=='REJECT',[tone,title]=outcomes[r?.status??'']??['pending',''],other=user.review_permissions.EXTENSION==='HOD'?'DRC Head':'HoD';
  return <Page kicker="Extension request" title={r?.title??'Extension'} status={r&&<Badge value={r.status}/>} icon={r&&<KindIcon kind="extension" large/>} about={r&&(office?<About row={r} office={office}/>:r.external_id)} action={decides&&<ToDecision/>}
    facts={r&&[{label:'Requested on',value:onDay(r.requested_at)},{label:'Deadline then',value:when(r.previous_date)},{label:'Date asked for',value:when(r.requested_date),note:extra>0&&plural(extra,'day')+' more'},{label:'Deadline in effect',value:when(r.effective_date),note:countdown(r.completion_days),tone:r.completion_days<0?'bad':undefined}]}><Result query={query}>{r=><>
      {!decides&&action.feedback}{!office&&r.status==='PENDING'&&<Notice tone="pending" title="Waiting for a decision.">Your DRC Head or HoD must decide before {when(r.effective_date)}. That deadline stays in effect until then.</Notice>}
      {office&&open&&!r.may_review&&<Notice tone="info">Another reviewer in this department must decide this request.</Notice>}
      {r.status==='PENDING'&&r.completion_days<0&&<Notice tone="bad">The deadline has passed, so this request can no longer be decided.</Notice>}
      {office&&r.status!=='PENDING'&&<NextCase prefix={'/'+office+'/extensions/'}/>}
      <Split side={<>{decides&&<Section id="decision" title="Your decision" about={'Your decision is enough. The '+other+' is informed.'} className="decision"><Form label={v=>approves(v)?'Approve new deadline':'Reject request'} danger={v=>!approves(v)} busy={action.busy} fields={[
          {key:'decision',type:'choice',label:'Decision',value:'APPROVE',options:[{value:'APPROVE',label:'Approve',help:'Give more time.',tone:'good'},{value:'REJECT',label:'Reject',help:'Keep the current deadline.',tone:'bad'}]},
          {key:'date',label:'Authorized completion date',type:'date',value:r.requested_date,min:dayAfter(r.effective_date),when:approves,help:'It can differ from the requested date.'},{key:'reason',label:'Reason',type:'textarea',help:'The faculty member sees this reason.'}]}
          submit={f=>action.run('/extensions/'+id+'/decision','POST',{decision:f.get('decision'),authorizedDate:f.get('decision')==='APPROVE'?f.get('date')||null:null,reason:f.get('reason'),expectedVersion:r.version},undefined,'Extension decision recorded.')}/>{action.feedback}</Section>}
        {outcomes[r.status]&&<Verdict tone={tone} title={title} decision={r.decision}/>}
        <DeadlineHistory application={application}/></>}>
        <Section title="Why more time is needed"><Said>{r.reason}</Said></Section>
        <Section title="How the dates compare" about="In the order they fall."><DateLine points={[{date:r.scheduled_exam,label:'Exam'},{date:r.previous_date,label:r.effective_date===r.previous_date?'Current deadline':'Deadline then'},{date:r.requested_date,label:'Date asked for',mark:'asked'},...(r.effective_date!==r.previous_date&&r.effective_date!==r.requested_date?[{date:r.effective_date,label:'Deadline in effect'}]:[])]}/>
          {r.scheduled_exam&&<Findings items={[r.scheduled_exam<=r.previous_date?{tone:'info',title:'The exam is before the deadline they had.'}:r.scheduled_exam<=r.requested_date?{tone:'good',title:'The new date leaves '+plural(daysBetween(r.scheduled_exam,r.requested_date),'day')+' after the exam.',text:'The certificate must also be issued and uploaded by then.'}:{tone:'bad',title:'The exam is after the date they asked for.',text:'A later date is needed.'}]}/>}</Section>
        <Section title="The course"><Opener Icon={FileText} title={r.title} text={office?'Open the application':'Open the course'} to={(office?'/'+office:'/app/nptel')+'/applications/'+application}/></Section></Split></>}</Result></Page>;
}
