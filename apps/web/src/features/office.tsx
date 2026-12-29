import React from 'react';
import {Navigate,Route,Routes} from 'react-router';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {when} from '../lib/format.ts';
import {scoped} from '../lib/prefetch.ts';
import {useData,useWorkspace,useYearName} from '../lib/workspace.ts';
import {NoYear,Notice,Result} from '../components/Feedback.tsx';
import {MiniJourney} from '../components/Journey.tsx';
import {WLink} from '../components/Nav.tsx';
import {Page,Section} from '../components/Page.tsx';
import {Table,Titled,type Columns} from '../components/Table.tsx';
import {Missing} from '../app/Missing.tsx';
import {CertificateCorrection,EvidenceHistory,HistoricalCertificate,ReviewCertificate} from './certificates.tsx';
import {CourseRecord,Offering} from './courses.tsx';
import {ExtensionRecord} from './extensions.tsx';
import {DecisionList} from './home.tsx';
import {ReviewApplication} from './review.tsx';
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
const lists:Record<'applications'|'certificates'|'extensions',{title:string,about:string,columns:Columns,mine:Record<Office,string[]>,empty:string,waiting:string}>={
  applications:{title:'Applications',about:'The DRC Head or the HoD can approve an application. One approval is enough.',columns:{title:courseColumn,applicant:personColumn,progress:{label:'Progress',render:r=><MiniJourney application={r}/>,text:()=>'',sort:r=>r.status},status:'Stage',submitted_at:'Submitted'},mine:{drc:['PENDING_DRC_REVIEW'],hod:['PENDING_DRC_REVIEW','PENDING_HOD_REVIEW']},empty:'No applications for this year.',waiting:'No application is waiting for you.'},
  certificates:{title:'Certificates',about:'Open a certificate to compare it with the official NPTEL page. Either reviewer can verify it.',columns:{title:'Course',applicant:personColumn,status:'Status',submitted_at:'Uploaded',effective_date:'Completion deadline'},mine:{drc:['PENDING_VERIFICATION'],hod:['PENDING_VERIFICATION']},empty:'No certificate has been submitted for this year.',waiting:'No certificate is waiting for verification.'},
  extensions:{title:'Extensions',about:'Decide each request before the current deadline passes.',columns:{title:'Course',applicant:personColumn,status:'Decision',effective_date:'Current deadline',requested_date:'Requested date',requested_at:'Requested on'},mine:{drc:['PENDING'],hod:['PENDING']},empty:'No extension has been requested for this year.',waiting:'No extension is waiting for a decision.'}
};
/** Cases waiting for this office first, then everything else in the year. */
function List({kind,office}:{kind:keyof typeof lists,office:Office}){
  const {year,user}=useWorkspace(),query=useData(scoped('/'+kind,year),!!year),view=lists[kind],[all,setAll]=React.useState<boolean|null>(null);
  if(!year)return <Page title={view.title}><NoYear/></Page>;
  return <Page title={view.title} about={view.about}><Result query={query}>{rows=>{
    const mine=rows.filter(r=>view.mine[office].includes(r.status)&&r.staff_id!==user.id),every=all??!mine.length,shown=every?rows:mine;
    return <><div className="segments" role="group" aria-label="Which records to show"><button aria-pressed={!every} onClick={()=>setAll(false)}>Waiting for you <span>{mine.length}</span></button><button aria-pressed={every} onClick={()=>setAll(true)}>All this year <span>{rows.length}</span></button></div>
      <Table key={String(every)} rows={shown} columns={view.columns} filters={every?{status:'Status'}:{}} link={r=>'/'+office+'/'+kind+'/'+r.id} find="Search by course, name or employee ID" empty={every?view.empty:view.waiting}/></>;
  }}</Result></Page>;
}
function DirectApplications(){
  const {year}=useWorkspace(),query=useData(scoped('/applications',year),!!year);
  return <Page title="Direct applications" about="The DRC Head’s own applications. Only the HoD can decide them.">{!year?<NoYear/>:<Result query={query}>{rows=><Table rows={rows.filter(r=>r.status==='PENDING_HOD_REVIEW')} columns={{title:courseColumn,applicant:personColumn,submitted_at:'Submitted'}} link={r=>'/hod/applications/'+r.id} empty="No application from the DRC Head is waiting for you."/>}</Result>}</Page>;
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
</>}
    {queueKinds.map(kind=><React.Fragment key={kind}><Route path={kind} element={<CaseQueue kind={kind} office={office}/>}/><Route path={kind+'/:id'} element={<CaseQueue kind={kind} office={office}/>}/></React.Fragment>)}
    <Route path="faculty" element={<PeopleList title="Faculty" about="Open a person to see their courses, requirements and subjects." base={base}/>}/><Route path="faculty/:id" element={<FacultyRecord office={office}/>}/>
    <Route path="faculty/:id/applications" element={<FacultyRecord office={office} section="applications"/>}/><Route path={'faculty/:id/'+(hod?'compliance':'subjects')} element={<FacultyRecord office={office} section="requirements"/>}/>
    <Route path="compliance/annual" element={<PeopleList title="Annual completion" about="One course of 12 weeks or more, or two different four-week courses." base={base} due/>}/><Route path="compliance/subjects" element={<SilverList base={base}/>}/>
    <Route path="courses" element={<Courses office={office}/>}/><Route path="courses/:id" element={<CourseRecord base={base+'/offerings/'}/>}/><Route path="offerings/:id" element={<Offering base={base}/>}/>
    <Route path="decisions" element={<Records office={office} decisions/>}/><Route path="history" element={<Records office={office}/>}/><Route path="reports" element={<Report/>}/>
    <Route path="*" element={<Missing/>}/></Routes>;
}
