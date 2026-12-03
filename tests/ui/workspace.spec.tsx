// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import {afterEach,describe,expect,it} from 'vitest';
import {MemoryRouter} from 'react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {renderToStaticMarkup} from 'react-dom/server';
import {WorkspaceRoutes} from '../../apps/web/src/main.tsx';
import {Table,Form,Workspace,type Session} from '../../apps/web/src/ui.tsx';

afterEach(cleanup);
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
it('submits labeled form values and disables the form during a pending write',async()=>{
 let value:FormDataEntryValue|null=null;
 const view=(busy:boolean)=><Form fields={[{key:'reason',label:'Reason'}]} label="Record decision" busy={busy} submit={data=>{value=data.get('reason');}}/>;
 const {rerender}=render(view(false));
 fireEvent.change(screen.getByLabelText('Reason'),{target:{value:'Recorded reason'}});
 fireEvent.click(screen.getByRole('button',{name:'Record decision'}));await waitFor(()=>expect(value).toBe('Recorded reason'));
 rerender(view(true));expect(screen.getByLabelText('Reason').closest('fieldset')?.disabled).toBe(true);
});
