import {countdown} from '../../../../packages/policy/src/policy.ts';
import type {Row} from './api.ts';
import {onDay,when} from './format.ts';

export type Tone='bad'|'pending'|'info'|'good';
export type Stage={key:string,label:string,who:string,state:'done'|'now'|'next',note?:string,problem?:boolean};
const ended=['REJECTED','WITHDRAWN','CLOSED_SEPARATION','INTEGRITY_REVIEW'];

/**
 * The path of one course, from application to verified certificate.
 * Each stage says who acts, so nobody has to ask where a course stands.
 */
export function stagesOf(a:Row):Stage[]{
  if(ended.includes(a.status))return [];
  const approved=a.status==='APPROVED',certificate=a.certificate_status;
  const sat=a.actual_exam||a.exam_days!=null&&a.exam_days<0;
  const steps:Omit<Stage,'state'>[]=[
    {key:'apply',label:'Apply',who:'Faculty',note:a.submitted_at?onDay(a.submitted_at):undefined},
    // One approval is enough. Only a DRC Head’s own application is for the HoD alone.
    {key:'approval',label:'Approval',who:a.direct_review||a.status==='PENDING_HOD_REVIEW'?'HoD':'DRC Head or HoD',note:a.decision?.event==='APPROVE'?onDay(a.decision.recorded_at):undefined},
    {key:'enroll',label:'Enroll',who:'Faculty',note:a.enrolled_on?when(a.enrolled_on):undefined},
    {key:'exam',label:'Exam',who:'Faculty',note:a.actual_exam?when(a.actual_exam):a.scheduled_exam?when(a.scheduled_exam):undefined},
    {key:'certificate',label:'Certificate',who:'Faculty'},
    {key:'verify',label:'Verification',who:'DRC Head or HoD'}
  ];
  const at=a.status==='DRAFT'?'apply':/^PENDING_(DRC|HOD)_REVIEW$/.test(a.status)?'approval'
    :!approved?'':certificate==='VERIFIED'?'end':certificate==='PENDING_VERIFICATION'?'verify':certificate?'certificate'
    :sat?'certificate':a.enrolled_on?'exam':'enroll';
  const current=at==='end'?steps.length:steps.findIndex(step=>step.key===at);
  return steps.map((step,i)=>({
    ...step,state:i<current?'done':i===current?'now':'next',
    problem:i===current&&(!!certificate&&at==='certificate'||a.completion_days<0&&approved&&at!=='verify')
  }));
}

export type Step={key:string,title:string,text:string,to?:string,action?:string,tone:Tone};
/** The next thing each personal course needs, most urgent first. */
export function nextSteps(applications:Row[]):{act:Step[],wait:Step[]}{
  const act:(Step&{due:number})[]=[],wait:Step[]=[];
  for(const a of applications){
    const course='/app/nptel/active-courses/'+a.id,detail='/app/nptel/applications/'+a.id;
    const left=a.completion_days,due=(left??999) as number;
    const add=(text:string,to:string,action:string,tone:Tone='info')=>
      act.push({key:a.id,title:a.title,text,to,action,tone:due<0?'bad':due<=30?'pending':tone,due});
    const waiting=(text:string)=>wait.push({key:a.id,title:a.title,text,to:detail,action:'View',tone:'info'});
    if(a.status==='DRAFT')add('This application is still a draft. No seat is reserved until you submit it.',detail+'/review-submit','Finish and submit','pending');
    else if(a.status==='PENDING_DRC_REVIEW')waiting('Waiting for the DRC Head or HoD to approve it. Your seat is held.');
    else if(a.status==='PENDING_HOD_REVIEW')waiting('Waiting for the HoD to approve it. Your seat is held.');
    else if(a.status==='INTEGRITY_REVIEW')waiting('Your department is checking an earlier record of this course.');
    else if(a.status==='APPROVED'&&!a.attempt_closed&&a.certificate_status!=='VERIFIED'){
      const by=when(a.effective_date)+' ('+countdown(left).toLowerCase()+')';
      if(a.certificate_status==='PENDING_VERIFICATION')waiting(left<0?'Submitted on time. Verification pending.':'Your certificate is waiting for verification.');
      else if(left<0)add('The completion deadline passed on '+when(a.effective_date)+'. Your DRC Head or HoD can advise on the next step.',detail,'View application','bad');
      else if(a.certificate_status)add('Your certificate was not accepted. Replace it by '+by+'.','/app/nptel/certificates/'+a.certificate_id,'See the reason','bad');
      else if(a.actual_exam||a.exam_days!=null&&a.exam_days<0)add('Upload your certificate by '+by+'.',course+'/certificate-upload','Upload certificate');
      else if(!a.enrolled_on)add('Enroll on the course website, then record the date here.',course+'/exam','Record enrollment');
      else add((a.scheduled_exam?'Examination on '+when(a.scheduled_exam)+'. ':'The examination date is not announced yet. ')+'Complete the course by '+by+'.',course,'Open course');
    }
  }
  return {act:act.sort((x,y)=>x.due-y.due),wait};
}
/** What a course adds to the two requirements, from its length. */
export function countsFor(weeks:unknown):{short:string,text:string,tone:Tone|'plain'}{
  const n=Number(weeks);
  if(!n)return {short:'Length not published',text:'The provider has not published the course length yet.',tone:'plain'};
  if(n>=12)return {short:'Completes your year',text:'One verified course of 12 weeks or more completes the annual requirement.',tone:'good'};
  if(n===4)return {short:'Half of your year',text:'Two different four-week courses complete the annual requirement.',tone:'info'};
  return {short:'Silver only',text:'This length does not count toward the annual requirement. It can still earn Silver for a teaching subject.',tone:'plain'};
}
