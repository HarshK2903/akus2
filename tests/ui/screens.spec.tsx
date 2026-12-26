// @vitest-environment jsdom
import React from 'react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {MemoryRouter,useLocation} from 'react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {Sidebar} from '../../apps/web/src/app/Sidebar.tsx';
import {placeOf,siteMap} from '../../apps/web/src/app/sitemap.ts';
import {useAction} from '../../apps/web/src/components/action.tsx';
import {ConfirmProvider,useConfirm} from '../../apps/web/src/components/Dialog.tsx';
import {Form} from '../../apps/web/src/components/Form.tsx';
import {Journey} from '../../apps/web/src/components/Journey.tsx';
import {Tabs,WLink} from '../../apps/web/src/components/Nav.tsx';
import {Pick} from '../../apps/web/src/components/Pick.tsx';
import {Badge} from '../../apps/web/src/components/Status.tsx';
import {Table} from '../../apps/web/src/components/Table.tsx';
import {display,when,words} from '../../apps/web/src/lib/format.ts';
import {countsFor,nextSteps} from '../../apps/web/src/lib/journey.ts';
import {recordsFor} from '../../apps/web/src/lib/prefetch.ts';
import {canApply,hasPersonalArea,useData,Workspace,type Session} from '../../apps/web/src/lib/workspace.ts';

afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
const id='12345678-1234-4123-8123-123456789abc',year='12345678-1234-4123-8123-123456789def';
const person=(roles:string[],extra={}):Session=>({id,name:'Fixture',employee_id:'TEST',designation:'Test',official_email:'',department_id:id,department:'Test',csrf:'',roles,review_permissions:{},...extra});
function Address(){const {pathname,search}=useLocation();return <output data-testid="address">{pathname+search}</output>;}
function show(content:React.ReactNode,user=person(['FACULTY'])){
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({data:[],pagination:{total:0}}),{headers:{'content-type':'application/json'}})));
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 return render(<MemoryRouter initialEntries={['/app/home?year='+year]}><Workspace.Provider value={{user,year,years:[]}}><QueryClientProvider client={client}>{content}<Address/></QueryClientProvider></Workspace.Provider></MemoryRouter>);
}
describe('plain wording',()=>{
 it('shows stored codes as words and leaves official identifiers alone',()=>{
  expect(words('PENDING_HOD_REVIEW')).toBe('Awaiting HoD review');expect(words('ELITE_SILVER')).toBe('Elite + Silver');expect(words('EXAM_REGISTRATION')).toBe('Exam registration');
  expect(display('FAC_014','employee_id')).toBe('FAC_014');expect(display(null)).toBe('—');expect(display(true)).toBe('Yes');
 });
 it('writes dates in full and timestamps in institutional time',()=>{
  expect(when('2027-08-04')).toBe('4 Aug 2027');expect(when('2026-12-25T20:00:00.000Z')).toContain('26 Dec 2026');expect(when(null)).toBe('—');
 });
 it('separates outcomes by tone as well as text',()=>{
  render(<><Badge value="VERIFIED"/><Badge value="REJECTED"/><Badge value="PENDING_VERIFICATION"/></>);
  expect(screen.getByText('Verified').className).toContain('good');expect(screen.getByText('Rejected').className).toContain('bad');expect(screen.getByText('Verification pending').className).toContain('pending');
 });
});
describe('what a faculty member should do next',()=>{
 const course={id,title:'Course',status:'APPROVED',attempt_closed:false,completion_days:90,effective_date:'2027-11-30'};
 const step=(row:object)=>nextSteps([{...course,...row}]);
 it('gives each stage one action and one destination',()=>{
  const cases:[object,string,string][]=[
   [{status:'DRAFT'},'Finish and submit','/app/nptel/applications/'+id+'/review-submit'],
   [{},'Record enrollment','/app/nptel/active-courses/'+id+'/exam'],
   [{enrolled_on:'2026-08-01',scheduled_exam:'2027-10-01',exam_days:30},'Open course','/app/nptel/active-courses/'+id],
   [{enrolled_on:'2026-08-01',exam_days:-3},'Upload certificate','/app/nptel/active-courses/'+id+'/certificate-upload'],
   [{certificate_status:'REJECTED',certificate_id:year},'See the reason','/app/nptel/certificates/'+year]
  ];
  for(const [row,action,to] of cases){const {act,wait}=step(row);expect(act.map(s=>[s.action,s.to]),action).toEqual([[action,to]]);expect(wait).toEqual([]);}
 });
 it('says who a waiting case is with, and puts the nearest deadline first',()=>{
  expect(step({status:'PENDING_DRC_REVIEW'}).wait[0].text).toContain('DRC Head');expect(step({status:'PENDING_HOD_REVIEW'}).wait[0].text).toContain('HoD');
  expect(step({certificate_status:'VERIFIED'})).toEqual({act:[],wait:[]});expect(step({status:'REJECTED'})).toEqual({act:[],wait:[]});
  expect(nextSteps([{...course,id:'a'},{...course,id:'b',completion_days:5}]).act.map(s=>[s.key,s.tone])).toEqual([['b','pending'],['a','info']]);
  expect(step({completion_days:-1}).act[0].tone).toBe('bad');
 });
 it('marks the current stage, and leaves out the DRC step for a direct review',()=>{
  const {rerender}=render(<Journey application={{status:'PENDING_HOD_REVIEW',direct_review:false}}/>);
  expect(screen.getByRole('listitem',{current:'step'}).textContent).toContain('HoD approval');expect(screen.getByText('DRC review')).toBeTruthy();
  rerender(<Journey application={{status:'PENDING_HOD_REVIEW',direct_review:true}}/>);expect(screen.queryByText('DRC review')).toBeNull();
  rerender(<Journey application={{status:'APPROVED',certificate_status:'PENDING_VERIFICATION'}}/>);expect(screen.getByRole('listitem',{current:'step'}).textContent).toContain('Verification');
  rerender(<Journey application={{status:'APPROVED',enrolled_on:'2026-08-01',certificate_status:'VERIFIED'}}/>);expect(screen.queryByRole('listitem',{current:'step'})).toBeNull();expect(screen.getAllByText('Completed:')).toHaveLength(7);
  rerender(<Journey application={{status:'REJECTED'}}/>);expect(screen.queryByRole('list')).toBeNull();
 });
});
it('says what a course adds to the yearly requirement, from its length',()=>{
 expect(countsFor(12).short).toBe('Completes your year');expect(countsFor(4).short).toBe('Half of your year');
 expect(countsFor(8).short).toBe('Silver only');expect(countsFor(null).short).toBe('Length not published');
});
describe('the site map',()=>{
 const labels=(user:Session)=>siteMap(user).flatMap(group=>group.pages.map(page=>page.to));
 it('lists each person’s own pages and nobody else’s',()=>{
  const faculty=labels(person(['FACULTY'])),head=labels(person(['HOD'],{review_permissions:{APPLICATION:'HOD'}})),principal=labels(person(['PRINCIPAL'])),admin=labels(person(['ADMIN']));
  expect(faculty).toContain('/app/nptel/explore');expect(faculty.some(to=>/^\/(drc|hod|principal|admin)\//.test(to))).toBe(false);
  expect(head).toContain('/hod/applications');expect(head).toContain('/hod/quotas');expect(head.some(to=>to.startsWith('/app/nptel')||to.startsWith('/admin'))).toBe(false);
  expect(principal).toContain('/principal/overview');expect(principal.some(to=>to.startsWith('/hod')||to.startsWith('/admin'))).toBe(false);
  expect(admin).toContain('/admin/setup/checklist');expect(admin.some(to=>/^\/(drc|hod|principal)\//.test(to))).toBe(false);
  for(const all of [faculty,head,principal,admin])expect(new Set(all).size).toBe(all.length);
 });
 it('finds the page a record belongs to',()=>{
  const map=siteMap(person(['HOD'],{review_permissions:{APPLICATION:'HOD'}}));
  expect(placeOf('/hod/applications/'+id,map)?.page.to).toBe('/hod/applications');expect(placeOf('/hod/quotas/'+id+'/edit',map)?.page.label).toBe('Seats');expect(placeOf('/unknown',map)).toBeUndefined();
 });
 it('marks the open page, counts waiting work and folds a group',()=>{
  const user=person(['HOD'],{review_permissions:{APPLICATION:'HOD'}}),map=siteMap(user);
  show(<Sidebar map={map} user={user} open={placeOf('/hod/applications',map)?.page} summary={{tasks:2,unread:0}} tasks={[{path:'/hod/applications/'+id},{path:'/hod/certificates/'+id}]}/>,user);
  const menu=screen.getByRole('navigation',{name:'Workspace'});
  expect(within(menu).getByRole('link',{name:'Applications 1 waiting'}).getAttribute('aria-current')).toBe('page');
  expect(within(menu).getByRole('link',{name:'My tasks 2 waiting'}).getAttribute('aria-current')).toBeNull();
  const group=within(menu).getByRole('button',{name:/Help and account/});
  expect(group.getAttribute('aria-expanded')).toBe('true');fireEvent.click(group);expect(group.getAttribute('aria-expanded')).toBe('false');
 });
});
describe('navigation',()=>{
 it('gives personal academic work only to people who have it',()=>{
  expect(canApply(person(['FACULTY']))).toBe(true);expect(canApply(person(['HOD']))).toBe(false);
  expect(hasPersonalArea(person(['HOD']))).toBe(false);expect(hasPersonalArea(person(['HOD'],{personal_record:true}))).toBe(true);
 });
 it('marks the open section and shows how much is waiting',()=>{
  show(<Tabs label="Sections" items={[['/app/home','Home'],['/drc/applications','Applications',2]]}/>);
  const nav=screen.getByRole('navigation',{name:'Sections'});
  expect(within(nav).getByRole('link',{name:'Home'}).getAttribute('aria-current')).toBe('page');expect(within(nav).getByRole('link',{name:'Applications 2 waiting'})).toBeTruthy();
 });
 it('opens a record from anywhere on its row',()=>{
  show(<Table rows={[{id:'r1',name:'First'}]} columns={{name:'Name'}} link={r=>'/app/nptel/applications/'+r.id}/>);
  fireEvent.click(screen.getByRole('cell',{name:'First'}));expect(screen.getByTestId('address').textContent).toBe('/app/nptel/applications/r1?year='+year);
 });
 it('knows the records a page opens with, so pointing at its link can load them',()=>{
  expect(recordsFor('/app/nptel/applications/'+id,year)).toContain('/applications/'+id);expect(recordsFor('/hod/overview',year)).toContain('/me/tasks');
  expect(recordsFor('/app/nptel/applications','')).toEqual([]);expect(recordsFor('/unknown',year)).toEqual([]);
 });
});
describe('forms',()=>{
 it('shows a decision as clear choices and names the button after the chosen one',async()=>{
  let sent:FormDataEntryValue|null=null;
  show(<Form busy={false} label={v=>v.decision==='REJECT'?'Reject application':'Approve application'} danger={v=>v.decision==='REJECT'} submit={f=>{sent=f.get('decision');}}
   fields={[{key:'decision',label:'Decision',type:'choice',options:[{value:'APPROVE',label:'Approve',help:'Confirms the seat.'},{value:'REJECT',label:'Reject'}]},{key:'notes',label:'What was wrong',when:v=>v.decision==='REJECT'}]}/>);
  fireEvent.click(screen.getByRole('button',{name:'Approve application'}));expect(await screen.findByText('Choose one.')).toBeTruthy();expect(sent).toBeNull();
  expect(screen.queryByLabelText('What was wrong')).toBeNull();
  fireEvent.click(within(screen.getByRole('radiogroup',{name:'Decision'})).getByRole('radio',{name:/^Reject/}));
  fireEvent.input(await screen.findByLabelText('What was wrong'),{target:{value:'Wrong course'}});
  fireEvent.click(screen.getByRole('button',{name:'Reject application'}));await waitFor(()=>expect(sent).toBe('REJECT'));
 });
 it('explains a mistake beside its field and sends nothing',async()=>{
  const submit=vi.fn();show(<Form busy={false} label="Save" submit={submit} fields={[{key:'email',label:'Email',type:'email'},{key:'seats',label:'Seats',type:'number',min:1}]}/>);
  fireEvent.input(screen.getByLabelText('Email'),{target:{value:'someone'}});fireEvent.input(screen.getByLabelText('Seats'),{target:{value:'0'}});
  fireEvent.click(screen.getByRole('button',{name:'Save'}));
  expect(await screen.findByText('Enter a complete email address.')).toBeTruthy();expect(screen.getByText('Enter 1 or more.')).toBeTruthy();
  expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');expect(submit).not.toHaveBeenCalled();
 });
 it('acts only after the question inside the page is answered',async()=>{
  // jsdom does not open dialogs itself.
  HTMLDialogElement.prototype.showModal=function(){this.open=true;};HTMLDialogElement.prototype.close=function(){this.open=false;};
  const done=vi.fn();
  function Danger(){const ask=useConfirm();return <button onClick={()=>void ask({title:'Withdraw this application?',text:'The seat is released.',action:'Withdraw',danger:true}).then(done)}>Start</button>;}
  show(<ConfirmProvider><Danger/></ConfirmProvider>);
  fireEvent.click(screen.getByText('Start'));const box=await screen.findByRole('dialog',{name:'Withdraw this application?'});
  fireEvent.click(within(box).getByRole('button',{name:'Go back'}));await waitFor(()=>expect(done).toHaveBeenLastCalledWith(false));
  fireEvent.click(screen.getByText('Start'));fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button',{name:'Withdraw'}));await waitFor(()=>expect(done).toHaveBeenLastCalledWith(true));
 });
 it('asks before typed details are lost, and only then',()=>{
  const ask=vi.spyOn(window,'confirm').mockReturnValue(false);
  show(<><Form fields={[{key:'reason',label:'Reason'}]} label="Save" busy={false} submit={()=>{}}/><WLink to="/app/tasks">Away</WLink></>);
  fireEvent.click(screen.getByRole('link',{name:'Away'}));expect(ask).not.toHaveBeenCalled();expect(screen.getByTestId('address').textContent).toContain('/app/tasks');
  fireEvent.input(screen.getByLabelText('Reason'),{target:{value:'Half a sentence'}});
  fireEvent.click(screen.getByRole('link',{name:'Away'}));expect(ask).toHaveBeenCalledTimes(1);
 });
 it('never opens a changed record with its earlier value',async()=>{
  let capacity=5,release=()=>{};
  vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{
   if(options?.method==='PATCH')capacity=7;else if(capacity===7)await new Promise<void>(done=>{release=done;});
   return new Response(JSON.stringify({data:{id,capacity}}),{headers:{'content-type':'application/json'}});
  }));
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}}),seen:string[]=[];
  function Quota(){const q=useData<{capacity:number}>('/offering-quotas/'+id),value=q.data?'Capacity '+q.data.capacity:'Loading';seen.push(value);return <p>{value}</p>;}
  function Pages(){const a=useAction(),[page,setPage]=React.useState('details');return page==='revise'
   ?<button onClick={()=>void a.run('/offering-quotas/'+id,'PATCH',{newLimit:7},()=>setPage('details'),'')}>Save</button>:<><Quota/><button onClick={()=>setPage('revise')}>Revise</button></>;}
  render(<MemoryRouter><Workspace.Provider value={{user:person(['HOD']),year,years:[]}}><QueryClientProvider client={client}><Pages/></QueryClientProvider></Workspace.Provider></MemoryRouter>);
  await screen.findByText('Capacity 5');fireEvent.click(screen.getByText('Revise'));seen.length=0;fireEvent.click(screen.getByText('Save'));
  await screen.findByText('Loading');release();await screen.findByText('Capacity 7');expect(seen).not.toContain('Capacity 5');
 });
 it('sends one request when a button is pressed twice',async()=>{
  function Save(){const a=useAction();return <Form fields={[{key:'reason',label:'Reason',value:'Ready'}]} label="Save" busy={a.busy} submit={f=>a.run('/subjects','POST',{reason:f.get('reason')})}/>;}
  show(<Save/>);const button=screen.getByRole('button',{name:'Save'});fireEvent.click(button);fireEvent.click(button);
  const sent=()=>vi.mocked(fetch).mock.calls.filter(([,init])=>init?.method==='POST').length;
  await waitFor(()=>expect(sent()).toBe(1));await waitFor(()=>expect(button.closest('fieldset')?.disabled).toBe(false));expect(sent()).toBe(1);
 });
});
it('names a filter by its label alone, without its options',()=>{
 render(<Pick label="Department" value="" change={()=>{}}><option value="">All</option><option value="a">Physics</option></Pick>);
 expect(screen.getByLabelText('Department',{exact:true}).tagName).toBe('SELECT');
});
