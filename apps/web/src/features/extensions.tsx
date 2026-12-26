import {useNavigate,useParams} from 'react-router';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {when} from '../lib/format.ts';
import {useData,useWorkspace,yearPath} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Empty,Notice,Result} from '../components/Feedback.tsx';
import {Form} from '../components/Form.tsx';
import {Timeline} from '../components/Journey.tsx';
import {WLink} from '../components/Nav.tsx';
import {Details,Page,Section,Split} from '../components/Page.tsx';
import {Avatar,Badge} from '../components/Status.tsx';
import {NextCase} from './next-case.tsx';

const dayAfter=(date?:string)=>date?new Date(Date.parse(date)+86400000).toISOString().slice(0,10):undefined;
function DeadlineHistory({application}:{application?:string}){
  const history=useData('/applications/'+application+'/deadline-history',!!application);
  return <Section title="Deadline history"><Result query={history}>{rows=><Timeline rows={rows} empty="No extension has been requested for this course."/>}</Result></Section>;
}
/** The deadline now and the date asked for, side by side. */
function Dates({now,asked}:{now:string,asked?:string}){
  const days=asked?Math.round((Date.parse(asked)-Date.parse(now))/86400000):0;
  return <div className="date-change"><div><span>Current deadline</span><strong>{when(now)}</strong></div>{asked&&<><i aria-hidden="true"/><div><span>Requested deadline</span><strong>{when(asked)}</strong>{days>0&&<small>{days} days more</small>}</div></>}</div>;
}
export function RequestExtension(){
  const {id}=useParams(),query=useData<Row>('/applications/'+id),action=useAction(),navigate=useNavigate(),{year}=useWorkspace();
  return <Page kicker="Request extension" title={query.data?.title??'Course'} about="Ask for more time to finish the exam and upload the certificate."><Result query={query}>{r=><Split side={<><Section title="How it works"><ol className="numbered"><li>Give a new date and your reason.</li><li>Your DRC Head or HoD decides before the current deadline.</li><li>Until then, the current deadline stays in effect.</li></ol></Section><DeadlineHistory application={id}/></>}>
    {r.completion_days<0?<Empty title="The deadline has passed.">Extensions can be requested only before the completion deadline. It passed on {when(r.effective_date)}.</Empty>
      :<Section title="Your request"><Dates now={r.effective_date}/><Form label="Submit request" busy={action.busy} cancel={{to:'/app/nptel/active-courses/'+id}} fields={[{key:'date',label:'Requested completion date',type:'date',half:true,min:dayAfter(r.effective_date),help:'It must be after '+when(r.effective_date)+'.'},{key:'reason',label:'Reason',type:'textarea',help:'For example: the exam was moved to a later date.'}]}
        submit={f=>action.run('/applications/'+id+'/extensions','POST',{requestedDate:f.get('date'),reason:f.get('reason'),expectedVersion:r.deadline_version},row=>void navigate(yearPath('/app/nptel/extensions/'+row.id,year)),'Extension requested.')}/></Section>}{action.feedback}</Split>}</Result></Page>;
}
export function ExtensionRecord({office}:{office?:string}){
  const {id}=useParams(),query=useData<Row>('/extensions/'+id),action=useAction(),application=query.data?.application_id;
  return <Page kicker={office?'Review extension':'Extension request'} title={query.data?.title??'Extension'} status={query.data&&<Badge value={query.data.status}/>}><Result query={query}>{r=>{
    const open=r.status==='PENDING'&&r.completion_days>=0,decides=!!office&&open&&r.may_review,approves=(v:Record<string,unknown>)=>v.decision!=='REJECT';
    return <>{!decides&&action.feedback}{!office&&r.status==='PENDING'&&<Notice tone="pending" title="Waiting for a decision.">Your reviewer must decide before {when(r.effective_date)}. That deadline stays in effect until then.</Notice>}
      {office&&open&&!r.may_review&&<Notice tone="info">Another reviewer in this department must decide this request.</Notice>}
      {r.status==='PENDING'&&r.completion_days<0&&<Notice tone="bad">The deadline has passed, so this request can no longer be decided.</Notice>}
      {office&&r.status!=='PENDING'&&<NextCase prefix={'/'+office+'/extensions/'}/>}
      <Split sticky={decides} side={<>{decides&&<Section title="Your decision" className="decision"><Form label={v=>approves(v)?'Approve new deadline':'Reject request'} danger={v=>!approves(v)} busy={action.busy} fields={[
          {key:'decision',type:'choice',label:'Decision',value:'APPROVE',options:[{value:'APPROVE',label:'Approve',help:'Give more time.',tone:'good'},{value:'REJECT',label:'Reject',help:'Keep the current deadline.',tone:'bad'}]},
          {key:'date',label:'Authorized completion date',type:'date',value:r.requested_date,min:dayAfter(r.effective_date),when:approves,help:'It can differ from the requested date.'},{key:'reason',label:'Reason',type:'textarea',help:'The faculty member sees this reason.'}]}
          submit={f=>action.run('/extensions/'+id+'/decision','POST',{decision:f.get('decision'),authorizedDate:f.get('decision')==='APPROVE'?f.get('date')||null:null,reason:f.get('reason'),expectedVersion:r.version},undefined,'Extension decision recorded.')}/>{action.feedback}</Section>}
        <DeadlineHistory application={application}/></>}>
        <Section title="The request">{office&&<div className="person"><Avatar name={r.applicant}/><div><strong>{r.applicant}</strong><small>Requested {when(r.requested_at)}</small></div></div>}
          <Dates now={r.previous_date} asked={r.requested_date}/><Details columns={1} row={r} fields={{reason:'Reason given'}}/><Details row={r} fields={{effective_date:{label:'Deadline in effect',value:<>{when(r.effective_date)} <small className="muted">{countdown(r.completion_days)}</small></>}}}/>
          <WLink to={(office?'/'+office:'/app/nptel')+'/applications/'+application}>{office?'Open the application':'Open the course'}</WLink></Section></Split></>;
  }}</Result></Page>;
}
