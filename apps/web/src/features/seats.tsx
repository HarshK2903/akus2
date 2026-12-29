import {useNavigate,useParams} from 'react-router';
import type {Row} from '../lib/api.ts';
import {onDay,plural} from '../lib/format.ts';
import {useData,useWorkspace,useYearName,yearPath} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Empty,NoYear,Notice,Result} from '../components/Feedback.tsx';
import {Form} from '../components/Form.tsx';
import {Timeline} from '../components/Journey.tsx';
import {Tabs,WLink} from '../components/Nav.tsx';
import {Page,Section,Split} from '../components/Page.tsx';
import {Badge,KindIcon} from '../components/Status.tsx';
import {Table} from '../components/Table.tsx';

const parts=[['held','Held during review'],['confirmed','Approved'],['consumed','In use']] as const;
/** How the seats of one course are used. Every part is also written as a number. */
export function SeatBar({row:r,legend=false}:{row:Row,legend?:boolean}){
  const limit=Math.max(r.seat_limit,r.occupied,1);
  return <div className="seats"><div className="seat-bar" role="img" aria-label={r.occupied+' of '+r.seat_limit+' seats taken'}>{parts.map(([key])=>Number(r[key])>0&&<i key={key} className={key} style={{flexGrow:Number(r[key])}}/>)}{limit>r.occupied&&<i className="free" style={{flexGrow:limit-r.occupied}}/>}</div>
    {legend?<ul className="seat-legend">{parts.map(([key,label])=><li key={key}><i className={key}/>{label} <strong>{r[key]}</strong></li>)}<li><i className="free"/>Free <strong>{r.available}</strong></li></ul>
      :<small>{r.occupied} of {r.seat_limit} taken{r.over_capacity>0&&', '+r.over_capacity+' over the limit'}</small>}</div>;
}
const seatColumns={title:'Course',use:{label:'Seats',render:(r:Row)=><SeatBar row={r}/>,text:()=>'',sort:(r:Row)=>Number(r.occupied)/Math.max(1,r.seat_limit)},available:'Free',pending:{label:'In review',render:(r:Row)=>r.held}};
export function SeatTable({rows,link,institution=false}:{rows:Row[],link:(r:Row)=>string,institution?:boolean}){
  return <Table rows={rows} columns={institution?{title:'Course',department:'Department',use:seatColumns.use,available:'Free'}:seatColumns} filters={institution?{department:'Department'}:{}} link={link} empty={institution?'No course has reserved seats this year.':'A course appears here after its first application.'}/>;
}
export function Seats(){
  const {user,year}=useWorkspace(),name=useYearName(),root='/departments/'+user.department_id,policy=useData<Row|null>(root+'/quota-policy?year='+year,!!year),usage=useData(root+'/offering-quotas'),sets=user.review_permissions.QUOTA==='HOD';
  return <Page title="Seats" about="Each course session has a limited number of seats for your department.">{!year?<NoYear/>:<>
    <Result query={policy}>{p=>p?<div className="big-number"><strong>{p.seat_limit}</strong><div><span>{p.seat_limit===1?'seat':'seats'} for each course in {name}</span><small>This applies when a course gets its first application.</small></div>{sets&&<WLink className="button" to="/hod/quotas/default">Change</WLink>}</div>
      :<Notice tone="pending" title="The seats for this year are not set." action={sets&&<WLink className="button primary" to="/hod/quotas/default">Set seats</WLink>}>Faculty cannot submit applications until you do.</Notice>}</Result>
    <Section title="Seats by course" flush><Result query={usage}>{rows=><SeatTable rows={rows} link={r=>'/hod/quotas/'+r.id}/>}</Result></Section></>}</Page>;
}
const noAuthority=<Empty>Seat limits are not part of your current delegation.</Empty>;
export function SeatDefault(){
  const {user,year}=useWorkspace(),name=useYearName(),root='/departments/'+user.department_id,policy=useData<Row|null>(root+'/quota-policy?year='+year,!!year),action=useAction(),navigate=useNavigate();
  return <Page title="Seats for each course" about={name&&'Academic year '+name}>{!year?<NoYear/>:<Split side={<Section title="How seats work"><ol className="numbered"><li>Submitting an application holds a seat.</li><li>Approval confirms it.</li><li>Rejection releases it.</li><li>When all seats are taken, new applications must wait.</li></ol></Section>}><Section title="Set the number"><Result query={policy}>{p=>user.review_permissions.QUOTA==='HOD'?<Form key={p?.version} label="Save seats" busy={action.busy} cancel={{to:'/hod/quotas'}} fields={[{key:'limit',label:'Seats for each course',type:'number',min:0,value:p?String(p.seat_limit):'',help:'A change affects courses that get their first application later. Change a listed course from its own page.'},{key:'reason',label:'Reason',help:'For example: department meeting of 5 July.'}]}
    submit={f=>action.run(root+'/quota-policy','PATCH',{academicYearId:year,newLimit:Number(f.get('limit')),reason:f.get('reason'),expectedVersion:p?.version??0},()=>void navigate(yearPath('/hod/quotas',year)),'Seats saved.')}/>:noAuthority}</Result>{action.feedback}</Section></Split>}</Page>;
}
export function SeatRecord({section}:{section?:'reservations'|'history'|'edit'}){
  const {id}=useParams(),{user,year}=useWorkspace(),query=useData<Row>('/offering-quotas/'+id),items=useData('/offering-quotas/'+id+'/'+(section==='history'?'history':'reservations'),section!=='edit'),action=useAction(),navigate=useNavigate(),base='/hod/quotas/'+id,sets=user.review_permissions.QUOTA==='HOD';
  return <Page kicker="Seats" title={query.data?.title??'Course'} icon={query.data&&<KindIcon kind="seat" large/>} about={query.data?.external_id??'Seats in your department'}
    tabs={query.data&&<Tabs label="Seat sections" items={[[base,'Seats'],...(sets?[[base+'/edit','Change the limit']] as [string,string][]:[]),[base+'/history','History']]}/>}>
    {!section&&<Result query={query}>{r=><Section title={r.available>0?plural(r.available,'seat')+' free':'No seat is free'} about={r.occupied+' of '+r.seat_limit+' taken'}><SeatBar row={r} legend/>{sets&&<details className="fold"><summary>Check the seat count</summary><p>Compares the count with the individual reservations.</p><Form clear busy={action.busy} label="Check count" fields={[{key:'reason',label:'Reason for reconciliation'}]} submit={f=>action.run('/offering-quotas/'+id+'/reconcile','POST',{reason:f.get('reason'),expectedVersion:r.version},undefined,'The seat count matches the reservations.')}/></details>}{action.feedback}</Section>}</Result>}
    {(!section||section==='reservations')&&<Section title="Who holds a seat" about="A released seat stays in this list as a record." flush><Result query={items}>{rows=><Table brief rows={rows} columns={{name:'Faculty member',state:{label:'Seat',render:r=><Badge value={r.state}/>},held_at:{label:'Held since',render:r=>onDay(r.held_at)},changed_at:'Last change'}} link={r=>'/hod/applications/'+r.application_id} empty="Nobody holds a seat in this course."/>}</Result></Section>}
    {section==='history'&&<Section title="Changes to the limit"><Result query={items}>{rows=><Timeline rows={rows}/>}</Result></Section>}
    {section==='edit'&&<Result query={query}>{r=>sets?<Section title="Change the limit" about="Seats already taken stay in place. If you set fewer, new applications wait until a seat is free."><Form busy={action.busy} label="Save new limit" cancel={{to:base}} fields={[{key:'limit',label:'Seats for this course',type:'number',value:String(r.seat_limit),min:0,help:plural(Number(r.occupied),'seat')+' taken now.'},{key:'reason',label:'Reason for revision',type:'textarea'}]}
      submit={f=>action.run('/offering-quotas/'+id,'PATCH',{expectedVersion:r.version,newLimit:Number(f.get('limit')),reason:f.get('reason')},()=>void navigate(yearPath(base,year)),'Seat limit changed.')}/>{action.feedback}</Section>:noAuthority}</Result>}</Page>;
}
