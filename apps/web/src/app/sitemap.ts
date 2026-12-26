import {
  Activity,Armchair,Award,BookMarked,BookOpen,Building2,CalendarClock,CalendarDays,ClipboardCheck,FileClock,FileInput,FileText,Gavel,Globe,
  GraduationCap,History,Home,Inbox,KeyRound,LayoutDashboard,LifeBuoy,ListChecks,LogOut,Medal,Bell,Mic,PenLine,Presentation,ScrollText,Search,
  Settings,ShieldAlert,Target,TrendingDown,UserCheck,UserMinus,UserPlus,Users,type LucideIcon
} from 'lucide-react';
import {adminOnly,canApply,hasPersonalArea,holds,type Session} from '../lib/workspace.ts';

export type SitePage={to:string,label:string,about:string,Icon:LucideIcon,count?:'tasks'|'unread'|'section',words?:string};
export type SiteGroup={key:string,title:string,pages:SitePage[],folded?:boolean};
type Entry=[path:string,label:string,about:string,Icon:LucideIcon,words?:string,count?:SitePage['count']];
const pages=(base:string,entries:Entry[]):SitePage[]=>entries.map(([path,label,about,Icon,words,count])=>({to:base+path,label,about,Icon,words,count}));

function start(user:Session):SiteGroup{
  const tasks=hasPersonalArea(user)||Object.keys(user.review_permissions).length>0||user.roles.includes('ADMIN');
  return {key:'start',title:'',pages:pages('/app/',[
    ['home','Home','What needs your attention today.',Home,'dashboard start'],
    ...(tasks?[['tasks','My tasks','Everything waiting for you, in one list.',ListChecks,'to do pending queue','tasks'] as Entry]:[])
  ])};
}
function review(office:'drc'|'hod'):SiteGroup[]{
  const hod=office==='hod',base='/'+office+'/';
  const waiting='section' as const;
  return [
    {key:office,title:hod?'Department office':'DRC review',pages:pages(base,[
      ['overview','Overview','Decisions, progress and risks in your department.',LayoutDashboard,'dashboard'],
      ['applications','Applications',hod?'Give the final decision on course applications.':'Check applications and recommend them to the HoD.',FileText,'approve reject review',waiting],
      ['certificates','Certificates','Compare certificates with the official NPTEL page.',Award,'verify silver gold',waiting],
      ['extensions','Extensions','Decide requests for more time.',CalendarClock,'deadline',waiting],
      ...(hod?[['quotas','Seats','Set how many people may take each course.',Armchair,'quota capacity limit'] as Entry]:[])
    ])},
    ...(hod?[{key:'cases',title:'Special cases',folded:true,pages:pages(base,[
      ['direct-applications','Direct applications','Applications that skip the DRC step.',FileInput,'drc head own'],
      ['prior-outcomes','Prior attempts','Confirm how an earlier attempt ended before a repeat.',History,'prior outcome failed',waiting],
      ['withdrawals','Withdrawals','Decide the seat after a late withdrawal.',LogOut,'seat release',waiting],
      ['integrity','Repeated courses','Resolve a course that was already certified.',ShieldAlert,'integrity duplicate',waiting],
      ['separation-cases','Staff who left','Decide the seats of staff who have left.',UserMinus,'separation resigned',waiting],
      ['profile-requests','Record corrections','Recommend changes to official staff records.',PenLine,'profile correction',waiting]
    ])}]:[]),
    {key:office+'-records',title:'Department records',folded:!hod,pages:pages(base,[
      ['faculty','Faculty','Each person’s courses and progress.',Users,'staff people'],
      ['compliance/annual','Annual completion','Who has completed this year’s course.',Target,'compliance progress'],
      ['compliance/subjects','Subject Silver','Silver progress for each teaching subject.',Medal,'compliance elite'],
      ['courses','Courses','Every course recorded in AKUS.',BookOpen,'catalogue offerings'],
      ['decisions','Decisions','Past approvals and rejections.',Gavel,'log'],
      ['history','Application history','Every application in the chosen year.',FileClock],
      ['reports','Reports','Download the department’s completion report.',ScrollText,'csv export']
    ])}
  ];
}
const personal=(user:Session):SiteGroup=>({key:'nptel',title:'My NPTEL courses',pages:pages('/app/nptel/',[
  ['overview','My courses','All your courses this year and what comes next.',GraduationCap,'nptel overview dashboard'],
  ...(canApply(user)?[['explore','Find a course','Choose an NPTEL course and apply.',Search,'explore import catalogue apply new'] as Entry]:[]),
  ['applications','Applications','Track drafts, reviews and decisions.',FileText,'drafts status seat'],
  ['active-courses','Active courses','Approved courses you are taking now.',BookOpen,'exam enrollment'],
  ['certificates','Certificates','Upload certificates and see their review.',Award,'pdf upload verify'],
  ['extensions','Extensions','Ask for more time and follow the decision.',CalendarClock,'deadline'],
  ['compliance','My requirements','Your yearly course and Silver for each subject.',Target,'compliance annual silver obligation'],
  ['prior-attempts','Prior attempts','Get an earlier attempt confirmed so you can take the course again.',History,'prior outcome repeat failed'],
  ['history','Past years','Your courses from every academic year.',FileClock,'history archive']
])});
const principal:SiteGroup[]=[
  {key:'principal',title:'Institution',pages:pages('/principal/',[
    ['overview','Overview','Completion, seats and risks across departments.',LayoutDashboard,'dashboard'],
    ['departments','Departments','Compare departments and open one.',Building2],
    ['faculty','Faculty','Each person’s courses and progress.',Users,'staff people'],
    ['compliance/annual','Annual completion','Who has completed this year’s course.',Target,'compliance'],
    ['compliance/subjects','Subject Silver','Silver progress for each teaching subject.',Medal,'compliance'],
    ['risks','Completion risks','Courses that are late or due soon.',TrendingDown,'overdue deadline']
  ])},
  {key:'principal-records',title:'Records',pages:pages('/principal/',[
    ['applications','Applications','Every application in the chosen year.',FileText],
    ['certificates','Certificates','Certificates and their verification.',Award],
    ['quotas','Seats','Seats used and left for each course.',Armchair,'quota capacity'],
    ['reports','Reports','Download the completion report.',ScrollText,'csv export'],
    ['reports/history','Past reports','See a report as it stood on an earlier date.',FileClock,'historical'],
    ['provisioning','Staff access','Who can sign in with Google.',KeyRound,'provisioning'],
    ['audit','Audit history','Recorded changes and decisions.',Activity,'log']
  ])}
];
const administration:SiteGroup[]=[
  {key:'admin',title:'Set up',pages:pages('/admin/',[
    ['overview','Overview','Setup progress and what needs attention.',LayoutDashboard,'dashboard administration'],
    ['setup/checklist','Setup guide','Each setup step in the right order.',ClipboardCheck,'checklist readiness start'],
    ['imports','Import records','Add many records from one file.',FileInput,'csv excel xlsx upload']
  ])},
  {key:'admin-people',title:'People and roles',pages:pages('/admin/',[
    ['staff','Staff directory','Add and look up staff records.',Users,'employee faculty roster'],
    ['appointments','Role appointments','Who is Faculty, DRC Head, HoD, Principal or Admin.',UserCheck,'role authority'],
    ['delegations','Acting HoD','Hand over HoD work for a set period.',UserPlus,'delegation leave'],
    ['identity-links','Google accounts','Which Google account each person uses.',KeyRound,'identity sign in'],
    ['profile-requests','Record corrections','Apply corrections recommended by the HoD.',PenLine,'official correction','section']
  ])},
  {key:'admin-academic',title:'Academic records',pages:pages('/admin/',[
    ['academic-years','Academic years','Open each year and set its extra months.',CalendarDays,'buffer calendar'],
    ['departments','Departments','Official department codes and names.',Building2],
    ['subjects','Teaching subjects','Official subject codes and names.',BookMarked],
    ['teaching-assignments','Teaching assignments','Who teaches what. Starts the Silver deadline.',Presentation,'allocation']
  ])},
  {key:'admin-system',title:'System',pages:pages('/admin/',[
    ['operations','System health','Backups, scheduled checks and database.',Activity,'operations service status'],
    ['providers','Course records','Details retrieved from NPTEL.',Globe,'provider metadata'],
    ['notifications','Admin notices','Notices addressed to Admin.',Inbox],
    ['audit','Audit history','Recorded changes and decisions.',ScrollText,'log'],
    ['settings','Institution settings','Upload limit, time zone and sign-in.',Settings]
  ])}
];
const support=(administrative:boolean):SiteGroup=>({key:'support',title:'Help and account',pages:pages('/app/',[
  ['help','How AKUS works','The whole process and a guide for your role.',LifeBuoy,'help support guide faq'],
  ['help/policies','Rules','Annual, Silver, deadline and certificate rules.',BookMarked,'policies policy'],
  ['notifications','Notifications','Decisions, deadlines and record changes.',Bell,'notices alerts','unread'],
  ['settings','Settings',administrative?'Your staff record and preferences.':'Your profile, preferences and record corrections.',Settings,'profile preferences correction request']
])});
const future:SiteGroup={key:'future',title:'Coming later',folded:true,pages:pages('/app/',[
  ['technical-talks','Technical Talks','Planned for a future release.',Mic],
  ['external-events','External Events','Planned for a future release.',CalendarDays]
])};

/** Every page this person can open, in menu order. The menu, page trail, quick find and Help all read this one map. */
export function siteMap(user:Session):SiteGroup[]{
  if(adminOnly(user))return [...administration,support(true)];
  return [start(user),...(holds(user,'HOD')?review('hod'):[]),...(holds(user,'DRC_HEAD')?review('drc'):[]),
    ...(hasPersonalArea(user)?[personal(user)]:[]),...(user.roles.includes('PRINCIPAL')?principal:[]),
    ...(user.roles.includes('ADMIN')?administration:[]),support(false),future];
}
/** The menu entry a page belongs to. A record belongs to the list it is opened from. */
export function placeOf(pathname:string,map:SiteGroup[]):{group:SiteGroup,page:SitePage}|undefined{
  const path=pathname.replace(/^\/app\/nptel\/(courses|offerings)(?=\/)/,'/app/nptel/explore').replace(/^\/app\/nptel\/applications\/new$/,'/app/nptel/explore')
    .replace(/^\/admin\/setup(?=\/|$)/,'/admin/setup/checklist');
  let found:{group:SiteGroup,page:SitePage}|undefined;
  for(const group of map)for(const page of group.pages)
    if((path===page.to||path.startsWith(page.to+'/'))&&(!found||page.to.length>found.page.to.length))found={group,page};
  return found;
}
