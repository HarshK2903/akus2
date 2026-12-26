import React from 'react';
import {Award,BookOpen,Building2,CalendarClock,ClipboardCheck,GraduationCap,Landmark,Mic,ShieldCheck,Users} from 'lucide-react';
import {countdown} from '../../../packages/policy/src/policy.ts';
import {canApply,hasPersonalArea,NoYear,Page,Result,Table,WLink,useData,useWorkspace,type Row} from './ui.tsx';
import {when,yearName,Badge} from './format.tsx';
import {personal,scoped} from './prefetch.ts';

export function Card({title,value,note,to,action,share,tone='',Icon}:{title:string,value:React.ReactNode,note?:React.ReactNode,to?:string,action?:string,share?:number|null,tone?:string,Icon?:typeof BookOpen}){
 return <section className={'card '+tone}><h2>{Icon&&<Icon size={18} aria-hidden="true"/>}{title}</h2><strong>{value}</strong>
  {share!=null&&<progress aria-label={title} max={100} value={share}/>}{note&&<p>{note}</p>}{to&&<WLink to={to}>{action}</WLink>}</section>;
}
const ratio=(part:unknown,whole:unknown)=>Number(whole)?Math.round(100*Number(part)/Number(whole)):null;
type Step={key:string,title:string,text:string,to?:string,action?:string,tone:'bad'|'pending'|'info'};
/** The next thing each personal course needs, most urgent first. */
export function nextSteps(applications:Row[]):{act:Step[],wait:Step[]}{
 const act:(Step&{due:number})[]=[],wait:Step[]=[];
 for(const a of applications){
  const course='/app/nptel/active-courses/'+a.id,detail='/app/nptel/applications/'+a.id,left=a.completion_days,due=(left??999) as number;
  const add=(text:string,to:string,action:string,tone:Step['tone']='info')=>act.push({key:a.id,title:a.title,text,to,action,tone:due<0?'bad':due<=30?'pending':tone,due});
  const waiting=(text:string)=>wait.push({key:a.id,title:a.title,text,to:detail,action:'View',tone:'info'});
  if(a.status==='DRAFT')add('This application is still a draft. No seat is reserved until you submit it.',detail+'/review-submit','Finish and submit','pending');
  else if(a.status==='PENDING_DRC_REVIEW')waiting('Waiting for the DRC Head. Your seat is held.');
  else if(a.status==='PENDING_HOD_REVIEW')waiting('Waiting for the HoD. Your seat is held.');
  else if(a.status==='INTEGRITY_REVIEW')waiting('The HoD is reviewing an earlier record of this course.');
  else if(a.status==='APPROVED'&&!a.attempt_closed&&a.certificate_status!=='VERIFIED'){
   const by=when(a.effective_date)+' ('+countdown(left).toLowerCase()+')';
   if(a.certificate_status==='PENDING_VERIFICATION')waiting(left<0?'Submitted on time. Verification pending.':'Your certificate is waiting for verification.');
   else if(left<0)add('The completion deadline passed on '+when(a.effective_date)+'. Your DRC Head or HoD can advise on the next step.',detail,'View application','bad');
   else if(a.certificate_status)add('Your certificate was not accepted. Replace it by '+by+'.','/app/nptel/certificates/'+a.certificate_id,'See the reason','bad');
   else if(a.actual_exam||a.exam_days!=null&&a.exam_days<0)add('Upload your certificate by '+by+'.',course+'/certificate-upload','Upload certificate');
   else if(!a.enrolled_on)add('Enroll on the course website, then record the date here.',course+'/exam','Record enrollment');
   else add((a.scheduled_exam?'Examination on '+when(a.scheduled_exam)+'. ':'The examination date is not announced yet. ')+'Complete the course by '+by+'.',course,'Open course');
  }
 }
 return {act:act.sort((x,y)=>x.due-y.due),wait};
}
function StepList({steps}:{steps:Step[]}){
 return <ul className="steps">{steps.map(s=><li key={s.key+s.text} className={s.tone}><div><strong>{s.title}</strong><p>{s.text}</p></div>{s.to&&<WLink className="button" to={s.to}>{s.action}<span className="sr"> · {s.title}</span></WLink>}</li>)}</ul>;
}
export function MySteps({limit=50}:{limit?:number}){
 const {year,user}=useWorkspace(),applications=useData(personal('applications',year),!!year),annual=useData('/me/compliance/annual');
 return <Result query={applications}>{rows=>{
  const {act,wait}=nextSteps(rows),duty=annual.data?.find(r=>r.academic_year_id===year);
  const choose=!act.length&&!wait.length&&canApply(user)&&duty&&duty.percent<100;
  return <>{act.length>0&&<StepList steps={act.slice(0,limit)}/>}
  {choose&&<StepList steps={[{key:'choose',title:'Choose a course for this year',text:'Complete one course of at least 12 weeks, or two different four-week courses.',to:'/app/nptel/explore',action:'Explore courses',tone:'info'}]}/>}
  {!act.length&&!choose&&<p className="empty">Nothing needs your action right now.</p>}
  {wait.length>0&&<><h3>Waiting on others</h3><StepList steps={wait.slice(0,limit)}/></>}</>;
 }}</Result>;
}
export function ReviewQueue({prefix='',brief=false}:{prefix?:string,brief?:boolean}){
 const q=useData('/me/tasks');
 return <Result query={q}>{rows=>{const mine=rows.filter(r=>r.path.startsWith(prefix));return <Table brief={brief} rows={mine} columns={{kind:'Decision needed',title:'Subject of review',applicant:'Staff member',opened_at:'Received',due:'Completion deadline'}} link={r=>r.path} empty="Nothing is waiting for your decision."/>;}}</Result>;
}
const reviews=(user:{review_permissions:Record<string,string>,roles:string[]})=>Object.keys(user.review_permissions).length>0||user.roles.includes('ADMIN');
export function Tasks(){
 const {user,year}=useWorkspace(),reviewer=reviews(user),mine=hasPersonalArea(user);
 return <Page title="My tasks">{reviewer&&<><h2>Waiting for your decision</h2><ReviewQueue/></>}{mine&&<><h2>Your next steps</h2>{year?<MySteps/>:<NoYear/>}</>}
  {!reviewer&&!mine&&<p className="empty">Your role has no pending decisions or personal course work.</p>}</Page>;
}
export function Home(){
 const {user,year}=useWorkspace(),reviewer=reviews(user),mine=hasPersonalArea(user),office=user.review_permissions.APPLICATION;
 const modules:[string,string,string,typeof BookOpen,string?][]=[
  ...(mine?[['NPTEL','Course applications, certificates and academic obligations.','/app/nptel/overview',GraduationCap]]:[]),
  ...(office==='DRC_HEAD'?[['DRC review','Recommendations, certificates and extensions for your department.','/drc/overview',ClipboardCheck]]:[]),
  ...(Object.values(user.review_permissions).includes('HOD')?[['Department office','Final decisions, seats, special cases and departmental compliance.','/hod/overview',Building2]]:[]),
  ...(user.roles.includes('PRINCIPAL')?[['Principal oversight','Compliance, seats and risks across departments.','/principal/overview',Landmark]]:[]),
  ...(user.roles.includes('ADMIN')?[['Administration','Official records, appointments and imports.','/admin/overview',ShieldCheck]]:[]),
  ['Technical Talks','Planned for a future release.','/app/technical-talks',Mic,'Planned'],['External Events','Planned for a future release.','/app/external-events',CalendarClock,'Planned']
 ] as [string,string,string,typeof BookOpen,string?][];
 return <Page title="Academic workspace"><p className="intro">{user.name} · {user.designation}{user.department&&' · '+user.department}</p>
  {reviewer&&<><h2>Waiting for your decision</h2><ReviewQueue brief/></>}
  {mine&&<><h2>Your next steps</h2>{year?<MySteps limit={5}/>:<NoYear/>}</>}
  {!mine&&!reviewer&&!year&&<NoYear/>}
  <h2>Modules</h2><div className="cards">{modules.map(([name,text,to,Icon,planned])=><section key={to} className="card module-card"><h3><Icon size={20} aria-hidden="true"/>{name}{planned&&<Badge value={planned}/>}</h3><p>{text}</p><WLink to={to}>{planned?'About this module':'Open '+name}</WLink></section>)}</div></Page>;
}
export function PersonalOverview(){
 const {year,years,user}=useWorkspace(),applications=useData(personal('applications',year),!!year),annual=useData('/me/compliance/annual'),subjects=useData('/me/compliance/subjects'),extensions=useData(personal('extensions',year),!!year),notices=useData('/notifications');
 const chosen=years.find(y=>y.id===year);
 if(!year)return <Page title="NPTEL workspace"><NoYear/></Page>;
 return <Page title="NPTEL workspace" action={canApply(user)&&<WLink className="button primary" to="/app/nptel/explore">Explore courses</WLink>}><div className="cards">
  <Result query={annual}>{rows=>{const row=rows.find(r=>r.academic_year_id===year);return row?<Card tone="green" Icon={Award} title="Annual completion" value={row.percent+'% verified'} share={row.percent} note={row.percent>=100?'Your annual requirement is complete.':'One course of at least 12 weeks, or two different four-week courses.'} to="/app/nptel/compliance" action="View obligations"/>
   :<Card tone="green" Icon={Award} title="Annual completion" value="Not required" note="No annual obligation has been established for this year." to="/app/nptel/compliance" action="View obligations"/>;}}</Result>
  <Result query={subjects}>{rows=>{const next=rows.filter(r=>!r.satisfied).sort((a,b)=>a.remaining_days-b.remaining_days)[0];return <Card tone="green" Icon={BookOpen} title="Subject Silver" value={rows.length?rows.filter(r=>r.satisfied).length+' of '+rows.length:'No subjects'} share={ratio(rows.filter(r=>r.satisfied).length,rows.length)}
   note={next?next.name+': due '+when(next.deadline)+', '+countdown(next.remaining_days).toLowerCase()+'.':rows.length?'Every assigned subject is fulfilled.':'Subjects appear when Admin records your teaching.'} to="/app/nptel/compliance/subjects" action="View subjects"/>;}}</Result>
  <Result query={applications}>{rows=>{const active=rows.filter(r=>r.status==='APPROVED'&&!r.attempt_closed),exam=active.filter(r=>r.exam_days!=null&&r.exam_days>=0).sort((a,b)=>a.exam_days-b.exam_days)[0],pending=rows.filter(r=>/^PENDING/.test(r.status)).length;
   return <><Card tone="blue" Icon={GraduationCap} title="Active courses" value={active.length} note={exam?'Next examination: '+exam.title+' on '+when(exam.scheduled_exam)+'.':active.length?'No upcoming examination is announced.':'Approved courses appear here.'} to="/app/nptel/active-courses" action="View active courses"/>
   <Card tone="amber" Icon={CalendarClock} title="Pending approvals" value={pending} note={pending?'Your seat is held while the review continues.':'No application is waiting for review.'} to="/app/nptel/applications" action="View applications"/></>;}}</Result></div>
  <h2>Your next steps</h2><MySteps/>
  <h2>My applications</h2><Result query={applications}>{rows=><Table brief rows={rows} columns={{title:'Course',weeks:'Weeks',status:'Application stage',submitted_at:'Submitted',scheduled_exam:'Scheduled examination',effective_date:'Completion deadline',certificate_status:'Certificate'}} link={r=>'/app/nptel/applications/'+r.id}
   empty={<>No applications for {chosen?yearName(chosen as never):'this year'}. {canApply(user)&&<WLink to="/app/nptel/explore">Explore eligible NPTEL courses</WLink>}</>}/>}</Result>
  <h2>Teaching subject obligations</h2><Result query={subjects}>{rows=><Table brief rows={rows} columns={{name:'Subject',start_date:'First assigned',deadline:'Silver deadline',satisfied:'Fulfilled'}} link={r=>'/app/nptel/compliance/subjects/'+r.id} empty="No teaching subject has been assigned to you."/>}</Result>
  {!!extensions.data?.length&&<><h2>Extension requests</h2><Table brief rows={extensions.data} columns={{title:'Course',requested_date:'Requested date',status:'Decision'}} link={r=>'/app/nptel/extensions/'+r.id}/></>}
  <h2>Unread notifications</h2><Result query={notices}>{rows=>{const unread=rows.filter(r=>!r.read_at);return <><Table brief rows={unread.slice(0,5)} columns={{message:'Message',created_at:'Received'}} link={r=>'/app/notifications/'+r.id} empty="No unread notifications."/>{unread.length>5&&<WLink to="/app/notifications">View all {unread.length} unread notifications</WLink>}</>;}}</Result></Page>;
}
const percent=(part:unknown,whole:unknown)=>{const share=ratio(part,whole);return share===null?'None due':share+'%';};
function Rates({rows,base}:{rows:Row[],base:string}){
 const sum=(key:string)=>rows.reduce((n,r)=>n+Number(r[key]??0),0),late=sum('overdue')+sum('subject_overdue');
 return <><Card tone="green" Icon={Award} title="Annual completion" value={percent(sum('annual_fulfilled'),sum('annual_required'))} share={ratio(sum('annual_fulfilled'),sum('annual_required'))} note={sum('annual_fulfilled')+' of '+sum('annual_required')+' eligible staff'} to={base+'/compliance/annual'} action="View completion"/>
  <Card tone="green" Icon={BookOpen} title="Subject Silver" value={percent(sum('subject_fulfilled'),sum('subject_required'))} share={ratio(sum('subject_fulfilled'),sum('subject_required'))} note={sum('subject_fulfilled')+' of '+sum('subject_required')+' teaching subjects'} to={base+'/compliance/subjects'} action="View subjects"/>
  <Card tone="blue" Icon={Users} title="Seats in use" value={sum('occupied')+(sum('seats')?' of '+sum('seats'):'')} note={sum('pending')+(sum('pending')===1?' application is':' applications are')+' awaiting review'} to={base+(base==='/drc'?'/applications':'/quotas')} action={base==='/drc'?'View applications':'View seats'}/>
  <Card tone={late?'red':'amber'} Icon={CalendarClock} title="Needs attention" value={late+sum('certificates_pending')} note={sum('certificates_pending')+(sum('certificates_pending')===1?' certificate':' certificates')+' to verify · '+late+' overdue'} to={base+(base==='/principal'?'/risks':'/certificates')} action={base==='/principal'?'View risks':'View certificates'}/></>;
}
const riskColumns={applicant:'Staff member',title:'Course',risk:'Risk',effective_date:'Completion deadline'};
export function OfficeOverview({office}:{office:string}){
 const {year,user}=useWorkspace(),metrics=useData(scoped('/oversight/departments',year),!!year),risks=useData(scoped('/reports/risks',year),!!year),policy=useData<Row|null>('/departments/'+user.department_id+'/quota-policy?year='+year,!!year&&office==='hod');
 return <Page title={office==='hod'?'Department office':'DRC review'}>{!year?<NoYear/>:<>
  {policy.data===null&&<p className="notice pending" role="status"><strong>Set this year’s default seats.</strong> Faculty cannot submit applications until the departmental quota is recorded. <WLink to="/hod/quotas/default">Set default capacity</WLink></p>}
  <div className="cards"><Result query={metrics}>{rows=><Rates rows={rows} base={'/'+office}/>}</Result></div></>}
  <h2>Review queue</h2><ReviewQueue prefix={'/'+office+'/'}/>
  {year&&<><h2>Completion risks</h2><Result query={risks}>{rows=><Table brief rows={rows} columns={riskColumns} link={r=>'/'+office+'/applications/'+r.id} empty="No approved course is overdue or due within 30 days."/>}</Result></>}</Page>;
}
export function PrincipalOverview(){
 const {year}=useWorkspace(),metrics=useData(scoped('/oversight/departments',year),!!year),risks=useData(scoped('/reports/risks',year),!!year);
 if(!year)return <Page title="Institutional overview"><NoYear/></Page>;
 return <Page title="Institutional overview" action={<WLink className="button" to="/principal/reports">Compliance report</WLink>}><div className="cards"><Result query={metrics}>{rows=><Rates rows={rows} base="/principal"/>}</Result></div>
  <h2>Compare departments</h2><Result query={metrics}>{rows=><Table brief rows={rows.map(r=>({...r,annual:percent(r.annual_fulfilled,r.annual_required),silver:percent(r.subject_fulfilled,r.subject_required),seat_use:r.occupied+' of '+r.seats,late:Number(r.overdue)+Number(r.subject_overdue)}))}
   columns={{name:'Department',staff:'Staff',annual:'Annual completion',silver:'Subject Silver',pending:'Awaiting review',certificates_pending:'Certificates to verify',seat_use:'Seats in use',late:'Overdue'}} link={r=>'/principal/departments/'+r.id} empty="No department has records for this year."/>}</Result>
  <h2>Completion risks</h2><Result query={risks}>{rows=><Table brief rows={rows} columns={riskColumns} link={r=>'/principal/applications/'+r.id} empty="No approved course is overdue or due within 30 days."/>}</Result></Page>;
}
