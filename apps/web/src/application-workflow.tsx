import React from 'react';
import {useNavigate,useParams} from 'react-router';
import {Page,Result,Table,Form,Details,Tabs,WLink,NoYear,canApply,useData,useAction,useWorkspace,yearPath,type Row,type Tab} from './ui.tsx';
import {words,yearName} from './format.tsx';
import {personal} from './prefetch.ts';

/** Where an application stands, from draft to verified certificate. */
export function Stages({application:a}:{application:Row}){
 if(['REJECTED','WITHDRAWN','CLOSED_SEPARATION','INTEGRITY_REVIEW'].includes(a.status))return null;
 const direct=a.status==='PENDING_HOD_REVIEW'&&a.direct_review,steps=['Draft',...(direct?[]:['DRC review']),'HoD review','Course and examination','Certificate','Complete'];
 const at=a.status==='DRAFT'?0:a.status==='PENDING_DRC_REVIEW'?1:a.status==='PENDING_HOD_REVIEW'?steps.indexOf('HoD review'):!a.certificate_status?steps.indexOf('Course and examination'):a.certificate_status==='VERIFIED'?steps.length:steps.indexOf('Certificate');
 return <ol className="stages" aria-label="Progress of this application">{steps.map((s,i)=><li key={s} className={i<at?'done':i===at?'now':''} aria-current={i===at?'step':undefined}><span className="sr">{i<at?'Completed: ':i===at?'Current: ':'Next: '}</span>{s}</li>)}</ol>;
}
export function Eligibility({offeringId,year}:{offeringId:string,year:string}){
 const {user,years}=useWorkspace(),q=useData<Row>('/offerings/'+offeringId+'/eligibility?year='+year,!!year),chosen=years.find(y=>y.id===year);
 if(!year)return <NoYear/>;
 return <Result query={q}>{r=><>{r.can_submit?<p className="notice good"><strong>You can apply for this course.</strong> Submitting holds one seat in your department.</p>
  :<div className={canApply(user)?'notice pending':'notice'}><strong>{canApply(user)?'You cannot submit an application for this course yet.':'Applications are not open to your current role.'}</strong><ul>{r.reasons?.map((reason:string)=><li key={reason}>{reason}</li>)}</ul></div>}
  <Details row={{...r,department:user.department,year:chosen&&yearName(chosen as never),capacity:r.seat_limit??r.default_limit,remaining:r.available??r.default_limit,certified:r.certified?'You hold a verified certificate':r.outcome_pending?'Earlier outcome under review':r.open_attempt?'You have an open application':r.outcome_needed?'Earlier outcome needs review':'No earlier attempt recorded'}}
   fields={{department:'Department',year:'Academic year',eligible:'Provider and academic eligibility',weeks:'Duration in weeks',certified:'Your history with this course',annual_obligation:'Counts toward your annual obligation',capacity:'Departmental seat limit',remaining:'Seats available'}}/></>}</Result>;
}
type Step='eligibility'|'evidence-entry'|'review-submit';
export function ApplicationStep({step}:{step:Step}){
 const {id}=useParams(),{year}=useWorkspace(),q=useData<Row>('/applications/'+id),subjects=useData('/me/compliance/subjects',step==='eligibility'),a=useAction(),nav=useNavigate();
 const names={eligibility:'Check eligibility','evidence-entry':'Participation information','review-submit':'Review and submit'};
 return <Page title={names[step]}><Result query={q}>{r=>{
  const base='/app/nptel/applications/'+id;
  if(r.status!=='DRAFT')return <><p>This application is now {words(r.status).toLowerCase().replace('drc','DRC').replace('hod','HoD')}.</p><WLink className="button" to={base}>Open application details</WLink></>;
  return <><h2>{r.title}</h2><Tabs label="Application steps" items={Object.entries(names).map(([url,title]):Tab=>[base+'/'+url,title])}/>
  {step==='eligibility'&&<><Eligibility offeringId={r.offering_id} year={r.academic_year_id}/><h3>Your teaching subjects</h3><Result query={subjects}>{rows=><Table brief rows={rows} columns={{name:'Subject',deadline:'Silver deadline',satisfied:'Fulfilled'}} empty="No teaching subject has been assigned to you."/>}</Result><p><WLink className="button primary" to={base+'/evidence-entry'}>Continue to participation information</WLink></p></>}
  {step==='evidence-entry'&&<Form busy={a.busy} label="Save and review" fields={[{key:'purpose',label:'Academic purpose and relevance',value:r.purpose,type:'textarea'},{key:'share',label:'I will share examination scores with the college',type:'select',value:r.share_scores?'yes':'no',options:[{value:'yes',label:'Yes'},{value:'no',label:'No'}]},{key:'emerging',label:'Emerging technology MOOC',type:'select',value:r.emerging?'yes':'no',options:[{value:'yes',label:'Yes'},{value:'no',label:'No'}]}]} submit={f=>a.run('/applications/'+id+'/draft','PATCH',{expectedVersion:r.version,purpose:f.get('purpose'),shareScores:f.get('share')==='yes',emerging:f.get('emerging')==='yes'},()=>nav(yearPath(base+'/review-submit',year)),'Draft updated.')}/>}
  {step==='review-submit'&&<><Details row={r} fields={{applicant:'Applicant',title:'Exact offering',external_id:'Offering identifier',purpose:'Purpose',share_scores:'Score sharing acknowledged',emerging:'Emerging technology MOOC'}}/><Eligibility offeringId={r.offering_id} year={r.academic_year_id}/><p>Submitting reserves one available seat in your department. The current reviewer receives the application.</p>{!r.share_scores&&<p className="notice pending">Complete the score-sharing acknowledgment first. <WLink to={base+'/evidence-entry'}>Update participation information</WLink></p>}<button className="primary" disabled={a.busy||!r.share_scores} onClick={()=>void a.run('/applications/'+id+'/submit','POST',{expectedVersion:r.version},()=>nav(yearPath(base,year)),'Application submitted. Your seat is held.')}>{a.busy?'Submitting…':'Submit application'}</button></>}{a.feedback}</>;
 }}</Result></Page>;
}
export function ApplicationRecord({kind}:{kind:'quota'|'timeline'|'evidence'}){
 const {id}=useParams(),q=useData<Row[]|Row|null>('/applications/'+id+'/'+kind);
 const label={quota:'Seat reservation',timeline:'Application timeline',evidence:'Submitted evidence'}[kind];
 return <Page title={label} action={<WLink to={'/app/nptel/applications/'+id}>Application details</WLink>}><Tabs label="Application records" items={['timeline','quota','evidence'].map((k):Tab=>['/app/nptel/applications/'+id+'/'+k,words(k)])}/><Result query={q}>{r=>Array.isArray(r)?<Table brief rows={r} columns={kind==='timeline'?{event:'Event',actor:'By',actor_role:'Acting as',reason:'Reason',recorded_at:'Recorded'}:{status:'Evidence status',submitted_at:'Submitted',evidence_version:'Version'}} link={kind==='evidence'?x=>'/app/nptel/certificates/'+x.id:undefined} empty={kind==='evidence'?'No certificate has been submitted for this application.':undefined}/>:r?<Details row={r} fields={{state:'Reservation state',held_at:'Held since',changed_at:'Last change'}}/>:<p className="empty">No seat is reserved. A seat is held when you submit the application.</p>}</Result></Page>;
}
const courseViews={
 drafts:{title:'Saved drafts',columns:{title:'Course',weeks:'Weeks',created_at:'Started'},empty:'No saved drafts for this year.'},
 active:{title:'Active courses',columns:{title:'Course',enrolled_on:'Enrolled on',scheduled_exam:'Examination',effective_date:'Completion deadline',certificate_status:'Certificate'},empty:'No active courses for this year. A course becomes active when the HoD approves your application.'},
 history:{title:'Academic year history',columns:{title:'Course',status:'Stage',submitted_at:'Submitted',certificate_status:'Certificate'},empty:'No applications were submitted in this year.'}
};
export function PersonalCourses({kind}:{kind:'drafts'|'active'|'history'}){
 const {year,years}=useWorkspace(),{yearId}=useParams(),chosen=yearId??year,allowed=years.some(y=>y.id===chosen),view=courseViews[kind];
 const q=useData(personal('applications',chosen),allowed);
 return <Page title={view.title}>{kind==='history'&&years.length>0&&<nav className="tabs" aria-label="Academic year histories">{years.map(y=><WLink key={y.id} current={y.id===chosen} to={'/app/nptel/history/'+y.id}>{yearName(y as never)}</WLink>)}</nav>}{allowed?<Result query={q}>{rows=><Table rows={rows.filter(r=>kind==='drafts'?r.status==='DRAFT':kind==='active'?r.status==='APPROVED'&&!r.attempt_closed:r.status!=='DRAFT')} columns={view.columns as Record<string,string>} link={r=>kind==='active'?'/app/nptel/active-courses/'+r.id:'/app/nptel/applications/'+r.id+(kind==='drafts'?'/eligibility':'')} empty={view.empty}/>}</Result>:<NoYear/>}</Page>;
}
export function PriorAttempts(){
 const q=useData('/prior-outcome-reviews'),courses=useData('/courses'),applications=useData('/applications?scope=personal');
 const a=useAction(),{user}=useWorkspace(),[course,setCourse]=React.useState('');
 return <Page title="Prior course outcomes"><p>A course can be repeated only after the HoD verifies that your earlier attempt ended without a certificate.</p><Result query={q}>{rows=><Table brief rows={rows.filter(r=>r.staff_id===user.id)} columns={{title:'Course',claim:'Reported outcome',source:'Evidence reference',status:'Review status'}} link={r=>'/app/nptel/prior-attempts/'+r.id} empty="You have not requested a prior outcome review."/>}</Result>
 <h2>Request prior outcome review</h2><Result query={courses}>{rows=>rows.length?<label className="filter">Canonical course<select value={course} onChange={e=>setCourse(e.target.value)}><option value="">Select…</option>{[...new Map(rows.map(r=>[r.canonical_id,r.title])).entries()].map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>:<p className="empty">The course must be imported before its earlier outcome can be reviewed. <WLink to="/app/nptel/explore/import">Import course</WLink></p>}</Result>
 {course&&<Result query={applications}>{rows=>{const mine=rows.filter(r=>r.canonical_id===course&&r.status==='APPROVED');return <Form key={course} clear busy={a.busy} label="Request review" fields={[
 {key:'applicationId',label:'Previous AKUS participation, if recorded',type:'select',required:false,options:mine.map(r=>({value:r.id,label:[r.title,r.external_id,r.year_start].join(' · ')})),help:mine.length?undefined:'AKUS holds no approved application for this course. Leave this empty.'},
 {key:'claim',label:'Previous outcome',type:'textarea'},{key:'source',label:'Official evidence reference'}]}
 submit={f=>a.run('/prior-outcome-reviews','POST',{canonicalId:course,applicationId:f.get('applicationId')||null,claim:f.get('claim'),source:f.get('source')},()=>setCourse(''),'Review requested. The HoD has been told.')}/>;}}</Result>}{a.feedback}</Page>;
}
