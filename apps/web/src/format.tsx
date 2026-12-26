import React from 'react';
// Official identifiers are shown exactly as recorded. Only known code columns are put into words.
const phrases:Record<string,string>={
 FACULTY:'Faculty',DRC_HEAD:'DRC Head',HOD:'HoD',PRINCIPAL:'Principal',ADMIN:'Admin',
 PENDING_DRC_REVIEW:'Awaiting DRC review',PENDING_HOD_REVIEW:'Awaiting HoD review',INTEGRITY_REVIEW:'Integrity review',CLOSED_SEPARATION:'Closed on separation',
 PENDING_VERIFICATION:'Verification pending',VERIFICATION_REVERSED:'Verification reversed',EXPIRED_UNDECIDED:'Expired without a decision',
 PENDING:'Awaiting decision',PENDING_HOD:'Awaiting HoD',PENDING_ADMIN:'Awaiting Admin',CONSUMED:'Used',
 VERIFIED_FAILURE:'Verified: did not pass',VERIFIED_UNCERTIFIED:'Verified: no certificate',VERIFIED_CERTIFICATE:'Verified: certificate held',
 RELEASED:'Seat released',RETAINED:'Seat retained',UPHELD:'Upheld',
 VALIDATION_FAILED:'Needs corrections',AWAITING_CONFIRMATION:'Ready to confirm',COMMIT_FAILED:'Not saved',COMMITTED:'Saved',
 PASS:'Pass',ELITE:'Elite',ELITE_SILVER:'Elite + Silver',ELITE_GOLD:'Elite + Gold',
 ENROLLMENT:'External enrollment',EXAM_REGISTRATION:'Exam registration',ACTUAL_EXAM:'Examination taken',RESCHEDULE:'Exam rescheduled',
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
const badges=new Set(['status','stage','state','seat','certificate_status','risk','outcome','read_status','schedule_status','employment']);
const coded=new Set([...badges,'role','actor_role','required_role','event','kind','classification','scan_status','field','resource','job_type','actions','roles']);
const tones:[RegExp,string][]=[
 [/^(APPROVED|VERIFIED|VERIFIED_CERTIFICATE|ACTIVE|APPLIED|COMMITTED|CONFIRMED|COMPLETED|UPHELD|Current)$/,'good'],
 [/^(PENDING.*|HELD|AWAITING_CONFIRMATION|INTEGRITY_REVIEW|Completion due.*|Integrity review|Unread|VALIDATED|COMMITTING)$/,'pending'],
 [/^(REJECTED|FAILED|INVALIDATED|VERIFICATION_REVERSED|VERIFIED_FAILURE|EXPIRED_UNDECIDED|VALIDATION_FAILED|COMMIT_FAILED|INVALID|Completion overdue)$/,'bad'],
 [/^(CONSUMED|In progress|Upcoming|NEW|UPDATED)$/,'info']
];
export function Badge({value,label}:{value:string,label?:string}){
 return <span className={'badge '+(tones.find(([pattern])=>pattern.test(value))?.[1]??'plain-badge')}>{label??words(value)}</span>;
}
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
 if(column&&coded.has(column))return column==='actions'||column==='roles'?text.replace(/[{}\s]/g,'').split(',').filter(Boolean).map(words).join(', ')||'—':words(text);
 if(column==='percent'||column==='annual_percent')return text+'%';
 return when(text);
}
/** A value in a table cell or record. Statuses carry a word and a color. */
export function Value({value,column}:{value:unknown,column?:string}){
 return column&&badges.has(column)&&value?<Badge value={String(value)}/>:<>{display(value,column)}</>;
}
