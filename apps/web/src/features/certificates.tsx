import React from 'react';
import {useParams} from 'react-router';
import {ArrowRight,BadgeCheck,Download,ExternalLink,FileText,History} from 'lucide-react';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from '../lib/api.ts';
import {onDay,when,words} from '../lib/format.ts';
import {useData,useWorkspace} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {useConfirm} from '../components/Dialog.tsx';
import {Empty,Message,Notice,Result} from '../components/Feedback.tsx';
import {Form,type Field} from '../components/Form.tsx';
import {Timeline} from '../components/Journey.tsx';
import {WLink} from '../components/Nav.tsx';
import {Page,Section,Split,type Fact} from '../components/Page.tsx';
import {Lines,Opener,Said,ToDecision,Verdict} from '../components/Record.tsx';
import {Badge,KindIcon,Meter} from '../components/Status.tsx';
import {CertificateForm,classifications} from './certificate-form.tsx';
import {CourseFrame} from './my-course.tsx';
import {NextCase} from './next-case.tsx';
import {About} from './review.tsx';

const sharingOptions=[{value:'CONFIRMED',label:'Scores are shared with the college'},{value:'ISSUE',label:'There is a problem with score sharing'},{value:'UNAVAILABLE',label:'Could not be checked'}];
const Score=({value}:{value:unknown})=><Meter value={Number(value)} label={Number(value)+'%'} name="Final score" tone={Number(value)>=75?'good':'info'}/>;
/** What one version of a certificate says. */
const Printed=({version:v,brief=false}:{version:Row,brief?:boolean})=><Lines items={[['Name on certificate',v.holder],['Course on certificate',v.title],!brief&&['Score',<Score key="s" value={v.score}/>],!brief&&['Type',words(v.classification)],!brief&&['Exam taken on',when(v.actual_exam)],['Issued on',when(v.issued_on)]]}/>;
const plain=(text:unknown)=>String(text??'').toLowerCase().replace(/\b(dr|prof|mr|mrs|ms)\b\.?/g,'').replace(/[^a-z0-9]/g,'');
const differs=(a:unknown,b:unknown,note:string)=>plain(a)===plain(b)?undefined:note;
/** The six facts a reviewer confirms, each with the two values to compare. */
const checks=(c:Row,v:Row):[key:string,label:string,compare:NonNullable<Field['compare']>][]=>[
  ['authenticity','The certificate is on the official page',{certificate:new URL(v.verification_url).hostname,record:undefined}],
  ['name','The name matches',{certificate:v.holder,record:c.applicant,note:differs(v.holder,c.applicant,'Written differently. Make sure it is the same person.')}],
  ['course','The course matches',{certificate:v.title,record:c.title,note:differs(v.title,c.title,'Written differently. Make sure it is the same course.')}],
  ['score','The score matches',{certificate:Number(v.score)+'%'}],
  ['classification','The type matches',{certificate:words(v.classification)}],
  ['timeliness','The dates are in time',{certificate:<>Exam {when(v.actual_exam)}<br/>Issued {when(v.issued_on)}</>,record:<>Uploaded {onDay(c.submitted_at)}<br/>Deadline {when(c.effective_date)}</>,note:v.actual_exam>c.effective_date||v.issued_on>c.effective_date?'A date is after the deadline.':undefined}]
];
const facts=(r:Row,v?:Row):(Fact|false|undefined)[]=>[v&&{label:'Score',value:Number(v.score)+'%',note:Number(v.score)>=75?'Enough for Silver':'Below 75%'},v&&{label:'Type',value:words(v.classification)},v&&{label:'Exam taken',value:when(v.actual_exam)},{label:'Uploaded',value:onDay(r.submitted_at),note:r.evidence_version>1&&'Version '+r.evidence_version},
  {label:'Complete by',value:when(r.effective_date),note:countdown(r.completion_days),tone:r.completion_days<0&&r.status!=='VERIFIED'?'bad':undefined}];
const outcomes:Record<string,['good'|'bad',string]>={VERIFIED:['good','Verified'],REJECTED:['bad','Not accepted'],VERIFICATION_REVERSED:['bad','Verification reversed']};
const Documents=({id,evidence}:{id:string,evidence?:Row})=><div className="openers"><Opener Icon={FileText} title="Certificate PDF" text="The file that was uploaded." href={'/api/v1/certificates/'+id+'/evidence'} end={<Download size={17} aria-hidden="true"/>}/>
  {evidence&&<Opener Icon={BadgeCheck} title="Official NPTEL page" text={new URL(evidence.verification_url).hostname} href={evidence.verification_url} outside/>}</div>;

/** A person's own certificate, inside the pages of its course. */
export function MyCertificate(){
  const {id}=useParams(),query=useData<Row>('/certificates/'+id),{user}=useWorkspace();
  const history=useData('/certificates/'+id+'/history'),events=useData('/certificates/'+id+'/timeline');
  if(query.error||!query.data)return <Page kicker="Certificate" title="Certificate"><Result query={query}>{()=>null}</Result></Page>;
  const r=query.data,refused=['REJECTED','VERIFICATION_REVERSED'].includes(r.status),[tone,title]=outcomes[r.status]??['good',''];
  const own=r.staff_id===user.id&&r.application_status==='APPROVED',replaceable=own&&r.status!=='VERIFIED'&&r.completion_days>=0,again='/app/nptel/active-courses/'+r.application_id+'/certificate-upload?replaces='+id;
  return <CourseFrame id={r.application_id} section="Certificate">{()=><>
    {r.status==='PENDING_VERIFICATION'&&<Notice tone="pending" title={r.completion_days<0?'Submitted on time. Verification pending.':'Waiting for verification.'} action={replaceable&&<WLink to={again}>Replace this certificate</WLink>}>Your DRC Head or HoD compares it with the official NPTEL page.{replaceable&&' You can replace it until '+when(r.effective_date)+'.'}</Notice>}
    {refused&&<Notice tone="bad" title={'Not accepted'+(r.decision?.actor?' by '+r.decision.actor:'')+'.'} action={replaceable&&<WLink className="button primary" to={again}>Replace this certificate</WLink>}>{r.decision?.reason}{replaceable?' Upload the correct one by '+when(r.effective_date)+'.':''}</Notice>}
    {own&&!replaceable&&<Notice tone={r.status==='VERIFIED'?'good':'pending'}>{(r.status==='VERIFIED'?'This certificate is verified.':'The completion deadline has passed.')+' Your DRC Head or HoD can correct it.'}</Notice>}
    <Split side={<>{r.status==='VERIFIED'&&<Verdict tone={tone} title={title} decision={r.decision}/>}<Section title="Review history"><Result query={events}>{rows=><Timeline rows={rows}/>}</Result></Section></>}>
      <Section title="What you submitted" action={<Badge value={r.status}/>}><Result query={history}>{rows=>{const v=rows.find(x=>x.version===r.evidence_version);return v?<><Printed version={v}/><Documents id={id!} evidence={v}/></>:null;}}</Result>
        <p><WLink to={'/app/nptel/certificates/'+id+'/history'}>Earlier versions</WLink></p></Section><Mappings id={id!} certificate={r} review={false}/></Split></>}</CourseFrame>;
}

/** Links a verified certificate to the teaching subjects it covers. Silver counts only after this. */
export function Mappings({id,certificate,review}:{id:string,certificate:Row,review:boolean}){
  const query=useData('/certificates/'+id+'/subject-mappings'),action=useAction(),verified=certificate.status==='VERIFIED';
  return <Section title="Teaching subjects" about={review?'Silver counts for a subject only after you confirm that this course covers it.':'A reviewer confirms which of your subjects this course covers. Silver counts only after that.'}><Result query={query}>{rows=>rows.length?<>
    <ul className="subject-list">{rows.map(r=><li key={r.obligation_id}><span><strong>{r.name}</strong><small>Silver deadline {when(r.deadline)}</small></span>{r.active?<Badge value="VERIFIED" label="Counts this certificate"/>:r.satisfied?<Badge value="VERIFIED" label="Already fulfilled"/>:<span className="muted">Not linked</span>}</li>)}</ul>
    {review&&verified&&<Form clear busy={action.busy} label="Save subject link" fields={[{key:'obligationId',label:'Teaching subject',type:'select',half:true,options:rows.map(r=>({value:r.obligation_id,label:r.name}))},{key:'action',label:'Decision',type:'select',half:true,value:'map',options:[{value:'map',label:'This course covers the subject'},{value:'remove',label:'Remove the link'}]},{key:'reason',label:'Academic relevance reason',type:'textarea'}]}
      submit={f=>action.run('/certificates/'+id+'/subject-mappings','POST',{obligationId:f.get('obligationId'),active:f.get('action')==='map',reason:f.get('reason'),expectedVersion:certificate.version},undefined,'Subject relevance recorded.')}/>}
    {review&&!verified&&<p className="muted">After you verify the certificate, link it to subjects here.</p>}</>:<p className="muted">No teaching subject is assigned for this employment period.</p>}</Result>{action.feedback}</Section>;
}

/** A reviewer's page: open both documents, compare six facts, then decide. Read-only for the Principal. */
export function ReviewCertificate({office}:{office:string}){
  const {id}=useParams(),{user}=useWorkspace(),query=useData<Row>('/certificates/'+id),r=query.data,reads=office==='principal',history=useData('/certificates/'+id+'/history'),events=useData('/certificates/'+id+'/timeline'),action=useAction(),confirm=useConfirm();
  const evidence=history.data?.find(v=>v.version===r?.evidence_version),waiting=r?.status==='PENDING_VERIFICATION',review=!!r?.may_review&&!reads,[tone,title]=outcomes[r?.status??'']??['good',''];
  const reject=async(f:FormData)=>{if(await confirm({title:'Reject this certificate?',text:'The faculty member sees your reason. Any credit it gave is removed.',action:'Reject certificate',danger:true}))return action.run('/certificates/'+id+'/reject','POST',{expectedVersion:r!.version,reason:f.get('reason')},undefined,'Certificate rejected.');};
  const verify=(f:FormData)=>action.run('/certificates/'+id+'/verify','POST',{checks:{...Object.fromEntries(checks(r!,evidence!).map(([key])=>[key,f.has(key)])),scoreSharing:f.get('scoreSharing')},expectedVersion:r!.version,reason:f.get('reason'),mappings:[]},undefined,'Certificate verified.');
  const accept=(values:Record<string,unknown>)=>values.decision!=='REJECT';
  const fields:Field[]=r&&evidence?[{key:'decision',label:'What did you find?',type:'choice',value:'VERIFY',options:[{value:'VERIFY',label:'Everything matches',help:'Confirm each point below.',tone:'good'},{value:'REJECT',label:'Something is wrong',help:'Send it back with a reason.',tone:'bad'}]},
    ...checks(r,evidence).map(([key,label,compare])=>({key,label,compare,type:'checkbox' as const,when:accept})),{key:'scoreSharing',label:'Score-sharing assessment',type:'select',options:sharingOptions,when:accept},{key:'reason',label:'Notes or reason',type:'textarea',help:'The faculty member sees this.'}]:[];
  return <Page kicker="Certificate" title={r?.title??'Certificate'} status={r&&<Badge value={r.status}/>} about={r&&<About row={r} office={office}/>} icon={r&&<KindIcon kind="certificate" large/>} facts={r&&facts(r,evidence)} action={review&&waiting&&evidence&&<ToDecision label="Compare and decide"/>}>
    <Result query={query}>{r=><>
      {waiting&&r.completion_days<0&&<Notice tone="pending" title="Submitted on time.">Verification is still open although the deadline has passed.</Notice>}
      {!r.may_review&&r.staff_id===user.id&&<Notice tone="info">Another reviewer in this department must verify your own certificate.</Notice>}
      {action.feedback}{!waiting&&!reads&&<NextCase prefix={'/'+office+'/certificates/'}/>}
      <Split side={<>{outcomes[r.status]&&<Verdict tone={tone} title={title} decision={r.decision}>{review&&r.status==='VERIFIED'&&<details className="fold"><summary>Reverse this verification</summary><p>Use this only if the certificate should not have been accepted.</p><Form danger busy={action.busy} label="Reject certificate" fields={[{key:'reason',label:'Rejection reason',type:'textarea',help:'The faculty member sees this reason.'}]} submit={reject}/></details>}</Verdict>}
          <Section title="Related"><div className="openers one"><Opener Icon={FileText} title="The application" text={r.external_id} to={'/'+office+'/applications/'+r.application_id}/>{!reads&&<Opener Icon={History} title="Earlier versions" text="Every PDF and its details are kept." to={'/'+office+'/certificates/'+id+'/history'}/>}</div></Section>
          <Section title="Review history"><Result query={events}>{rows=><Timeline rows={rows}/>}</Result></Section></>}>
        <Section title={waiting&&review?'1. Open both documents':'The certificate'} about={waiting&&review?'Put the PDF and the official page side by side.':undefined} action={review&&<WLink to={'/'+office+'/certificates/'+id+'/correction'}>Correct evidence details</WLink>}><Documents id={id!} evidence={evidence}/>{evidence&&!(waiting&&review)&&<Printed brief version={evidence}/>}</Section>
        {review&&waiting&&evidence&&<Section id="decision" title="2. Compare each point and decide" className="compare"><Form key={r.version} busy={action.busy} label={values=>accept(values)?'Verify certificate':'Reject certificate'} danger={values=>!accept(values)} fields={fields} submit={f=>f.get('decision')==='REJECT'?reject(f):verify(f)}/></Section>}
        <Mappings id={id!} certificate={r} review={review}/></Split></>}</Result></Page>;
}

/** Every version of the evidence, newest first. */
export function EvidenceHistory({base}:{base:string}){
  const {id}=useParams(),query=useData('/certificates/'+id+'/history');
  return <Page kicker="Certificate" title="Earlier versions" about="Every PDF and its details are kept." action={<WLink className="button" to={base+'/'+id}>Back to the certificate</WLink>}><Result query={query}>{rows=><div className="stack">{[...rows].sort((a,b)=>b.version-a.version).map(r=><Section key={r.version} title={'Version '+r.version} about={'Recorded '+when(r.recorded_at)} action={<div className="actions"><a className="button" href={'/api/v1/certificates/'+id+'/evidence?version='+r.version}><Download size={16} aria-hidden="true"/> Download this version</a><a className="button" href={r.verification_url} rel="noreferrer" target="_blank">Official verification <ExternalLink size={15} aria-hidden="true"/></a></div>}><Printed version={r}/>{r.reason&&<Said label="Reason">{r.reason}</Said>}</Section>)}</div>}</Result></Page>;
}

const fileLabel=(f:Row)=>f.original_name+' · '+when(f.uploaded_at)+(f.timely?'':' · received after the deadline');
/** Corrects the details or the PDF of a certificate. Saving verifies it again. */
export function CertificateCorrection({office}:{office:string}){
  const {id}=useParams(),certificate=useData<Row>('/certificates/'+id),history=useData('/certificates/'+id+'/history'),mapping=useData('/certificates/'+id+'/subject-mappings'),files=useData<Row>('/certificates/'+id+'/correction-files'),action=useAction();
  return <Page kicker="Correct certificate" title={certificate.data?.title??'Certificate'} status={certificate.data&&<Badge value={certificate.data.status}/>} about="Saving marks this certificate as verified with the details below. Earlier versions are kept." action={<WLink className="button" to={'/'+office+'/certificates/'+id}>Back to the review</WLink>}>
    <Result query={certificate}>{c=><Result query={history}>{versions=><Result query={mapping}>{subjects=>{
      const v=versions.find(x=>x.version===c.evidence_version);if(!v)return <Empty>Current evidence unavailable.</Empty>;
      const fields:Field[]=[{key:'fileId',label:'PDF to verify',type:'select',value:v.file_id,options:(files.data?.files??[]).map((r:Row)=>({value:r.file_id,label:fileLabel(r)})),section:'Certificate'},{key:'verificationUrl',label:'Official verification URL',type:'url',value:v.verification_url},{key:'holder',label:'Certificate holder',value:v.holder,half:true},{key:'title',label:'Certificate title',value:v.title,half:true},
        {key:'score',label:'Verified score',type:'number',min:0,max:100,step:'0.01',value:String(v.score),half:true},{key:'classification',label:'Classification',value:v.classification,type:'select',options:classifications,half:true},{key:'actualExam',label:'Actual qualifying examination',type:'date',value:v.actual_exam,half:true},{key:'issuedOn',label:'Certificate issue date',type:'date',value:v.issued_on,half:true},
        ...checks(c,v).map(([key,label],i)=>({key:'check-'+key,label,type:'checkbox' as const,section:i?undefined:'Compared with the official page'})),{key:'scoreSharing',label:'Score-sharing assessment',type:'select',options:sharingOptions},{key:'reason',label:'Correction reason and source',type:'textarea'}];
      return <Split side={<Section title="Documents for this review"><Result query={files}>{r=><><ul className="files">{r.files.map((f:Row)=><li key={f.file_id}><a href={'/api/v1/certificates/'+id+'/correction-files/'+f.file_id}><Download size={17} aria-hidden="true"/>{fileLabel(f)}</a></li>)}</ul>
          {r.deadlinePassed&&<p className="muted">The completion deadline has passed, so only the DRC Head or HoD can replace this certificate. The examination and issue dates must still fall on or before {when(c.effective_date)}.</p>}
          {r.canUpload&&<Form clear working="Uploading and scanning…" fields={[{key:'pdf',label:'Replacement certificate PDF',type:'file',section:'Add a corrected PDF'},{key:'reason',label:'Reason for attaching this document'}]} label="Attach PDF for review" busy={action.busy} submit={f=>action.run('/certificates/'+id+'/correction-files','POST',f,undefined,'PDF attached.')}/>}</>}</Result></Section>}>
        {action.feedback}<Section title="Corrected details"><Form key={v.version+'-'+(files.data?.files.length??0)} label="Save corrected certificate" busy={action.busy} fields={fields} submit={f=>{
          const data=Object.fromEntries(f),selected=subjects.filter(s=>f.get('mapping-'+s.obligation_id)==='on');
          return action.run('/certificates/'+id+'/correct','POST',{expectedVersion:c.version,fileId:data.fileId,holder:data.holder,title:data.title,verificationUrl:data.verificationUrl,score:Number(data.score),classification:data.classification,actualExam:data.actualExam,issuedOn:data.issuedOn,reason:data.reason,
            checks:{...Object.fromEntries(checks(c,v).map(([key])=>[key,f.has('check-'+key)])),scoreSharing:data.scoreSharing},mappings:selected.map(s=>({obligation_id:s.obligation_id,reason:f.get('reason-'+s.obligation_id)||data.reason}))},undefined,'Corrected evidence saved and verified.');
        }}>{subjects.length>0&&<fieldset className="group"><legend>Teaching subjects this course covers</legend>{subjects.map(s=><div key={s.obligation_id} className="field check"><input type="checkbox" id={'map-'+s.obligation_id} name={'mapping-'+s.obligation_id} defaultChecked={s.active===true}/><label htmlFor={'map-'+s.obligation_id}>{s.name}</label><input className="check-note" aria-label={'Academic relevance for '+s.name} placeholder="Why it is relevant" name={'reason-'+s.obligation_id} defaultValue={s.reason??''}/></div>)}</fieldset>}</Form></Section></Split>;
    }}</Result>}</Result>}</Result></Page>;
}
/** Evidence of an examination taken before a person left, added by a reviewer. */
export function HistoricalCertificate({office}:{office:string}){
  const {id}=useParams(),query=useData<Row>('/applications/'+id);
  return <Page kicker="Certificate after separation" title={query.data?.title??'Certificate'} about="Use evidence of an examination taken during the original employment. The original deadline applies.">{query.error&&<Message error={query.error}/>}<Result query={query}>{r=>r.certificate_id?<Notice tone="info" title="A certificate has already been submitted for this course." action={<WLink className="button primary" to={'/'+office+'/certificates/'+r.certificate_id}>Open the certificate <ArrowRight size={16} aria-hidden="true"/></WLink>}/>
    :<Section title="Certificate details" about={r.effective_date&&'Deadline '+when(r.effective_date)}><CertificateForm application={id!} office={office}/></Section>}</Result></Page>;
}
