import {useState} from 'react';
import {useParams,useSearchParams} from 'react-router';
import {Bell,CheckCheck,Search} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import {plural,when} from '../lib/format.ts';
import {useData} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Empty,Result} from '../components/Feedback.tsx';
import {WLink} from '../components/Nav.tsx';
import {Page,Section} from '../components/Page.tsx';
import {KindIcon,kindOf} from '../components/Status.tsx';

const dayOf=(value:string)=>new Date(value).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
function dayName(value:string){
  const day=dayOf(value);
  return day===dayOf(new Date().toISOString())?'Today':day===dayOf(new Date(Date.now()-86400000).toISOString())?'Yesterday':when(day);
}
/** Notices by day. Opening one goes to its record and marks it as read. */
export function Notifications({title='Notifications',about='Decisions, deadlines and record changes that concern you.'}:{title?:string,about?:string}){
  const query=useData('/notifications'),action=useAction(),[unread,setUnread]=useState(false),[limit,setLimit]=useState(30),count=query.data?.filter(r=>!r.read_at).length??0;
  return <Page title={title} about={about} action={count>0&&<button disabled={action.busy} onClick={()=>void action.run('/notifications/read-all','POST',{},undefined,'All notifications are marked as read.')}><CheckCheck size={17} aria-hidden="true"/> Mark all as read</button>}>
    <Result query={query}>{rows=>{
      if(!rows.length)return <Empty Icon={Bell} title="No notifications yet.">You are told here when something changes.</Empty>;
      const listed=unread?rows.filter(r=>!r.read_at):rows,shown=listed.slice(0,limit),days=[...new Set(shown.map(r=>dayName(r.created_at)))];
      return <><div className="segments" role="group" aria-label="Which notifications to show"><button aria-pressed={!unread} onClick={()=>setUnread(false)}>All <span>{rows.length}</span></button><button aria-pressed={unread} onClick={()=>setUnread(true)}>Unread <span>{count}</span></button></div>
        {!shown.length&&<Empty title="You have read everything."/>}
        {days.map(day=><section key={day} className="day"><h2>{day}</h2><ul className="notices">{shown.filter(r=>dayName(r.created_at)===day).map(r=><li key={r.id} className={r.read_at?'':'unread'}>
          <WLink to={r.path} opened={()=>{if(!r.read_at)void action.run('/notifications/'+r.id+'/read','POST',{},undefined,'');}}><KindIcon kind={kindOf(r.path)}/><span><strong>{r.message}</strong><small>{!r.read_at&&<b>New · </b>}{when(r.created_at)}</small></span></WLink>
          {!r.read_at&&<button className="quiet" disabled={action.busy} onClick={()=>void action.run('/notifications/'+r.id+'/read','POST',{},undefined,'Marked as read.')}>Mark as read<span className="sr">: {r.message}</span></button>}</li>)}</ul></section>)}
        {listed.length>limit&&<p className="more"><button onClick={()=>setLimit(limit+30)}>Show older notifications</button></p>}</>;
    }}</Result>{action.feedback}</Page>;
}
export function NotificationDetail(){
  const {id}=useParams(),query=useData<Row>('/notifications/'+id),action=useAction();
  return <Page title="Notification"><Result query={query}>{r=><Section><div className="person"><KindIcon kind={kindOf(r.path)}/><div><strong>{r.message}</strong><small>{when(r.created_at)}{r.read_at&&' · read '+when(r.read_at)}</small></div></div><div className="actions">
    <WLink className="button primary" to={r.path} opened={()=>{if(!r.read_at)void action.run('/notifications/'+id+'/read','POST',{},undefined,'');}}>Open the record</WLink>{!r.read_at&&<button disabled={action.busy} onClick={()=>void action.run('/notifications/'+id+'/read','POST',{},undefined,'Marked as read.')}>Mark as read</button>}<WLink to="/app/notifications">All notifications</WLink></div></Section>}</Result>{action.feedback}</Page>;
}
const kinds:Record<string,string>={Offering:'Course','Personal application':'My application','Teaching obligation':'My teaching subject'};
export function SearchPage(){
  const [params,setParams]=useSearchParams(),term=params.get('q')??'',query=useData('/search?q='+encodeURIComponent(term),!!term);
  return <Page title="Search" about="Search courses, your applications and your subjects. Press Ctrl K anywhere to find pages and people too."><form key={term} role="search" className="toolbar" onSubmit={e=>{e.preventDefault();const next=String(new FormData(e.currentTarget).get('q')).trim();if(next){params.set('q',next);setParams(params);}}}><label className="search"><span className="sr">Course or subject</span><Search size={18} aria-hidden="true"/><input name="q" type="search" maxLength={120} required defaultValue={term} placeholder="Course or subject name"/></label><button className="primary">Search</button></form>
    {term&&<Result query={query}>{rows=>rows.length?<Section title={plural(rows.length,'result')+' for “'+term+'”'} flush><ul className="notices">{rows.map(r=><li key={r.path}><WLink to={r.path}><KindIcon kind={kindOf(r.path)}/><span><strong>{r.title}</strong><small>{kinds[r.category]??r.category}</small></span></WLink></li>)}</ul></Section>:<Empty title={'Nothing matches “'+term+'”.'}>Try a shorter word.</Empty>}</Result>}</Page>;
}
