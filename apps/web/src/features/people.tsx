import React from 'react';
import {useParams} from 'react-router';
import {ByDepartment,chosenRows} from './by-department.tsx';
import type {Row} from '../lib/api.ts';
import {plural,when} from '../lib/format.ts';
import {countdown} from '../../../../packages/policy/src/policy.ts';
import {scoped} from '../lib/prefetch.ts';
import {useData,useWorkspace,useYearName} from '../lib/workspace.ts';
import {Empty,NoYear,Result} from '../components/Feedback.tsx';
import {Tabs} from '../components/Nav.tsx';
import {Page,Section} from '../components/Page.tsx';
import {Avatar,Badge,Meter,Ring} from '../components/Status.tsx';
import {Table,Titled,type Columns} from '../components/Table.tsx';

const person={label:'Name',render:(r:Row)=><span className="person small"><Avatar name={r.name}/><Titled title={r.name} note={r.employee_id}/></span>,text:(r:Row)=>r.name+' '+r.employee_id};
/** The bar for a year's requirement, or a plain note when nothing is due. */
const annual={label:'Annual completion',render:(r:Row)=>r.annual_percent==null?<span className="muted">Not required</span>:<Meter value={r.annual_percent} label={r.annual_percent>=100?'Complete':r.annual_percent+'%'} name="Annual completion"/>,sort:(r:Row)=>r.annual_percent,text:(r:Row)=>String(r.annual_percent??'')};
export function PeopleTable({base,department,due=false}:{base:string,department?:string,due?:boolean}){
  const {year}=useWorkspace(),query=useData(scoped('/oversight/faculty',year)+(department?'&department='+department:''),!!year),institution=base==='/principal'&&!department;
  if(!year)return <NoYear/>;
  const columns:Columns={name:person,...(institution&&{department:'Department'}),designation:'Designation',annual_percent:annual};
  return <Result query={query}>{all=>{const rows=due?all.filter(r=>r.annual_percent!=null):all,done=rows.filter(r=>r.annual_percent>=100).length;
    return <>{due&&rows.length>0&&<div className="summary-line"><Ring value={Math.round(100*done/rows.length)} label="Staff who have completed" size={84}/><p><strong>{done} of {rows.length} people have completed this year.</strong> Sort by completion to find who still needs a course.</p></div>}
      <Grouped on={institution} rows={rows.map(r=>({...r,progress:r.annual_percent==null?'Not required':r.annual_percent>=100?'Complete':r.annual_percent>0?'Halfway':'Not started'}))}>{(rows,one)=>{const {department:_,...single}=columns;return <Table rows={rows} columns={one?single:columns} filters={{progress:'Progress'}} find="Search by name or employee ID" link={r=>base+'/faculty/'+r.id} empty={due?'No annual obligation is established for this year.':'No staff member was employed in this year.'}/>;}}</Grouped></>;}}</Result>;
}
/** Lists for the whole institution are read one department at a time. */
function Grouped({on,rows,children}:{on:boolean,rows:Row[],children:(rows:Row[],one:boolean)=>React.ReactNode}){
  return on?<ByDepartment rows={rows}>{department=>children(chosenRows(rows,department),!!department)}</ByDepartment>:<>{children(rows,false)}</>;
}
export function PeopleList({title,about,base,due}:{title:string,about:string,base:string,due?:boolean}){
  return <Page title={title} about={about}><PeopleTable base={base} due={due}/></Page>;
}
export function SilverList({base}:{base:string}){
  const {year}=useWorkspace(),query=useData(scoped('/reports/subject-compliance',year),!!year),institution=base==='/principal';
  return <Page title="Subject Silver" about="Each subject needs one Silver or Gold certificate with at least 75%, within two years of the first assignment.">{!year?<NoYear/>:<Result query={query}>{all=><Grouped on={institution} rows={all.map(r=>({...r,silver:r.satisfied?'Done':'Not done yet'}))}>{(rows,one)=><Table rows={rows} columns={{subject:'Subject',applicant:'Faculty member',...(institution&&!one&&{department:'Department'}),start_date:'First taught',deadline:'Deadline',satisfied:{label:'Silver',render:r=>r.satisfied?<Badge value="VERIFIED" label="Done"/>:<Badge value="PENDING" label="Not done yet"/>}}}
    filters={{silver:'Silver'}} empty="No teaching subject is assigned for this year."/>}</Grouped>}</Result>}</Page>;
}
/** One person's year: requirements, subjects and courses. */
export function FacultyRecord({office,section}:{office:string,section?:'applications'|'requirements'}){
  const {id}=useParams(),{year}=useWorkspace(),name=useYearName(),query=useData<Row>(scoped('/oversight/faculty/'+id,year),!!year),base='/'+office+'/faculty/'+id,r=query.data;
  const subjects:Row[]=r?.subjects??[],courses:Row[]=(r?.applications??[]).filter((a:Row)=>a.status!=='DRAFT'),annual=r?.annual?.[0],due=subjects.filter(s=>!s.satisfied).map(s=>s.deadline).sort()[0];
  return <Page kicker="Faculty record" title={r?.name??'Faculty member'} icon={r&&<Avatar name={r.name} large/>} about={r&&[r.employee_id,r.designation,r.department].filter(Boolean).join(' · ')}
    facts={r&&[{label:'Yearly requirement',value:annual?annual.percent>=100?'Complete':annual.percent+'%':'Not required',note:name},{label:'Subjects with Silver',value:subjects.length?subjects.filter(s=>s.satisfied).length+' of '+subjects.length:'None taught'},{label:'Next Silver deadline',value:due?when(due):subjects.length?'All done':'—'},{label:'Courses this year',value:courses.length,note:plural(courses.filter(a=>a.status==='APPROVED').length,'approved','approved')}]}
    tabs={r&&office!=='principal'&&<Tabs label="Faculty record" items={[[base,'Everything'],[base+'/applications','Courses'],[base+(office==='drc'?'/subjects':'/compliance'),'Requirements']]}/>}>{!year&&<NoYear/>}
    <Result query={query}>{r=><>{section!=='requirements'&&<Section title={'Courses in '+(name||'this year')} flush><Table brief rows={courses} columns={{title:'Course',status:'Stage',submitted_at:'Submitted'}} link={a=>'/'+office+'/applications/'+a.id} empty="No course in this year yet."/></Section>}
      {section!=='applications'&&<div className="pair"><Section title="Yearly requirement">{r.annual.length?r.annual.map((a:Row)=><div key={a.academic_year_id??a.eligibility_date} className="ring-row"><Ring value={a.percent} label="Annual completion"/><p>{a.percent>=100?<strong>Complete for this year.</strong>:a.percent>0?<strong>Halfway through this year.</strong>:<strong>No verified course yet.</strong>}<br/><span className="muted">Required from {when(a.eligibility_date)}</span></p></div>):<Empty>No annual obligation applies in this year.</Empty>}</Section>
      <Section title="Teaching subjects">{r.subjects.length?<ul className="subject-list">{r.subjects.map((s:Row)=><li key={s.id??s.name}><span><strong>{s.name}</strong><small>First taught {when(s.start_date)} · Silver deadline {when(s.deadline)}{s.remaining_days!=null&&!s.satisfied&&' · '+countdown(s.remaining_days).toLowerCase()}</small></span>{s.satisfied?<Badge value="VERIFIED" label="Silver done"/>:<Badge value="PENDING" label="Silver needed"/>}</li>)}</ul>:<Empty>No teaching subject is assigned.</Empty>}</Section></div>}</>}</Result></Page>;
}
