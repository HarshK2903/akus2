import {HttpError} from './api.ts';
// The records each page opens with. Pointing at a link loads them early, so most pages open without waiting.
const id='([0-9a-f-]{36})';
export const personal=(kind:string,year:string)=>'/'+kind+'?scope=personal&year='+year;
export const scoped=(path:string,year:string)=>path+(path.includes('?')?'&':'?')+'year='+year;
type Needs=(match:RegExpMatchArray,year:string)=>string[];
const pages:[string,Needs][]=[
 ['/app/(?:home|tasks|nptel/overview)',(_,y)=>['/me/tasks','/me/compliance/annual','/me/compliance/subjects',...(y?[personal('applications',y)]:[])]],
 ['/app/nptel/(?:applications|applications/drafts|active-courses|history)',(_,y)=>[personal('applications',y)]],
 ['/app/nptel/(certificates|extensions)',(m,y)=>[personal(m[1],y)]],
 ['/app/nptel/compliance(?:/annual|/subjects)?',()=>['/me/compliance/annual','/me/compliance/subjects']],
 ['/(?:app/nptel/explore|drc/courses|hod/courses|admin/providers)',()=>['/courses']],
 ['/app/nptel/prior-attempts',()=>['/prior-outcome-reviews','/courses']],
 ['/app/nptel/offerings/'+id,(m,y)=>['/offerings/'+m[1],...(y?['/offerings/'+m[1]+'/eligibility?year='+y]:[])]],
 ['/(?:app/nptel|drc|hod)/courses/'+id,m=>['/courses/'+m[1],'/courses/'+m[1]+'/offerings']],
 ['/(?:app/nptel|drc|hod|principal)/applications/'+id+'(?:/.*)?',m=>['/applications/'+m[1],'/applications/'+m[1]+'/timeline','/applications/'+m[1]+'/participation-documents']],
 ['/app/nptel/active-courses/'+id+'(?:/.*)?',m=>['/applications/'+m[1],'/applications/'+m[1]+'/participation-documents']],
 ['/(?:app/nptel|drc|hod|principal)/certificates/'+id,m=>['/certificates/'+m[1],'/certificates/'+m[1]+'/history','/certificates/'+m[1]+'/subject-mappings']],
 ['/(?:app/nptel|drc|hod)/extensions/'+id,m=>['/extensions/'+m[1]]],
 ['/(?:drc|hod)/overview',(_,y)=>['/me/tasks',scoped('/oversight/departments',y),scoped('/reports/risks',y)]],
 ['/principal/overview',(_,y)=>[scoped('/oversight/departments',y),scoped('/reports/risks',y)]],
 ['/(?:drc|hod)/(applications|certificates|extensions)',(m,y)=>[scoped('/'+m[1],y)]],
 ['/hod/direct-applications',(_,y)=>[scoped('/applications',y)]],
 ['/(?:drc|hod|principal)/faculty',(_,y)=>[scoped('/oversight/faculty',y)]],
 ['/(?:drc|hod|principal)/faculty/'+id+'(?:/.*)?',(m,y)=>[scoped('/oversight/faculty/'+m[1],y)]],
 ['/(?:drc|hod)/(prior-outcomes|withdrawals|integrity|separation-cases|profile-requests)(?:/.*)?',m=>[{'prior-outcomes':'/prior-outcome-reviews',withdrawals:'/withdrawal-reviews',integrity:'/integrity-reviews','separation-cases':'/separation-cases','profile-requests':'/profile-change-requests'}[m[1]]!]],
 ['/hod/quotas/'+id+'(?:/.*)?',m=>['/offering-quotas/'+m[1]]],
 ['/(?:drc|hod)/decisions',(_,y)=>[scoped('/department-decisions',y)]],
 ['/principal/(departments|provisioning)',(m,y)=>[scoped('/oversight/'+m[1],y)]],
 ['/principal/(applications|quotas|risks)',(m,y)=>[scoped('/reports/'+m[1],y)]],
 ['/principal/certificates',(_,y)=>[scoped('/certificates',y)]],
 ['/admin/(?:overview|setup/checklist)',()=>['/admin/setup']],
 ['/admin/(staff|appointments|teaching-assignments|identity-links)',m=>[m[1]==='identity-links'?'/admin/identity-links':'/'+m[1],'/departments',...(m[1]==='identity-links'?['/staff']:[])]],
 ['/admin/(departments|subjects|academic-years|delegations|imports)',m=>['/'+m[1]]],
 ['/admin/(departments|subjects|academic-years|staff|teaching-assignments|appointments|delegations)/'+id,m=>['/'+m[1]+'/'+m[2]]],
 ['/admin/staff/new',()=>['/departments']],
 ['/admin/teaching-assignments/new',()=>['/staff','/subjects','/academic-years']],
 ['/admin/profile-requests(?:/.*)?|/app/settings/requests',()=>['/profile-change-requests']],
 ['/admin/audit',()=>['/audit']],['/admin/operations',()=>['/admin/operations/status']],
 ['/(?:app|admin)/notifications',()=>['/notifications']],
 ['/app/notifications/'+id,m=>['/notifications/'+m[1]]],
 ['/app/settings(?:/profile|/skills|/preferences)?',()=>['/me/profile-details']]
];
const routes=pages.map(([pattern,needs])=>[new RegExp('^(?:'+pattern+')$'),needs] as const);
export function recordsFor(pathname:string,year:string):string[]{
 for(const [pattern,needs] of routes){const match=pathname.match(pattern);if(match)return needs(match,year).filter(path=>!path.endsWith('year='));}
 return [];
}
/** Brief network or service interruptions are retried. A refusal is shown at once. */
export function worthRetrying(count:number,error:Error){return count<2&&!(error instanceof HttpError&&error.status<500);}
