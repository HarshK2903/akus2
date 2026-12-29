import {useState} from 'react';
import {ArrowRight,CalendarClock,Medal,RefreshCw,ShieldCheck,Target} from 'lucide-react';
import {useWorkspace} from '../lib/workspace.ts';
import {siteMap} from '../app/sitemap.ts';
import {WLink} from '../components/Nav.tsx';
import {Page,Section} from '../components/Page.tsx';
import {mainRole,ProcessMap,roleNames,type Role} from './process.tsx';

type Task=[title:string,text:string,to?:string,link?:string];
const guides:Record<Role,{summary:string,tasks:Task[]}>={
  FACULTY:{summary:'You choose a course, complete it on the NPTEL website and upload the certificate.',tasks:[
    ['Check what you need','You need one course each year, and Silver for each subject you teach.','/app/nptel/compliance','My requirements'],
    ['Find a course','Search the list. If your course is missing, add it with its NPTEL link.','/app/nptel/explore','Find a course'],
    ['Apply','Explain how the course helps your teaching, agree to share your exam scores, then submit. This holds a seat.','/app/nptel/explore','Find a course'],
    ['Wait for approval','Your DRC Head or HoD approves it. One approval is enough. AKUS notifies you.','/app/nptel/applications','Applications'],
    ['Enroll and record it','Enroll and register for the exam on the NPTEL website. Then enter the dates in AKUS under “Dates and exam”.','/app/nptel/active-courses','Active courses'],
    ['Take the exam','Record the exam date afterwards. If you need more time, request an extension before the completion deadline.','/app/nptel/active-courses','Active courses'],
    ['Upload the certificate','Do this before the completion deadline. Copy the details exactly as printed.','/app/nptel/active-courses','Active courses'],
    ['Follow the verification','If it is not accepted, read the reason and upload the correct one before the deadline.','/app/nptel/certificates','Certificates']]},
  DRC_HEAD:{summary:'You run the NPTEL work of your department: applications, certificates, extensions and special cases. The HoD can do the same, and you are told when they do. You also take courses like other faculty.',tasks:[
    ['See what is waiting','Your list shows every case that needs you, oldest first.','/app/tasks','My tasks'],
    ['Decide applications','Compare the course with the subjects the person teaches, then approve or reject. Your approval is enough. You can still reject it later.','/drc/applications','Applications'],
    ['Verify certificates','Open the PDF and the official NPTEL page side by side. Confirm six points, then verify.','/drc/certificates','Certificates'],
    ['Link certificates to subjects','After you verify, choose which teaching subjects the course covers. Silver counts only then.','/drc/certificates','Certificates'],
    ['Decide extensions','Do this before the current deadline passes.','/drc/extensions','Extensions'],
    ['Resolve special cases','Prior attempts, withdrawals, repeated courses, seats of staff who left, and record corrections.','/drc/prior-outcomes','Prior attempts'],
    ['Follow your department','See who has not completed the year and which subjects still need Silver.','/drc/compliance/annual','Annual completion'],
    ['Apply for your own course','Your application goes straight to the HoD. You never review your own case.','/app/nptel/explore','Find a course']]},
  HOD:{summary:'You set the seats and decide the DRC Head’s own applications. You share every other decision with the DRC Head.',tasks:[
    ['Set the seats each year','Nobody can apply until you do. You can change one course later.','/hod/quotas','Seats'],
    ['Decide applications','You or the DRC Head can approve, and one approval is enough. Either of you can reject it later. The DRC Head’s own applications are for you alone.','/hod/applications','Applications'],
    ['Verify certificates and decide extensions','You and the DRC Head can both do this. Either one is enough.','/hod/certificates','Certificates'],
    ['Resolve special cases','Prior attempts, withdrawals, repeated courses, and seats of staff who left. The DRC Head can also do this.','/hod/prior-outcomes','Prior attempts'],
    ['Check record corrections','Recommend or reject requests to change staff records. Admin applies them.','/hod/profile-requests','Record corrections'],
    ['Follow your department','See progress by person and by subject, and download the report.','/hod/overview','Department office']]},
  PRINCIPAL:{summary:'You see progress in every department. You do not approve or edit anything.',tasks:[
    ['Open the overview','Completion, seats and risks for the whole institution.','/principal/overview','Overview'],
    ['Compare departments','Sort the table, then open a department to see its people.','/principal/departments','Departments'],
    ['Look at one person','See their courses, yearly requirement and subjects.','/principal/faculty','Faculty'],
    ['See what is late','Courses that are overdue or due within 30 days.','/principal/risks','Completion risks'],
    ['Download the report','Export the completion report, or see it as it stood on an earlier date.','/principal/reports','Reports']]},
  ADMIN:{summary:'You keep the official records that everything else depends on.',tasks:[
    ['Follow the setup guide','It shows each step in order and what is still missing.','/admin/setup/checklist','Setup guide'],
    ['Add departments and the academic year','Then authorize the year. It opens on 1 July.','/admin/academic-years','Academic years'],
    ['Add staff and give roles','Open a department to see who is missing. Each one needs one DRC Head and one HoD. You can import a file.','/admin/staff','Staff directory'],
    ['Record subjects and teaching','The first teaching date starts the two-year Silver deadline, so enter it from the official record.','/admin/teaching-assignments','Teaching assignments'],
    ['Ask each HoD to set the seats','Applications open for a department only after that.','/admin/setup/checklist','Setup guide'],
    ['Keep records current','Record transfers, people who leave, acting HoDs and corrections when they happen.','/admin/profile-requests','Record corrections'],
    ['Check the system','See the last backup and scheduled checks.','/admin/operations','System health']]}
};
const questions:[string,string][]=[
  ['Why can I not submit my application?','Open the course. “Can I apply?” lists every condition and marks the ones that are not met. Common reasons are a full course, seats that are not set yet, and an earlier attempt that needs review.'],
  ['Does a draft hold a seat?','No. A seat is held only when you submit.'],
  ['The exam is after my deadline. What should I do?','Request an extension from the course page. A reviewer must decide before the current deadline passes.'],
  ['I uploaded the wrong certificate. Can I change it?','Yes, until the completion deadline and while it is not verified. After that, only your DRC Head or HoD can correct it.'],
  ['My certificate is verified, but my subject still needs Silver.','A reviewer must link the certificate to the subject. It also needs Silver or Gold and at least 75%.'],
  ['My name, department or email is wrong.','Request a correction in Settings. Your DRC Head or HoD checks it and Admin applies it.'],
  ['Who approves my application?','Your DRC Head or your HoD. One approval is enough. If you are the DRC Head, the HoD decides.'],
  ['My application was approved. Can it still be rejected?','Yes. The DRC Head or the HoD can reject it later, with a reason. The seat is then released and any credit stops counting.'],
  ['Can I take a course again?','Only if your earlier attempt ended without a certificate and your DRC Head or HoD has confirmed it. Use “Prior attempts”.']
];
const terms:[string,string][]=[['Seat','One place in a course for your department. Submitting an application holds it.'],['Completion deadline','The last day for the exam, the certificate issue date and the upload.'],['Verified','A reviewer compared your certificate with the official NPTEL page.'],['Silver','An Elite + Silver or Elite + Gold certificate with at least 75%.'],['DRC Head','The person who runs the department’s NPTEL work and decides its cases, together with the HoD.'],['Academic year','1 July to 30 June. Choose it at the top of the page.']];
export function Help(){
  const {user}=useWorkspace(),[role,setRole]=useState<Role>(mainRole(user)),map=siteMap(user),pages=new Set(map.flatMap(g=>g.pages.map(p=>p.to))),guide=guides[role];
  return <Page title="How AKUS works" about="AKUS follows every NPTEL course from application to verified certificate." action={<WLink className="button" to="/app/help/policies">Read the rules</WLink>}>
    <Section title="The whole process" about={'Your stages as '+roleNames[role]+' are marked.'}><ProcessMap role={role}/></Section>
    <Section title="What each person does"><div className="segments" role="group" aria-label="Choose a role">{(Object.keys(roleNames) as Role[]).map(key=><button key={key} aria-pressed={key===role} onClick={()=>setRole(key)}>{roleNames[key]}</button>)}</div><p className="lead">{guide.summary}</p>
      <ol className="guide">{guide.tasks.map(([title,text,to,link])=><li key={title}><div><strong>{title}</strong><p>{text}</p></div>{to&&pages.has(to)&&<WLink to={to}>{link} <ArrowRight size={15} aria-hidden="true"/></WLink>}</li>)}</ol></Section>
    <Section title="Common questions">{questions.map(([q,a])=><details key={q} className="question"><summary>{q}</summary><p>{a}</p></details>)}</Section>
    <Section title="Words used in AKUS"><dl className="terms">{terms.map(([word,text])=><div key={word}><dt>{word}</dt><dd>{text}</dd></div>)}</dl></Section>
    <Section title="Every page you can open" id="pages"><div className="page-map">{map.map(group=><div key={group.key}><h3>{group.title||'Start'}</h3><ul>{group.pages.map(page=><li key={page.to}><page.Icon size={17} aria-hidden="true"/><span><WLink to={page.to}>{page.label}</WLink><small>{page.about}</small></span></li>)}</ul></div>)}</div></Section></Page>;
}
const rules=[
  {Icon:Target,title:'One course every year',points:['Complete one eligible course of at least 12 weeks, or two different eligible courses of exactly four weeks each.','Only verified certificates count, and they count for the academic year in which you applied.','Courses in any NPTEL subject area can qualify. Reviewers judge whether the course is relevant.']},
  {Icon:Medal,title:'Silver for each subject you teach',points:['Each subject has its own deadline: exactly two calendar years after you were first assigned to teach it.','Being assigned the subject again does not reset or pause the deadline.','It needs a Silver or Gold certificate with at least 75%, and a reviewer who confirms that it is relevant.','One certificate can count for several relevant subjects.']},
  {Icon:CalendarClock,title:'Deadlines and extensions',points:['The completion deadline is on your approved course. It covers the exam, the certificate and the upload.','Request an extension early. It must be decided before the current deadline passes.','While a request is waiting, the current deadline stays in effect.']},
  {Icon:RefreshCw,title:'Replacing a certificate',points:['Until the completion deadline, you can replace a certificate that has not been verified.','After the deadline, or once it is verified, only the DRC Head or HoD can correct it.','Every earlier version is kept.']},
  {Icon:ShieldCheck,title:'Who decides',points:['The DRC Head or the HoD can approve a faculty application. One approval is enough.','Either of them can reject an approved application later. The seat is then released.','Only the HoD decides the DRC Head’s own application.','Either of them can verify certificates, decide extensions and resolve special cases. The other is informed each time.','Nobody decides their own case.']}
];
export function Rules(){
  return <Page title="Rules" about="The academic rules that AKUS applies to every course.">{rules.map(({Icon,title,points})=><Section key={title} title={<><Icon size={20} aria-hidden="true"/> {title}</>}><ul className="points">{points.map(point=><li key={point}>{point}</li>)}</ul></Section>)}</Page>;
}
