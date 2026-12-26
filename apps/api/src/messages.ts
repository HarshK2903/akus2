import {z} from 'zod';
// Institutional rules enforced by the database, in the words the person entering the record needs.
const rules:Record<string,string>={
 academic_years_start_date_check:'An academic year starts on 1 July. Choose 1 July of the required year.',
 academic_years_start_date_key:'This academic year already exists. Open it from Academic years.',
 one_active_year:'Another academic year is still active.',
 departments_code_key:'A department with this code already exists.',
 canonical_subjects_code_key:'A subject with this code already exists.',
 staff_members_employee_id_key:'This employee ID already belongs to another staff record.',
 staff_members_official_email_key:'This official email already belongs to another staff record.',
 staff_members_official_email_check:'Use an official @cmrit.ac.in email address.',
 employment_periods_staff_id_daterange_excl:'These dates overlap another employment period for this person.',
 employment_periods_check:'The separation date cannot be before the joining date.',
 department_assignments_staff_id_daterange_excl:'These dates overlap another department assignment for this person.',
 role_appointments_department_id_role_daterange_excl:'This department already has that DRC Head or HoD appointment for these dates. End the current appointment first.',
 role_appointments_staff_id_daterange_excl:'This person already holds a DRC Head or HoD appointment for these dates. End it first.',
 role_appointments_staff_id_role_daterange_excl:'This person already holds this appointment for these dates.',
 role_appointments_check1:'Choose a department for a Faculty, DRC Head or HoD appointment. Leave it empty for Principal and Admin.',
 teaching_assignments_check:'The teaching end date cannot be before its start date.',
 one_pending_extension:'An extension request for this course is already waiting for a decision.',
 extension_requests_check:'Request a date later than the current deadline.',
 one_active_attempt:'You already have an open application for this course.',
 certificate_submissions_application_id_key:'A certificate is already submitted for this course.',
 certificate_versions_check:'The certificate issue date cannot be before the examination date.',
 certificate_versions_score_check:'Enter a score from 0 to 100.',
 import_batches_actor_id_kind_file_hash_key:'This file was already uploaded. Open it from Institutional imports.',
 participation_evidence_application_id_kind_file_id_key:'This document is already recorded for the same event.',
 integrity_reviews_application_id_prior_review_id_key:'This application already has an integrity review for the same earlier course.'
};
const names:Record<string,string>={email:'official email',officialEmail:'official email',newValue:'corrected value',source:'official reference',claim:'reported outcome',purpose:'academic purpose',
 bufferMonths:'completion buffer',newLimit:'seat limit',courseUrl:'course preview URL',checks:'verification checklist',actions:'delegated authority',year:'academic year'};
const field=(key:PropertyKey|undefined)=>key===undefined?'details':names[String(key)]??String(key).replace(/Id$/,'').replace(/[A-Z]/g,c=>' '+c.toLowerCase());
const generic=/^(Invalid|Too (small|big)|Unrecognized|Expected)/;
/** One sentence for a rejected request. Unknown database details stay in the private log. */
export function explain(error:Error & {code?:string,constraint?:string}):string|undefined{
 if(error instanceof z.ZodError){
  const specific=[...new Set(error.issues.filter(i=>!generic.test(i.message)).map(i=>i.message))];
  if(specific.length)return specific.join(' ');
  return 'Check these details: '+[...new Set(error.issues.map(i=>field(i.path[0])))].join(', ')+'.';
 }
 if(error.constraint&&rules[error.constraint])return rules[error.constraint];
 return ({'23505':'A record with these details already exists.','23P01':'These dates overlap an existing record.','23503':'A selected record is no longer available. Refresh and choose again.',
  '23514':'Check the submitted details against the official record.','40001':'Several changes were made at the same time. Try again.','40P01':'Several changes were made at the same time. Try again.'} as Record<string,string>)[error.code??''];
}
