import {useState} from 'react';
import {useParams} from 'react-router';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {onDay,when,words,yearName} from '../lib/format.ts';
import {personal} from '../lib/prefetch.ts';
import {canApply,useData,useWorkspace,useYearName} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Empty,NoYear,Result} from '../components/Feedback.tsx';
import {Form} from '../components/Form.tsx';
import {WLink} from '../components/Nav.tsx';
import {Details,Page,Section,Split} from '../components/Page.tsx';
import {Lines,Said,Verdict} from '../components/Record.tsx';
import {Badge,KindIcon,Ring} from '../components/Status.tsx';
import {Table,Titled} from '../components/Table.tsx';

const annualRule='One verified course of 12 weeks or more, or two different verified four-week courses.';
function AnnualProgress({duty,open=false}:{duty:Row,open?:boolean}){
  const {user}=useWorkspace(),left=duty.percent>=100?'Your yearly requirement is complete.':duty.percent>0?'You are halfway. One more four-week course completes the year.':'No verified course counts toward this year yet.';
  return <div className="ring-row large"><Ring value={duty.percent} label="Annual completion"/><div><strong>{left}</strong><p>{annualRule}</p>{duty.percent<100&&canApply(user)&&<WLink className="button primary" to="/app/nptel/explore">Find a course</WLink>} {!open&&<WLink to={'/app/nptel/compliance/annual/'+duty.academic_year_id}>Details</WLink>}</div></div>;
}
/** Time used from the first assignment to the two-year deadline. */
function SubjectCard({subject:r,open=false}:{subject:Row,open?:boolean}){
  const total=Date.parse(r.deadline)-Date.parse(r.start_date),used=Math.min(100,Math.max(0,Math.round(100*(total-r.remaining_days*86400000)/total))),late=!r.satisfied&&r.remaining_days<0;
  return <li className={r.satisfied?'subject done':late?'subject late':'subject'}><div className="subject-head"><strong>{open?'Time to earn Silver':<WLink to={'/app/nptel/compliance/subjects/'+r.id}>{r.name}</WLink>}</strong>{r.satisfied?<Badge value="VERIFIED" label="Silver done"/>:<Badge value={late?'REJECTED':r.remaining_days<=180?'PENDING':'INFO'} label={countdown(r.remaining_days)}/>}</div>
    {!r.satisfied&&<div className="time-bar" role="img" aria-label={used+'% of the two years has passed'}><i style={{width:used+'%'}}/></div>}<small><span>First taught {when(r.start_date)}</span><span>Deadline {when(r.deadline)}</span></small></li>;
}
const silverRule='Each subject needs one relevant Elite + Silver or Elite + Gold certificate with at least 75%, within two calendar years of the first assignment.';
function Subjects({rows}:{rows:Row[]}){
  return rows.length?<ul className="subjects">{[...rows].sort((a,b)=>Number(a.satisfied)-Number(b.satisfied)||a.remaining_days-b.remaining_days).map(r=><SubjectCard key={r.id} subject={r}/>)}</ul>:<Empty>No teaching subject has been assigned to you. Admin records teaching.</Empty>;
}
export function Requirements({only}:{only?:'annual'|'subjects'}){
  const {year}=useWorkspace(),name=useYearName(),annual=useData('/me/compliance/annual'),subjects=useData('/me/compliance/subjects');
  return <Page title={only==='annual'?'Annual completion':only==='subjects'?'Silver for my subjects':'My requirements'} about={only?undefined:'You have two separate requirements. Only verified certificates count.'}>
    {only!=='subjects'&&<Section title={(only?'':'1. ')+'One course every year'} about={name&&'Academic year '+name}>{!year?<NoYear/>:<Result query={annual}>{rows=>{const duty=rows.find(r=>r.academic_year_id===year);return duty?<AnnualProgress duty={duty}/>:<Empty>No annual obligation has been established for this year.</Empty>;}}</Result>}</Section>}
    {only!=='annual'&&<Section title={(only?'':'2. ')+'Silver for each subject you teach'} about={silverRule}><Result query={subjects}>{rows=><Subjects rows={rows}/>}</Result></Section>}
    {!only&&<p><WLink to="/app/help/policies">Read the full rules</WLink></p>}</Page>;
}
export function AnnualRecord(){
  const {id}=useParams(),{years}=useWorkspace(),query=useData<Row>('/me/compliance/annual/'+id),applications=useData(personal('applications',id!)),chosen=years.find(y=>y.id===id);
  return <Page kicker="Annual completion" title={chosen?yearName(chosen as never):'Academic year'}><Result query={query}>{r=><><Section><AnnualProgress duty={r} open/></Section>
    <Section title="Your courses in this year" flush><Result query={applications}>{rows=><Table brief rows={rows.filter(a=>a.status!=='DRAFT')} columns={{title:{label:'Course',render:a=><Titled title={a.title} note={a.weeks&&a.weeks+' weeks'}/>},status:'Application',certificate_status:'Certificate'}} link={a=>'/app/nptel/applications/'+a.id} empty="No course in this year yet."/>}</Result></Section>
    <Details row={r} fields={{eligibility_date:'Required from'}}/></>}</Result></Page>;
}
export function SubjectRecord(){
  const {id}=useParams(),{user}=useWorkspace(),query=useData<Row>('/me/compliance/subjects/'+id);
  return <Page kicker="Subject Silver" title={query.data?.name??'Teaching subject'}><Result query={query}>{r=><><Section><ul className="subjects"><SubjectCard subject={r} open/></ul><p>{silverRule} The deadline does not restart when you are assigned the subject again.</p>{!r.satisfied&&canApply(user)&&<WLink className="button primary" to="/app/nptel/explore">Find a course</WLink>}</Section>
    {!r.satisfied&&<Section title="How to fulfil it"><ol className="numbered"><li>Take an NPTEL course that covers this subject.</li><li>Score at least 75% and earn Silver or Gold.</li><li>Upload the certificate from your course page.</li><li>Your DRC Head or HoD verifies it and links it to this subject.</li></ol></Section>}</>}</Result></Page>;
}

/** Asks the department to confirm how an earlier attempt ended, so the course can be taken again. */
export function PriorAttempts(){
  const reviews=useData('/prior-outcome-reviews'),courses=useData('/courses'),applications=useData('/applications?scope=personal'),action=useAction(),{user}=useWorkspace(),[course,setCourse]=useState('');
  return <Page title="Prior attempts" about="You can take a course again only after your DRC Head or HoD confirms that your earlier attempt ended without a certificate."><Split side={<Section title="When you need this"><ol className="numbered"><li>You took this course before and did not get a certificate.</li><li>AKUS says your earlier attempt needs review.</li><li>You report the result here, and your DRC Head or HoD confirms it.</li><li>You can then apply for the course again.</li></ol></Section>}>
    <Section title="Report an earlier attempt"><Result query={courses}>{rows=>rows.length?<div className="field"><label htmlFor="prior-course">Which course did you take?</label><select id="prior-course" value={course} onChange={e=>setCourse(e.target.value)}><option value="">Select…</option>{[...new Map(rows.map(r=>[r.canonical_id,r.title])).entries()].map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></div>
      :<Empty action={<WLink className="button primary" to="/app/nptel/explore/import">Add a course by link</WLink>}>The course must be in AKUS before its earlier outcome can be reviewed.</Empty>}</Result>
      {course&&<Result query={applications}>{rows=>{const mine=rows.filter(r=>r.canonical_id===course&&r.status==='APPROVED');return <Form key={course} clear busy={action.busy} label="Request review" fields={[
        ...(mine.length?[{key:'applicationId',label:'Previous AKUS participation, if recorded',type:'select' as const,required:false,options:mine.map(r=>({value:r.id,label:[r.title,r.external_id,r.year_start].join(' · ')}))}]:[]),
        {key:'claim',label:'Previous outcome',type:'textarea',help:'For example: I took the April 2026 exam and scored 35%.'},{key:'source',label:'Official evidence reference',help:'For example: the NPTEL result email and its date.'}]}
        submit={f=>action.run('/prior-outcome-reviews','POST',{canonicalId:course,applicationId:f.get('applicationId')||null,claim:f.get('claim'),source:f.get('source')},()=>setCourse(''),'Review requested. Your DRC Head and HoD have been told.')}/>;}}</Result>}{action.feedback}</Section>
    <Section title="Your requests" flush><Result query={reviews}>{rows=><Table brief rows={rows.filter(r=>r.staff_id===user.id)} columns={{title:'Course',claim:'Reported outcome',status:'Review'}} link={r=>'/app/nptel/prior-attempts/'+r.id} empty="You have not requested a review."/>}</Result></Section></Split></Page>;
}
export function PriorAttempt(){
  const {id}=useParams(),{user}=useWorkspace(),query=useData('/prior-outcome-reviews'),record=query.data?.find(r=>r.id===id&&r.staff_id===user.id);
  return <Page kicker="Prior attempt" title={record?.title??'Prior attempt'} status={record&&<Badge value={record.status}/>} icon={record&&<KindIcon kind="prior" large/>} about={record&&'Requested on '+onDay(record.created_at)}><Result query={query}>{()=>record?<Split side={!/^PENDING/.test(record.status)&&record.decision&&<Verdict tone={record.status==='REJECTED'?'bad':'info'} title={words(record.status)} decision={record.decision}/>}><Section title="What you reported"><Said>{record.claim}</Said><Lines items={[['Official source',record.source]]}/></Section></Split>:<Empty>This request is not available.</Empty>}</Result></Page>;
}
