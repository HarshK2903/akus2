import {useState} from 'react';
import {useNavigate,useParams,useSearchParams} from 'react-router';
import {CalendarDays,Check,ExternalLink,Link2,RefreshCw,Search,X} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import {plural,when,words} from '../lib/format.ts';
import {countsFor} from '../lib/journey.ts';
import {canApply,useData,useWorkspace,useYearName,yearPath} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Empty,Message,NoYear,Notice,Result} from '../components/Feedback.tsx';
import {Form,type Field} from '../components/Form.tsx';
import {Wizard} from '../components/Journey.tsx';
import {WLink} from '../components/Nav.tsx';
import {Pick} from '../components/Pick.tsx';
import {Details,Page,Section,Split} from '../components/Page.tsx';
import {Badge,KindIcon,ToneIcon} from '../components/Status.tsx';
import {DateLine,Lines} from '../components/Record.tsx';
import {Table} from '../components/Table.tsx';
import {Withdraw} from './withdraw.tsx';

const applySteps=['Choose a course','Your details','Review and submit'];
export function ApplySteps({at}:{at:number}){return <Wizard label="Steps to apply" steps={applySteps} at={at}/>;}
function CountsBadge({weeks}:{weeks:unknown}){
  const counts=countsFor(weeks);
  return <span className={'badge '+(counts.tone==='plain'?'plain-badge':counts.tone)}>{counts.short}</span>;
}

function ImportBox(){
  const action=useAction(),navigate=useNavigate(),{year}=useWorkspace();
  return <><Form busy={action.busy} label="Retrieve course" working="Retrieving course details…" fields={[{key:'url',label:'Course preview URL',type:'url',
    help:'Example: https://onlinecourses.nptel.ac.in/noc27_cs01/preview'}]}
    submit={f=>action.run('/courses/import-url','POST',{courseUrl:String(f.get('url')).trim()},r=>void navigate(yearPath('/app/nptel/offerings/'+r.id,year)),'Course details retrieved.')}/>{action.feedback}</>;
}
export function ImportCourse(){
  const {user}=useWorkspace();
  if(!canApply(user))return <Page title="Add a course by link"><Empty>Courses are added by Faculty and DRC Heads who plan to apply.</Empty></Page>;
  return <Page title="Add a course by link" about="If your course is not in the list, paste its NPTEL link. AKUS retrieves the title, dates and length.">
    <Split side={<Section title="Where to find the link"><ol className="numbered"><li>Open <a href="https://onlinecourses.nptel.ac.in" target="_blank" rel="noreferrer">onlinecourses.nptel.ac.in</a>.</li><li>Find your course and open its page.</li><li>Copy the address from the top of your browser. It ends in <code>/preview</code>.</li><li>Paste it here.</li></ol></Section>}>
      <Section title="Paste the course link"><ImportBox/></Section></Split></Page>;
}

const order=['Upcoming','In progress'];
const rank=(r:Row)=>{const i=order.indexOf(r.schedule_status);return i<0?order.length+Number(r.schedule_status==='Ended'):i;};
/** Every course recorded in AKUS. Courses that can still be joined come first. */
export function Explore(){
  const {user}=useWorkspace(),query=useData('/courses'),[text,setText]=useState(''),[weeks,setWeeks]=useState(''),[schedule,setSchedule]=useState(''),[category,setCategory]=useState(''),[limit,setLimit]=useState(12);
  const reset=()=>{setText('');setWeeks('');setSchedule('');setCategory('');};
  return <Page title="Find a course" about="Choose the course you plan to take. The label on each course shows what it counts toward."
    action={canApply(user)&&<WLink className="button" to="/app/nptel/explore/import"><Link2 size={17} aria-hidden="true"/> Add a course by link</WLink>}>
    <ApplySteps at={0}/>
    <Result query={query}>{rows=>{
      if(!rows.length)return <Empty title="No course has been added yet." action={canApply(user)&&<WLink className="button primary" to="/app/nptel/explore/import">Add a course by link</WLink>}>Paste a course link from the NPTEL website to begin.</Empty>;
      const term=text.trim().toLowerCase(),categories=[...new Set(rows.map(r=>r.category).filter(Boolean))].sort();
      const found=rows.filter(r=>(!term||[r.title,r.external_id,r.category].join(' ').toLowerCase().includes(term))&&(!weeks||countsFor(r.weeks).short===weeks)
        &&(!schedule||(r.schedule_status??'Not announced')===schedule)&&(!category||r.category===category)).sort((a,b)=>rank(a)-rank(b)||String(a.start_date??'9').localeCompare(String(b.start_date??'9')));
      return <><div className="toolbar"><label className="search"><span className="sr">Search courses</span><Search size={18} aria-hidden="true"/><input type="search" placeholder="Search by course name or code" value={text} onChange={e=>setText(e.target.value)}/></label>
        <Pick label="Counts toward" value={weeks} change={setWeeks}><option value="">Anything</option>{['Completes your year','Half of your year','Silver only'].map(v=><option key={v}>{v}</option>)}</Pick>
        <Pick label="Schedule" value={schedule} change={setSchedule}><option value="">All</option>{[...new Set(rows.map(r=>r.schedule_status??'Not announced'))].map(v=><option key={v}>{v}</option>)}</Pick>
        {categories.length>1&&<Pick label="Subject area" value={category} change={setCategory}><option value="">All</option>{categories.map(v=><option key={v}>{v}</option>)}</Pick>}</div>
        <p className="result-count" aria-live="polite">{plural(found.length,'course')}</p>
        {found.length?<ul className="catalog">{found.slice(0,limit).map(r=><li key={r.id} className={r.eligible?'':'dim'}><WLink to={'/app/nptel/offerings/'+r.id}>
          <span className="catalog-tags"><CountsBadge weeks={r.weeks}/>{r.schedule_status&&<Badge value={r.schedule_status}/>}</span><strong>{r.title}</strong><small>{[r.external_id,r.weeks&&r.weeks+' weeks'].filter(Boolean).join(' · ')}</small>
          <span className="catalog-dates"><CalendarDays size={16} aria-hidden="true"/><span>{r.start_date?'Starts '+when(r.start_date):'Start not announced'}<br/>{r.scheduled_exam?'Exam '+when(r.scheduled_exam):'Exam not announced'}</span></span>
          {!r.eligible&&<span className="catalog-note">Not eligible for applications</span>}</WLink></li>)}</ul>
          :<Empty title="No course matches." action={<button onClick={reset}>Clear search</button>}>{canApply(user)&&<>If your course is missing, <WLink to="/app/nptel/explore/import">add it by link</WLink>.</>}</Empty>}
        {found.length>limit&&<p className="more"><button onClick={()=>setLimit(limit+12)}>Show more courses</button></p>}</>;
    }}</Result></Page>;
}
/** All sessions of one course. */
export function CourseRecord({base='/app/nptel/offerings/'}:{base?:string}){
  const {id}=useParams(),course=useData<Row>('/courses/'+id),offerings=useData('/courses/'+id+'/offerings');
  return <Page kicker="Course" title={course.data?.title??'Course record'} about="NPTEL runs a course in several sessions. Each session has its own dates and seats."><Result query={course}>{()=>null}</Result>
    <Section title="Sessions" flush><Result query={offerings}>{rows=><Table brief rows={rows} columns={{external_id:'Session code',start_date:'Starts',end_date:'Ends',scheduled_exam:'Exam',weeks:'Weeks',eligible:'Eligible'}} link={r=>base+r.id} empty="No session is recorded for this course."/>}</Result></Section></Page>;
}

/** Each condition for applying, with what to do when one is not met. */
export function Eligibility({offeringId,year}:{offeringId:string,year:string}){
  const {user}=useWorkspace(),query=useData<Row>('/offerings/'+offeringId+'/eligibility?year='+year,!!year);
  if(!year)return <NoYear/>;
  return <Result query={query}>{r=>{
    const left=r.available??r.default_limit,limit=r.seat_limit??r.default_limit;
    const history=r.certified?'You already hold a verified certificate for this course':r.outcome_pending?'Your earlier attempt is being reviewed':r.open_attempt?'You already have an open application':r.outcome_needed?'Your earlier attempt needs review':'No earlier attempt stands in the way';
    const checks:[boolean,string][]=[[!!r.year_open,'The academic year is open'],[!!r.eligible,'The course is on the NPTEL platform'],[!!r.weeks,r.weeks?'The course length is known ('+r.weeks+' weeks)':'The course length is not published'],
      [!r.certified&&!r.outcome_pending&&!r.open_attempt&&!r.outcome_needed,history],[left>0,limit==null?'Your HoD has not set the seats yet':left>0?plural(left,'seat')+' of '+limit+' left in your department':'All '+limit+' seats in your department are taken']];
    return <><ul className="checks">{checks.map(([met,text])=><li key={text} className={met?'met':'unmet'}>{met?<Check size={17} aria-hidden="true"/>:<X size={17} aria-hidden="true"/>}<span><span className="sr">{met?'Met: ':'Not met: '}</span>{text}</span></li>)}</ul>
      {r.can_submit?<p className="verdict good"><ToneIcon tone="good"/><span><strong>You can apply for this course.</strong> Submitting holds one seat.</span></p>
        :<div className="verdict pending"><ToneIcon tone="pending"/><div><strong>{canApply(user)?'You cannot submit an application for this course yet.':'Applications are not open to your current role.'}</strong><ul>{r.reasons?.map((reason:string)=><li key={reason}>{reason}</li>)}</ul></div></div>}</>;
  }}</Result>;
}
/** One session of a course: what it is, what it counts for, and whether you can apply. */
export function Offering({base='/app/nptel'}:{base?:string}){
  const {year,user}=useWorkspace(),yearText=useYearName(),action=useAction(),{id}=useParams(),query=useData<Row>('/offerings/'+id),check=useData<Row>('/offerings/'+id+'/eligibility?year='+year,!!year);
  return <Page kicker="Course" title={query.data?.title??'Course offering'} about={query.data&&[query.data.external_id,query.data.metadata?.instructors,query.data.metadata?.institution].filter(Boolean).join(' · ')} icon={query.data&&<KindIcon kind="course" large/>}
    facts={query.data&&[{label:'Length',value:query.data.weeks?query.data.weeks+' weeks':'Not published'},{label:'Starts',value:query.data.start_date?when(query.data.start_date):'Not announced'},{label:'Exam',value:query.data.scheduled_exam?when(query.data.scheduled_exam):'Not announced'},{label:'Counts toward',value:countsFor(query.data.weeks).short}]}
    action={query.data&&<a className="button" href={query.data.url} target="_blank" rel="noreferrer">Open on the NPTEL website <ExternalLink size={16} aria-hidden="true"/></a>}>
    {canApply(user)&&base==='/app/nptel'&&<ApplySteps at={0}/>}
    <Result query={query}>{r=>{
      const counts=countsFor(r.weeks),apply=canApply(user)&&base==='/app/nptel'&&!!year&&!check.data?.certified&&!check.data?.open_attempt;
      return <Split sticky first side={<><Section title="Can I apply?" about={yearText&&'For academic year '+yearText}><Eligibility offeringId={r.id} year={year}/>
          {apply&&<WLink className={'button wide'+(check.data?.can_submit?' primary':'')} to={'/app/nptel/applications/new?offering='+r.id}>{check.data?.can_submit?'Apply for this course':'Save a draft for later'}</WLink>}</Section>
          {!r.eligible&&<Notice tone="info">Any NPTEL subject area qualifies, but the course must be on the NPTEL platform and match its recorded title. Update the details to check again.</Notice>}</>}>
        <Section title="Key dates" about="In the order they fall.">{r.start_date||r.scheduled_exam?<DateLine points={[{date:r.metadata?.enrollmentCloses,label:'Enrollment closes'},{date:r.start_date,label:'Course starts'},{date:r.metadata?.registrationCloses,label:'Exam registration closes'},{date:r.end_date,label:'Course ends'},{date:r.scheduled_exam,label:'Exam',mark:'asked'}]}/>:<p className="muted">NPTEL has not published the dates yet.</p>}</Section>
        <Section title="What it counts toward"><p className="counts"><CountsBadge weeks={r.weeks}/> {counts.text}</p><p className="muted">A certificate with Silver or Gold and a score of at least 75% can also count for your teaching subjects.</p></Section>
        {r.metadata&&<Section title="About this course">{r.metadata.description?<p className="prose">{r.metadata.description}</p>:<p className="muted">NPTEL gave no description. Its website has the full details.</p>}<Lines items={[r.metadata.category&&['Subject area',r.metadata.category],r.metadata.syllabus&&['Syllabus',r.metadata.syllabus],r.metadata.criteria&&['How the certificate is awarded',r.metadata.criteria],r.identity_reference&&['Distinct course reference',r.identity_reference]]}/></Section>}
        <div className="actions"><button disabled={action.busy} onClick={()=>void action.run('/offerings/'+r.id+'/refresh','POST',{expectedVersion:r.metadata_version},undefined,'Course details are up to date.')}><RefreshCw size={16} aria-hidden="true"/> {action.busy?'Checking the provider…':'Update details from NPTEL'}</button><WLink to={base+'/courses/'+r.canonical_id}>Other sessions of this course</WLink></div>{action.feedback}
        {user.roles.includes('ADMIN')&&<details className="fold"><summary>Correct course identity</summary><p>For distinct courses with the same title, use the institutional reference shared by sessions of the same course.</p><Form busy={action.busy} label="Record course identity correction" fields={[{key:'reference',label:'Distinct course reference'},{key:'reason',label:'Source and reason for correction',type:'textarea'}]} submit={f=>action.run('/offerings/'+r.id+'/identity','POST',{expectedCanonicalId:r.canonical_id,reference:f.get('reference'),reason:f.get('reason')})}/></details>}
      </Split>;
    }}</Result></Page>;
}

const detailFields=(r?:Row):Field[]=>[
  {key:'purpose',label:'Academic purpose and relevance to teaching',type:'textarea',value:r?.purpose,help:'Say which subject you teach and how this course helps. Your DRC Head or HoD reads this when they decide.'},
  {key:'share',label:'I will select Yes to sharing scores with the college on the examination form.',type:'checkbox',required:false,value:r?.share_scores?'yes':undefined,help:'You must agree to this before you can submit.'},
  {key:'emerging',label:'Emerging technology MOOC',type:'checkbox',required:false,value:r?.emerging?'yes':undefined,help:'Tick this only if your department told you to. Such a course then counts for the year only with Silver or Gold and at least 75%.'}
];
const whatNext=<Section title="What happens after you submit"><ol className="numbered"><li>One seat is held for you.</li><li>Your DRC Head or HoD decides. One approval is enough. A DRC Head’s own application goes to the HoD.</li><li>You are notified in AKUS, with the reason.</li></ol></Section>;
/** Step 2 for a new application. */
export function NewApplication(){
  const {year}=useWorkspace(),[params]=useSearchParams(),action=useAction(),navigate=useNavigate(),offering=params.get('offering'),course=useData<Row>('/offerings/'+offering,!!offering);
  if(!offering||!year)return <Page title="Apply for a course">{!year?<NoYear/>:<Empty title="Choose a course first." action={<WLink className="button primary" to="/app/nptel/explore">Find a course</WLink>}/>}</Page>;
  return <Page kicker="Apply" title={course.data?.title??'New application'} about={course.data&&[course.data.external_id,course.data.weeks&&course.data.weeks+' weeks',course.data.start_date&&'starts '+when(course.data.start_date)].filter(Boolean).join(' · ')}><ApplySteps at={1}/>
    {course.error&&<Message error={course.error}/>}
    <Split side={whatNext}><Section title="Your details" about="Your answers are saved as a draft. Nothing is sent yet."><Form busy={action.busy} label="Save and continue" fields={detailFields()} cancel={{to:'/app/nptel/offerings/'+offering,label:'Back to the course'}}
      submit={f=>action.run('/applications/drafts','POST',{academicYearId:year,offeringId:offering,purpose:f.get('purpose'),shareScores:f.has('share'),emerging:f.has('emerging')},r=>void navigate(yearPath('/app/nptel/applications/'+r.id+'/review-submit',year)),'Draft saved.')}/>{action.feedback}</Section></Split></Page>;
}
export type ApplyStep='eligibility'|'evidence-entry'|'review-submit';
/** The steps of a saved draft. */
export function ApplicationStep({step}:{step:ApplyStep}){
  const {id}=useParams(),{year}=useWorkspace(),query=useData<Row>('/applications/'+id),action=useAction(),navigate=useNavigate(),base='/app/nptel/applications/'+id;
  const title={eligibility:'Check eligibility','evidence-entry':'Your details','review-submit':'Review and submit'}[step],at={eligibility:0,'evidence-entry':1,'review-submit':2}[step];
  return <Page kicker={title} title={query.data?.title??'Your application'} status={query.data&&<Badge value={query.data.status}/>}><Result query={query}>{r=>{
    if(r.status!=='DRAFT')return <Notice tone="info" title="This application is no longer a draft." action={<WLink className="button primary" to={base}>Open application</WLink>}>{words(r.status)}.</Notice>;
    return <><ApplySteps at={at}/><Split side={step==='review-submit'?whatNext:undefined}>
      {step==='eligibility'&&<Section title="Can I apply?"><Eligibility offeringId={r.offering_id} year={r.academic_year_id}/><WLink className="button primary" to={base+'/evidence-entry'}>Continue to your details</WLink></Section>}
      {step==='evidence-entry'&&<Section title="Your details" about="Nothing is sent until you submit."><Form busy={action.busy} label="Save and continue" fields={detailFields(r)} cancel={{to:base+'/review-submit'}} submit={f=>action.run('/applications/'+id+'/draft','PATCH',{expectedVersion:r.version,purpose:f.get('purpose'),shareScores:f.has('share'),emerging:f.has('emerging')},()=>void navigate(yearPath(base+'/review-submit',year)),'Draft updated.')}/></Section>}
      {step==='review-submit'&&<><Section title="Your answers" action={<WLink to={base+'/evidence-entry'}>Edit details</WLink>}><Details columns={1} row={r} fields={{purpose:'Academic purpose',share_scores:'You will share exam scores with the college',emerging:'Emerging technology MOOC'}}/></Section>
        <Section title="Can I apply?"><Eligibility offeringId={r.offering_id} year={r.academic_year_id}/></Section>
        {!r.share_scores&&<Notice tone="pending" title="Agree to share your exam scores first." action={<WLink className="button" to={base+'/evidence-entry'}>Edit details</WLink>}/>}
        <div className="submit-bar"><p>Submitting holds one seat and sends your application for review.</p><button className="primary" disabled={action.busy||!r.share_scores} onClick={()=>void action.run('/applications/'+id+'/submit','POST',{expectedVersion:r.version},()=>void navigate(yearPath(base,year)),'Application submitted. Your seat is held.')}>{action.busy?'Submitting…':'Submit application'}</button></div><Withdraw application={r}/></>}
      {action.feedback}</Split></>;
  }}</Result></Page>;
}
