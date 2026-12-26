// Official identifiers are shown exactly as recorded. Only known code columns are put into words.
const phrases:Record<string,string>={
 FACULTY:'Faculty',DRC_HEAD:'DRC Head',HOD:'HoD',PRINCIPAL:'Principal',ADMIN:'Admin',
 PENDING_DRC_REVIEW:'Awaiting DRC review',PENDING_HOD_REVIEW:'Awaiting HoD review',INTEGRITY_REVIEW:'Integrity review',CLOSED_SEPARATION:'Closed on separation',
 PENDING_VERIFICATION:'Verification pending',VERIFICATION_REVERSED:'Verification reversed',EXPIRED_UNDECIDED:'Expired without a decision',
 PENDING:'Awaiting decision',PENDING_HOD:'Awaiting HoD',PENDING_ADMIN:'Awaiting Admin',CONSUMED:'Used',
 VERIFIED_FAILURE:'Verified: did not pass',VERIFIED_UNCERTIFIED:'Verified: no certificate',VERIFIED_CERTIFICATE:'Verified: certificate held',
 RELEASED:'Seat released',RETAINED:'Seat retained',UPHELD:'Upheld',
 VALIDATION_FAILED:'Needs corrections',AWAITING_CONFIRMATION:'Ready to confirm',COMMIT_FAILED:'Not saved',COMMITTED:'Saved',
 APPROVE:'Approved',REJECT:'Rejected',SUBMITTED:'Submitted',WITHDRAWN:'Withdrawn',
 PASS:'Pass',ELITE:'Elite',ELITE_SILVER:'Elite + Silver',ELITE_GOLD:'Elite + Gold',
 ENROLLMENT:'Enrollment',EXAM_REGISTRATION:'Exam registration',ACTUAL_EXAM:'Examination taken',RESCHEDULE:'Exam rescheduled',
 STAFF_PROVISIONED:'Staff record added',ROUTED_TO_HOD:'Sent to the HoD',WITHDRAWN_PENDING_QUOTA_REVIEW:'Withdrawn, seat under review',REPLACED_BY_FACULTY:'Certificate replaced',
 PARTICIPATION_DECLARED:'Participation updated',PARTICIPATION_EVIDENCE:'Participation evidence added',MAPPING_REVIEWED:'Subject relevance reviewed',CORRECTION_FILE_RECEIVED:'Corrected PDF attached',
 GOOGLE_BINDING_RESET:'Google account unlinked',DELEGATED:'Authority delegated',ACTIVATION_AUTHORIZED:'Activation authorized',
 RECONCILE:'Daily and deadline checks',PROVIDER_REFRESH:'Course details refresh',roster:'Staff roster',teaching:'Teaching assignments',nptel_application:'Application'
};
/** Turns a stored code such as EXAM_REGISTRATION into words. */
export function words(value:unknown):string{
 const code=String(value);
 if(phrases[code])return phrases[code];
 const text=code.replaceAll('_',' ').replaceAll('-',' ').toLowerCase().replace(/\bhod\b/g,'HoD').replace(/\bdrc\b/g,'DRC').replace(/\bnptel\b/g,'NPTEL').replace(/\bpdf\b/g,'PDF').replace(/\bid\b/g,'ID');
 return text.charAt(0).toUpperCase()+text.slice(1);
}
/** Columns whose values are statuses. They are shown as a colored label with a word. */
export const statusColumns=new Set(['status','stage','state','seat','certificate_status','risk','outcome','read_status','schedule_status','employment']);
const coded=new Set([...statusColumns,'role','actor_role','required_role','event','kind','classification','scan_status','field','resource','job_type','actions','roles']);
const dateOnly=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const dateTime=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Kolkata'});
export function when(value:unknown):string{
 if(!value)return '—';
 const text=String(value);
 if(/^\d{4}-\d{2}-\d{2}$/.test(text))return dateOnly.format(new Date(text+'T00:00:00Z'));
 return /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(text)?dateTime.format(new Date(text)):text;
}
export function yearName(y:{start_date:string,end_date:string}){return y.start_date.slice(0,4)+'–'+y.end_date.slice(0,4);}
export function display(value:unknown,column?:string):string{
 if(value===null||value===undefined||value==='')return '—';
 if(typeof value==='boolean')return value?'Yes':'No';
 const text=String(value);
 if(column&&coded.has(column))return column==='actions'||column==='roles'?wordList(text).join(', ')||'—':words(text);
 if(column==='percent'||column==='annual_percent')return text+'%';
 return when(text);
}
/** Splits a stored list such as {HOD,FACULTY} or "HOD, FACULTY" into words. */
export function wordList(value:unknown):string[]{
  return String(value??'').replace(/[{}\s]/g,'').split(',').filter(Boolean).map(words);
}
export function initials(name:string){
  return name.split(/\s+/).filter(Boolean).map(part=>part[0]).slice(0,2).join('').toUpperCase();
}
/** One of two forms, by count: plural(1,'seat') is "1 seat". */
export function plural(count:number,one:string,many=one+'s'){return count+' '+(count===1?one:many);}
