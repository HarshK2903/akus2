import type {Session} from '../lib/workspace.ts';
import {holds} from '../lib/workspace.ts';

export type Role='FACULTY'|'DRC_HEAD'|'HOD'|'PRINCIPAL'|'ADMIN';
export const roleNames:Record<Role,string>={FACULTY:'Faculty',DRC_HEAD:'DRC Head',HOD:'HoD',PRINCIPAL:'Principal',ADMIN:'Admin'};
type Stage={title:string,text:string,who:Role[],by:string};
/** The complete process in order, with the person responsible for each stage. */
export const process:Stage[]=[
  {title:'Record people and teaching',text:'Staff, subjects, the academic year and who teaches what.',who:['ADMIN'],by:'Admin'},
  {title:'Set the seats',text:'How many people may take each course this year.',who:['HOD'],by:'HoD'},
  {title:'Apply for a course',text:'Choose an NPTEL course and explain how it helps teaching.',who:['FACULTY','DRC_HEAD'],by:'Faculty'},
  {title:'Recommend',text:'Check the course and its relevance.',who:['DRC_HEAD'],by:'DRC Head'},
  {title:'Approve',text:'Give the final decision. The seat is confirmed.',who:['HOD'],by:'HoD'},
  {title:'Take the course and exam',text:'Enroll and sit the exam on the NPTEL website. Record both dates here.',who:['FACULTY','DRC_HEAD'],by:'Faculty'},
  {title:'Upload the certificate',text:'Before the completion deadline.',who:['FACULTY','DRC_HEAD'],by:'Faculty'},
  {title:'Verify the certificate',text:'Compare it with the official page and link it to a subject.',who:['DRC_HEAD','HOD'],by:'DRC Head or HoD'},
  {title:'Requirement complete',text:'Progress updates for the person, department and Principal.',who:['PRINCIPAL'],by:'AKUS'}
];
/** The whole process as numbered stages. The reader's own stages are marked. */
export function ProcessMap({role,only=false}:{role?:Role,only?:boolean}){
  const stages=only&&role?process.filter(s=>!['ADMIN','PRINCIPAL'].includes(s.who[0])&&s.title!=='Set the seats'):process;
  return <ol className="process">{stages.map((s,i)=>{const mine=!!role&&s.who.includes(role);
    return <li key={s.title} className={mine?'mine':''}><span className="dot" aria-hidden="true">{i+1}</span><strong>{s.title}</strong><p>{s.text}</p><span className="who">{s.by}{mine&&<b>You</b>}</span></li>;})}</ol>;
}
/** The role whose guide opens first. */
export function mainRole(user:Session):Role{
  return user.roles.includes('ADMIN')&&user.roles.length===1?'ADMIN':holds(user,'HOD')||user.roles.includes('HOD')?'HOD':user.roles.includes('DRC_HEAD')?'DRC_HEAD':user.roles.includes('PRINCIPAL')?'PRINCIPAL':'FACULTY';
}
