import React from 'react';
import {useParams,useSearchParams} from 'react-router';
import {Download,ExternalLink} from 'lucide-react';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {onDay,when,words} from '../lib/format.ts';
import {nextSteps} from '../lib/journey.ts';
import {canApply,useData,useWorkspace} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Empty,Message,Notice,Result} from '../components/Feedback.tsx';
import {Form} from '../components/Form.tsx';
import {DoNow,Journey,Timeline} from '../components/Journey.tsx';
import {Tabs,WLink,type Tab} from '../components/Nav.tsx';
import {Page,Section,Split} from '../components/Page.tsx';
import {Findings,Lines,Said,Verdict} from '../components/Record.tsx';
import {Badge,KindIcon,ToneIcon,WaitIcon} from '../components/Status.tsx';
import {Table} from '../components/Table.tsx';
import {CertificateForm} from './certificate-form.tsx';
import {courseFacts,seatWord} from './review.tsx';
import {Withdraw} from './withdraw.tsx';

const running=['DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW','APPROVED'];
/** The same heading, progress and tabs on every page of one course, so they read as one place. */
export function CourseFrame({id,section,children}:{id:string,section?:string,children:(application:Row)=>React.ReactNode}){
  const query=useData<Row>('/applications/'+id),participation=useData<Row|null>('/applications/'+id+'/participation'),{user}=useWorkspace(),r=query.data;
  const merged=r&&{...r,enrolled_on:participation.data?.enrolled_on,actual_exam:participation.data?.actual_exam,exam_registered:participation.data?.exam_registered};
  const own=r?.staff_id===user.id,course='/app/nptel/active-courses/'+id,application='/app/nptel/applications/'+id;
  const tabs:Tab[]=[[application,'Overview'],...(r?.status==='APPROVED'?[[course+'/exam','Dates and exam']] as Tab[]:[]),[course+'/enrollment','Documents'],
    ...(r?.certificate_id?[['/app/nptel/certificates/'+r.certificate_id,'Certificate']] as Tab[]:r?.status==='APPROVED'?[[course+'/certificate-upload','Certificate']] as Tab[]:[]),[application+'/quota','Seat'],[application+'/timeline','History']];
  const complete=r?.certificate_status==='VERIFIED';
  return <Page kicker={section??'My course'} title={r?.title??'Course'} status={r&&<Badge value={complete?'VERIFIED':r.status} label={complete?'Completed':undefined}/>} icon={r&&<KindIcon kind="course" large/>} about={r&&(r.submitted_at?'You applied on '+onDay(r.submitted_at):'Not submitted yet')}
    facts={r&&[...courseFacts(merged??r),{label:'Seat',value:r.seat?seatWord(r.seat):'None yet'}]} path={merged&&<Journey application={merged}/>} tabs={own&&<Tabs label="Course sections" items={tabs}/>}
    action={r&&!complete&&r.status==='APPROVED'&&<a className="button" href={r.url} target="_blank" rel="noreferrer">Open course website <ExternalLink size={16} aria-hidden="true"/></a>}>
    <Result query={query}>{()=><>{children(merged!)}</>}</Result></Page>;
}
/** What the owner should do now, or why nothing more is needed. */
function Now({application:r}:{application:Row}){
  const {act,wait}=nextSteps([r]),refusal=r.decision?.event==='REJECT'?r.decision:null;
  if(act[0])return <DoNow step={{...act[0],title:act[0].action??act[0].title,text:act[0].text,to:act[0].to==='/app/nptel/active-courses/'+r.id?'/app/nptel/active-courses/'+r.id+'/exam':act[0].to,action:act[0].action==='Open course'?'Update dates':act[0].action}}/>;
  if(wait[0])return <Notice tone="info" title={wait[0].text}>You do not need to do anything now. You will be notified here.</Notice>;
  if(r.certificate_status==='VERIFIED')return <Notice tone="good" title="This course is complete." action={<WLink to="/app/nptel/compliance">See my requirements</WLink>}>Your certificate is verified.</Notice>;
  if(r.status==='REJECTED')return <Notice tone="bad" title={'Not approved'+(refusal?.actor?' by '+refusal.actor:'')+'.'} action={<WLink className="button" to={'/app/nptel/offerings/'+r.offering_id}>Apply again</WLink>}>{refusal?.reason??'See the history for the reason.'} The seat has been released.</Notice>;
  return <Notice tone="info" title={words(r.status)+'.'}>This attempt is closed.</Notice>;
}
function KeyDates({record:r}:{record:Row}){
  const rows:[string,string|null,number|null][]=[['Enrollment closes',r.enrollment_closes,r.enrollment_days],['Exam registration closes',r.registration_closes,r.registration_days],['Exam',r.scheduled_exam,r.exam_days],['Completion deadline',r.effective_date,r.completion_days]];
  return <ul className="date-list">{rows.map(([name,date,days])=>{const last=name==='Completion deadline',past=days!=null&&days<0;
    return <li key={name} className={last&&past?'late':past?'past':''}><span>{name}</span><strong>{date?when(date):last?'Set on approval':'Not announced'}</strong>{date&&<small>{past&&!last?'Passed':countdown(days)}</small>}</li>;})}</ul>;
}
function LateExam({record:r}:{record:Row}){
  return r.scheduled_exam&&r.effective_date&&r.scheduled_exam>r.effective_date&&r.certificate_status!=='VERIFIED'?<Notice tone="pending" title="The exam is after your completion deadline." action={r.completion_days>=0&&!r.attempt_closed&&<WLink className="button" to={'/app/nptel/extensions/new/'+r.id}>Request extension</WLink>}>Ask for more time now. A reviewer must decide before the current deadline.</Notice>:null;
}
/** Each thing to do on the way to the certificate, with its date and whether it is done. */
function Steps({record:r,editable}:{record:Row,editable:boolean}){
  const base='/app/nptel/active-courses/'+r.id,refused=r.certificate_status==='REJECTED',sat=!!r.actual_exam||r.exam_days!=null&&r.exam_days<0;
  const steps:[done:boolean,title:string,text:string][]=[
    [!!r.enrolled_on,'Enroll on the NPTEL website',r.enrolled_on?'Enrolled on '+when(r.enrolled_on):r.enrollment_closes?'Enrollment closes on '+when(r.enrollment_closes):'Not recorded yet'],
    [!!r.exam_registered,'Register for the exam',r.exam_registered?'Registered':r.registration_closes?'Registration closes on '+when(r.registration_closes):'Not recorded yet'],
    [!!r.actual_exam,'Take the exam',r.actual_exam?'Taken on '+when(r.actual_exam):r.scheduled_exam?'Scheduled for '+when(r.scheduled_exam):'The date is not announced yet'],
    [!!r.certificate_id&&!refused,refused?'Replace the certificate':'Upload the certificate',refused?'It was not accepted. Upload the correct one by '+when(r.effective_date):r.certificate_id?words(r.certificate_status):'Upload it by '+when(r.effective_date)]];
  return <Section title="Your steps" about="Record each one here after you do it on the NPTEL website." action={editable&&<WLink className="button" to={base+'/exam'}>Update dates</WLink>}><ol className="todo">{steps.map(([done,title,text],i)=><li key={title} className={done?'done':''}>{done?<ToneIcon tone="good" size={22}/>:<WaitIcon/>}<div><strong><span className="sr">{done?'Done: ':'To do: '}</span>{title}</strong><small>{text}</small></div>
    {i===3&&!r.certificate_id&&editable&&sat&&<WLink to={base+'/certificate-upload'}>Upload</WLink>}{i===3&&r.certificate_id&&<WLink to={'/app/nptel/certificates/'+r.certificate_id}>Open</WLink>}</li>)}</ol></Section>;
}
/** The home of one course: its stage, the next action and its dates. */
export function MyCourse(){
  const {id}=useParams(),{user}=useWorkspace();
  return <CourseFrame id={id!}>{r=>{
    const own=r.staff_id===user.id,open=r.status==='APPROVED'&&!r.attempt_closed;
    return <><Now application={r}/><LateExam record={r}/><Split side={<>{r.status==='APPROVED'&&r.decision?.event==='APPROVE'&&<Verdict tone="good" title="Approved" decision={r.decision}/>}<Section title="Key dates"><KeyDates record={r}/>{own&&open&&r.completion_days>=0&&<WLink to={'/app/nptel/extensions/new/'+r.id}>Request extension</WLink>}</Section></>}>
      {r.status==='APPROVED'&&<Steps record={r} editable={own&&open}/>}
      <Section title="What you wrote" action={own&&r.status==='DRAFT'&&<WLink to={'/app/nptel/applications/'+id+'/evidence-entry'}>Edit details</WLink>}><Said>{r.purpose||'Nothing yet.'}</Said>
        <Findings items={[r.share_scores?{tone:'good',title:'You agreed to share your exam scores with the college.'}:{tone:'pending',title:'You have not agreed to share your exam scores.'},r.emerging&&{tone:'info',title:'Marked as an emerging technology course.',text:'It counts for the year only with Silver or Gold and at least 75%.'}]}/></Section>
      {own&&!r.attempt_closed&&running.includes(r.status)&&<Withdraw application={r}/>}</Split></>;
  }}</CourseFrame>;
}
export function DatesAndExam(){
  const {id}=useParams(),query=useData<Row|null>('/applications/'+id+'/participation'),action=useAction(),{user}=useWorkspace();
  return <CourseFrame id={id!} section="Dates and exam">{r=><Split side={<Section title="Key dates"><KeyDates record={r}/></Section>}><LateExam record={r}/><Result query={query}>{p=>
    !p?<Empty title="This opens after approval.">You can record your enrollment and exam once the DRC Head or HoD approves the application.</Empty>
    :r.staff_id!==user.id||r.attempt_closed||r.status!=='APPROVED'?<Section title="Your participation"><Lines items={[['Enrolled on',when(p.enrolled_on)],['Registered for the exam',p.exam_registered?'Yes':'No'],['Exam taken on',when(p.actual_exam)]]}/></Section>
    :<Section title="Tell AKUS what you have done" about="Enrollment and exam registration happen on the NPTEL website. Come back here after each one."><Form busy={action.busy} label="Save dates" fields={[
      {key:'enrolledOn',label:'Actual external enrollment date',type:'date',half:true,required:!!p.enrolled_on,value:p.enrolled_on,help:p.enrolled_on?'You can correct this date. It cannot be removed.':'The day you enrolled on the NPTEL website.'},
      {key:'examRegistered',label:'Exam registration',type:'select',half:true,value:p.exam_registered?'yes':'no',options:[{value:'yes',label:'Registered'},{value:'no',label:'Not registered yet'}]},
      {key:'actualExam',label:'Actual exam date',type:'date',half:true,required:false,value:p.actual_exam,help:'Fill this in after you take the exam.'},
      {key:'reason',label:'Evidence reference or declaration',help:'For example: enrollment confirmation email of 12 January.'}]}
      submit={f=>action.run('/applications/'+id+'/participation-update','POST',{enrolledOn:f.get('enrolledOn')||null,examRegistered:f.get('examRegistered')==='yes',actualExam:f.get('actualExam')||null,reason:f.get('reason'),expectedVersion:p.version},undefined,'Participation updated.')}/></Section>}</Result>{action.feedback}</Split>}</CourseFrame>;
}
/** Optional proof of enrollment and examination, added by the owner and read by reviewers. */
export function ParticipationDocuments({application}:{application:Row}){
  const query=useData('/applications/'+application.id+'/participation-documents'),action=useAction(),{user}=useWorkspace(),owner=user.id===application.staff_id;
  const kinds=application.status==='APPROVED'?['ENROLLMENT','EXAM_REGISTRATION','ACTUAL_EXAM','RESCHEDULE']:['ENROLLMENT'],open=owner&&!application.attempt_closed&&running.includes(application.status);
  if(!owner&&!query.data?.length)return null;
  return <><Section title="Participation evidence" about={owner?'Optional. Add a PDF that shows you enrolled, registered or took the exam.':undefined}><Result query={query}>{rows=>rows.length?<ul className="files">{rows.map(r=><li key={r.id}><a href={'/api/v1/participation-evidence/'+r.id+'/download'}><Download size={17} aria-hidden="true"/>{words(r.kind)} · {when(r.actual_date)}</a><span>{r.note}</span></li>)}</ul>:<p className="muted">No participation evidence has been recorded.</p>}</Result></Section>
    {open&&<Section title="Add a document"><Form clear busy={action.busy} working="Uploading and scanning…" label="Add document" fields={[{key:'kind',label:'What does it show?',type:'select',half:true,options:kinds.map(value=>({value,label:words(value)}))},{key:'actualDate',label:'Event date',type:'date',half:true},{key:'note',label:'Evidence reference or context'},{key:'pdf',label:'Supporting PDF',type:'file',help:'A PDF of the course website page or email that shows this event.'}]}
      submit={f=>{const body=new FormData();body.set('pdf',f.get('pdf')!);body.set('metadata',JSON.stringify({kind:f.get('kind'),actualDate:f.get('actualDate'),note:f.get('note'),expectedVersion:application.version}));
        return action.run('/applications/'+application.id+(f.get('kind')==='ENROLLMENT'?'/enrollment-evidence':'/exam-evidence'),'POST',body,undefined,'Evidence added.');}}/>{action.feedback}</Section>}</>;
}
export function Documents(){const {id}=useParams();return <CourseFrame id={id!} section="Documents">{r=><div className="stack"><ParticipationDocuments application={r}/><p className="muted">Your certificate is separate. <WLink to={'/app/nptel/applications/'+id+'/evidence'}>See the certificates you submitted</WLink></p></div>}</CourseFrame>;}

const beforeUpload=<Section title="Before you start"><ol className="numbered"><li>Open your certificate on the NPTEL website and save it as a PDF.</li><li>Scan the QR code printed on it and copy the link that opens. It starts with <code>https://archive.nptel.ac.in/noc/Ecertificate/</code>.</li><li>Copy the name, title, score and dates exactly as printed.</li></ol></Section>;
export function UploadCertificate(){
  const {id}=useParams(),[params]=useSearchParams(),earlier=params.get('replaces'),certificate=useData<Row>('/certificates/'+earlier,!!earlier),history=useData('/certificates/'+earlier+'/history',!!earlier);
  return <CourseFrame id={id!} section={earlier?'Replace certificate':'Upload certificate'}>{r=>{
    if(earlier){
      if(certificate.error||history.error)return <Message error={(certificate.error??history.error)!}/>;
      const evidence=history.data?.find(v=>v.version===certificate.data?.evidence_version);
      return !certificate.data||!history.data?null:!evidence?<Empty>Current evidence unavailable.</Empty>:<Split side={beforeUpload}><Section title="Upload the correct certificate" about={'Do this by '+when(certificate.data.effective_date)+'. It goes back to the DRC Head or HoD, and the earlier PDF is kept.'}><CertificateForm key={earlier} application={id!} earlier={{version:certificate.data.version,evidence}}/></Section></Split>;
    }
    if(r.certificate_id)return <Notice tone="info" title="A certificate has already been submitted for this course." action={<WLink className="button primary" to={'/app/nptel/certificates/'+r.certificate_id}>Open the certificate</WLink>}><Badge value={r.certificate_status}/></Notice>;
    if(r.status!=='APPROVED'||r.attempt_closed||r.completion_days<0)return <Empty title={r.completion_days<0?'The completion deadline has passed.':'Uploads are not open.'}>{r.completion_days<0?'It passed on '+when(r.effective_date)+'. Your DRC Head or HoD can advise on the next step.':'Certificates can be uploaded only for an open approved course.'}</Empty>;
    return <Split side={beforeUpload}><Section title="Certificate details" about={'Upload by '+when(r.effective_date)+' · '+countdown(r.completion_days)}><CertificateForm application={id!}/></Section></Split>;
  }}</CourseFrame>;
}
export type RecordKind='quota'|'timeline'|'evidence';
export function ApplicationRecord({kind}:{kind:RecordKind}){
  const {id}=useParams(),query=useData<Row[]|Row|null>('/applications/'+id+'/'+kind),{user}=useWorkspace();
  return <CourseFrame id={id!} section={{quota:'Seat',timeline:'History',evidence:'Submitted certificates'}[kind]}>{r=><div className="stack"><Result query={query}>{data=>
    kind==='timeline'?<Section title="What has happened"><Timeline rows={data as Row[]} empty="Nothing has been recorded for this application yet."/></Section>
    :kind==='evidence'?<Section title="Submitted certificates" flush><Table brief rows={data as Row[]} columns={{submitted_at:'Submitted',status:'Evidence status',evidence_version:'Version'}} link={x=>'/app/nptel/certificates/'+x.id} empty="No certificate has been submitted for this application."/></Section>
    :data?<Section title="Your seat" about="Seats are counted in the department where you applied."><Lines items={[['Seat',<Badge key="s" value={(data as Row).state}/>],['Held since',when((data as Row).held_at)],['Last change',when((data as Row).changed_at)]]}/><Findings items={[{tone:'info',title:'A seat is held when you submit, confirmed when you are approved, and counted as used once the course starts.'}]}/>{r.certificate_id&&<WLink to={'/app/nptel/applications/'+id+'/evidence'}>Submitted certificates</WLink>}</Section>
    :<Empty title="No seat is held." action={canApply(user)&&r.status==='DRAFT'&&<WLink className="button primary" to={'/app/nptel/applications/'+id+'/review-submit'}>Finish and submit</WLink>}>A seat is held when you submit the application.</Empty>}</Result></div>}</CourseFrame>;
}
