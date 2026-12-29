import {Navigate,Route,Routes} from 'react-router';
import {Missing} from '../../app/Missing.tsx';
import {CaseQueue} from '../cases.tsx';
import {Notifications} from '../notices.tsx';
import {Authorities,AuthorityRecord,NewAuthority} from './authority.tsx';
import {ImportRecord,Imports,NewImport} from './imports.tsx';
import {StaffDirectory} from './directory.tsx';
import {AdminOverview,SetupGuide} from './overview.tsx';
import {NamedRecord,RegisterEntry,RegisterList,TeachingRecord,YearRecord,type Register} from './registers.tsx';
import {EditStaff,Employment,GoogleAccounts,StaffChanges,StaffGoogle,StaffHistory,StaffRecord,Transfer} from './staff.tsx';
import {AuditHistory,CourseSources,InstitutionSettings,Jobs,Operations,Reconciliation} from './system.tsx';

export function Administration(){
  return <Routes><Route index element={<Navigate replace to="overview"/>}/><Route path="overview" element={<AdminOverview/>}/><Route path="setup/checklist" element={<SetupGuide/>}/>
    {(['departments','subjects','academic-years','staff','teaching-assignments'] as Register[]).flatMap(kind=>[<Route key={kind} path={kind} element={kind==='staff'?<StaffDirectory/>:<RegisterList key={kind} kind={kind}/>}/>,<Route key={kind+'/new'} path={kind+'/new'} element={<RegisterEntry key={kind} kind={kind}/>}/>])}
    {(['departments','subjects'] as const).map(kind=><Route key={kind} path={kind+'/:id'} element={<NamedRecord key={kind} kind={kind}/>}/>)}<Route path="departments/:id/edit" element={<NamedRecord kind="departments"/>}/>
    <Route path="academic-years/:id" element={<YearRecord/>}/><Route path="academic-years/:id/configuration" element={<YearRecord configure/>}/><Route path="teaching-assignments/:id" element={<TeachingRecord/>}/>
    <Route path="staff/:id" element={<StaffRecord/>}/><Route path="staff/:id/edit" element={<EditStaff/>}/><Route path="staff/:id/transfer" element={<Transfer/>}/><Route path="staff/:id/employment" element={<Employment/>}/><Route path="staff/:id/provisioning" element={<StaffGoogle/>}/><Route path="staff/:id/audit" element={<StaffChanges/>}/>
    {(['departments','appointments','teaching'] as const).map(section=><Route key={section} path={'staff/:id/'+section} element={<StaffHistory key={section} section={section}/>}/>)}
    <Route path="appointments" element={<Authorities key="appointments"/>}/><Route path="appointments/new" element={<NewAuthority key="appointments"/>}/><Route path="appointments/:id" element={<AuthorityRecord key="appointments"/>}/>
    <Route path="delegations" element={<Authorities key="delegations" delegated/>}/><Route path="delegations/new" element={<NewAuthority key="delegations" delegated/>}/><Route path="delegations/:id" element={<AuthorityRecord key="delegations" delegated/>}/>
    <Route path="identity-links" element={<GoogleAccounts/>}/><Route path="identity-links/:id" element={<StaffGoogle/>}/><Route path="profile-requests" element={<CaseQueue kind="profile-requests" office="admin"/>}/><Route path="profile-requests/:id" element={<CaseQueue kind="profile-requests" office="admin"/>}/>
    <Route path="imports" element={<Imports/>}/><Route path="imports/new" element={<NewImport/>}/><Route path="imports/:id/preview" element={<ImportRecord/>}/><Route path="imports/:id/results" element={<ImportRecord/>}/>
    <Route path="operations" element={<Operations/>}/><Route path="operations/jobs" element={<Jobs/>}/><Route path="operations/reconciliation" element={<Reconciliation/>}/><Route path="providers" element={<CourseSources/>}/><Route path="providers/offerings/:id/history" element={<CourseSources key="history" history/>}/>
    <Route path="notifications" element={<Notifications title="Admin notices" about="Setup and review notices addressed to you."/>}/><Route path="audit" element={<AuditHistory/>}/><Route path="settings" element={<InstitutionSettings/>}/><Route path="*" element={<Missing/>}/></Routes>;
}
