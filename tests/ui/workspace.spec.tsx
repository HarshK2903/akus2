// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import {afterEach,describe,expect,it} from 'vitest';
import {MemoryRouter} from 'react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {renderToStaticMarkup} from 'react-dom/server';
import {WorkspaceRoutes} from '../../apps/web/src/app/routes.tsx';
import {Form} from '../../apps/web/src/components/Form.tsx';
import {Details} from '../../apps/web/src/components/Page.tsx';
import {Table} from '../../apps/web/src/components/Table.tsx';
import {Workspace,type Session} from '../../apps/web/src/lib/workspace.ts';

afterEach(cleanup);
it('preserves official identifiers in detail, table and search while labeling review states',()=>{
 const fields={employee_id:'Employee ID',status:'Review state'};
 const row={employee_id:'FAC_014',status:'PENDING_HOD_REVIEW'};
 render(<><Details row={row} fields={fields}/><Table rows={[row]} columns={fields}/></>);
 expect(screen.getAllByText('FAC_014')).toHaveLength(2);
 expect(screen.getAllByText('Awaiting HoD approval')).toHaveLength(2);
 fireEvent.change(screen.getByLabelText('Search records'),{target:{value:'FAC_014'}});
 expect(screen.getByRole('cell',{name:'FAC_014'})).toBeTruthy();
});
const id='12345678-1234-4123-8123-123456789abc';
const year='12345678-1234-4123-8123-123456789def';
const specification=fs.readFileSync('docs/MASTER_SPECIFICATION.md','utf8').split('## 23.')[1].split('## 24.')[0];
const sections=[['Faculty','/app/nptel','FACULTY'],['DRC','/drc','DRC_HEAD'],['HoD','/hod','HOD'],['Principal','/principal','PRINCIPAL'],['Admin','/admin','ADMIN']];
const shared=specification.split('Shared `/app/`: ')[1].split('\n')[0].match(/`[^`]+`/g)!.map(s=>s.slice(1,-1));
function registration(path:string,role:string){
 const user:Session={id,name:'Route fixture',employee_id:'TEST',designation:'Test',official_email:'',department_id:id,department:'Test',csrf:'',roles:[role],review_permissions:{APPLICATION:role,CERTIFICATE:role,EXTENSION:role,QUOTA:role}};
 // Only exercise the route components. No network session or operational API is created.
 const client=new QueryClient({defaultOptions:{queries:{enabled:false}}});
 try{return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><Workspace.Provider value={{user,year,years:[]}}><QueryClientProvider client={client}><WorkspaceRoutes/></QueryClientProvider></Workspace.Provider></MemoryRouter>);}
 finally{client.clear();}
}
function expectPage(path:string,role:string){
 const markup=registration(path,role);
 expect(markup,path).toContain('<h1>');
 expect(markup,path).not.toMatch(/<h1>(Page unavailable|Access denied)<\/h1>/);
}
describe('workspace route registrations in master §23',()=>{
 it('resolves shared pages and both future module landings',()=>{
  for(const route of [...shared,'technical-talks','external-events'])expectPage('/app/'+route.replace(/:\w+/g,id),'FACULTY');
 });
 for(const [label,base,role] of sections)it('resolves '+label+' pages',()=>{
  const group=specification.split(label+' `'+base+'/`:')[1];
  expect(group,'route group '+label).toBeTruthy();
  const inventory=group.split('```')[1].trim().split(/\s+/);
  for(const route of inventory)expectPage(base+'/'+route.replace(/:\w+/g,id),role);
 });
 it('denies the administrative workspace to an ordinary faculty member',()=>expect(registration('/admin/staff','FACULTY')).toContain('<h1>Access denied</h1>'));
});
it('paginates, filters and sorts the actual table using labeled controls',()=>{
 const rows=Array.from({length:16},(_,i)=>({id:i,name:'Record '+(i+1)}));
 render(<Table rows={rows} columns={{name:'Name'}}/>);
 expect(screen.queryByText('Record 16')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Next'}));
 expect(screen.getByText('Record 16')).toBeTruthy();
 fireEvent.change(screen.getByRole('searchbox',{name:'Search records'}),{target:{value:'Record 2'}});
 expect(screen.getByText('Record 2')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Name'}));
 expect(screen.getByRole('columnheader',{name:'Name'}).getAttribute('aria-sort')).toBe('ascending');
});
it('limits employment actions to independent administrators and applicable employment periods',()=>{
 const employee=year;
 const user:Session={id,name:'Admin',employee_id:'TEST',designation:'Admin',official_email:'',department_id:null,department:null,csrf:'',roles:['ADMIN'],review_permissions:{}};
 const client=new QueryClient({defaultOptions:{queries:{enabled:false}}});
 function employment(target:string,active:boolean,separation:string|null){
  client.setQueryData(['/staff/'+target],{id:target,name:'Staff record',version:1});
  client.setQueryData(['/staff/'+target+'/employment'],[{id:target,active,separation_date:separation}]);
  client.setQueryData(['/departments'],[]);
  return renderToStaticMarkup(<MemoryRouter initialEntries={['/admin/staff/'+target+'/employment']}><Workspace.Provider value={{user,year,years:[]}}><QueryClientProvider client={client}><WorkspaceRoutes/></QueryClientProvider></Workspace.Provider></MemoryRouter>);
 }
 try{
  const current=employment(employee,true,null);
  expect(current).toContain('Record separation');expect(current).not.toContain('Add employment period');
  const ended=employment(employee,false,'2026-06-01');
  expect(ended).toContain('Add employment period');expect(ended).not.toContain('Record separation');
  const future=employment(employee,false,null);
  expect(future).toContain('An employment period is scheduled.');expect(future).not.toContain('Add employment period');
  expect(employment(id,true,null)).not.toContain('Record separation');
 }finally{client.clear();}
});
it('names the choices of a filter in words and still filters by the stored code',()=>{
 render(<Table rows={[{id:'1',person:'Asha',role:'DRC_HEAD'},{id:'2',person:'Ravi',role:'HOD'}]} columns={{person:'Person',role:'Role'}} filters={{role:'Role'}}/>);
 const choices=screen.getByLabelText('Role');expect([...choices.querySelectorAll('option')].map(o=>o.textContent)).toEqual(['All','DRC Head','HoD']);
 fireEvent.change(choices,{target:{value:'HOD'}});expect(screen.queryByRole('cell',{name:'Asha'})).toBeNull();expect(screen.getByRole('cell',{name:'Ravi'})).toBeTruthy();
});
it('submits labeled form values and disables the form during a pending write',async()=>{
 let value:FormDataEntryValue|null=null;
 const view=(busy:boolean)=><Form fields={[{key:'reason',label:'Reason'}]} label="Record decision" busy={busy} submit={data=>{value=data.get('reason');}}/>;
 const {rerender}=render(view(false));
 fireEvent.change(screen.getByLabelText('Reason'),{target:{value:'Recorded reason'}});
 fireEvent.click(screen.getByRole('button',{name:'Record decision'}));await waitFor(()=>expect(value).toBe('Recorded reason'));
 rerender(view(true));expect(screen.getByLabelText('Reason').closest('fieldset')?.disabled).toBe(true);
});

it('gives a newly bootstrapped Admin actionable setup with zero faculty and no year',()=>{
 const client=new QueryClient({defaultOptions:{queries:{enabled:false}}});
 const user:Session={id,name:'Admin',employee_id:'A',official_email:'',designation:'Administrator',department:null,department_id:null,roles:['ADMIN'],review_permissions:{},csrf:''};
 client.setQueryData(['/admin/setup'],{departments:'0',active_years:'0',current_year_id:null,employed_staff:'1',faculty:'0',subjects:'0',teaching:'0',drc_appointments:'0',hod_appointments:'0',quota_policies:'0'});
 render(<MemoryRouter initialEntries={['/app/home']}><Workspace.Provider value={{user,year:'',years:[]}}><QueryClientProvider client={client}><WorkspaceRoutes defaultNptel/></QueryClientProvider></Workspace.Provider></MemoryRouter>);
 expect(screen.getByRole('heading',{level:1,name:'Administration'})).toBeTruthy();
 expect(screen.getByRole('link',{name:'Add department'}).getAttribute('href')).toBe('/admin/departments/new');
 expect(screen.getByRole('link',{name:/0 Faculty and DRC members/})).toBeTruthy();
 fireEvent.click(screen.getByRole('link',{name:'Open setup guide'}));
 expect(screen.getByText('No active year')).toBeTruthy();
 expect(screen.getByRole('link',{name:'Add academic year'}).getAttribute('href')).toBe('/admin/academic-years/new');
 expect(screen.getByText('0 faculty members')).toBeTruthy();
 client.clear();
});

it('offers certificate replacement only to its owner before the deadline and before verification',()=>{
 const client=new QueryClient({defaultOptions:{queries:{enabled:false}}});
 const user:Session={id,name:'Owner',employee_id:'TEST',designation:'Test',official_email:'',department_id:id,department:'Test',csrf:'',roles:['FACULTY'],review_permissions:{}};
 const page=(row:object)=>{
  client.setQueryData(['/certificates/'+id],{id,application_id:year,application_status:'APPROVED',staff_id:id,status:'PENDING_VERIFICATION',completion_days:0,version:1,evidence_version:1,...row});
  client.setQueryData(['/certificates/'+id+'/history'],[]);
  // The certificate is shown inside the pages of its course.
  client.setQueryData(['/applications/'+year],{id:year,title:'Course',status:'APPROVED',staff_id:id,certificate_id:id});
  return renderToStaticMarkup(<MemoryRouter initialEntries={['/app/nptel/certificates/'+id]}><Workspace.Provider value={{user,year,years:[]}}><QueryClientProvider client={client}><WorkspaceRoutes/></QueryClientProvider></Workspace.Provider></MemoryRouter>);
 };
 try{
  const link='/app/nptel/active-courses/'+year+'/certificate-upload?replaces='+id;
  for(const status of ['PENDING_VERIFICATION','REJECTED','VERIFICATION_REVERSED'])expect(page({status}),status).toContain(link);
  const verified=page({status:'VERIFIED'});expect(verified).not.toContain(link);expect(verified).toContain('This certificate is verified.');
  const late=page({completion_days:-1});expect(late).not.toContain(link);expect(late).toContain('The completion deadline has passed.');
  expect(page({staff_id:year})).not.toContain(link);expect(page({application_status:'INTEGRITY_REVIEW'})).not.toContain(link);
 }finally{client.clear();}
});
