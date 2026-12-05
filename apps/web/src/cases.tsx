import React from 'react';
import {useParams} from 'react-router';
import {Details,Form,Page,Result,Table,useAction,useData,useWorkspace,WLink,type Field,type Row} from './ui.tsx';

const queues={
 'prior-outcomes':{endpoint:'/prior-outcome-reviews',title:'Prior course outcomes',columns:{title:'Course',claim:'Reported outcome',status:'Review status'}},
 withdrawals:{endpoint:'/withdrawal-reviews',title:'Withdrawal chronology',columns:{title:'Course',requested_on:'Withdrawal date',declared_enrollment:'Enrollment date',commencement_at_request:'Commencement date',status:'Review status'}},
 'integrity':{endpoint:'/integrity-reviews',title:'Course integrity reviews',columns:{title:'Course',applicant:'Applicant',status:'Review status'}},
 'separation-cases':{endpoint:'/separation-cases',title:'Separation chronology',columns:{title:'Course',separation_date:'Separation date',status:'Review status'}},
 'profile-requests':{endpoint:'/profile-change-requests',title:'Official record corrections',columns:{field:'Official field',new_value:'Requested value',status:'Review status'}}
};
export type Queue=keyof typeof queues;
export function CaseQueue({kind,office}:{kind:Queue,office:string}){
 const config=queues[kind],query=useData(config.endpoint),{id}=useParams();
 return <Page title={config.title}><Result query={query}>{rows=>{
  if(!id)return <Table rows={rows} columns={config.columns} link={r=>'/'+office+'/'+kind+'/'+r.id}/>;
  const row=rows.find(r=>r.id===id);
  return row?<CaseDecision key={id} kind={kind} row={row} office={office}/>:<p>The case is unavailable in your current scope.</p>;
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
  choices=['VERIFIED_FAILURE','VERIFIED_UNCERTIFIED','VERIFIED_CERTIFICATE','REJECTED'].map(value=>({value,label:value.replaceAll('_',' ')}));
  fields.push({key:'verificationUrl',label:'Official verification URL for a certified outcome',type:'url',required:false});
 }
 if(relational)fields.push({key:'change',label:'Official change to apply to this request',type:'select',required:false,options:(changes.data??[]).map(e=>({value:e.event_id,label:e.event+' · '+e.reason+' · '+new Date(e.recorded_at).toLocaleDateString()}))});
 fields.unshift({key:'decision',label:'Decision',type:'select',options:choices});
 const permitted=row.staff_id!==user.id && (kind==='profile-requests'?row.status===(office==='admin'?'PENDING_ADMIN':'PENDING_HOD'):kind==='prior-outcomes'?row.status!=='REJECTED':row.status==='PENDING');
 return <><Details row={row} fields={{...config.columns,source:'Source reference',reason:'Recorded reason',basis:'Chronology requiring review',old_value:'Previous official value'}}/>
 {relational&&<><WLink to={row.field==='teaching'?'/admin/teaching-assignments':'/admin/staff/'+row.staff_id+'/'+(row.field==='department'?'transfer':'employment')}>Open official {row.field} record</WLink><p>Record the authorized change, then select its history entry to complete the request.</p><Result query={changes}>{records=>records.length?null:<p>No matching official change has been recorded since this request.</p>}</Result></>}
 {row.application_id&&office==='hod'&&<WLink to={'/hod/applications/'+row.application_id}>Open application history</WLink>}
 {permitted&&<Form busy={action.busy} label="Record decision" fields={fields} submit={form=>{
  const value=form.get('decision'),input:Row={reason:form.get('reason'),expectedVersion:row.version};
  if(kind==='integrity')input.uphold=value==='UPHOLD';
  if(kind==='withdrawals')input.commencement=form.get('commencement');
  if(kind==='withdrawals'||kind==='separation-cases')input.release=value==='RELEASE';
  if(kind==='profile-requests'){input.approve=value==='APPROVE';if(relational && input.approve && form.get('change'))input.appliedEventId=form.get('change');}
  if(kind==='prior-outcomes'){input.outcome=value;if(form.get('verificationUrl'))input.officialVerificationUrl=form.get('verificationUrl');}
  if(!window.confirm('Record this decision and apply its effects to the case?'))return;
  void action.run(config.endpoint+'/'+row.id+'/decision','POST',input);
 }}/>}
 {action.feedback}</>;
}
export function CertificateCorrection(){
 const {id}=useParams(),certificate=useData<Row>('/certificates/'+id),history=useData('/certificates/'+id+'/history'),mapping=useData('/certificates/'+id+'/subject-mappings'),action=useAction();
 const files=useData<Row>('/certificates/'+id+'/correction-files');
 const checks=['authenticity','name','course','score','classification','timeliness'];
 return <Page title="Correct verified evidence"><Result query={certificate}>{c=><Result query={history}>{versions=><Result query={mapping}>{subjects=>{
  const v=versions.find(x=>x.version===c.evidence_version);if(!v)return <p>Current evidence unavailable.</p>;
  const fields:Field[]=[{key:'fileId',label:'Timely PDF to verify',type:'select',value:v.file_id,options:(files.data?.files??[]).map((r:Row)=>({value:r.file_id,label:r.original_name+' · '+r.uploaded_at}))},{key:'holder',label:'Certificate holder',value:v.holder},{key:'title',label:'Certificate title',value:v.title},{key:'verificationUrl',label:'Official verification URL',type:'url',value:v.verification_url},{key:'score',label:'Verified score',type:'number',min:0,step:'0.01',value:String(v.score)},
  {key:'classification',label:'Classification',value:v.classification,type:'select',options:['PASS','ELITE','ELITE_SILVER','ELITE_GOLD'].map(value=>({value,label:value.replaceAll('_',' ')}))},
  {key:'actualExam',label:'Actual qualifying examination',type:'date',value:v.actual_exam},{key:'issuedOn',label:'Certificate issue date',type:'date',value:v.issued_on},
  ...checks.map(key=>({key:'check-'+key,label:'Confirmed '+key,type:'checkbox' as const})),{key:'scoreSharing',label:'Score-sharing assessment',type:'select',options:['CONFIRMED','ISSUE','UNAVAILABLE'].map(value=>({value,label:value}))},{key:'reason',label:'Correction reason and source',type:'textarea'}];
  return <><p>The original PDF, submission time and earlier versions remain in the evidence history.</p><a href={'/api/v1/certificates/'+id+'/evidence'}>Download current evidence</a><Result query={files}>{r=><><ul>{r.files.map((f:Row)=><li key={f.file_id}><a href={'/api/v1/certificates/'+id+'/correction-files/'+f.file_id}>{f.original_name} · {f.uploaded_at}</a></li>)}</ul>{r.canUpload&&<Form fields={[{key:'pdf',label:'Replacement certificate PDF',type:'file'},{key:'reason',label:'Reason for attaching this document'}]} label="Attach PDF for review" busy={action.busy} submit={f=>action.run('/certificates/'+id+'/correction-files','POST',f)}/>}</>}</Result><Form key={v.version+'-'+(files.data?.files.length??0)} label="Save corrected evidence and reassess credits" busy={action.busy} fields={fields} submit={f=>{
   const data=Object.fromEntries(f),selected=subjects.filter(s=>f.get('mapping-'+s.obligation_id)==='on');
   return action.run('/certificates/'+id+'/correct','POST',{expectedVersion:c.version,fileId:data.fileId,holder:data.holder,title:data.title,verificationUrl:data.verificationUrl,score:Number(data.score),classification:data.classification,actualExam:data.actualExam,issuedOn:data.issuedOn,reason:data.reason,
   checks:{...Object.fromEntries(checks.map(k=>[k,f.has('check-'+k)])),scoreSharing:data.scoreSharing},mappings:selected.map(s=>({obligation_id:s.obligation_id,reason:f.get('reason-'+s.obligation_id)||data.reason}))});
  }}>{subjects.length>0&&<fieldset><legend>Subject relevance after correction</legend>{subjects.map(s=><label key={s.obligation_id}><input type="checkbox" name={'mapping-'+s.obligation_id} defaultChecked={s.active===true}/>{s.name}<input aria-label={'Academic relevance for '+s.name} name={'reason-'+s.obligation_id} defaultValue={s.reason??''}/></label>)}</fieldset>}</Form>{action.feedback}</>;
 }}</Result>}</Result>}</Result></Page>;
}
