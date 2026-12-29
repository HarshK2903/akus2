import React from 'react';
import {ArrowRight,BookOpen,GraduationCap,PartyPopper} from 'lucide-react';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {greetingName,when} from '../lib/format.ts';
import {nextSteps,type Step} from '../lib/journey.ts';
import {personal,scoped} from '../lib/prefetch.ts';
import {canApply,hasPersonalArea,holds,useData,useWorkspace,useYearName} from '../lib/workspace.ts';
import {DoNow,MiniJourney,StepList} from '../components/Journey.tsx';
import {Empty,NoYear,Notice,Result} from '../components/Feedback.tsx';
import {WLink} from '../components/Nav.tsx';
import {Page,Section,Split} from '../components/Page.tsx';
import {Badge,KindIcon,kindOf,Ring} from '../components/Status.tsx';
import {Tiles} from './metrics.tsx';
import {ProcessMap} from './process.tsx';

const kindText:Record<string,string>={Application:'Decide this application',Certificate:'Verify this certificate',Extension:'Decide this extension','Record correction':'Check this correction',
  'Prior course outcome':'Confirm this earlier attempt','Withdrawal':'Decide the seat after a withdrawal','Course integrity':'Resolve this repeated course','Separation seat':'Decide the seat of someone who left'};
/** Cases waiting for this person, oldest first. */
export function DecisionList({prefix='',limit}:{prefix?:string,limit?:number}){
  const query=useData('/me/tasks');
  return <Result query={query}>{rows=>{
    const mine=rows.filter(r=>r.path.startsWith(prefix)),shown=limit?mine.slice(0,limit):mine;
    if(!mine.length)return <Empty Icon={PartyPopper} title="Nothing is waiting for your decision.">New applications, certificates and requests appear here as they arrive.</Empty>;
    return <><ul className="queue">{shown.map(r=><li key={r.id}><WLink to={r.path}><KindIcon kind={kindOf(r.path)}/>
      <span className="queue-text"><small>{kindText[r.kind]??r.kind}</small><strong>{r.title}</strong><span>{r.applicant} · received {when(r.opened_at)}{r.due&&' · completion deadline '+when(r.due)}</span></span>
      <span className="queue-go">Open <ArrowRight size={16} aria-hidden="true"/></span></WLink></li>)}</ul>
      {shown.length<mine.length&&<p><WLink to="/app/tasks">See all {mine.length} tasks</WLink></p>}</>;
  }}</Result>;
}
const choose:Step={key:'choose',title:'Choose a course for this year',text:'Complete one course of at least 12 weeks, or two different four-week courses.',to:'/app/nptel/explore',action:'Find a course',tone:'info'};
/** The most urgent step first, then other steps, then cases that are with someone else. */
export function MySteps(){
  const {year,user}=useWorkspace(),applications=useData(personal('applications',year),!!year),annual=useData('/me/compliance/annual');
  if(!year)return <NoYear/>;
  return <Result query={applications}>{rows=>{
    const {act,wait}=nextSteps(rows),duty=annual.data?.find(r=>r.academic_year_id===year);
    const planned=rows.some(r=>['DRAFT','PENDING_DRC_REVIEW','PENDING_HOD_REVIEW'].includes(r.status)||r.status==='APPROVED'&&!r.attempt_closed);
    if(!planned&&canApply(user)&&duty&&duty.percent<100)act.push(choose);
    return <>{act.length>0?<><DoNow step={act[0]}/>{act.length>1&&<Section title="Also on your list" flush><StepList steps={act.slice(1)}/></Section>}</>
      :<Empty Icon={PartyPopper} title="Nothing needs your action right now.">{wait.length?'Your courses are with a reviewer. You will be notified here when something changes.':'You are up to date for this year.'}</Empty>}
      {wait.length>0&&<Section title="Waiting for someone else" about="You do not need to do anything for these." flush><StepList steps={wait} waiting/></Section>}</>;
  }}</Result>;
}
function MyProgress(){
  const {year}=useWorkspace(),name=useYearName(),annual=useData('/me/compliance/annual'),subjects=useData('/me/compliance/subjects');
  return <><Section title={'Your year '+name}><Result query={annual}>{rows=>{
    const duty=rows.find(r=>r.academic_year_id===year);
    return duty?<div className="ring-row"><Ring value={duty.percent} label="Annual completion"/><p>{duty.percent>=100?<><strong>Complete.</strong> Your yearly course requirement is met.</>:duty.percent>0?<><strong>Halfway.</strong> One more four-week course completes your year.</>:<><strong>Not completed yet.</strong> You need one course of 12 weeks or more, or two different four-week courses.</>}</p></div>
      :<p className="muted">No yearly course is required from you for this year.</p>;
  }}</Result><WLink to="/app/nptel/compliance">See my requirements</WLink></Section>
  <Section title="Silver for your subjects"><Result query={subjects}>{rows=>rows.length?<ul className="subject-list">{[...rows].sort((a,b)=>Number(a.satisfied)-Number(b.satisfied)||a.remaining_days-b.remaining_days).map(r=><li key={r.id}>
    <WLink to={'/app/nptel/compliance/subjects/'+r.id}>{r.name}</WLink>{r.satisfied?<Badge value="VERIFIED" label="Done"/>:<span className={r.remaining_days<0?'late':'muted'}>{countdown(r.remaining_days)}</span>}</li>)}</ul>
    :<p className="muted">Subjects appear here when Admin records your teaching.</p>}</Result></Section></>;
}
export function CourseCards({rows}:{rows:Row[]}){
  return <ul className="course-cards">{rows.map(r=><li key={r.id}><WLink to={(r.status==='APPROVED'&&!r.attempt_closed?'/app/nptel/active-courses/':'/app/nptel/applications/')+r.id}>
    <span className="course-card-head"><strong>{r.title}</strong><Badge value={r.certificate_status==='VERIFIED'?'VERIFIED':r.status} label={r.certificate_status==='VERIFIED'?'Completed':undefined}/></span>
    <small>{[r.external_id,r.weeks&&r.weeks+' weeks',r.effective_date&&'complete by '+when(r.effective_date)].filter(Boolean).join(' · ')}</small><MiniJourney application={r}/></WLink></li>)}</ul>;
}
export function Tasks(){
  const {user}=useWorkspace(),decides=Object.keys(user.review_permissions).length>0||user.roles.includes('ADMIN'),mine=hasPersonalArea(user);
  return <Page title="My tasks" about="Everything waiting for you, in one list.">
    {decides&&<Section title="Waiting for your decision" about="The oldest case is first." flush><DecisionList/></Section>}
    {mine&&<div className="stack">{decides&&<h2 className="divide">Your own courses</h2>}<MySteps/></div>}
    {!decides&&!mine&&<Empty>Your role has no decisions to make and no course work.</Empty>}</Page>;
}
function greeting(){
  const hour=Number(new Intl.DateTimeFormat('en-GB',{hour:'numeric',hour12:false,timeZone:'Asia/Kolkata'}).format(new Date()));
  return hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
}
function SeatsReminder(){
  const {year,user}=useWorkspace(),policy=useData<Row|null>('/departments/'+user.department_id+'/quota-policy?year='+year,!!year);
  return policy.data===null?<Notice tone="pending" title="Set the seats for this year." action={<WLink className="button primary" to="/hod/quotas/default">Set seats</WLink>}>Faculty cannot apply for any course until you do.</Notice>:null;
}
export function Home(){
  const {user,year}=useWorkspace(),name=useYearName();
  const decides=Object.keys(user.review_permissions).length>0||user.roles.includes('ADMIN'),mine=hasPersonalArea(user),office=holds(user,'HOD')?'hod':holds(user,'DRC_HEAD')?'drc':null;
  const applications=useData(personal('applications',year),mine&&!!year),metrics=useData(scoped('/oversight/departments',year),!!year&&(!!office||user.roles.includes('PRINCIPAL')));
  const base=office?'/'+office:'/principal',fresh=mine&&applications.data?.length===0;
  return <Page title={greeting()+', '+greetingName(user.name)} about={[user.designation,user.department,name&&'academic year '+name].filter(Boolean).join(' · ')}
    action={canApply(user)&&year&&<WLink className="button primary" to="/app/nptel/explore"><BookOpen size={17} aria-hidden="true"/> Find a course</WLink>}>
    {holds(user,'HOD')&&<SeatsReminder/>}
    {!year&&!mine&&<NoYear/>}
    {(office||user.roles.includes('PRINCIPAL'))&&year&&<Result query={metrics}>{rows=><Tiles rows={rows} base={base}/>}</Result>}
    {decides&&<Section title="Waiting for your decision" flush action={<WLink to="/app/tasks">All tasks</WLink>}><DecisionList limit={6}/></Section>}
    {mine&&<Split side={<MyProgress/>}>
      {decides&&<h2 className="divide">Your own courses</h2>}
      <MySteps/>
      {fresh&&<Section title="How it works, from start to finish" action={<WLink to="/app/help">Full guide</WLink>}><ProcessMap role="FACULTY" only/></Section>}
      {!!applications.data?.length&&<Section title="Your courses this year" action={<WLink to="/app/nptel/overview">See all</WLink>} flush><CourseCards rows={applications.data.filter(r=>!['REJECTED','WITHDRAWN'].includes(r.status)).slice(0,4)}/></Section>}
    </Split>}
    {!mine&&!decides&&<Section title="Start here"><div className="links"><WLink className="link-card" to={user.roles.includes('PRINCIPAL')?'/principal/overview':'/app/help'}><GraduationCap size={20} aria-hidden="true"/><span><strong>{user.roles.includes('PRINCIPAL')?'Open the institution overview':'See how AKUS works'}</strong><small>{user.roles.includes('PRINCIPAL')?'Compare departments and open any person or course.':'The whole process, step by step.'}</small></span></WLink>
      <WLink className="link-card" to="/app/help"><BookOpen size={20} aria-hidden="true"/><span><strong>See how AKUS works</strong><small>Who does what, from application to certificate.</small></span></WLink></div></Section>}
  </Page>;
}
