import {countdown} from '../../../packages/policy/src/policy.ts';
import {useLocation,useParams} from 'react-router';
import {Page,Result,Table,Tabs,Details,WLink,Form,NoYear,useData,useWorkspace,useAction,type Row} from './ui.tsx';

import {CourseTabs,ParticipationDocuments,Schedule} from './participation.tsx';
import {scoped} from './prefetch.ts';

export function CourseDetail(){
 const {id}=useParams(),course=useData<Row>('/courses/'+id),offerings=useData('/courses/'+id+'/offerings');
 return <Page title={course.data?.title??'Course record'}><Result query={course}>{()=><p className="intro">Choose the offering you plan to take. Each offering has its own dates and departmental seats.</p>}</Result><h2>Offerings</h2><Result query={offerings}>{rows=><Table brief rows={rows} columns={{external_id:'Offering',provider:'Provider',start_date:'Starts',end_date:'Ends',weeks:'Weeks',eligible:'Eligible'}} link={r=>'/app/nptel/offerings/'+r.id}/>}</Result></Page>;
}

export function PersonalObligation({kind}:{kind:'annual'|'subjects'}){
 const {id}=useParams(),{year}=useWorkspace(),base='/me/compliance/'+kind,q=useData<Row[]|Row>(id?base+'/'+id:base);
 const fields:Record<string,string>=kind==='annual'?{eligibility_date:'Eligible from',percent:'Verified completion'}:{name:'Teaching subject',start_date:'First official assignment',deadline:'Silver deadline',satisfied:'Fulfilled'};
 return <Page title={kind==='annual'?'Annual completion':'Subject Silver obligations'}><p className="intro">{kind==='annual'?'Complete one course of at least 12 weeks, or two different four-week courses. Only verified certificates count.':'Each subject needs one relevant Elite + Silver or Elite + Gold certificate with at least 75%, within two calendar years of the first assignment.'}</p><Result query={q}>{rows=>Array.isArray(rows)?
  <Table rows={kind==='annual'?rows.filter(r=>r.academic_year_id===year):rows} columns={fields} link={r=>'/app/nptel/compliance/'+kind+'/'+(kind==='annual'?r.academic_year_id:r.id)} empty={kind==='annual'?'No annual obligation has been established for this year.':'No teaching subject has been assigned to you.'}/>:<><Details row={rows} fields={fields}/>{kind==='subjects'&&!rows.satisfied&&<p>{countdown(rows.remaining_days)}</p>}{kind==='annual'&&rows.percent<100&&<WLink className="button" to="/app/nptel/explore">Explore courses</WLink>}</>}</Result></Page>;
}

export function Enrollment({summary=false}:{summary?:boolean}){
 const {id}=useParams(),q=useData<Row>('/applications/'+id);
 return <Page title={summary?'Active course':'External enrollment'}><Result query={q}>{r=><><h2>{r.title}</h2><CourseTabs id={id}/>
  {summary?<><Details row={r} fields={{status:'Institutional approval',seat:'Seat reservation',start_date:'Commencement',end_date:'End date'}}/><Schedule record={r}/><div className="actions"><a className="button" href={r.url} target="_blank" rel="noreferrer">Open course website ↗</a><WLink to={'/app/nptel/applications/'+id}>Application details</WLink>{r.completion_days>=0&&!r.attempt_closed&&<WLink to={'/app/nptel/extensions/new/'+id}>Request extension</WLink>}</div></>:<ParticipationDocuments application={r}/>}</>}</Result></Page>;
}

export function EvidenceHistory(){
 const {id}=useParams(),q=useData('/certificates/'+id+'/history');
 return <Page title="Certificate evidence history"><Result query={q}>{rows=>rows.map(r=><section key={r.version}><h2>Version {r.version}</h2><Details row={r} fields={{holder:'Holder',title:'Course',actual_exam:'Exam date',score:'Final score',classification:'Classification',reason:'Reason',recorded_at:'Recorded'}}/><div className="actions"><a href={'/api/v1/certificates/'+id+'/evidence?version='+r.version}>Download this version</a> <a href={r.verification_url} rel="noreferrer" target="_blank">Official verification ↗</a></div></section>)}</Result></Page>;
}

export function PriorOutcome(){
 const {id}=useParams(),{user}=useWorkspace(),q=useData('/prior-outcome-reviews');
 return <Page title="Prior outcome review"><Result query={q}>{rows=>{const record=rows.find(r=>r.id===id&&r.staff_id===user.id);return record?<Details row={record} fields={{title:'Course',claim:'Reported outcome',source:'Official source',status:'Review status',created_at:'Submitted'}}/>:<p>Prior outcome unavailable.</p>;}}</Result></Page>;
}

export function DepartmentHistory({decisions=false}:{decisions?:boolean}){
 const {year}=useWorkspace(),q=useData(scoped(decisions?'/department-decisions':'/reports/applications',year),!!year),office=useLocation().pathname.split('/')[1];
 return <Page title={decisions?'Department decisions':'Department application history'}>{year?<Result query={q}>{rows=><Table rows={rows} columns={decisions?{title:'Course',applicant:'Faculty',event:'Decision',actor:'Decided by',actor_role:'Acting as',reason:'Reason',recorded_at:'Recorded'}:{title:'Course',applicant:'Faculty',status:'Stage',submitted_at:'Submitted'}} link={r=>'/'+office+'/applications/'+(decisions?r.resource_id:r.id)} empty={decisions?'No decision has been recorded this year.':'No application was submitted this year.'}/>}</Result>:<NoYear/>}</Page>;
}

export function DepartmentCompliance({subjects=false}:{subjects?:boolean}){
 const {year}=useWorkspace(),q=useData(scoped(subjects?'/reports/subject-compliance':'/oversight/faculty',year),!!year),office=useLocation().pathname.split('/')[1];
 return <Page title={subjects?'Department subject Silver':'Department annual completion'}>{year?<Result query={q}>{rows=><Table rows={subjects?rows:rows.filter(r=>r.annual_percent!=null)} columns={subjects?{subject:'Subject',applicant:'Faculty',start_date:'First assigned',deadline:'Deadline',satisfied:'Fulfilled'}:{name:'Faculty',employee_id:'Employee ID',annual_percent:'Verified completion'}} link={subjects?undefined:r=>'/'+office+'/faculty/'+r.id} empty={subjects?'No teaching subject is assigned in this department.':'No annual obligation is established for this year.'}/>}</Result>:<NoYear/>}</Page>;
}

export function QuotaRecord({section}:{section:'details'|'reservations'|'history'}){
 const {id}=useParams(),{user}=useWorkspace(),q=useData<Row>('/offering-quotas/'+id),items=useData('/offering-quotas/'+id+'/'+section,section!=='details'),a=useAction(),base='/hod/quotas/'+id;
 return <Page title={{details:'Offering quota',reservations:'Reservation ledger',history:'Quota revision history'}[section]}><Tabs label="Quota sections" items={[[base,'Usage'],[base+'/reservations','Reservations'],[base+'/history','History'],[base+'/edit','Revise capacity']]}/>
 {section==='details'?<Result query={q}>{r=><><h2>{r.title}</h2><Details row={r} fields={{seat_limit:'Capacity',occupied:'Occupied',held:'Held',confirmed:'Confirmed',consumed:'Used',over_capacity:'Over capacity',available:'Available'}}/>{user.review_permissions.QUOTA==='HOD'&&<details><summary>Check the seat count</summary><Form clear busy={a.busy} label="Reconcile against reservations" fields={[{key:'reason',label:'Reason for reconciliation'}]} submit={f=>a.run('/offering-quotas/'+id+'/reconcile','POST',{reason:f.get('reason'),expectedVersion:r.version},undefined,'The seat count matches the reservations.')}/></details>}{a.feedback}</>}</Result>:<Result query={items}>{rows=><Table rows={rows} columns={section==='history'?{event:'Action',actor:'By',actor_role:'Acting as',reason:'Reason',recorded_at:'Recorded'}:{name:'Faculty',state:'Seat status',held_at:'Reserved',changed_at:'Last change'}}/>}</Result>}</Page>;
}

export function TeachingContext({applicationId}:{applicationId:string}){
 const q=useData('/applications/'+applicationId+'/teaching-context');
 return <section><h2>Teaching subjects and Silver obligations</h2><Result query={q}>{rows=><Table brief rows={rows} columns={{name:'Subject',currently_taught:'Currently taught',start_date:'First assigned',deadline:'Silver deadline',satisfied:'Fulfilled'}} empty="No official subject obligations for this employment period."/>}</Result></section>;
}
