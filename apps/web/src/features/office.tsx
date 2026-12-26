import React from 'react';
import {Navigate,Route,Routes,useParams} from 'react-router';
import {ExternalLink} from 'lucide-react';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {when} from '../lib/format.ts';
import {countsFor} from '../lib/journey.ts';
import {scoped} from '../lib/prefetch.ts';
import {useData,useWorkspace,useYearName} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {useConfirm} from '../components/Dialog.tsx';
import {NoYear,Notice,Result} from '../components/Feedback.tsx';
import {Form} from '../components/Form.tsx';
import {Journey,MiniJourney,Timeline} from '../components/Journey.tsx';
import {WLink} from '../components/Nav.tsx';
import {Details,Page,Section,Split} from '../components/Page.tsx';
import {Avatar,Badge} from '../components/Status.tsx';
import {Table,Titled,type Columns} from '../components/Table.tsx';
import {Missing} from '../app/Missing.tsx';
import {CertificateCorrection,EvidenceHistory,HistoricalCertificate,ReviewCertificate} from './certificates.tsx';
import {CourseRecord,Offering} from './courses.tsx';
import {ExtensionRecord} from './extensions.tsx';
import {DecisionList} from './home.tsx';
import {ParticipationDocuments} from './my-course.tsx';
import {NextCase} from './next-case.tsx';
import {CaseQueue,queueKinds} from './cases.tsx';
import {FacultyRecord,PeopleList,SilverList} from './people.tsx';
import {Report} from './reports.tsx';
import {SeatDefault,SeatRecord,Seats} from './seats.tsx';
import {Tiles} from './metrics.tsx';

type Office='drc'|'hod';
export const personColumn={label:'Faculty member',render:(r:Row)=><Titled title={r.applicant} note={r.employee_id}/>,text:(r:Row)=>[r.applicant,r.employee_id].join(' ')};
const courseColumn={label:'Course',render:(r:Row)=><Titled title={r.title} note={[r.external_id,r.weeks&&r.weeks+' weeks'].filter(Boolean).join(' · ')}/>,text:(r:Row)=>[r.title,r.external_id].join(' ')};
export const riskColumns:Columns={applicant:personColumn,title:'Course',risk:'Risk',effective_date:{label:'Completion deadline',render:r=><Titled title={when(r.effective_date)} note={r.completion_days!=null&&countdown(r.completion_days)}/>}};

function Overview({office}:{office:Office}){
  const {year,user}=useWorkspace(),name=useYearName(),metrics=useData(scoped('/oversight/departments',year),!!year),risks=useData(scoped('/reports/risks',year),!!year),policy=useData<Row|null>('/departments/'+user.department_id+'/quota-policy?year='+year,!!year&&office==='hod');
  return <Page title={office==='hod'?'Department office':'DRC review'} about={[user.department,name&&'academic year '+name].filter(Boolean).join(' · ')}>{!year?<NoYear/>:<>
    {policy.data===null&&<Notice tone="pending" live title="Set the seats for this year." action={<WLink className="button primary" to="/hod/quotas/default">Set seats</WLink>}>Faculty cannot apply for any course until you do.</Notice>}
    <Result query={metrics}>{rows=><Tiles rows={rows} base={'/'+office}/>}</Result></>}
    <Section title="Waiting for your decision" about="The oldest case is first." flush><DecisionList prefix={'/'+office+'/'}/></Section>
    {year&&<Section title="Late or due soon" about="Approved courses that are overdue or due within 30 days." flush><Result query={risks}>{rows=><Table brief rows={rows} columns={riskColumns} link={r=>'/'+office+'/applications/'+r.id} empty="No approved course is overdue or due within 30 days."/>}</Result></Section>}</Page>;
}
const lists:Record<'applications'|'certificates'|'extensions',{title:string,about:string,columns:Columns,mine:Record<Office,string>,empty:string,waiting:string}>={
  applications:{title:'Applications',about:'Open an application to read its purpose and decide.',columns:{title:courseColumn,applicant:personColumn,progress:{label:'Progress',render:r=><MiniJourney application={r}/>,text:()=>'',sort:r=>r.status},status:'Stage',submitted_at:'Submitted'},mine:{drc:'PENDING_DRC_REVIEW',hod:'PENDING_HOD_REVIEW'},empty:'No applications for this year.',waiting:'No application is waiting for you.'},
  certificates:{title:'Certificates',about:'Open a certificate to compare it with the official NPTEL page.',columns:{title:'Course',applicant:personColumn,status:'Status',submitted_at:'Uploaded',effective_date:'Completion deadline'},mine:{drc:'PENDING_VERIFICATION',hod:'PENDING_VERIFICATION'},empty:'No certificate has been submitted for this year.',waiting:'No certificate is waiting for verification.'},
  extensions:{title:'Extensions',about:'Decide each request before the current deadline passes.',columns:{title:'Course',applicant:personColumn,status:'Decision',effective_date:'Current deadline',requested_date:'Requested date',requested_at:'Requested on'},mine:{drc:'PENDING',hod:'PENDING'},empty:'No extension has been requested for this year.',waiting:'No extension is waiting for a decision.'}
};
/** Cases waiting for this office first, then everything else in the year. */
function List({kind,office}:{kind:keyof typeof lists,office:Office}){
  const {year,user}=useWorkspace(),query=useData(scoped('/'+kind,year),!!year),view=lists[kind],[all,setAll]=React.useState<boolean|null>(null);
  if(!year)return <Page title={view.title}><NoYear/></Page>;
  return <Page title={view.title} about={view.about}><Result query={query}>{rows=>{
    const mine=rows.filter(r=>r.status===view.mine[office]&&r.staff_id!==user.id),every=all??!mine.length,shown=every?rows:mine;
    return <><div className="segments" role="group" aria-label="Which records to show"><button aria-pressed={!every} onClick={()=>setAll(false)}>Waiting for you <span>{mine.length}</span></button><button aria-pressed={every} onClick={()=>setAll(true)}>All this year <span>{rows.length}</span></button></div>
      <Table key={String(every)} rows={shown} columns={view.columns} filters={every?{status:'Status'}:{}} link={r=>'/'+office+'/'+kind+'/'+r.id} find="Search by course, name or employee ID" empty={every?view.empty:view.waiting}/></>;
  }}</Result></Page>;
}
function DirectApplications(){
  const {year}=useWorkspace(),query=useData(scoped('/applications',year),!!year);
  return <Page title="Direct applications" about="Applications from the DRC Head, or without an available DRC reviewer, come straight to you.">{!year?<NoYear/>:<Result query={query}>{rows=><Table rows={rows.filter(r=>r.direct_review&&r.status==='PENDING_HOD_REVIEW')} columns={{title:courseColumn,applicant:personColumn,submitted_at:'Submitted'}} link={r=>'/hod/applications/'+r.id} empty="No DRC Head application is waiting for your direct review."/>}</Result>}</Page>;
}

/** The applicant's subjects, so a reviewer can judge whether the course is relevant. */
function TeachingContext({application}:{application:string}){
  const query=useData('/applications/'+application+'/teaching-context');
  return <Section title="What this person teaches" about="Compare the course with these subjects."><Result query={query}>{rows=>rows.length?<ul className="subject-list">{rows.map(r=><li key={r.id??r.name}><span><strong>{r.name}</strong><small>{r.currently_taught?'Teaching now':'Taught earlier'} · Silver deadline {when(r.deadline)}</small></span>{r.satisfied?<Badge value="VERIFIED" label="Silver done"/>:<Badge value="PENDING" label="Silver needed"/>}</li>)}</ul>:<p className="muted">No teaching subject is recorded for this employment period.</p>}</Result></Section>;
}
/** Everything needed to decide one application, with the decision beside it. */
function ReviewApplication({office}:{office:Office}){
  const {id}=useParams(),{user}=useWorkspace(),query=useData<Row>('/applications/'+id),history=useData('/applications/'+id+'/timeline'),action=useAction(),confirm=useConfirm();
  return <Page kicker="Review application" title={query.data?.title??'Application'} status={query.data&&<Badge value={query.data.status}/>} about={query.data&&[query.data.external_id,query.data.weeks&&query.data.weeks+' weeks'].filter(Boolean).join(' · ')}
    action={query.data?.url&&<a className="button" href={query.data.url} target="_blank" rel="noreferrer">Course website <ExternalLink size={16} aria-hidden="true"/></a>}><Result query={query}>{r=>{
    const own=r.staff_id===user.id,authority=user.review_permissions.APPLICATION,first=r.status==='PENDING_DRC_REVIEW',reversal=r.status==='APPROVED'&&!!authority&&!r.historical&&!own;
    const decides=!r.historical&&!own&&(first&&authority==='DRC_HEAD'||r.status==='PENDING_HOD_REVIEW'&&authority==='HOD'),counts=countsFor(r.weeks);
    const submit=async(f:FormData)=>{
      const rejects=(f.get('decision')??'REJECT')==='REJECT';
      if(rejects&&!await confirm({title:r.status==='APPROVED'?'Reverse this approval?':'Reject this application?',text:'The seat is released and the applicant sees your reason.',action:r.status==='APPROVED'?'Reverse approval':'Reject application',danger:true}))return;
      return action.run('/applications/'+id+'/decisions','POST',{decision:rejects?'REJECT':'APPROVE',reason:f.get('reason'),expectedVersion:r.version},undefined,rejects?'Application rejected.':first?'Recommended. The HoD decides next.':'Application approved.');
    };
    const timeline=<Section title="History"><Result query={history}>{rows=><Timeline rows={rows}/>}</Result></Section>;
    return <>{!decides&&!reversal&&action.feedback}{!decides&&<NextCase prefix={'/'+office+'/applications/'}/>}
      {!r.historical&&<div className="journey-card"><Journey application={r}/></div>}
      {own&&/^PENDING/.test(r.status)&&<Notice tone="info">Another authorized person must decide your own application.</Notice>}
      {first&&office==='hod'&&!own&&<Notice tone="info" title="The DRC Head reviews this first.">It reaches you after their recommendation.</Notice>}
      {r.may_submit_historical&&<Notice tone="info" title="This person has left." action={<WLink className="button" to={'/'+office+'/applications/'+id+'/historical-certificate'}>Record timely certificate</WLink>}>You can record a certificate for an exam taken before they left.</Notice>}
      <Split sticky={decides} side={decides?<Section title="Your decision" className="decision"><Form busy={action.busy} label={v=>v.decision==='REJECT'?'Reject application':v.decision!=='APPROVE'?'Record decision':first?'Approve and send to HoD':'Approve application'} danger={v=>v.decision==='REJECT'} fields={[
          {key:'decision',label:'Decision',type:'choice',options:[{value:'APPROVE',label:'Approve',help:first?'The HoD decides next.':'Confirms the seat.',tone:'good'},{value:'REJECT',label:'Reject',help:'Releases the seat.',tone:'bad'}]},
          {key:'reason',label:'Academic decision reason',type:'textarea',help:'The applicant sees this reason.'}]} submit={submit}/>{action.feedback}</Section>:timeline}>
        <Section title="Applicant"><div className="person"><Avatar name={r.applicant}/><div><strong><WLink to={'/'+office+'/faculty/'+r.staff_id}>{r.applicant}</WLink></strong><small>{[r.employee_id,r.submitted_at&&'submitted '+when(r.submitted_at)].filter(Boolean).join(' · ')}</small></div></div>
          <blockquote>{r.purpose}</blockquote><Details row={r} fields={{share_scores:'Shares exam scores',emerging:'Emerging technology MOOC',seat:{label:'Seat',value:r.seat?<Badge value={r.seat}/>:'None'}}}/></Section>
        <Section title="Course"><p className="counts"><span className={'badge '+(counts.tone==='plain'?'plain-badge':counts.tone)}>{counts.short}</span> {counts.text}</p>
          <Details row={r} fields={{start_date:'Starts',end_date:'Ends',scheduled_exam:{label:'Exam',value:r.scheduled_exam?when(r.scheduled_exam):'Not announced'},effective_date:{label:'Completion deadline',value:r.effective_date?<>{when(r.effective_date)} <small className="muted">{countdown(r.completion_days)}</small></>:'Set on approval'}}}/>
          {r.scheduled_exam&&r.effective_date&&r.scheduled_exam>r.effective_date&&<Notice tone="pending">The exam is after the completion deadline. The faculty member needs an extension before it passes.</Notice>}</Section>
        {!r.historical&&<TeachingContext application={r.id}/>}
        {r.certificate_id&&<Section title="Certificate"><Badge value={r.certificate_status}/> <WLink to={'/'+office+'/certificates/'+r.certificate_id}>Open the certificate</WLink></Section>}
        {!r.historical&&<ParticipationDocuments application={r}/>}
        {reversal&&<details className="fold"><summary>Reverse this approval</summary><p>The course closes and its seat is released. Any credit it gave stops counting.</p><Form danger busy={action.busy} label="Reverse approval" fields={[{key:'reason',label:'Academic decision reason',type:'textarea',help:'The applicant sees this reason.'}]} submit={submit}/>{action.feedback}</details>}{decides&&timeline}</Split></>;
  }}</Result></Page>;
}
function Courses({office}:{office:Office}){
  const query=useData('/courses');
  return <Page title="Courses" about="Every course session recorded in AKUS."><Result query={query}>{rows=><Table rows={rows} columns={{title:courseColumn,schedule_status:'Schedule',start_date:'Starts',scheduled_exam:'Exam',eligible:'Eligible'}} filters={{weeks:'Weeks',schedule_status:'Schedule',category:'Subject area'}} link={r=>'/'+office+'/offerings/'+r.id} empty="No course has been added yet. Faculty add courses when they apply."/>}</Result></Page>;
}
function Records({office,decisions=false}:{office:Office,decisions?:boolean}){
  const {year}=useWorkspace(),query=useData(scoped(decisions?'/department-decisions':'/reports/applications',year),!!year);
  return <Page title={decisions?'Decisions':'Application history'} about={decisions?'Every approval and rejection in the chosen year, with its reason.':'Every application submitted in the chosen year.'}>{!year?<NoYear/>:<Result query={query}>{rows=><Table rows={rows} columns={decisions?{title:'Course',applicant:'Faculty member',event:'Decision',actor:{label:'Decided by',render:r=><Titled title={r.actor} note={r.actor_role==='HOD'?'HoD':'DRC Head'}/>},reason:'Reason',recorded_at:'Decided on'}:{title:'Course',applicant:'Faculty member',status:'Stage',submitted_at:'Submitted'}}
    filters={decisions?{actor_role:'Acting as'}:{status:'Stage'}} link={r=>'/'+office+'/applications/'+(decisions?r.resource_id:r.id)} empty={decisions?'No decision has been recorded this year.':'No application was submitted this year.'}/>}</Result>}</Page>;
}
export function Department({office}:{office:Office}){
  const base='/'+office,hod=office==='hod';
  return <Routes><Route index element={<Navigate to="overview" replace/>}/><Route path="overview" element={<Overview office={office}/>}/>
    {(['applications','certificates','extensions'] as const).map(kind=><Route key={kind} path={kind} element={<List key={kind} kind={kind} office={office}/>}/>)}
    <Route path="applications/:id" element={<ReviewApplication office={office}/>}/><Route path="applications/:id/historical-certificate" element={<HistoricalCertificate office={office}/>}/>
    <Route path="certificates/:id" element={<ReviewCertificate office={office}/>}/><Route path="certificates/:id/correction" element={<CertificateCorrection office={office}/>}/><Route path="certificates/:id/history" element={<EvidenceHistory base={base+'/certificates'}/>}/>
    <Route path="extensions/:id" element={<ExtensionRecord office={office}/>}/>
    {hod&&<><Route path="direct-applications" element={<DirectApplications/>}/><Route path="quotas" element={<Seats/>}/><Route path="quotas/default" element={<SeatDefault/>}/>
      {(['reservations','history','edit'] as const).map(section=><Route key={section} path={'quotas/:id/'+section} element={<SeatRecord section={section}/>}/>)}<Route path="quotas/:id" element={<SeatRecord/>}/>
      {queueKinds.map(kind=><React.Fragment key={kind}><Route path={kind} element={<CaseQueue kind={kind} office="hod"/>}/><Route path={kind+'/:id'} element={<CaseQueue kind={kind} office="hod"/>}/></React.Fragment>)}</>}
    <Route path="faculty" element={<PeopleList title="Faculty" about="Open a person to see their courses, requirements and subjects." base={base}/>}/><Route path="faculty/:id" element={<FacultyRecord office={office}/>}/>
    <Route path="faculty/:id/applications" element={<FacultyRecord office={office} section="applications"/>}/><Route path={'faculty/:id/'+(hod?'compliance':'subjects')} element={<FacultyRecord office={office} section="requirements"/>}/>
    <Route path="compliance/annual" element={<PeopleList title="Annual completion" about="One course of 12 weeks or more, or two different four-week courses." base={base} due/>}/><Route path="compliance/subjects" element={<SilverList base={base}/>}/>
    <Route path="courses" element={<Courses office={office}/>}/><Route path="courses/:id" element={<CourseRecord base={base+'/offerings/'}/>}/><Route path="offerings/:id" element={<Offering base={base}/>}/>
    <Route path="decisions" element={<Records office={office} decisions/>}/><Route path="history" element={<Records office={office}/>}/><Route path="reports" element={<Report/>}/>
    <Route path="*" element={<Missing/>}/></Routes>;
}
