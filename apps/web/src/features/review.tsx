import {useParams} from 'react-router';
import {Award,ExternalLink} from 'lucide-react';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {daysBetween,onDay,plural,when,words} from '../lib/format.ts';
import {countsFor} from '../lib/journey.ts';
import {scoped} from '../lib/prefetch.ts';
import {useData,useWorkspace} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {useConfirm} from '../components/Dialog.tsx';
import {Notice,Result} from '../components/Feedback.tsx';
import {Form} from '../components/Form.tsx';
import {Journey,Timeline} from '../components/Journey.tsx';
import {WLink} from '../components/Nav.tsx';
import {Page,Section,Split,type Fact} from '../components/Page.tsx';
import {Findings,Opener,Said,ToDecision,Verdict,type Finding} from '../components/Record.tsx';
import {Avatar,Badge} from '../components/Status.tsx';
import {ParticipationDocuments} from './my-course.tsx';
import {NextCase} from './next-case.tsx';

export type Office='drc'|'hod'|'principal';
/** The person a record is about, under its title. Leads to their record. */
export function About({row:r,office}:{row:Row,office?:string}){
  return <>{office&&office!=='admin'?<WLink to={'/'+office+'/faculty/'+r.staff_id}>{r.applicant}</WLink>:<strong>{r.applicant}</strong>}{[r.employee_id,r.designation].filter(Boolean).map(text=><span key={text}> · {text}</span>)}</>;
}
/** The state of a seat beside the word "Seat", so the word is not repeated. */
export const seatWord=(state:unknown)=>words(state).replace(/^Seat (.)/,(_,first:string)=>first.toUpperCase());
/** The dates and length of a course, as they appear at the top of its records. */
export function courseFacts(r:Row):(Fact|false)[]{
  return [{label:'Length',value:r.weeks?r.weeks+' weeks':'Not published'},
    {label:'Course runs',value:r.start_date?when(r.start_date):'Not announced',note:r.end_date&&'to '+when(r.end_date)},
    r.actual_exam?{label:'Exam',value:when(r.actual_exam),note:'Taken'}:{label:'Exam',value:r.scheduled_exam?when(r.scheduled_exam):'Not announced',note:r.scheduled_exam&&r.exam_days!=null?r.exam_days<0?'Date has passed':countdown(r.exam_days):undefined},
    {label:'Complete by',value:r.effective_date?when(r.effective_date):'Set on approval',note:r.effective_date&&countdown(r.completion_days),tone:r.completion_days<0&&r.certificate_status!=='VERIFIED'?'bad':undefined}];
}
/** How long someone has been waiting, in words. */
export const waited=(since:unknown,today:unknown)=>{const days=daysBetween(since,today??new Date().toISOString());return days<=0?'Today':days===1?'Yesterday':days+' days ago';};

/** The applicant's subjects, so a reviewer can judge whether the course is relevant. */
function Teaching({application}:{application:string}){
  const query=useData('/applications/'+application+'/teaching-context');
  return <Section title="Does it fit what they teach?" about="Compare the course with these subjects."><Result query={query}>{rows=>rows.length?<ul className="subject-list">{rows.map(r=><li key={r.id??r.name}><span><strong>{r.name}</strong><small>{r.currently_taught?'Teaching now':'Taught earlier'}{!r.satisfied&&' · Silver due '+when(r.deadline)+(r.remaining_days!=null?' ('+countdown(r.remaining_days).toLowerCase()+')':'')}</small></span>{r.satisfied?<Badge value="VERIFIED" label="Silver done"/>:<Badge value={r.remaining_days<0?'REJECTED':'PENDING'} label={r.remaining_days<0?'Silver overdue':'Silver needed'}/>}</li>)}</ul>:<p className="muted">No teaching subject is recorded for this employment period.</p>}</Result></Section>;
}
/** What AKUS can already tell about this application, before anyone decides. */
function checksOf(r:Row,seats?:Row,person?:Row):(Finding|false)[]{
  const weeks=Number(r.weeks),percent=person?.annual?.[0]?.percent,late=r.scheduled_exam&&r.effective_date&&r.scheduled_exam>r.effective_date;
  return [
    r.share_scores?{tone:'good',title:'They agreed to share exam scores with the college.'}:{tone:'bad',title:'They have not agreed to share exam scores.'},
    !r.scheduled_exam?{tone:'plain',title:'The exam date is not announced yet.'}:late?{tone:'pending',title:'The exam is after the completion deadline.',text:'They need an extension before '+when(r.effective_date)+'.'}:{tone:'good',title:'The exam is before the completion deadline.',text:when(r.scheduled_exam)+(r.effective_date?', '+plural(daysBetween(r.scheduled_exam,r.effective_date),'day')+' before '+when(r.effective_date)+'.':'.')},
    percent>=100?{tone:'info',title:'Their yearly requirement is already complete.'}
      :!weeks?{tone:'pending',title:'The course length is not published.'}
      :weeks>=12?{tone:'good',title:'It can complete their yearly requirement.',text:percent!=null?'They are at '+percent+'% this year.':'A course of 12 weeks or more is enough.'}
      :weeks===4?{tone:'good',title:'It can count as half of their yearly requirement.',text:percent!=null?'They are at '+percent+'% this year.':'Two different four-week courses complete it.'}
      :{tone:'pending',title:'It does not count toward their yearly requirement.',text:'Its length is '+weeks+' weeks. It can still earn Silver for a subject they teach.'},
    r.emerging&&{tone:'info',title:'Marked as an emerging technology course.',text:'It counts for the year only with Silver or Gold and at least 75%.'},
    r.seat==='HELD'?{tone:'good',title:'One seat is held for them.',text:seats?.seat_limit!=null?seats.occupied+' of '+seats.seat_limit+' seats in this department are taken, including this one.':undefined}
      :r.seat==='CONFIRMED'||r.seat==='CONSUMED'?{tone:'good',title:'Their seat is confirmed.',text:seats?.seat_limit!=null?seats.occupied+' of '+seats.seat_limit+' seats in this department are taken.':undefined}
      :r.status!=='DRAFT'&&{tone:'plain',title:'No seat is held.'}
  ];
}
/** The same person's other courses in the year, for context. */
function OtherCourses({application:r,person,office}:{application:Row,person?:Row,office:Office}){
  const rows=(person?.applications??[]).filter((a:Row)=>a.id!==r.id&&a.status!=='DRAFT');
  if(!rows.length)return null;
  return <Section title="Their other courses this year"><ul className="subject-list">{rows.map((a:Row)=><li key={a.id}><span><WLink to={'/'+office+'/applications/'+a.id}>{a.title}</WLink><small>Applied {onDay(a.submitted_at)}</small></span><Badge value={a.status}/></li>)}</ul></Section>;
}
const verdicts:Record<string,['good'|'bad',string]>={APPROVED:['good','Approved'],REJECTED:['bad','Not approved']};
/** Everything needed to decide one application, with the decision beside it. One approval is enough, and either office can reject it later. */
export function ReviewApplication({office}:{office:Office}){
  const {id}=useParams(),{user,year}=useWorkspace(),query=useData<Row>('/applications/'+id),r=query.data,reads=office!=='principal',action=useAction(),confirm=useConfirm();
  const history=useData('/applications/'+id+'/timeline'),person=useData<Row>(scoped('/oversight/faculty/'+r?.staff_id,r?.academic_year_id??year),!!r&&!r.historical),seats=useData<Row>('/offerings/'+r?.offering_id+'/eligibility?year='+r?.academic_year_id,!!r&&reads&&!r.historical);
  const own=r?.staff_id===user.id,authority=user.review_permissions.APPLICATION,pending=/^PENDING/.test(r?.status??''),free=reads&&!!r&&!own&&!r.historical&&!!authority;
  const decides=free&&(r.status==='PENDING_DRC_REVIEW'||r.status==='PENDING_HOD_REVIEW'&&authority==='HOD'),revokes=free&&r.status==='APPROVED';
  const other=authority==='HOD'?'DRC Head':'HoD';
  const submit=async(f:FormData)=>{
    const rejects=(f.get('decision')??'REJECT')==='REJECT',late=r!.status==='APPROVED';
    if(rejects&&!await confirm({title:late?'Reject this approved application?':'Reject this application?',text:'The seat is released and the applicant sees your reason.',action:'Reject application',danger:true}))return;
    return action.run('/applications/'+id+'/decisions','POST',{decision:rejects?'REJECT':'APPROVE',reason:f.get('reason'),expectedVersion:r!.version},undefined,rejects?'Application rejected.':'Application approved.');
  };
  const matching=r&&verdicts[r.status]&&r.decision?.event===(r.status==='APPROVED'?'APPROVE':'REJECT'),[tone,title]=verdicts[r?.status??'']??['good',''];
  return <Page kicker="Application" title={r?.title??'Application'} status={r&&<Badge value={r.certificate_status==='VERIFIED'?'VERIFIED':r.status} label={r.certificate_status==='VERIFIED'?'Completed':undefined}/>} about={r&&<About row={r} office={office}/>} icon={r&&<Avatar name={r.applicant} large/>}
    action={r&&<>{r.url&&<a className="button" href={r.url} target="_blank" rel="noreferrer">Course website <ExternalLink size={16} aria-hidden="true"/></a>}{decides&&<ToDecision/>}</>}
    facts={r&&[r.submitted_at?{label:'Applied',value:onDay(r.submitted_at),note:pending?waited(r.submitted_at,r.institutional_date):undefined}:false,...courseFacts(r),r.seat&&{label:'Seat',value:seatWord(r.seat)}]}
    path={r&&!r.historical&&<Journey application={r}/>}><Result query={query}>{r=><>
      {!decides&&!revokes&&action.feedback}{reads&&!decides&&<NextCase prefix={'/'+office+'/applications/'}/>}
      {own&&pending&&<Notice tone="info" title="This is your own application.">{r.status==='PENDING_HOD_REVIEW'?'The HoD decides it.':'Another reviewer decides it.'}</Notice>}
      {r.may_submit_historical&&reads&&<Notice tone="info" title="This person has left." action={<WLink className="button" to={'/'+office+'/applications/'+id+'/historical-certificate'}>Record timely certificate</WLink>}>You can record a certificate for an exam taken before they left.</Notice>}
      {r.historical&&<Notice tone="info">This is how the application stood when the person moved to another department.</Notice>}
      <Split side={<>
        {decides&&<Section id="decision" title="Your decision" about={r.status==='PENDING_HOD_REVIEW'?'Only the HoD decides a DRC Head’s application.':'Your approval is enough. The '+other+' is informed.'} className="decision"><Form busy={action.busy} label={v=>v.decision==='REJECT'?'Reject application':v.decision==='APPROVE'?'Approve application':'Record decision'} danger={v=>v.decision==='REJECT'} fields={[
          {key:'decision',label:'Decision',type:'choice',options:[{value:'APPROVE',label:'Approve',help:'Confirms the seat.',tone:'good'},{value:'REJECT',label:'Reject',help:'Releases the seat.',tone:'bad'}]},
          {key:'reason',label:'Academic decision reason',type:'textarea',help:'The applicant sees this reason.'}]} submit={submit}/>{action.feedback}</Section>}
        {matching?<Verdict tone={tone} title={title} decision={r.decision}>{r.status==='REJECTED'&&<p className="muted">The seat is released. They can apply again.</p>}
          {revokes&&<details className="fold" id="decision"><summary>Reject this application now</summary><p>The course closes and its seat is released. Any credit it gave stops counting. The {other} is informed.</p><Form danger busy={action.busy} label="Reject application" fields={[{key:'reason',label:'Academic decision reason',type:'textarea',help:'The applicant sees this reason.'}]} submit={submit}/></details>}{revokes&&action.feedback}</Verdict>
          :!decides&&pending&&!own&&<Notice tone="pending" title="Waiting for a decision.">{r.status==='PENDING_HOD_REVIEW'?'The HoD decides this one, because the applicant is the DRC Head.':'The DRC Head or the HoD can approve it.'}</Notice>}
        <Section title="History"><Result query={history}>{rows=><Timeline rows={rows.map(e=>e.event==='SUBMITTED'?{...e,reason:null}:e)}/>}</Result></Section></>}>
        <Section title="Why they want this course"><Said>{r.purpose||'No purpose was written.'}</Said></Section>
        {!r.historical&&<Section title={decides?'Before you decide':'Checks'} about={countsFor(r.weeks).short==='Length not published'?undefined:'AKUS worked these out from the records.'}><Findings items={checksOf(r,seats.data,person.data)}/></Section>}
        {!r.historical&&<Teaching application={r.id}/>}
        {r.certificate_id&&<Section title="Certificate"><Opener Icon={Award} title="Open the certificate" text="Its details, PDF and review." to={'/'+office+'/certificates/'+r.certificate_id} end={<Badge value={r.certificate_status}/>}/></Section>}
        <OtherCourses application={r} person={person.data} office={office}/>
        {!r.historical&&reads&&<ParticipationDocuments application={r}/>}</Split></>}</Result></Page>;
}
