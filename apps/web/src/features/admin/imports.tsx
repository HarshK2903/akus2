import {useContext,useState} from 'react';
import {useNavigate,useParams,useSearchParams} from 'react-router';
import {Download} from 'lucide-react';
import type {Row} from '../../lib/api.ts';
import {plural,when,words} from '../../lib/format.ts';
import {Announce,useData,useWorkspace,yearPath} from '../../lib/workspace.ts';
import {useAction} from '../../components/action.tsx';
import {Notice,Result} from '../../components/Feedback.tsx';
import {Form} from '../../components/Form.tsx';
import {Wizard} from '../../components/Journey.tsx';
import {WLink} from '../../components/Nav.tsx';
import {Page,Section} from '../../components/Page.tsx';
import {Badge} from '../../components/Status.tsx';
import {Table} from '../../components/Table.tsx';

const kinds:Record<string,{label:string,help:string,columns:[string,string][]}>={
  departments:{label:'Departments',help:'Codes and names.',columns:[['code','Official department code'],['name','Official name. An existing code changes its name.']]},
  roster:{label:'Staff',help:'People, departments and first roles.',columns:[['employeeId','Official employee ID'],['name','Official name'],['email','cmrit.ac.in address'],['designation','For example, Assistant Professor'],['departmentCode','A department code already in AKUS'],['joiningDate','YYYY-MM-DD'],['role','FACULTY, DRC_HEAD, HOD, PRINCIPAL or ADMIN'],['source','Official record reference']]},
  teaching:{label:'Teaching',help:'Who teaches which subject.',columns:[['employeeId','An employee ID already in AKUS'],['subjectCode','A subject code already in AKUS'],['departmentCode','A department code already in AKUS'],['yearStart','1 July of the academic year, YYYY-MM-DD'],['startDate','First teaching date, YYYY-MM-DD'],['source','Official allocation reference']]},
  appointments:{label:'Role appointments',help:'Roles for existing staff.',columns:[['employeeId','An employee ID already in AKUS'],['departmentCode','Leave empty for PRINCIPAL or ADMIN'],['role','FACULTY, DRC_HEAD, HOD, PRINCIPAL or ADMIN'],['startDate','YYYY-MM-DD'],['endDate','Optional. The role stops at the start of this day.'],['source','Official record reference']]}
};
const steps=['Choose a record type','Upload the file','Check each row','Saved'];
const target=(r:Row)=>'/admin/imports/'+r.id+(r.status==='COMMITTED'?'/results':'/preview');
export function Imports(){
  const query=useData('/imports');
  return <Page title="Import records" about="Add many departments, staff, roles or teaching assignments from one file. Nothing is saved until you confirm." action={<WLink className="button primary" to="/admin/imports/new">Upload a file</WLink>}><Result query={query}>{rows=><Table rows={rows} filters={{status:'Status'}} columns={{kind:'Records',status:'Status',created_at:'Uploaded',committed_at:'Saved'}} link={target} empty="No file has been imported yet."/>}</Result></Page>;
}
export function NewImport(){
  const announce=useContext(Announce),[params,setParams]=useSearchParams(),[kind,setKind]=useState(params.get('kind')??''),spec=kinds[kind],action=useAction(),navigate=useNavigate(),{year}=useWorkspace();
  return <Page title="Import a file"><Wizard label="Steps to import" steps={steps} at={spec?1:0}/>
    <Section title="1. What are you importing?"><div className="choices" role="radiogroup" aria-label="Official record type">{Object.entries(kinds).map(([key,k])=><label key={key} className="choice"><input type="radio" name="kind" value={key} checked={kind===key} onChange={()=>{setKind(key);params.set('kind',key);setParams(params,{replace:true});}}/><span><strong>{k.label}</strong><small>{k.help}</small></span></label>)}</div></Section>
    {spec&&<><Section title="2. Prepare the file" about="Use a UTF-8 CSV file or an Excel file with one sheet. Keep these headings in the first row." action={<a className="button" download={kind+'-template.csv'} href={'data:text/csv;charset=utf-8,'+encodeURIComponent(spec.columns.map(([key])=>key).join(',')+'\r\n')}><Download size={16} aria-hidden="true"/> Download CSV template</a>}><dl className="terms">{spec.columns.map(([key,text])=><div key={key}><dt><code>{key}</code></dt><dd>{text}</dd></div>)}</dl></Section>
      <Section title="3. Upload it" about="AKUS checks every row and shows you the result. Nothing is saved yet."><Form busy={action.busy} working="Checking the file…" label="Check the file" cancel={{to:'/admin/imports'}} fields={[{key:'file',label:'Institutional record file',type:'file',accept:'.csv,.xlsx',help:'CSV or XLSX.'}]} submit={f=>action.run('/imports?kind='+kind,'POST',f,r=>{announce(r.reopened?'This file was uploaded before. Its existing record is open.':'File checked. Review each row before you confirm.');void navigate(yearPath(target(r),year));},'')}/>{action.feedback}</Section></>}</Page>;
}
const outcomes:[string,string][]=[['NEW','New'],['UPDATED','Changed'],['UNCHANGED','No change'],['INVALID','Needs correction']];
export function ImportRecord(){
  const {id}=useParams(),query=useData<Row>('/imports/'+id+'/preview'),action=useAction(),navigate=useNavigate(),{year}=useWorkspace(),b=query.data,saved=b?.status==='COMMITTED';
  return <Page kicker={saved?'Import results':'Import preview'} title={b?kinds[b.kind]?.label??words(b.kind):'Import'} status={b&&<Badge value={b.status}/>} about={b&&'Uploaded '+when(b.created_at)}><Wizard label="Steps to import" steps={steps} at={saved?4:2}/><Result query={query}>{b=>{
    const count=(outcome:string)=>b.rows.filter((r:Row)=>r.outcome===outcome).length,invalid=count('INVALID'),effects=[['new_annual','new yearly requirement'],['new_subject','new subject requirement'],['revised_annual','changed yearly requirement'],['revised_subject','changed subject requirement']].filter(([key])=>Number(b[key])>0).map(([key,text])=>plural(Number(b[key]),text));
    return <>{b.commit_error&&<Notice tone="bad" live title="The file was not saved.">{b.commit_error}</Notice>}
      {saved?<Notice tone="good" title="These records are saved." action={<WLink to="/admin/imports">All imports</WLink>}>{effects.length>0&&'This also created '+effects.join(', ')+'.'}</Notice>:invalid?<Notice tone="bad" title={plural(invalid,'row needs','rows need')+' correction.'} action={<><a className="button" href={'/api/v1/imports/'+id+'/errors/export'}>Download row errors</a><WLink className="button primary" to={'/admin/imports/new?kind='+b.kind}>Upload corrected file</WLink></>}>Nothing is saved until every row is correct. Fix the file and upload it again.</Notice>
        :<Notice tone="info" title={b.rows.length===1?'The row is correct.':'All '+b.rows.length+' rows are correct.'}>Check the changes below, then confirm.</Notice>}
      <ul className="counts-row">{outcomes.map(([key,label])=><li key={key}><strong>{count(key)}</strong> {label}</li>)}</ul>
      <Table rows={b.rows.map((r:Row)=>({...r,id:r.row_number,record:Object.values(r.values).filter(Boolean).join(' · '),issue:r.errors.join(' ')}))} filters={{outcome:'Result'}} columns={{row_number:'Row in file',record:'Values',outcome:{label:'Result',render:r=><Badge value={r.outcome} label={outcomes.find(([key])=>key===r.outcome)?.[1]}/>},issue:'What to correct'}}/>
      {!saved&&<div className="submit-bar"><p>{b.status==='AWAITING_CONFIRMATION'?'Confirming saves every row at once.':'You can check again after changing related records.'}</p><button disabled={action.busy} onClick={()=>void action.run('/imports/'+id+'/validate','POST',{expectedVersion:b.version},undefined,'Rows checked again.')}>Check again</button>{b.status==='AWAITING_CONFIRMATION'&&<button disabled={action.busy} className="primary" onClick={()=>void action.run('/imports/'+id+'/commit','POST',{expectedVersion:b.version},()=>void navigate(yearPath('/admin/imports/'+id+'/results',year)),'Import saved.')}>{action.busy?'Saving…':'Confirm and save'}</button>}</div>}{action.feedback}
      {b.history?.length>0&&<details className="fold"><summary>History of this file</summary><ol className="numbered">{b.history.map((h:Row,i:number)=><li key={i}>{words(h.status)} · {when(h.recorded_at)}</li>)}</ol></details>}</>;
  }}</Result></Page>;
}
