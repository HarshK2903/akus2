import {useState} from 'react';
import {useParams} from 'react-router';
import type {Row} from '../../lib/api.ts';
import {when,words} from '../../lib/format.ts';
import {useData} from '../../lib/workspace.ts';
import {useAction} from '../../components/action.tsx';
import {Notice,Result} from '../../components/Feedback.tsx';
import {Form} from '../../components/Form.tsx';
import {Tabs,WLink} from '../../components/Nav.tsx';
import {Details,Page,Section} from '../../components/Page.tsx';
import {Badge} from '../../components/Status.tsx';
import {Table,Titled} from '../../components/Table.tsx';

const SystemTabs=()=><Tabs label="System sections" items={[['/admin/operations','Health'],['/admin/operations/jobs','Scheduled work'],['/admin/operations/reconciliation','Run a check now']]}/>;
/** How old the last backup is, in words an Admin can act on. */
function BackupState({r}:{r:Row}){
  const days=r.backupAt?Math.floor((Date.now()-Date.parse(r.backupAt))/86400000):null;
  return days===null?<Notice tone="bad" title="No backup has been recorded.">Ask the server operator to run a backup.</Notice>:days>7?<Notice tone="pending" title={'The last backup is '+days+' days old.'}>Ask the server operator to run a new one.</Notice>:<Notice tone="good" title={'Last backup '+when(r.backupAt)+'.'}>{r.restoredAt?'It was test-restored on '+when(r.restoredAt)+'.':'It has not been test-restored yet.'}</Notice>;
}
export function Operations(){
  const query=useData<Row>('/admin/operations/status');
  return <Page title="System health" about="Backups, scheduled checks and the database."><SystemTabs/><Result query={query}>{r=><><BackupState r={r}/><Section title="Status"><Details row={r} fields={{scheduler:{label:'Automatic checks',value:<Badge value={r.scheduler?'ACTIVE':'REJECTED'} label={r.scheduler?'On':'Off'}/>},last:{label:'Last finished check',value:when(r.lastJob?.completed_at)},backup:{label:'Backup',value:words(r.backupStatus)},restoredAt:'Last test restore'}}/></Section>
    <details className="fold"><summary>Database versions ({r.migrations.length})</summary><Table brief rows={r.migrations} columns={{id:'Migration',checksum:{label:'SHA-256',render:m=><code className="hash">{m.checksum}</code>},applied_at:'Applied'}}/></details></>}</Result></Page>;
}
const workColumns={job_type:{label:'Work',render:(r:Row)=><Titled title={words(r.job_type)} note={r.last_safe_error}/>,text:(r:Row)=>words(r.job_type)},status:'Status',attempts:'Attempts',available_at:'Due',completed_at:'Finished'};
export function Jobs(){
  const query=useData('/admin/operations/work-items');
  return <Page title="Scheduled work" about="The 100 most recent automatic checks."><SystemTabs/><Result query={query}>{rows=><Table rows={rows} filters={{status:'Status',job_type:'Work'}} columns={workColumns} empty="No scheduled work has run yet."/>}</Result></Page>;
}
export function Reconciliation(){
  const action=useAction(),[outcome,setOutcome]=useState(''),query=useData('/admin/operations/work-items');
  return <Page title="Run a check now" about="AKUS does this by itself every day. Run it only when a deadline or requirement looks out of date."><SystemTabs/>{outcome&&<Notice tone="good" live title="Check finished.">Result: {words(outcome).toLowerCase()}.</Notice>}<Section><Form fields={[{key:'reason',label:'Reason for this check'}]} label="Run check" working="Checking…" busy={action.busy} submit={f=>action.run('/admin/operations/reconcile','POST',{reason:f.get('reason')},r=>setOutcome(r.outcome),'Check finished.')}/>{action.feedback}</Section>
    <Section title="Recent work" flush><Result query={query}>{rows=><Table brief rows={rows.slice(0,15)} columns={workColumns} empty="No scheduled work has run yet."/>}</Result></Section></Page>;
}
export function CourseSources({history=false}:{history?:boolean}){
  const {id}=useParams(),query=useData(history?'/offerings/'+id+'/metadata-history':'/courses');
  return <Page title={history?'Retrieved versions':'Course records'} about={history?'Every version of the details that NPTEL returned.':'Course details retrieved from NPTEL.'}><Result query={query}>{rows=>history?<Table brief rows={rows.map(r=>({...r,...r.metadata,id:r.version}))} columns={{version:'Version',title:'Title',durationWeeks:'Weeks',category:'Subject area',retrieved_at:'Retrieved'}}/>
    :<Table rows={rows} columns={{title:{label:'Course',render:r=><Titled title={r.title} note={r.external_id}/>,text:r=>r.title+' '+r.external_id},weeks:'Weeks',eligible:'Eligible',metadata_version:'Version'}} link={r=>'/admin/providers/offerings/'+r.id+'/history'} empty="No course has been retrieved. Courses appear when a faculty member adds one by link."/>}</Result></Page>;
}
export function AuditHistory(){
  const query=useData('/audit');
  return <Page title="Audit history" about="Recorded changes and decisions, newest first."><Result query={query}>{rows=><>{rows.length>=500&&<p className="muted">Showing the 500 most recent entries.</p>}<Table rows={rows} filters={{resource:'Record',actor_role:'Acting as'}} find="Search by person, change or reason" columns={{event:'What happened',resource:'Record',actor:{label:'By',render:r=><Titled title={r.actor??'AKUS'} note={r.actor_role&&words(r.actor_role)}/>,text:r=>r.actor??'AKUS'},reason:'Reason',recorded_at:'When'}} empty="Nothing has been recorded yet."/></>}</Result></Page>;
}
export function InstitutionSettings(){
  const query=useData<Row>('/admin/operations/status');
  return <Page title="Institution settings" about="These values are set on the server. The server operator changes them."><Result query={query}>{r=><Section><Details row={r} fields={{googleConfigured:{label:'Google sign-in',value:<Badge value={r.googleConfigured?'ACTIVE':'REJECTED'} label={r.googleConfigured?'Set up':'Not set up'}/>},scheduler:{label:'Automatic checks',value:r.scheduler?'On':'Off'},timeZone:'Time zone',uploadLimit:{label:'Largest certificate file',value:r.uploadLimit+' MB'}}}/><WLink to="/admin/academic-years">Academic years and extra months</WLink></Section>}</Result></Page>;
}
