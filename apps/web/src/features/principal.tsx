import {Navigate,Route,Routes,useParams} from 'react-router';
import type {Row} from '../lib/api.ts';
import {scoped} from '../lib/prefetch.ts';
import {useData,useWorkspace,useYearName} from '../lib/workspace.ts';
import {Empty,NoYear,Result} from '../components/Feedback.tsx';
import {WLink} from '../components/Nav.tsx';
import {Page,Section} from '../components/Page.tsx';
import {Badge,KindIcon,Meter} from '../components/Status.tsx';
import {Table,Titled,type Columns} from '../components/Table.tsx';
import {Missing} from '../app/Missing.tsx';
import {FacultyRecord,PeopleList,PeopleTable,SilverList} from './people.tsx';
import {personColumn,riskColumns} from './office.tsx';
import {ratio,Tiles} from './metrics.tsx';
import {Report} from './reports.tsx';
import {ReviewApplication} from './review.tsx';
import {ReviewCertificate} from './certificates.tsx';
import {SeatBar,SeatTable} from './seats.tsx';

const share=(label:string,done:string,all:string)=>({label,render:(r:Row)=>Number(r[all])?<Meter value={ratio(r[done],r[all])!} label={ratio(r[done],r[all])+'%'} name={label}/>:<span className="muted">None due</span>,sort:(r:Row)=>ratio(r[done],r[all]),text:(r:Row)=>r[done]+' of '+r[all]});
const departmentColumns:Columns={name:{label:'Department',render:r=><Titled title={r.name} note={r.code}/>,text:r=>r.name+' '+r.code},staff:'Staff',annual:share('Annual completion','annual_fulfilled','annual_required'),silver:share('Subject Silver','subject_fulfilled','subject_required'),pending:'In review',certificates_pending:'To verify',late:{label:'Overdue',render:r=>{const late=Number(r.overdue)+Number(r.subject_overdue);return <span className={late?'late':'muted'}>{late}</span>;},sort:r=>Number(r.overdue)+Number(r.subject_overdue),text:()=>''}};
function DepartmentTable({brief=false}:{brief?:boolean}){
  const {year}=useWorkspace(),query=useData(scoped('/oversight/departments',year),!!year);
  return <Result query={query}>{rows=><Table brief={brief} rows={rows} columns={departmentColumns} link={r=>'/principal/departments/'+r.id} empty="No department has records for this year."/>}</Result>;
}
function Overview(){
  const {year}=useWorkspace(),name=useYearName(),metrics=useData(scoped('/oversight/departments',year),!!year),risks=useData(scoped('/reports/risks',year),!!year);
  return <Page title="Institution overview" about={name&&'All departments in academic year '+name+'.'} action={year&&<WLink className="button" to="/principal/reports">Completion report</WLink>}>{!year?<NoYear/>:<>
    <Result query={metrics}>{rows=><Tiles rows={rows} base="/principal"/>}</Result>
    <Section title="Compare departments" about="Select a heading to sort. Open a department for its people." flush><DepartmentTable brief/></Section>
    <Section title="Late or due soon" about="Approved courses that are overdue or due within 30 days." action={<WLink to="/principal/risks">See all</WLink>} flush><Result query={risks}>{rows=><Table brief rows={rows.slice(0,10)} columns={riskColumns} link={r=>'/principal/applications/'+r.id} empty="No approved course is overdue or due within 30 days."/>}</Result></Section></>}</Page>;
}
const views:Record<string,{path:string,title:string,about:string,columns:Columns,filters:Record<string,string>,empty:string,link?:string}>={
  applications:{path:'/reports/applications',title:'Applications',about:'Every application submitted in the chosen year.',columns:{title:'Course',applicant:'Faculty member',department:'Department',status:'Stage',submitted_at:'Submitted'},filters:{department:'Department',status:'Stage'},empty:'No application was submitted this year.',link:'applications'},
  certificates:{path:'/certificates',title:'Certificates',about:'Every certificate uploaded in the chosen year.',columns:{title:'Course',applicant:personColumn,status:'Status',submitted_at:'Uploaded'},filters:{status:'Status'},empty:'No certificate was submitted this year.',link:'certificates'},
  risks:{path:'/reports/risks',title:'Completion risks',about:'Approved courses that are overdue or due within 30 days.',columns:riskColumns,filters:{risk:'Risk'},empty:'No approved course is overdue or due within 30 days.',link:'applications'},
  provisioning:{path:'/oversight/provisioning',title:'Staff access',about:'Who has a staff record and who has signed in with Google.',columns:{name:{label:'Name',render:r=><Titled title={r.name} note={r.employee_id}/>,text:r=>r.name+' '+r.employee_id},department:'Department',google_bound:{label:'Signed in with Google',render:r=>r.google_bound?<Badge value="VERIFIED" label="Yes"/>:<Badge value="NONE" label="Not yet"/>,text:r=>r.google_bound?'Yes':'Not yet'}},filters:{department:'Department',google_bound:'Signed in'},empty:'No staff member was employed in this year.'},
  audit:{path:'/reports/audit',title:'Audit history',about:'The 100 most recent changes and decisions.',columns:{event:'What happened',resource:'Record',actor:{label:'By',render:r=><Titled title={r.actor??'AKUS'} note={r.department}/>},reason:'Reason',recorded_at:'When'},filters:{resource:'Record'},empty:'Nothing has been recorded yet.'}
};
function List({kind}:{kind:string}){
  const {year}=useWorkspace(),view=views[kind],query=useData(scoped(view.path,year),!!year);
  return <Page title={view.title} about={view.about}>{!year?<NoYear/>:<Result query={query}>{rows=><Table rows={rows} columns={view.columns} filters={view.filters} link={view.link?r=>'/principal/'+view.link+'/'+r.id:undefined} empty={view.empty}/>}</Result>}</Page>;
}
function Quotas(){const {year}=useWorkspace(),query=useData(scoped('/reports/quotas',year),!!year);return <Page title="Seats" about="Seats used and free for each course in every department.">{!year?<NoYear/>:<Result query={query}>{rows=><SeatTable institution rows={rows} link={r=>'/principal/quotas/'+r.id}/>}</Result>}</Page>;}
function DepartmentRecord(){
  const {id}=useParams(),{year}=useWorkspace(),query=useData(scoped('/oversight/departments',year),!!year),row=query.data?.find(r=>r.id===id);
  return <Page kicker="Department" title={row?.name??'Department'} icon={row&&<KindIcon kind="department" large/>} about={row&&row.code+' · '+row.staff+' staff this year'}>{!year&&<NoYear/>}<Result query={query}>{()=>row?<><Tiles rows={[row]} base="/principal"/><h2 className="divide">People</h2><PeopleTable base="/principal" department={id}/></>:<Empty>This department has no records for the chosen year.</Empty>}</Result></Page>;
}
function SeatsRecord(){
  const {id}=useParams(),query=useData<Row>('/offering-quotas/'+id),r=query.data;
  return <Page kicker="Seats" title={r?.title??'Course'} icon={r&&<KindIcon kind="seat" large/>}><Result query={query}>{r=><Section title={r.occupied+' of '+r.seat_limit+' seats taken'}><SeatBar row={r} legend/></Section>}</Result></Page>;
}
/** Read-only oversight of the whole institution. */
export function Principal(){
  return <Routes><Route index element={<Navigate to="overview" replace/>}/><Route path="overview" element={<Overview/>}/>
    <Route path="departments" element={<Page title="Departments" about="Open a department to see its people and progress."><DepartmentTable/></Page>}/><Route path="departments/:id" element={<DepartmentRecord/>}/>
    <Route path="faculty" element={<PeopleList title="Faculty" about="Open a person to see their courses, requirements and subjects." base="/principal"/>}/><Route path="faculty/:id" element={<FacultyRecord office="principal"/>}/>
    <Route path="compliance/annual" element={<PeopleList title="Annual completion" about="One course of 12 weeks or more, or two different four-week courses." base="/principal" due/>}/><Route path="compliance/subjects" element={<SilverList base="/principal"/>}/>
    {Object.keys(views).map(kind=><Route key={kind} path={kind} element={<List key={kind} kind={kind}/>}/>)}
    <Route path="quotas" element={<Quotas/>}/><Route path="quotas/:id" element={<SeatsRecord/>}/><Route path="applications/:id" element={<ReviewApplication office="principal"/>}/><Route path="certificates/:id" element={<ReviewCertificate office="principal"/>}/>
    <Route path="reports" element={<Report/>}/><Route path="reports/history" element={<Report historical/>}/><Route path="*" element={<Missing/>}/></Routes>;
}
