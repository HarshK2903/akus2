import React from 'react';
import {useParams,useSearchParams} from 'react-router';
import {Page,Form,Table,Details,WLink,Result,useData,useAction,useWorkspace,type Row} from './ui.tsx';
import {words} from './format.tsx';
export function NotificationDetail(){
 const {id}=useParams(),q=useData<Row>('/notifications/'+id),a=useAction();
 return <Page title="Notification"><Result query={q}>{r=><><p className="lead">{r.message}</p><Details row={r} fields={{created_at:'Received',read_at:'Read'}}/><div className="actions">
  <WLink className="button primary" to={r.path} opened={()=>{if(!r.read_at)void a.run('/notifications/'+id+'/read','POST',{},undefined,'');}}>Open related record</WLink>
  {!r.read_at&&<button disabled={a.busy} onClick={()=>void a.run('/notifications/'+id+'/read','POST',{},undefined,'Marked as read.')}>Mark as read</button>}<WLink to="/app/notifications">All notifications</WLink></div></>}</Result>{a.feedback}</Page>;
}
export function HelpPolicies(){return <Page title="Academic policies"><h2>Annual completion</h2><p>Complete one eligible course lasting at least 12 weeks, or two distinct eligible courses lasting exactly four weeks each. Verified certificates establish completion for the original academic year. Courses in any NPTEL subject area can qualify. Reviewers assess academic relevance on each application.</p><h2>Teaching subject Silver</h2><p>Each officially assigned subject has an independent deadline exactly two calendar years after its first effective assignment. Later reassignment does not reset or pause it. One Silver certificate can count for several relevant subjects. A reviewer must confirm academic relevance, a qualifying classification and a score of at least 75%.</p><h2>Completion and extensions</h2><p>Use the completion deadline on the approved application. Submit an extension request early enough for a DRC or HoD decision before expiry. A pending request leaves the current deadline in effect.</p><h2>Certificate replacement</h2><p>Until the completion deadline, you can replace a certificate that has not been verified. After the deadline, or once a certificate is verified, only the DRC Head or HoD can correct it. Every earlier version is kept.</p><h2>Review authority</h2><p>Faculty applications go to the DRC, then the HoD. A DRC’s own application goes directly to the HoD. Either authorized reviewer can verify a certificate. Personal cases require an independent reviewer.</p></Page>;}
export function IdentityLinks(){const q=useData('/admin/identity-links');return <Page title="Google identity provisioning"><Result query={q}>{rows=><Table rows={rows} columns={{employee_id:'Employee ID',name:'Staff',official_email:'Official email',bound_email:'Linked Google account',bound_at:'First sign-in'}} link={r=>'/admin/identity-links/'+r.id}/>}</Result></Page>;}
export function IdentityDetail(){
 const {id}=useParams(),q=useData<Row>('/admin/identity-links/'+id),a=useAction(),{user}=useWorkspace();
 return <Page title="Identity link correction"><Result query={q}>{s=><>
  <Details row={s} fields={{employee_id:'Employee ID',name:'Official name',official_email:'Current roster email'}}/>
  {s.bound_at?<><h2>Google account binding</h2><Details row={s} fields={{bound_email:'Email at binding',bound_at:'First bound'}}/>
   {id===user.id?<p>Another authorized Admin must review changes to your own binding.</p>:
    <Form fields={[{key:'reason',label:'Reason and identity verification reference',type:'textarea'}]} busy={a.busy} danger label="Revoke current binding" submit={f=>{
     if(confirm('Revoke this Google binding and all current sessions for '+s.name+'?'))return a.run('/admin/identity-links/'+id+'/reset','POST',{expectedVersion:s.version,reason:f.get('reason')},undefined,'The Google account is unlinked.');
    }}/>}
  </>:<p className="empty">No Google account has been linked. The binding is recorded when this staff member first signs in with their authorized institutional account.</p>}
 </>}</Result>{a.feedback}</Page>;
}
export function Operations(){const q=useData<Row>('/admin/operations/status');return <Page title="Service operations"><Result query={q}>{r=><><Details row={{...r,lastCompleted:r.lastJob?.completed_at,backupStatus:words(r.backupStatus)}} fields={{scheduler:'Scheduler enabled',lastCompleted:'Last completed job',backupStatus:'Logical backup',backupAt:'Last snapshot',restoredAt:'Verified restore of this snapshot'}}/><div className="actions"><WLink className="button" to="/admin/operations/jobs">Inspect scheduled work</WLink><WLink className="button" to="/admin/operations/reconciliation">Reconcile due work</WLink></div><h2>Database migration ledger</h2><Table rows={r.migrations} columns={{id:'Migration',checksum:'SHA-256',applied_at:'Applied'}}/></>}</Result></Page>;}
export function Search(){
 const [params,setParams]=useSearchParams(),term=params.get('q')??'',q=useData('/search?q='+encodeURIComponent(term),!!term);
 return <Page title="Search workspace"><form key={term} role="search" onSubmit={e=>{e.preventDefault();const next=String(new FormData(e.currentTarget).get('q')).trim();if(next){params.set('q',next);setParams(params);}}}><div className="search-row"><label>Course or subject<input name="q" type="search" maxLength={120} required defaultValue={term}/></label><button className="primary">Search</button></div></form>
  {term&&<Result query={q}>{rows=><Table brief rows={rows.map(r=>({...r,id:r.path}))} columns={{title:'Result',category:'Record type'}} link={r=>r.path} empty={'No course, application or teaching subject matches “'+term+'”.'}/>}</Result>}</Page>;
}
