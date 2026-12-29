import {ArrowRight,BookMarked,Building2,Check,FileInput,Presentation,Users} from 'lucide-react';
import type {Row} from '../../lib/api.ts';
import {plural,when} from '../../lib/format.ts';
import {useData} from '../../lib/workspace.ts';
import {Notice,Result} from '../../components/Feedback.tsx';
import {WLink} from '../../components/Nav.tsx';
import {Page,Section} from '../../components/Page.tsx';
import {Badge,Ring} from '../../components/Status.tsx';
import {Tile} from '../metrics.tsx';
import {DecisionList} from '../home.tsx';

type Setup={name:string,status:string,done:boolean,help:string,path:string,action:string};
/** What must be recorded before faculty can apply, in the order it is needed. */
export function setupSteps(r:Row):Setup[]{
  const departments=Number(r.departments),active=Number(r.active_years)>0;
  return [
    {name:'Add departments',status:departments+' active',done:departments>0,help:'Use the official department code and name.',path:'/admin/departments/new',action:'Add department'},
    {name:'Open the academic year',status:active?'Active':r.current_year_id?'Awaiting activation':'No active year',done:active,help:active?'The current year is open for applications.':r.current_year_id?'The current year is recorded. Open it and authorize its activation.':(r.current_year_start?'The current academic year began on '+when(r.current_year_start)+' and is not recorded yet. ':'')+'Enter its start date and the approved extra months, then authorize it.',path:r.current_year_id?'/admin/academic-years/'+r.current_year_id:'/admin/academic-years/new',action:r.current_year_id?'Review current year':'Add academic year'},
    {name:'Add staff',status:plural(Number(r.faculty),'faculty member'),done:Number(r.faculty)>0,help:'Enter employee IDs, college email addresses, joining dates and first roles. A file import is faster for many people.',path:'/admin/staff/new',action:'Add staff member'},
    {name:'Appoint a DRC Head and HoD',status:departments?r.drc_appointments+' of '+departments+' DRC Heads, '+r.hod_appointments+' of '+departments+' HoDs':'Needs departments',done:departments>0&&Number(r.drc_appointments)===departments&&Number(r.hod_appointments)===departments,help:'Every department needs one of each. Either can approve applications. Only the HoD sets the seats.',path:'/admin/appointments',action:'Review appointments'},
    {name:'Add teaching subjects',status:r.subjects+' registered',done:Number(r.subjects)>0,help:'Use one code for each official subject.',path:'/admin/subjects/new',action:'Add subject'},
    {name:'Record who teaches what',status:r.teaching+' this year',done:Number(r.teaching)>0,help:'The first teaching date starts the two-year Silver deadline. Take it from the official allocation.',path:'/admin/teaching-assignments/new',action:'Add teaching assignment'},
    {name:'Ask each HoD to set the seats',status:!departments?'Needs departments':!active?'Needs an active year':r.quota_policies+' of '+departments+' set',done:departments>0&&Number(r.quota_policies)===departments,help:'Each HoD does this under Department office, then Seats. Applications open for that department afterwards.',path:'/admin/appointments',action:'See who the HoDs are'}
  ];
}
export function AdminOverview(){
  const query=useData<Row>('/admin/setup');
  return <Page title="Administration" about="The official records that everyone else’s work depends on." action={<WLink className="button" to="/admin/imports/new"><FileInput size={17} aria-hidden="true"/> Import records</WLink>}><Result query={query}>{r=>{
    const steps=setupSteps(r),done=steps.filter(s=>s.done).length,next=steps.find(s=>!s.done),roleless=Number(r.staff_without_role);
    return <>{roleless>0&&<Notice tone="pending" title={plural(roleless,'person has','people have')+' no role.'} action={<WLink className="button" to="/admin/appointments/new">Record an appointment</WLink>}>They can sign in but cannot use any workspace.</Notice>}
      <section className="setup-card"><Ring value={Math.round(100*done/steps.length)} label="Institutional setup progress"/><div><p className="kicker">{done} of {steps.length} setup steps done</p><h2>{next?'Next: '+next.name.charAt(0).toLowerCase()+next.name.slice(1):'Setup is complete'}</h2><p>{next?next.help:'Compare the records with the official sources from time to time.'}</p><div className="actions">{next&&<WLink className="button primary" to={next.path}>{next.action}</WLink>}<WLink className="button" to="/admin/setup/checklist">Open setup guide</WLink></div></div></section>
      <div className="tiles"><Tile label="Departments" value={r.departments} note="Active" to="/admin/departments" Icon={Building2} tint="slate"/><Tile label="Staff" value={r.employed_staff} note={r.faculty+' Faculty and DRC members'} to="/admin/staff" Icon={Users} tint="blue"/><Tile label="Subjects" value={r.subjects} note="Registered" to="/admin/subjects" Icon={BookMarked} tint="violet"/><Tile label="Teaching" value={r.teaching} note="Assignments this year" to="/admin/teaching-assignments" Icon={Presentation} tint="green"/></div></>;
  }}</Result><Section title="Waiting for you" about="Corrections that a department recommended." flush><DecisionList prefix="/admin/"/></Section></Page>;
}
export function SetupGuide(){
  const query=useData<Row>('/admin/setup');
  return <Page title="Setup guide" about="Do these in order. Each step uses the records from the step before it." action={<WLink className="button" to="/admin/imports/new"><FileInput size={17} aria-hidden="true"/> Import records</WLink>}><Result query={query}>{r=>{const steps=setupSteps(r),at=steps.findIndex(s=>!s.done);
    return <><p className="summary-line"><strong>{steps.filter(s=>s.done).length} of {steps.length} steps done.</strong> Counts update as soon as you save.</p><ol className="setup">{steps.map((s,i)=><li key={s.name} className={s.done?'done':i===at?'now':'next'} aria-current={i===at?'step':undefined}><span className="dot" aria-hidden="true">{s.done?<Check size={17}/>:i+1}</span><div><h2>{s.name} <Badge value={s.done?'VERIFIED':'PENDING'} label={s.status}/></h2><p>{s.help}</p></div><WLink className={'button'+(i===at?' primary':'')} to={s.path}>{s.action} <ArrowRight size={16} aria-hidden="true"/></WLink></li>)}</ol></>;}}</Result></Page>;
}
