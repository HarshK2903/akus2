import {countdown} from '../../../packages/policy/src/policy.ts';
import {useParams} from 'react-router';
import {Page,Result,Table,Details,WLink,Form,useData,useWorkspace,useAction,type Row} from './ui.tsx';
import {ParticipationDocuments} from './participation.tsx';

export function CourseDetail(){
 const {id}=useParams(),course=useData<Row>('/courses/'+id),offerings=useData('/courses/'+id+'/offerings');
 return <Page title="Course record"><Result query={course}>{r=><h2>{r.title}</h2>}</Result><h2>Offerings</h2><Result query={offerings}>{rows=><Table rows={rows} columns={{external_id:'Offering',provider:'Provider',start_date:'Starts',weeks:'Weeks',eligible:'Eligible'}} link={r=>'/app/nptel/offerings/'+r.id}/>}</Result></Page>;
}

export function PersonalObligation({kind}:{kind:'annual'|'subjects'}){
 const {id}=useParams(),{year}=useWorkspace(),base='/me/compliance/'+kind,q=useData<Row[]|Row>(id?base+'/'+id:base);
 const fields:Record<string,string>=kind==='annual'?{eligibility_date:'Eligible from',percent:'Verified completion (%)'}:{name:'Teaching subject',start_date:'First official assignment',deadline:'Silver deadline',satisfied:'Fulfilled'};
 return <Page title={kind==='annual'?'Annual completion':'Subject Silver obligations'}><Result query={q}>{rows=>Array.isArray(rows)?
  <Table rows={kind==='annual'?rows.filter(r=>r.academic_year_id===year):rows} columns={fields} link={r=>'/app/nptel/compliance/'+kind+'/'+(kind==='annual'?r.academic_year_id:r.id)}/>:<><Details row={rows} fields={fields}/>{kind==='subjects'&&!rows.satisfied&&<p>{countdown(rows.remaining_days)}</p>}</>}</Result></Page>;
}

export function Enrollment({summary=false}:{summary?:boolean}){
 const {id}=useParams(),q=useData<Row>('/applications/'+id),base='/app/nptel/active-courses/'+id;
 return <Page title={summary?'Active course':'External enrollment'}><Result query={q}>{r=><><h2>{r.title}</h2><Details row={r} fields={{status:'Institutional approval',effective_date:'Completion deadline',scheduled_exam:'Scheduled examination',seat:'Seat reservation'}}/>{summary?<nav className="tabs"><WLink to={base+'/enrollment'}>Enrollment evidence</WLink><WLink to={base+'/exam'}>Exam participation</WLink><WLink to={base+'/certificate-upload'}>Submit certificate</WLink></nav>:<ParticipationDocuments application={r}/>}</>}</Result></Page>;
}

export function EvidenceHistory(){
 const {id}=useParams(),q=useData('/certificates/'+id+'/history');
 return <Page title="Certificate evidence history"><Result query={q}>{rows=>rows.map(r=><section key={r.version}><h2>Version {r.version}</h2><Details row={r} fields={{holder:'Holder',title:'Course',actual_exam:'Exam date',score:'Final score',classification:'Classification',reason:'Reason',recorded_at:'Recorded'}}/><a href={'/api/v1/certificates/'+id+'/evidence?version='+r.version}>Download this version</a> <a href={r.verification_url} rel="noreferrer" target="_blank">Official verification</a></section>)}</Result></Page>;
}

export function PriorOutcome(){
 const {id}=useParams(),{user}=useWorkspace(),q=useData('/prior-outcome-reviews');
 return <Page title="Prior outcome review"><Result query={q}>{rows=>{const record=rows.find(r=>r.id===id&&r.staff_id===user.id);return record?<Details row={record} fields={{title:'Course',claim:'Reported outcome',source:'Official source',status:'Decision',created_at:'Submitted'}}/>:<p>Prior outcome unavailable.</p>;}}</Result></Page>;
}

export function DepartmentHistory({decisions=false}:{decisions?:boolean}){
 const {year}=useWorkspace(),q=useData((decisions?'/department-decisions':'/reports/applications')+'?year='+year,!!year);
 return <Page title={decisions?'Department decisions':'Department application history'}>{year?<Result query={q}>{rows=><Table rows={rows} columns={decisions?{title:'Course',event:'Decision',actor_role:'Acting role',reason:'Reason',recorded_at:'Recorded'}:{title:'Course',applicant:'Faculty',status:'Stage',submitted_at:'Submitted'}}/>}</Result>:<p>No authorized academic year is available.</p>}</Page>;
}

export function DepartmentCompliance({subjects=false}:{subjects?:boolean}){
 const {year}=useWorkspace(),q=useData((subjects?'/reports/subject-compliance':'/oversight/faculty')+'?year='+year,!!year);
 return <Page title={subjects?'Department subject Silver':'Department annual completion'}>{year?<Result query={q}>{rows=><Table rows={subjects?rows:rows.filter(r=>r.annual_percent!=null)} columns={subjects?{subject:'Subject',applicant:'Faculty',deadline:'Deadline',satisfied:'Fulfilled'}:{name:'Faculty',employee_id:'Employee ID',annual_percent:'Verified completion (%)'}}/>}</Result>:<p>No authorized academic year is available.</p>}</Page>;
}

export function QuotaRecord({section}:{section:'details'|'reservations'|'history'}){
 const {id}=useParams(),q=useData<Row>('/offering-quotas/'+id),items=useData('/offering-quotas/'+id+'/'+section,section!=='details'),a=useAction(),base='/hod/quotas/'+id;
 return <Page title={{details:'Offering quota',reservations:'Reservation ledger',history:'Quota revision history'}[section]}><nav className="tabs"><WLink to={base}>Usage</WLink><WLink to={base+'/reservations'}>Reservations</WLink><WLink to={base+'/history'}>History</WLink><WLink to={base+'/edit'}>Revise capacity</WLink></nav>
 {section==='details'?<Result query={q}>{r=><><Details row={r} fields={{seat_limit:'Capacity',occupied:'Occupied',held:'Held',confirmed:'Confirmed',consumed:'Consumed',over_capacity:'Over capacity',available:'Available'}}/><Form busy={a.busy} label="Reconcile against reservations" fields={[{key:'reason',label:'Reason for reconciliation'}]} submit={f=>a.run('/offering-quotas/'+id+'/reconcile','POST',{reason:f.get('reason'),expectedVersion:r.version})}/>{a.feedback}</>}</Result>:<Result query={items}>{rows=><Table rows={rows} columns={section==='history'?{event:'Action',reason:'Reason',actor_role:'Acting role',recorded_at:'Recorded'}:{name:'Faculty',state:'Seat status',held_at:'Reserved',changed_at:'Last change'}}/>}</Result>}</Page>;
}

export function TeachingContext({applicationId}:{applicationId:string}){
 const q=useData('/applications/'+applicationId+'/teaching-context');
 return <section><h2>Teaching subjects and Silver obligations</h2><Result query={q}>{rows=><Table rows={rows} columns={{name:'Subject',currently_taught:'Currently taught',start_date:'First assigned',deadline:'Silver deadline',satisfied:'Fulfilled'}} empty="No official subject obligations for this employment period."/>}</Result></section>;
}
