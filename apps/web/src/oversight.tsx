import React from 'react';
import {Route,Routes,useParams} from 'react-router';
import {Result,Page,Table,Details,WLink,useData,useWorkspace,type Row} from './ui.tsx';
import {Report} from './settings.tsx';
const views={
 departments:{path:'/oversight/departments',title:'Departments',columns:{name:'Department',annual_required:'Annual obligations',annual_fulfilled:'Fulfilled',subject_required:'Subject obligations',subject_fulfilled:'Silver fulfilled'}},
 faculty:{path:'/oversight/faculty',title:'Faculty',columns:{name:'Faculty',employee_id:'Employee ID',department:'Department',annual_percent:'Annual completion (%)'}},
 applications:{path:'/reports/applications',title:'Applications',columns:{title:'Course',applicant:'Faculty',department:'Department',status:'Stage'}},
 quotas:{path:'/reports/quotas',title:'Offering quotas',columns:{department:'Department',title:'Offering',seat_limit:'Limit',occupied:'Occupied',available:'Available',over_capacity:'Over capacity'}},
 certificates:{path:'/certificates',title:'Certificates',columns:{title:'Course',status:'Verification status',submitted_at:'Submitted'}},
 'compliance/subjects':{path:'/reports/subject-compliance',title:'Subject Silver',columns:{applicant:'Faculty',subject:'Subject',department:'Department',deadline:'Deadline',satisfied:'Fulfilled'}},
 risks:{path:'/reports/risks',title:'Completion risks',columns:{applicant:'Faculty',title:'Course',risk:'Risk',effective_date:'Completion deadline'}},
 provisioning:{path:'/oversight/provisioning',title:'Provisioning',columns:{name:'Staff',employee_id:'Employee ID',department:'Department',provisioned:'Provisioned',google_bound:'Google account bound'}},
 audit:{path:'/reports/audit',title:'Audit history',columns:{resource:'Record type',actor_role:'Historical role',event:'Event',reason:'Reason',recorded_at:'Recorded'}}
};
type View=keyof typeof views;
function List({kind,department,office='principal'}:{kind:View,department?:string,office?:string}){
 const {year}=useWorkspace(),spec=views[kind];
 const q=useData(spec.path+'?year='+year+(department?'&department='+department:''),!!year||kind==='audit');
 const target:Partial<Record<View,string>>={departments:'departments',faculty:'faculty',applications:'applications',risks:'applications',quotas:'quotas',certificates:'certificates'};
 if(!year&&kind!=='audit')return <p>No authorized academic year is available.</p>;
 return <Result query={q}>{rows=><Table rows={rows} columns={spec.columns} link={target[kind]?r=>'/'+office+'/'+target[kind]+'/'+r.id:undefined}/>}</Result>;
}
export function FacultyDetails({office='principal',section}:{office?:string,section?:string}){
 const {id}=useParams(),{year}=useWorkspace(),q=useData<Row>('/oversight/faculty/'+id+'?year='+year);
 return <Page title="Faculty academic record"><Result query={q}>{r=><><Details row={r} fields={{name:'Faculty',employee_id:'Employee ID',designation:'Designation',department:'Department'}}/>{office!=='principal'&&<nav className="tabs"><WLink to={'/'+office+'/faculty/'+id+'/applications'}>Applications</WLink><WLink to={'/'+office+'/faculty/'+id+(office==='drc'?'/subjects':'/compliance')}>Subject and annual obligations</WLink></nav>}{section!=='applications'&&<><h2>Annual obligation</h2><Table rows={r.annual} columns={{eligibility_date:'Eligible from',percent:'Verified completion (%)'}}/><h2>Teaching subjects</h2><Table rows={r.subjects} columns={{name:'Subject',deadline:'Silver deadline',satisfied:'Fulfilled'}}/></>}{(!section||section==='applications')&&<><h2>Applications</h2><Table rows={r.applications} columns={{title:'Course',status:'Stage'}} link={a=>'/'+office+'/applications/'+a.id}/></>}</>}</Result></Page>;
}
function Department(){const {id}=useParams(),{year}=useWorkspace(),q=useData('/oversight/departments?year='+year);return <Page title="Department oversight"><Result query={q}>{rows=>{const s=rows.find(r=>r.id===id);return s?<><h2>{s.name}</h2><Details row={s} fields={{code:'Code',annual_required:'Annual obligations',annual_fulfilled:'Fulfilled',pending:'Pending reviews',occupied:'Origin seats occupied',subject_required:'Subject obligations',subject_fulfilled:'Silver fulfilled'}}/><h2>Faculty</h2><List kind="faculty" department={id}/></>:<p>Department unavailable for this year.</p>;}}</Result></Page>;}
function Detail({kind}:{kind:'applications'|'quotas'|'certificates'}){const {id}=useParams(),q=useData<Row>((kind==='quotas'?'/offering-quotas/':'/'+kind+'/')+id);return <Page title={views[kind].title+' · detail'}><Result query={q}>{r=><><Details row={r} fields={kind==='applications'?{title:'Course',applicant:'Faculty',purpose:'Purpose',status:'Stage',effective_date:'Completion deadline',seat:'Origin seat'}:kind==='quotas'?{seat_limit:'Capacity',held:'Held',confirmed:'Confirmed',consumed:'Consumed',available:'Available'}:{status:'Status',submitted_at:'Submitted',evidence_version:'Evidence version'}}/>{kind==='certificates'&&<a href={'/api/v1/certificates/'+id+'/evidence'}>Download verified-access evidence</a>}</>}</Result></Page>;}
export function Principal(){return <><nav className="tabs" aria-label="Principal oversight"><WLink to="/principal/overview">Overview</WLink>{Object.entries(views).map(([p,s])=><WLink key={p} to={'/principal/'+p}>{s.title}</WLink>)}<WLink to="/principal/reports/history">Historical reports</WLink></nav><Routes><Route path="overview" element={<Report/>}/><Route path="departments/:id" element={<Department/>}/><Route path="faculty/:id" element={<FacultyDetails/>}/>{(['applications','quotas','certificates'] as const).map(k=><Route key={k} path={k+'/:id'} element={<Detail kind={k}/>}/>)}{Object.entries(views).map(([k,s])=><Route key={k} path={k} element={<Page title={s.title}><List kind={k as View}/></Page>}/>)}{['compliance/annual','reports','reports/history'].map(p=><Route key={p} path={p} element={<Report/>}/>)}<Route path="*" element={<Page title="Page unavailable"><WLink to="/principal/overview">Return to oversight</WLink></Page>}/></Routes></>;}
export function DepartmentFaculty({office}:{office:string}){return <Page title="Department faculty"><List kind="faculty" office={office}/></Page>;}
