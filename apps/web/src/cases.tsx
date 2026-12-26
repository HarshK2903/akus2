import React from 'react';
import {useParams} from 'react-router';
import {Details,Form,Page,Result,Table,useAction,useData,useWorkspace,WLink,type Field,type Row} from './ui.tsx';
import {when,words} from './format.tsx';

const queues={
 'prior-outcomes':{endpoint:'/prior-outcome-reviews',title:'Prior course outcomes',columns:{title:'Course',applicant:'Faculty',claim:'Reported outcome',created_at:'Requested',status:'Review status'},help:'Confirm how an earlier attempt ended before the faculty member repeats the course.',empty:'No prior outcome has been submitted for review.'},
 withdrawals:{endpoint:'/withdrawal-reviews',title:'Withdrawal chronology',columns:{title:'Course',applicant:'Faculty',requested_on:'Withdrawal date',declared_enrollment:'Enrollment date',commencement_at_request:'Commencement date',status:'Review status'},help:'A withdrawal after enrollment needs your decision on the seat.',empty:'No withdrawal needs a seat decision.'},
 'integrity':{endpoint:'/integrity-reviews',title:'Course integrity reviews',columns:{title:'Course',applicant:'Faculty',status:'Review status'},help:'An earlier certified outcome conflicts with a newer application for the same course.',empty:'No course records conflict.'},
 'separation-cases':{endpoint:'/separation-cases',title:'Separation chronology',columns:{title:'Course',applicant:'Faculty',separation_date:'Separation date',status:'Review status'},help:'Decide whether the seat of a staff member who left is released or kept as used.',empty:'No separation needs a seat decision.'},
 'profile-requests':{endpoint:'/profile-change-requests',title:'Official record corrections',columns:{applicant:'Staff member',field:'Official field',new_value:'Requested value',created_at:'Requested',status:'Review status'},help:'The HoD recommends a correction, then Admin applies it from the official source.',empty:'No correction has been requested.'}
};
export type Queue=keyof typeof queues;
export const classifications=['PASS','ELITE','ELITE_SILVER','ELITE_GOLD'].map(value=>({value,label:words(value)}));
export const sharingOptions=[{value:'CONFIRMED',label:'Scores are shared with the college'},{value:'ISSUE',label:'There is a problem with score sharing'},{value:'UNAVAILABLE',label:'Could not be checked'}];
export const verificationChecks:[string,string][]=[['authenticity','The official verification page shows this certificate.'],['name','The holder is this staff member.'],['course','The course matches the approved offering.'],['score','The final score matches the official page.'],['classification','The certificate type matches the official page.'],['timeliness','The examination, issue date and upload meet the completion deadline.']];
export function CaseQueue({kind,office}:{kind:Queue,office:string}){
 const config=queues[kind],query=useData(config.endpoint),{id}=useParams();
 return <Page title={config.title}>{!id&&<p className="intro">{config.help}</p>}<Result query={query}>{rows=>{
  if(!id)return <Table rows={rows} columns={config.columns} link={r=>'/'+office+'/'+kind+'/'+r.id} empty={config.empty}/>;
  const row=rows.find(r=>r.id===id);
  return row?<CaseDecision key={id} kind={kind} row={row} office={office}/>:<p className="empty">The case is unavailable in your current scope. <WLink to={'/'+office+'/'+kind}>Return to the list</WLink></p>;
 }}</Result></Page>;
}
function CaseDecision({kind,row,office}:{kind:Queue,row:Row,office:string}){
 const action=useAction(),{user}=useWorkspace(),config=queues[kind];
 const relational=kind==='profile-requests' && office==='admin' && row.status==='PENDING_ADMIN' && ['department','teaching','employment'].includes(row.field);
 const changes=useData('/profile-change-requests/'+row.id+'/official-changes',relational);
 const fields:Field[]=[{key:'reason',label:'Decision reason and evidence reference',type:'textarea'}];
 let choices:{value:string,label:string}[]=[];
 if(kind==='integrity')choices=[{value:'INVALIDATE',label:'Invalidate newer recognition'},{value:'UPHOLD',label:'Uphold after resolving prior conflict'}];
 if(kind==='withdrawals')fields.push({key:'commencement',label:'Confirmed course commencement',type:'date',value:row.commencement_at_request});
 if(kind==='withdrawals'||kind==='separation-cases')choices=[{value:'RELEASE',label:'Release originating seat'},{value:'RETAIN',label:'Retain historical seat'}];
 if(kind==='profile-requests')choices=[{value:'APPROVE',label:office==='admin'?'Apply official correction':'Recommend official correction'},{value:'REJECT',label:'Reject request'}];
 if(kind==='prior-outcomes'){
  choices=['VERIFIED_FAILURE','VERIFIED_UNCERTIFIED','VERIFIED_CERTIFICATE','REJECTED'].map(value=>({value,label:words(value)}));
  fields.push({key:'verificationUrl',label:'Official verification URL for a certified outcome',type:'url',required:false});
 }
 if(relational)fields.push({key:'change',label:'Official change to apply to this request',type:'select',required:false,options:(changes.data??[]).map(e=>({value:e.event_id,label:words(e.event)+' · '+e.reason+' · '+when(e.recorded_at)}))});
 fields.unshift({key:'decision',label:'Decision',type:'select',options:choices});
 const permitted=row.staff_id!==user.id && (kind==='profile-requests'?row.status===(office==='admin'?'PENDING_ADMIN':'PENDING_HOD'):kind==='prior-outcomes'?row.status!=='REJECTED':row.status==='PENDING');
 const waiting=!permitted&&(row.staff_id===user.id?'Another authorized person must decide your own case.':kind==='profile-requests'&&row.status==='PENDING_HOD'?'Waiting for the HoD’s recommendation.':kind==='profile-requests'&&row.status==='PENDING_ADMIN'&&office==='hod'?'You recommended this correction. Admin applies it next.':'');
 return <><Details row={row} fields={{...config.columns,...(kind==='profile-requests'?{old_value:'Previous official value',effective_date:'Effective date'}:{}),...(row.source!==undefined&&{source:'Source reference'}),...(row.basis!==undefined&&{basis:'Chronology requiring review'}),reason:'Recorded reason'}}/>
 {relational&&<><WLink className="button" to={row.field==='teaching'?'/admin/teaching-assignments':'/admin/staff/'+row.staff_id+'/'+(row.field==='department'?'transfer':'employment')}>Open official {row.field} record</WLink><p>Record the authorized change, then select its history entry to complete the request.</p><Result query={changes}>{records=>records.length?null:<p>No matching official change has been recorded since this request.</p>}</Result></>}
 {row.application_id&&office==='hod'&&<WLink to={'/hod/applications/'+row.application_id}>Open application history</WLink>}
 {waiting&&<p className="notice">{waiting}</p>}
 {permitted&&<Form busy={action.busy} label="Record decision" fields={fields} submit={form=>{
  const value=form.get('decision'),input:Row={reason:form.get('reason'),expectedVersion:row.version};
  if(kind==='integrity')input.uphold=value==='UPHOLD';
  if(kind==='withdrawals')input.commencement=form.get('commencement');
  if(kind==='withdrawals'||kind==='separation-cases')input.release=value==='RELEASE';
  if(kind==='profile-requests'){input.approve=value==='APPROVE';if(relational && input.approve && form.get('change'))input.appliedEventId=form.get('change');}
  if(kind==='prior-outcomes'){input.outcome=value;if(form.get('verificationUrl'))input.officialVerificationUrl=form.get('verificationUrl');}
  if(!window.confirm('Record this decision and apply its effects to the case?'))return;
  return action.run(config.endpoint+'/'+row.id+'/decision','POST',input,undefined,'Decision recorded.');
 }}/>}
 {action.feedback}</>;
}
const fileLabel=(f:Row)=>f.original_name+' · '+when(f.uploaded_at)+(f.timely?'':' · received after the deadline');
export function CertificateCorrection(){
 const {id}=useParams(),certificate=useData<Row>('/certificates/'+id),history=useData('/certificates/'+id+'/history'),mapping=useData('/certificates/'+id+'/subject-mappings'),action=useAction();
 const files=useData<Row>('/certificates/'+id+'/correction-files');
 return <Page title="Correct verified evidence"><Result query={certificate}>{c=><Result query={history}>{versions=><Result query={mapping}>{subjects=>{
  const v=versions.find(x=>x.version===c.evidence_version);if(!v)return <p>Current evidence unavailable.</p>;
  const fields:Field[]=[{key:'fileId',label:'PDF to verify',type:'select',value:v.file_id,options:(files.data?.files??[]).map((r:Row)=>({value:r.file_id,label:fileLabel(r)}))},{key:'holder',label:'Certificate holder',value:v.holder},{key:'title',label:'Certificate title',value:v.title},{key:'verificationUrl',label:'Official verification URL',type:'url',value:v.verification_url},{key:'score',label:'Verified score',type:'number',min:0,max:100,step:'0.01',value:String(v.score)},
  {key:'classification',label:'Classification',value:v.classification,type:'select',options:classifications},
  {key:'actualExam',label:'Actual qualifying examination',type:'date',value:v.actual_exam},{key:'issuedOn',label:'Certificate issue date',type:'date',value:v.issued_on},
  ...verificationChecks.map(([key,help])=>({key:'check-'+key,label:'Confirmed '+key,type:'checkbox' as const,help})),{key:'scoreSharing',label:'Score-sharing assessment',type:'select',options:sharingOptions},{key:'reason',label:'Correction reason and source',type:'textarea'}];
  return <><h2>{c.title}</h2><p>Saving marks this certificate as verified with the details below. The original PDF, submission time and earlier versions remain in the evidence history.</p><Details row={c} fields={{applicant:'Official name',status:'Status',effective_date:'Completion deadline'}}/><a className="button" href={'/api/v1/certificates/'+id+'/evidence'}>Download current evidence</a><Result query={files}>{r=><><h3>Documents for this review</h3><ul>{r.files.map((f:Row)=><li key={f.file_id}><a href={'/api/v1/certificates/'+id+'/correction-files/'+f.file_id}>{fileLabel(f)}</a></li>)}</ul>{r.deadlinePassed&&<p>The completion deadline has passed, so only the DRC Head or HoD can replace this certificate. The examination and issue dates must still fall on or before the deadline.</p>}{r.canUpload&&<Form clear working="Uploading and scanning…" fields={[{key:'pdf',label:'Replacement certificate PDF',type:'file'},{key:'reason',label:'Reason for attaching this document'}]} label="Attach PDF for review" busy={action.busy} submit={f=>action.run('/certificates/'+id+'/correction-files','POST',f,undefined,'PDF attached.')}/>}</>}</Result><h3>Correct and verify</h3><Form key={v.version+'-'+(files.data?.files.length??0)} label="Save corrected evidence and reassess credits" busy={action.busy} fields={fields} submit={f=>{
   const data=Object.fromEntries(f),selected=subjects.filter(s=>f.get('mapping-'+s.obligation_id)==='on');
   return action.run('/certificates/'+id+'/correct','POST',{expectedVersion:c.version,fileId:data.fileId,holder:data.holder,title:data.title,verificationUrl:data.verificationUrl,score:Number(data.score),classification:data.classification,actualExam:data.actualExam,issuedOn:data.issuedOn,reason:data.reason,
   checks:{...Object.fromEntries(verificationChecks.map(([k])=>[k,f.has('check-'+k)])),scoreSharing:data.scoreSharing},mappings:selected.map(s=>({obligation_id:s.obligation_id,reason:f.get('reason-'+s.obligation_id)||data.reason}))},undefined,'Corrected evidence saved and verified.');
  }}>{subjects.length>0&&<fieldset><legend>Subject relevance after correction</legend>{subjects.map(s=><div key={s.obligation_id} className="form-field"><label className="inline"><input type="checkbox" name={'mapping-'+s.obligation_id} defaultChecked={s.active===true}/> {s.name}</label><input aria-label={'Academic relevance for '+s.name} placeholder="Academic relevance" name={'reason-'+s.obligation_id} defaultValue={s.reason??''}/></div>)}</fieldset>}</Form>{action.feedback}</>;
 }}</Result>}</Result>}</Result></Page>;
}
