import {Navigate,Route,Routes,useParams} from 'react-router';
import {Award,BookOpen,CalendarClock,FileClock,Target} from 'lucide-react';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {when,yearName} from '../lib/format.ts';
import {personal} from '../lib/prefetch.ts';
import {canApply,useData,useWorkspace,useYearName} from '../lib/workspace.ts';
import {Empty,NoYear,Result} from '../components/Feedback.tsx';
import {MiniJourney} from '../components/Journey.tsx';
import {Tabs,WLink} from '../components/Nav.tsx';
import {Page,Section} from '../components/Page.tsx';
import {Table,Titled,type Columns} from '../components/Table.tsx';
import {CourseCards,MySteps} from './home.tsx';
import {Tile} from './metrics.tsx';
import {ApplicationStep,CourseRecord,Explore,ImportCourse,NewApplication,Offering} from './courses.tsx';
import {ApplicationRecord,DatesAndExam,Documents,MyCourse,UploadCertificate} from './my-course.tsx';
import {EvidenceHistory,MyCertificate} from './certificates.tsx';
import {ExtensionRecord,RequestExtension} from './extensions.tsx';
import {AnnualRecord,PriorAttempt,PriorAttempts,Requirements,SubjectRecord} from './requirements.tsx';
import {Missing} from '../app/Missing.tsx';

const FindCourse=()=><WLink className="button primary" to="/app/nptel/explore">Find a course</WLink>;
const courseName={label:'Course',render:(r:Row)=><Titled title={r.title} note={[r.external_id,r.weeks&&r.weeks+' weeks'].filter(Boolean).join(' · ')}/>,text:(r:Row)=>[r.title,r.external_id].join(' ')};
function Overview(){
  const {year,user}=useWorkspace(),name=useYearName(),applications=useData(personal('applications',year),!!year),annual=useData('/me/compliance/annual'),subjects=useData('/me/compliance/subjects');
  if(!year)return <Page title="My courses"><NoYear/></Page>;
  const duty=annual.data?.find(r=>r.academic_year_id===year),all=subjects.data??[],next=all.filter(r=>!r.satisfied).sort((a,b)=>a.remaining_days-b.remaining_days)[0];
  return <Page title="My courses" about={'Your NPTEL work in '+name+'.'} action={canApply(user)&&<FindCourse/>}>
    <Result query={applications}>{rows=>{
      const active=rows.filter(r=>r.status==='APPROVED'&&!r.attempt_closed&&r.certificate_status!=='VERIFIED'),review=rows.filter(r=>/^PENDING/.test(r.status)),finished=rows.filter(r=>r.certificate_status==='VERIFIED'),open=rows.filter(r=>!['REJECTED','WITHDRAWN','CLOSED_SEPARATION'].includes(r.status)&&r.certificate_status!=='VERIFIED');
      return <><div className="tiles">
        <Tile label="Annual completion" value={duty?duty.percent+'%':'Not required'} share={duty?.percent} note={duty?duty.percent>=100?'Complete for this year':'One 12-week course, or two of 4 weeks':'No obligation this year'} to="/app/nptel/compliance" Icon={Target} tint="green"/>
        <Tile label="Subject Silver" value={all.length?all.filter(r=>r.satisfied).length+' of '+all.length:'None'} share={all.length?Math.round(100*all.filter(r=>r.satisfied).length/all.length):null} note={next?next.name+': '+countdown(next.remaining_days).toLowerCase():all.length?'Every subject is done':'No subject is assigned to you'} to="/app/nptel/compliance/subjects" Icon={Award} tint="violet"/>
        <Tile label="Active courses" value={active.length} note={active.length?'Next deadline '+when(active.map(r=>r.effective_date).filter(Boolean).sort()[0]):'Approved courses appear here'} to="/app/nptel/active-courses" Icon={BookOpen} tint="blue"/>
        <Tile label="In review" value={review.length} note={review.length?'Your seat is held meanwhile':'No application is waiting'} to="/app/nptel/applications" Icon={CalendarClock} tint="amber"/></div>
        <MySteps/>
        <Section title="In progress" flush>{open.length?<CourseCards rows={open}/>:<Empty title="No course in progress." action={canApply(user)&&<FindCourse/>}>Choose a course to begin.</Empty>}</Section>
        {finished.length>0&&<Section title="Completed" flush><CourseCards rows={finished}/></Section>}</>;
    }}</Result></Page>;
}
function Applications({drafts=false}:{drafts?:boolean}){
  const {year,user}=useWorkspace(),name=useYearName(),query=useData(personal('applications',year),!!year);
  const count=query.data?.filter(r=>r.status==='DRAFT').length;
  return <Page title={drafts?'Drafts':'Applications'} about={drafts?'Saved, but not sent yet. A draft does not hold a seat.':'Every application you made in '+(name||'this year')+' and where it stands.'} action={canApply(user)&&<FindCourse/>}>
    <Tabs label="Application lists" items={[['/app/nptel/applications','All applications'],['/app/nptel/applications/drafts','Drafts',count]]}/>
    {!year?<NoYear/>:<Result query={query}>{rows=><Table rows={drafts?rows.filter(r=>r.status==='DRAFT'):rows} filters={drafts?{}:{status:'Stage'}} find="Search your applications" columns={drafts?{title:courseName,created_at:'Started'}:{title:courseName,progress:{label:'Progress',render:r=><MiniJourney application={r}/>,text:()=>'',sort:r=>r.status},status:'Stage',submitted_at:'Submitted'}}
      link={r=>'/app/nptel/applications/'+r.id+(r.status==='DRAFT'?'/review-submit':'')} empty={<Empty title={drafts?'No saved drafts for this year.':'No applications for '+name+'.'} action={canApply(user)&&<FindCourse/>}>{drafts?'A draft appears here when you begin an application.':'Choose a course to begin.'}</Empty>}/>}</Result>}</Page>;
}
function ActiveCourses(){
  const {year}=useWorkspace(),query=useData(personal('applications',year),!!year);
  return <Page title="Active courses" about="Your approved courses. Open one to record dates, ask for time or upload the certificate.">{!year?<NoYear/>:<Result query={query}>{rows=>{const active=rows.filter(r=>r.status==='APPROVED'&&!r.attempt_closed);
    return active.length?<CourseCards rows={active}/>:<Empty Icon={BookOpen} title="No active courses for this year.">A course becomes active when your DRC Head or HoD approves your application.</Empty>;}}</Result>}</Page>;
}
const lists:Record<'certificates'|'extensions',{title:string,about:string,columns:Columns,empty:string}>={
  certificates:{title:'Certificates',about:'Certificates you uploaded and their review.',columns:{title:'Course',status:'Status',submitted_at:'Uploaded',effective_date:'Completion deadline'},empty:'No certificates yet. After your exam, open the course and upload its certificate.'},
  extensions:{title:'Extensions',about:'Requests for more time. Ask from the course page before its deadline.',columns:{title:'Course',status:'Decision',effective_date:'Current deadline',requested_date:'Requested date',requested_at:'Requested on'},empty:'No extension requests. Open an active course to ask for more time.'}
};
function List({kind}:{kind:keyof typeof lists}){
  const {year}=useWorkspace(),query=useData(personal(kind,year),!!year),view=lists[kind];
  return <Page title={view.title} about={view.about} action={<WLink className="button" to="/app/nptel/active-courses">Active courses</WLink>}>{!year?<NoYear/>:<Result query={query}>{rows=><Table rows={rows} columns={view.columns} filters={{status:'Status'}} link={r=>'/app/nptel/'+kind+'/'+r.id} empty={view.empty}/>}</Result>}</Page>;
}
function PastYears(){
  const {year,years}=useWorkspace(),{yearId}=useParams(),chosen=yearId??year,allowed=years.some(y=>y.id===chosen),query=useData(personal('applications',chosen),allowed);
  return <Page title="Past years" about="Your courses from every academic year. Choose a year.">{years.length>0&&<nav className="tabs" aria-label="Academic year histories">{years.map(y=><WLink key={y.id} current={y.id===chosen} to={'/app/nptel/history/'+y.id}>{yearName(y as never)}</WLink>)}</nav>}
    {allowed?<Result query={query}>{rows=><Table rows={rows.filter(r=>r.status!=='DRAFT')} columns={{title:courseName,status:'Stage',submitted_at:'Submitted',certificate_status:'Certificate'}} link={r=>'/app/nptel/applications/'+r.id} empty={<Empty Icon={FileClock}>No applications were submitted in this year.</Empty>}/>}</Result>:<NoYear/>}</Page>;
}
export function MyNptel(){
  return <Routes>
    <Route index element={<Navigate to="overview" replace/>}/>
    <Route path="overview" element={<Overview/>}/>
    <Route path="explore" element={<Explore/>}/><Route path="explore/import" element={<ImportCourse/>}/><Route path="courses/:id" element={<CourseRecord/>}/><Route path="offerings/:id" element={<Offering/>}/>
    <Route path="applications" element={<Applications/>}/><Route path="applications/drafts" element={<Applications drafts/>}/><Route path="applications/new" element={<NewApplication/>}/><Route path="applications/:id" element={<MyCourse/>}/>
    {(['eligibility','evidence-entry','review-submit'] as const).map(step=><Route key={step} path={'applications/:id/'+step} element={<ApplicationStep step={step}/>}/>)}
    {(['quota','timeline','evidence'] as const).map(kind=><Route key={kind} path={'applications/:id/'+kind} element={<ApplicationRecord kind={kind}/>}/>)}
    <Route path="active-courses" element={<ActiveCourses/>}/><Route path="active-courses/:id" element={<MyCourse/>}/><Route path="active-courses/:id/exam" element={<DatesAndExam/>}/><Route path="active-courses/:id/enrollment" element={<Documents/>}/><Route path="active-courses/:id/certificate-upload" element={<UploadCertificate/>}/>
    <Route path="certificates" element={<List kind="certificates"/>}/><Route path="certificates/:id" element={<MyCertificate/>}/><Route path="certificates/:id/history" element={<EvidenceHistory base="/app/nptel/certificates"/>}/>
    <Route path="extensions" element={<List kind="extensions"/>}/><Route path="extensions/new/:id" element={<RequestExtension/>}/><Route path="extensions/:id" element={<ExtensionRecord/>}/>
    <Route path="compliance" element={<Requirements/>}/><Route path="compliance/annual" element={<Requirements only="annual"/>}/><Route path="compliance/subjects" element={<Requirements only="subjects"/>}/><Route path="compliance/annual/:id" element={<AnnualRecord/>}/><Route path="compliance/subjects/:id" element={<SubjectRecord/>}/>
    <Route path="prior-attempts" element={<PriorAttempts/>}/><Route path="prior-attempts/:id" element={<PriorAttempt/>}/>
    <Route path="history" element={<PastYears/>}/><Route path="history/:yearId" element={<PastYears/>}/>
    <Route path="*" element={<Missing/>}/></Routes>;
}
