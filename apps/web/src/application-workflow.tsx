import React from 'react';
import {Link,useNavigate,useParams} from 'react-router';
import {Page,Result,Table,Form,Details,WLink,useData,useAction,useWorkspace,yearPath,type Row} from './ui.tsx';

export function Eligibility({offeringId,year}:{offeringId:string,year:string}){
 const q=useData<Row>('/offerings/'+offeringId+'/eligibility?year='+year,!!year);
 if(!year)return <p>Select an authorized academic year to check eligibility.</p>;
 return <Result query={q}>{r=><><Details row={{...r,capacity:r.seat_limit??r.default_limit,remaining:r.available??r.default_limit}} fields={{eligible:'Provider and academic eligibility',weeks:'Duration in weeks',existing_attempt:'Existing certificate or unresolved attempt',annual_obligation:'Established annual obligation',capacity:'Departmental seat limit',remaining:'Seats available'}}/>{r.existing_attempt&&<p>A certified course or unresolved prior attempt requires review before another submission.</p>}{r.seat_limit==null&&r.default_limit==null&&<p>The HoD must configure a default quota before submission.</p>}</>}</Result>;
}
type Step='eligibility'|'evidence-entry'|'review-submit';
export function ApplicationStep({step}:{step:Step}){
 const {id}=useParams(),{year}=useWorkspace(),q=useData<Row>('/applications/'+id),a=useAction(),nav=useNavigate();
 const names={eligibility:'Check eligibility','evidence-entry':'Participation information','review-submit':'Review and submit'};
 return <Page title={names[step]}><Result query={q}>{r=>{
  const base='/app/nptel/applications/'+id;
  if(r.status!=='DRAFT')return <><p>This application is now {r.status.replaceAll('_',' ').toLowerCase()}.</p><WLink to={base}>Open application details</WLink></>;
  return <><h2>{r.title}</h2><nav className="tabs" aria-label="Application steps">{Object.entries(names).map(([url,title])=><WLink key={url} to={base+'/'+url}>{title}</WLink>)}</nav>
  {step==='eligibility'&&<><Eligibility offeringId={r.offering_id} year={r.academic_year_id}/><WLink to={base+'/evidence-entry'}>Continue to participation information</WLink></>}
  {step==='evidence-entry'&&<Form busy={a.busy} label="Save and review" fields={[{key:'purpose',label:'Academic purpose and relevance',value:r.purpose,type:'textarea'},{key:'share',label:'I will share examination scores with the college',type:'select',value:r.share_scores?'yes':'no',options:[{value:'yes',label:'Yes'},{value:'no',label:'No'}]},{key:'emerging',label:'Emerging technology MOOC',type:'select',value:r.emerging?'yes':'no',options:[{value:'yes',label:'Yes'},{value:'no',label:'No'}]}]} submit={f=>a.run('/applications/'+id+'/draft','PATCH',{expectedVersion:r.version,purpose:f.get('purpose'),shareScores:f.get('share')==='yes',emerging:f.get('emerging')==='yes'},()=>nav(yearPath(base+'/review-submit',year)))}/>}
  {step==='review-submit'&&<><Details row={r} fields={{applicant:'Applicant',title:'Exact offering',purpose:'Purpose',share_scores:'Score sharing acknowledged',emerging:'Emerging technology MOOC'}}/><Eligibility offeringId={r.offering_id} year={r.academic_year_id}/><p>Submitting reserves one available seat in your department. The current reviewer receives the application.</p><button className="primary" disabled={a.busy||!r.share_scores} onClick={()=>void a.run(base.replace('/app/nptel','')+'/submit','POST',{expectedVersion:r.version},()=>nav(yearPath(base,year)))}>Submit application</button>{!r.share_scores&&<p>Complete the score-sharing acknowledgment first.</p>}</>}{a.feedback}</>;
 }}</Result></Page>;
}
export function ApplicationRecord({kind}:{kind:'quota'|'timeline'|'evidence'}){
 const {id}=useParams(),q=useData<Row[]|Row|null>('/applications/'+id+'/'+kind);
 const label={quota:'Seat reservation',timeline:'Application timeline',evidence:'Submitted evidence'}[kind];
 return <Page title={label}><WLink to={'/app/nptel/applications/'+id}>Application details</WLink><Result query={q}>{r=>Array.isArray(r)?<Table rows={r} columns={kind==='timeline'?{event:'Event',reason:'Reason',actor_role:'Acting role',recorded_at:'Recorded'}:{status:'Evidence status',submitted_at:'Submitted',evidence_version:'Version'}} link={kind==='evidence'?x=>'/app/nptel/certificates/'+x.id:undefined}/>:r?<Details row={r} fields={{state:'Reservation state',held_at:'Held since',changed_at:'Last transition'}}/>:<p>No seat has been reserved for this draft.</p>}</Result></Page>;
}
export function PersonalCourses({kind}:{kind:'drafts'|'active'|'history'}){
 const {year,years}=useWorkspace(),{yearId}=useParams(),chosen=yearId??year,allowed=years.some(y=>y.id===chosen);
 const q=useData('/applications?scope=personal&year='+chosen,allowed);
 const title={drafts:'Saved drafts',active:'Active courses',history:'Academic year history'}[kind];
 return <Page title={title}>{kind==='history'&&!yearId&&years.length>0&&<nav className="tabs" aria-label="Academic year histories">{years.map(y=><Link key={y.id} to={yearPath('/app/nptel/history/'+y.id,y.id)}>{y.start_date.slice(0,4)}–{y.end_date.slice(0,4)}</Link>)}</nav>}{allowed?<Result query={q}>{rows=><Table rows={rows.filter(r=>kind==='drafts'?r.status==='DRAFT':kind==='active'?r.status==='APPROVED'&&!r.attempt_closed:r.status!=='DRAFT')} columns={{title:'Course',status:'Stage',submitted_at:'Submitted'}} link={r=>kind==='active'?'/app/nptel/active-courses/'+r.id:'/app/nptel/applications/'+r.id+(kind==='drafts'?'/eligibility':'')}/>}</Result>:<p>No authorized academic year is available for this view.</p>}</Page>;
}
export function PriorAttempts(){
 const q=useData('/prior-outcome-reviews'),courses=useData('/courses'),applications=useData('/applications?scope=personal');
 const a=useAction(),{user}=useWorkspace(),[course,setCourse]=React.useState('');
 return <Page title="Prior course outcomes"><Result query={q}>{rows=><Table rows={rows.filter(r=>r.staff_id===user.id)} columns={{title:'Course',claim:'Reported outcome',source:'Evidence reference',status:'Review status'}} link={r=>'/app/nptel/prior-attempts/'+r.id}/>}</Result>
 <h2>Request prior outcome review</h2><Result query={courses}>{rows=><label>Canonical course<select value={course} onChange={e=>setCourse(e.target.value)}><option value="">Select…</option>{[...new Map(rows.map(r=>[r.canonical_id,r.title])).entries()].map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>}</Result>
 {course&&<Result query={applications}>{rows=><Form key={course} busy={a.busy} label="Request review" fields={[
 {key:'applicationId',label:'Previous AKUS participation, if recorded',type:'select',required:false,options:rows.filter(r=>r.canonical_id===course&&r.status==='APPROVED').map(r=>({value:r.id,label:[r.title,r.external_id,r.year_start].join(' · ')}))},
 {key:'claim',label:'Previous outcome',type:'textarea'},{key:'source',label:'Official evidence reference'}]}
 submit={f=>a.run('/prior-outcome-reviews','POST',{canonicalId:course,applicationId:f.get('applicationId')||null,claim:f.get('claim'),source:f.get('source')})}/>}</Result>}{a.feedback}</Page>;
}
