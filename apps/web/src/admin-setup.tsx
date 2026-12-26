import {ArrowRight, BookOpen, Building2, CalendarDays, ClipboardList, FileSpreadsheet, Users} from 'lucide-react';
import {Page, Result, WLink, useData, type Row} from './ui.tsx';
import {when} from './format.tsx';

function setupSteps(r:Row) {
 const departments=Number(r.departments);
 return [
  {name:'Departments', status:departments+' active', recorded:departments>0, help:'Use the official department code and name from the institutional directory.', path:'/admin/departments/new', action:'Add department'},
  {name:'Academic year', status:Number(r.active_years)?'Active':r.current_year_id?'Awaiting activation':'No active year', recorded:Number(r.active_years)>0, help:Number(r.active_years)?'The current year is open for applications.':r.current_year_id?'The current year is recorded. Open it and authorize its activation.':(r.current_year_start?'The current academic year began on '+when(r.current_year_start)+' and is not recorded. Nobody can apply until it is added and activated. ':'')+'Enter the July 1 start and approved completion buffer. Open the year record to authorize activation.', path:r.current_year_id?'/admin/academic-years/'+r.current_year_id:'/admin/academic-years/new', action:r.current_year_id?'Review current year':'Add academic year'},
  {name:'Faculty roster', status:r.faculty+' current faculty / DRC', recorded:Number(r.faculty)>0, help:'Provision official employee IDs, institutional emails, joining dates and initial appointments in their departments.', path:'/admin/staff/new', action:'Add staff member'},
  {name:'Teaching subjects', status:r.subjects+' registered', recorded:Number(r.subjects)>0, help:'Use one subject code for each official subject. Teaching allocations refer to these records.', path:'/admin/subjects/new', action:'Add subject'},
  {name:'Teaching assignments', status:r.teaching+' allocations this year', recorded:Number(r.teaching)>0, help:'Link a staff member, subject and academic year using the first effective teaching date and official allocation reference.', path:'/admin/teaching-assignments/new', action:'Add teaching assignment'},
  {name:'Departmental appointments', status:!departments?'Awaiting departments':r.drc_appointments+' of '+departments+' with DRC · '+r.hod_appointments+' of '+departments+' with HoD', recorded:departments>0&&Number(r.drc_appointments)===departments&&Number(r.hod_appointments)===departments, help:'Record each authorized DRC and HoD with effective dates. Use separate appointments for institutional oversight and time-limited delegations for leave.', path:'/admin/appointments', action:'Review appointments'},
  {name:'Departmental quotas', status:!departments?'Awaiting departments':!Number(r.active_years)?'Awaiting year activation':r.quota_policies+' of '+departments+' for the active year', recorded:departments>0&&Number(r.quota_policies)===departments, help:'Each current HoD sets the departmental default under Department office → Quotas after year activation.', path:'/admin/appointments', action:'View responsible appointments'}
 ];
}

export function AdminOverview() {
 const query=useData<Row>('/admin/setup');
 return <Page title="Institutional administration" action={<WLink className="button" to="/admin/imports/new"><FileSpreadsheet size={17} aria-hidden="true"/> Import official records</WLink>}>
  <Result query={query}>{r=>{
   const steps=setupSteps(r),next=steps.find(step=>!step.recorded);
   const completed=steps.filter(step=>step.recorded).length;
   return <>
    {Number(r.staff_without_role)>0&&<p className="notice pending"><strong>{r.staff_without_role} current staff {Number(r.staff_without_role)===1?'member has':'members have'} no role.</strong> They cannot use any workspace until an appointment is recorded. <WLink to="/admin/appointments/new">Record an appointment</WLink></p>}
    <div className="admin-summary">{[
     {Icon:Building2,value:r.departments,label:'Active departments',path:'/admin/departments'},
     {Icon:Users,value:r.faculty,label:'Faculty and DRC members',path:'/admin/staff'},
     {Icon:BookOpen,value:r.teaching,label:'Teaching allocations this year',path:'/admin/teaching-assignments'}
    ].map(({Icon,value,label,path})=><WLink key={path} className="summary-link" to={path}><Icon size={20} aria-hidden="true"/><strong>{value}</strong><span>{label}</span></WLink>)}</div>
    <section className="setup-next"><ClipboardList size={24} aria-hidden="true"/><div><h2>{next?'Next setup action':'Review institutional setup'}</h2>
     <div className="setup-progress"><span>{completed} of {steps.length} setup steps recorded</span><progress aria-label="Institutional setup progress" max={steps.length} value={completed}/></div>
     <p>{next?next.help:'Compare the recorded roster, teaching allocations and departmental coverage with the official sources.'}</p>
     <div className="actions">{next&&<WLink className="button primary" to={next.path}>{next.action}</WLink>}<WLink to="/admin/setup/checklist">Open setup checklist</WLink></div></div></section>
    <h2>Institutional records</h2>
    <div className="admin-directories">
     <section><h3><Users size={19} aria-hidden="true"/> People and authority</h3><WLink to="/admin/staff">Staff directory</WLink><WLink to="/admin/appointments">Role appointments</WLink><WLink to="/admin/delegations">Acting delegations</WLink><WLink to="/admin/identity-links">Google identities</WLink></section>
     <section><h3><CalendarDays size={19} aria-hidden="true"/> Academic records</h3><WLink to="/admin/academic-years">Academic years and buffers</WLink><WLink to="/admin/subjects">Subject register</WLink><WLink to="/admin/teaching-assignments">Teaching assignments</WLink><WLink to="/admin/departments">Department directory</WLink></section>
     <section><h3><ClipboardList size={19} aria-hidden="true"/> Administration</h3><WLink to="/admin/imports">Import history and results</WLink><WLink to="/admin/profile-requests">Official corrections</WLink><WLink to="/admin/operations">Service and recovery status</WLink><WLink to="/admin/audit">Audit history</WLink></section>
    </div>
   </>;
  }}</Result>
 </Page>;
}

export function SetupChecklist() {
 const query=useData<Row>('/admin/setup');
 return <Page title="Institutional setup readiness" action={<WLink className="button" to="/admin/imports/new">Import official records</WLink>}>
  <Result query={query}>{r=><><p className="intro">Use official source records for each step. Counts show what has been entered and update after a saved change.</p>
   <ol className="readiness-list">{setupSteps(r).map(step=><li key={step.name}>
    <div><h2>{step.name}</h2><span className={'setup-status '+(step.recorded?'recorded':'pending')}>{step.status}</span><p>{step.help}</p></div>
    <WLink to={step.path}>{step.action} <ArrowRight size={16} aria-hidden="true"/></WLink>
   </li>)}</ol></>}</Result>
 </Page>;
}
