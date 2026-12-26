import {useContext,useState} from 'react';
import {Download} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import {when} from '../lib/format.ts';
import {scoped} from '../lib/prefetch.ts';
import {Announce,useData,useWorkspace,useYearName} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {NoYear,Result} from '../components/Feedback.tsx';
import {Page,Section} from '../components/Page.tsx';
import {Pick} from '../components/Pick.tsx';
import {Meter} from '../components/Status.tsx';
import {Table} from '../components/Table.tsx';
import {ratio} from './metrics.tsx';

const share=(label:string,done:string,all:string)=>({label,render:(r:Row)=>Number(r[all])?<Meter value={ratio(r[done],r[all])!} label={r[done]+' of '+r[all]} name={label}/>:<span className="muted">None due</span>,sort:(r:Row)=>ratio(r[done],r[all]),text:(r:Row)=>r[done]+' of '+r[all]});
const columns={department:'Department',annual:share('Annual completion','annual_fulfilled','annual_required'),silver:share('Subject Silver','subject_fulfilled','subject_required'),pending:'In review',occupied:'Seats used',captured_at:'Recorded'};
/** The completion report, now or as it stood at an earlier moment, with its CSV file. */
export function Report({historical=false}:{historical?:boolean}){
  const {year,user}=useWorkspace(),name=useYearName(),announce=useContext(Announce),[asOf,setAsOf]=useState(''),[department,setDepartment]=useState(''),action=useAction();
  const principal=user.roles.includes('PRINCIPAL'),departments=useData(scoped('/oversight/departments',year),principal&&!!year),iso=asOf?new Date(asOf).toISOString():undefined,filters=new URLSearchParams({year});
  if(iso)filters.set('asOf',iso);if(principal&&department)filters.set('department',department);
  const query=useData('/reports/annual-compliance?'+filters,!!year);
  const save=(r:Row)=>{const url=URL.createObjectURL(new Blob([r.csv],{type:'text/csv'})),anchor=document.createElement('a');anchor.href=url;anchor.download='akus-completion'+(name?'-'+name.replace('–','-'):'')+'.csv';anchor.click();announce('Report downloaded.');setTimeout(()=>URL.revokeObjectURL(url),5000);};
  return <Page title={historical?'Past reports':'Completion report'} about={(name?'Academic year '+name+'. ':'')+(historical?'Choose a date and time to see the last report recorded at or before it.':'Only verified certificates count. Download it as a spreadsheet file.')}
    action={!!year&&<button className="primary" disabled={action.busy} onClick={()=>void action.run('/reports/exports','POST',Object.fromEntries(filters),save,'')}><Download size={17} aria-hidden="true"/> {action.busy?'Preparing…':'Export CSV'}</button>}>
    {!year?<NoYear/>:<Section flush><div className="toolbar">{principal&&<Result query={departments} loading={null}>{rows=><Pick label="Department" value={department} change={setDepartment}><option value="">All departments</option>{rows.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</Pick>}</Result>}
      <label className="facet"><span>{historical?'Date and time':'As it stood on (empty for now)'}</span><input type="datetime-local" value={asOf} onChange={e=>setAsOf(e.target.value)}/></label></div>
      <Result query={query}>{rows=><Table brief rows={rows.map(r=>({...r,...r.metrics}))} columns={columns} empty={asOf?'No report was recorded at or before '+when(iso)+'.':'No department has records for this year.'}/>}</Result></Section>}{action.feedback}</Page>;
}
