import React from 'react';
import {useNavigate,useSearchParams} from 'react-router';
import {Search,UserPlus} from 'lucide-react';
import type {Row} from '../../lib/api.ts';
import {arrange,findPeople,type Unit} from '../../lib/directory.ts';
import {plural,wordList} from '../../lib/format.ts';
import {useData} from '../../lib/workspace.ts';
import {Empty,Notice,Result} from '../../components/Feedback.tsx';
import {WLink} from '../../components/Nav.tsx';
import {Page,Section} from '../../components/Page.tsx';
import {Person} from '../../components/Record.tsx';
import {Avatar,Badge,KindIcon} from '../../components/Status.tsx';
import {Table} from '../../components/Table.tsx';
import {Rail,type RailItem} from '../by-department.tsx';
import {registers} from './registers.tsx';

const base='/admin/staff',at=(query:string)=>base+'?'+query,unitPath=(name:string)=>at('department='+encodeURIComponent(name));
const appoint=(role:string,unit:Unit)=>'/admin/appointments/new?role='+role+'&department='+encodeURIComponent(unit.name);
/** One person in a list. A missing role is the only thing worth a label here. */
function Someone({person:r,place=false,roles=false,title=true}:{person:Row,place?:boolean,roles?:boolean,title?:boolean}){
  return <li><Person name={r.name} note={[title&&r.designation,r.employee_id,place&&(r.department||(r.employed?'No department':''))].filter(Boolean).join(' · ')} to={base+'/'+r.id}
    badge={!r.employed?<Badge value="ENDED" label="Left"/>:!r.roles?<Badge value="PENDING" label="No role"/>:roles?<span className="badge info">{wordList(r.roles).join(', ')}</span>:undefined}/></li>;
}
const People=({rows,...show}:{rows:Row[],place?:boolean,roles?:boolean,title?:boolean})=><ul className="people">{rows.map(r=><Someone key={r.id} person={r} {...show}/>)}</ul>;
/** A department on the first page: who leads it and how many people it has. */
function UnitCard({unit}:{unit:Unit}){
  const lead=(label:string,rows:Row[])=><div><dt>{label}</dt><dd className={rows.length?'':'missing'}>{rows.length?rows.map(r=>r.name).join(', '):'Not appointed'}</dd></div>,shown=unit.people.slice(0,5);
  return <li><WLink className="unit" to={unitPath(unit.name)}><span className="unit-head"><span className="unit-code">{unit.code||'—'}</span><span><strong>{unit.name}</strong><small>{plural(unit.people.length,'person','people')}{unit.archived?' · archived':''}</small></span></span>
    <dl>{lead('HoD',unit.hod)}{lead('DRC Head',unit.drc)}</dl><span className="faces" aria-hidden="true">{shown.map(r=><Avatar key={r.id} name={r.name}/>)}{unit.people.length>shown.length&&<i>+{unit.people.length-shown.length}</i>}</span></WLink></li>;
}
/** A department from the top down: HoD, DRC Head, then everyone else by title. */
function Tree({unit}:{unit:Unit}){
  const others=unit.groups.reduce((n,g)=>n+g.people.length,0),lead=(title:string,role:string,rows:Row[],text:string)=><li className={rows.length?'':'vacant'}><h2>{title}</h2>{rows.length?<People rows={rows}/>
    :<div className="vacancy"><p><strong>No {title} is appointed.</strong> {text}</p>{unit.id&&<WLink className="button" to={appoint(role,unit)}><UserPlus size={16} aria-hidden="true"/> Appoint a {title}</WLink>}</div>}</li>;
  return <ol className="tree">{lead('HoD','HOD',unit.hod,'Nobody can set the seats until then.')}{lead('DRC Head','DRC_HEAD',unit.drc,'The HoD decides every case alone until then.')}
    <li><h2>Faculty and staff <small>{others}</small></h2>{unit.groups.length?unit.groups.map(g=><section key={g.title}><h3>{g.title} <small>{g.people.length}</small></h3><People rows={g.people} title={false}/></section>):<p className="muted">Nobody else is in this department yet.</p>}</li></ol>;
}
/** Every staff member, found by department first. Search looks through the whole college at once. */
export function StaffDirectory(){
  const staff=useData('/staff'),departments=useData('/departments'),[params,setParams]=useSearchParams(),navigate=useNavigate();
  const asked=params.get('department')??'',group=params.get('group')??'',everyone=params.get('view')==='everyone',text=params.get('find')??'';
  const all=staff.data??[],places=arrange(all,departments.data??[]),unit=places.units.find(u=>u.name===asked);
  const search=(value:string)=>{const next=new URLSearchParams(params);if(value)next.set('find',value);else next.delete('find');setParams(next,{replace:true,preventScrollReset:true});};
  const box=<label className="search"><span className="sr">Search everyone</span><Search size={18} aria-hidden="true"/><input type="search" placeholder="Search everyone in the college" value={text} onChange={e=>search(e.target.value)}/></label>;
  const items:RailItem[]=[{to:base,label:'All departments',count:all.length,current:!unit&&!group},...places.units.map((u,i)=>({to:unitPath(u.name),label:u.name,count:u.people.length,current:u===unit,apart:i===0})),
    ...([['office','Principal and Admin',places.office],['unplaced','No department yet',places.unplaced],['left','Left the college',places.left]] as const).filter(([,,rows])=>rows.length).map(([key,label,rows],i)=>({to:at('group='+key),label,count:rows.length,current:group===key,apart:i===0}))];
  const special={office:{title:'Principal and Admin',about:'They work for the whole college.',rows:places.office,roles:true},unplaced:{title:'No department yet',about:'Open a person and record their department or role.',rows:places.unplaced,roles:true},left:{title:'Left the college',about:'They cannot sign in. Their certificates and credit are kept.',rows:places.left,roles:false}}[group];
  const add=<WLink className="button primary" to={'/admin/staff/new'+(unit?'?department='+encodeURIComponent(unit.name):'')}>Add staff member</WLink>;
  const page=(content:React.ReactNode)=>unit?<Page kicker={<WLink to={base}>Staff directory</WLink>} title={unit.name} icon={<KindIcon kind="department" large/>} about={[unit.code,plural(unit.people.length,'person','people')].filter(Boolean).join(' · ')} action={<>{unit.id&&<WLink className="button" to={'/admin/departments/'+unit.id}>Department record</WLink>}{add}</>}>{content}</Page>
    :<Page title={special?.title??'Staff directory'} about={special?.about??'Open a department to see its HoD, DRC Head and faculty.'} action={<><WLink className="button" to="/admin/imports/new">Import a file</WLink>{add}</>}>{content}</Page>;
  return page(<Result query={staff}>{rows=><Result query={departments}>{()=>{
    if(!rows.length)return <Empty title="Nothing recorded yet." action={add}>{registers.staff.empty}</Empty>;
    const found=text.trim()?findPeople(rows,text):null;
    return <><div className="toolbar directory-tools">{!everyone&&box}{!unit&&!special&&<div className="segments" role="group" aria-label="How to show staff"><button aria-pressed={!everyone} onClick={()=>void navigate(base+(params.get('year')?'?year='+params.get('year'):''))}>By department</button><button aria-pressed={everyone} onClick={()=>void navigate(at('view=everyone'+(params.get('year')?'&year='+params.get('year'):'')))}>Everyone <span>{rows.length}</span></button></div>}</div>
      {everyone?<Table rows={rows.map(r=>({...r,employment:r.employed?'Current':'Not current'}))} columns={registers.staff.columns} filters={registers.staff.filters} link={r=>base+'/'+r.id}/>
        :found?<Section title={plural(found.length,'person','people')+' found'}>{found.length?<People rows={found} place/>:<Empty title={'Nobody matches “'+text.trim()+'”.'} action={<button onClick={()=>search('')}>Clear search</button>}/>}</Section>
        :unit||special?<Rail items={items}>{unit?<Tree unit={unit}/>:<Section><People rows={special!.rows} roles={special!.roles} place={group==='left'}/></Section>}</Rail>
        :<>{places.unplaced.length>0&&<Notice tone="pending" title={plural(places.unplaced.length,'person has','people have')+' no department yet.'} action={<WLink className="button" to={at('group=unplaced')}>See who</WLink>}/>}
          {places.office.length>0&&<Section title="Principal and Admin"><People rows={places.office} roles/></Section>}
          <h2 className="divide">Departments</h2><ul className="units">{places.units.map(u=><UnitCard key={u.name} unit={u}/>)}</ul>
          {places.left.length>0&&<p><WLink to={at('group=left')}>{plural(places.left.length,'person who has','people who have')} left the college</WLink></p>}</>}</>;
  }}</Result>}</Result>);
}
