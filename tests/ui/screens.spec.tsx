// @vitest-environment jsdom
import React from 'react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {MemoryRouter,useLocation} from 'react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {nextSteps} from '../../apps/web/src/dashboard.tsx';
import {Stages} from '../../apps/web/src/application-workflow.tsx';
import {Badge,display,when,words} from '../../apps/web/src/format.tsx';
import {recordsFor} from '../../apps/web/src/prefetch.ts';
import {canApply,Form,useAction,hasPersonalArea,Table,Tabs,useData,WLink,Workspace,type Session} from '../../apps/web/src/ui.tsx';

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
  const {rerender}=render(<Stages application={{status:'PENDING_HOD_REVIEW',direct_review:false}}/>);
  expect(screen.getByRole('listitem',{current:'step'}).textContent).toContain('HoD review');expect(screen.getByText('DRC review')).toBeTruthy();
  rerender(<Stages application={{status:'PENDING_HOD_REVIEW',direct_review:true}}/>);expect(screen.queryByText('DRC review')).toBeNull();
  rerender(<Stages application={{status:'APPROVED',certificate_status:'PENDING_VERIFICATION'}}/>);expect(screen.getByRole('listitem',{current:'step'}).textContent).toContain('Certificate');
  rerender(<Stages application={{status:'REJECTED'}}/>);expect(screen.queryByRole('list')).toBeNull();
 });
});
describe('navigation',()=>{
 it('gives personal academic work only to people who have it',()=>{
  expect(canApply(person(['FACULTY']))).toBe(true);expect(canApply(person(['HOD']))).toBe(false);
  expect(hasPersonalArea(person(['HOD']))).toBe(false);expect(hasPersonalArea(person(['HOD'],{personal_record:true}))).toBe(true);
 });
 it('marks the open section and shows how much is waiting',()=>{
  show(<Tabs label="Sections" items={[['/app/home','Home'],['/drc/applications','Applications',2]]} groups={[['Records',[['/drc/courses','Courses']]]]}/>);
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
