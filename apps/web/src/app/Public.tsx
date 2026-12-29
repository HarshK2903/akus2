import {useEffect} from 'react';
import {useLocation} from 'react-router';
import {Award,ClipboardCheck,FileText,GraduationCap} from 'lucide-react';

type PublicPage={title:string,text:string,action:string,to:string,help?:string[]};
export const publicPages:Record<string,PublicPage>={
  '/login':{title:'Institutional sign-in',text:'Use your college Google account. AKUS has no separate password.',action:'Sign in with Google',to:'/auth/google/start',
    help:['Your address must end in @cmrit.ac.in.','Your Admin must have added you to the staff directory first.','On a shared computer, sign out when you finish.']},
  '/access-denied':{title:'Access denied',text:'AKUS accepts only verified cmrit.ac.in accounts of current staff.',action:'Return to sign-in',to:'/login',
    help:['Choose your college account, not a personal Gmail account.','If you have left the college, your access has ended.']},
  '/not-provisioned':{title:'Roster record required',text:'Google confirmed your account, but AKUS has no active staff record for this email.',action:'Return to sign-in',to:'/login',
    help:['Ask your institutional Admin to check your email address in the staff directory.','Your employment dates must include today.']},
  '/service-unavailable':{title:'Service unavailable',text:'AKUS cannot be reached right now. Nothing you saved earlier is lost.',action:'Open workspace',to:'/app/home',help:['Wait a minute, then try again.','If this continues, tell your institutional Admin.']},
  '/auth/processing':{title:'Completing sign-in',text:'Your account is confirmed. Continue to your workspace.',action:'Open workspace',to:'/app/home'},
  '/404':{title:'Page unavailable',text:'This address does not match a page in AKUS.',action:'Open workspace',to:'/app/home'}
};
const path=[
  {Icon:FileText,title:'Apply',text:'Faculty choose an NPTEL course and apply.'},
  {Icon:ClipboardCheck,title:'Get approval',text:'The DRC Head or the HoD approves it. One approval is enough.'},
  {Icon:GraduationCap,title:'Take the course',text:'Enroll and sit the exam on the NPTEL website.'},
  {Icon:Award,title:'Upload the certificate',text:'A reviewer verifies it and your requirement is complete.'}
];
function GoogleMark(){
  return <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.5c0-1.6-.2-3.1-.4-4.5H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.5z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>;
}
/** Sign-in and the pages shown when someone cannot enter. */
export function Public(){
  const {pathname,state}=useLocation(),page=publicPages[pathname]??publicPages['/404'],login=pathname==='/login';
  useEffect(()=>{document.title=page.title+' · AKUS';},[page.title]);
  return <div className="public">
    <aside className="public-side" aria-label="About AKUS"><p className="brand"><img src="/akus-mark.png" alt="" width="40" height="40"/><span>AKUS<small>CMR Institute of Technology</small></span></p>
      <div><p className="public-lead">NPTEL courses, from application to verified certificate.</p>
        <ol className="public-path">{path.map(({Icon,title,text})=><li key={title}><Icon size={20} aria-hidden="true"/><div><strong>{title}</strong><span>{text}</span></div></li>)}</ol></div></aside>
    <main><div className="public-card"><h1>{page.title}</h1>
      {login&&state?.ended&&<p role="status" className="notice pending">Your session has ended. Sign in again to continue.</p>}
      <p>{page.text}</p><a className={login?'button google':'button primary'} href={page.to}>{login&&<GoogleMark/>}{page.action}</a>
      {page.help&&<ul className="public-help">{page.help.map(line=><li key={line}>{line}</li>)}</ul>}</div></main></div>;
}
