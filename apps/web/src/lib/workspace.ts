import {createContext,useContext} from 'react';
import {useQuery} from '@tanstack/react-query';
import {request,type Row} from './api.ts';
import {yearName} from './format.ts';

export type Session={
  id:string,name:string,employee_id:string,department_id:string|null,department:string|null,designation:string,
  official_email:string,roles:string[],review_permissions:Record<string,string>,csrf:string,personal_record?:boolean
};

export function adminOnly(user:Session){
  return user.roles.length===1&&user.roles[0]==='ADMIN'&&!Object.keys(user.review_permissions).length;
}
/** Only a current Faculty member or DRC Head takes courses. A HoD or Principal keeps earlier records only. */
export function canApply(user:Session){
  return !user.roles.includes('HOD')&&user.roles.some(role=>role==='FACULTY'||role==='DRC_HEAD');
}
export function hasPersonalArea(user:Session){return canApply(user)||!!user.personal_record;}
/** Whether this person decides cases for a department today, as HoD, DRC Head or acting HoD. */
export function holds(user:Session,role:'HOD'|'DRC_HEAD'){return Object.values(user.review_permissions).includes(role);}

export const Workspace=createContext<{user:Session,year:string,years:Row[]}|null>(null);
export function useWorkspace(){
  const context=useContext(Workspace);
  if(!context)throw Error('Workspace context required.');
  return context;
}
/** The chosen academic year in words, such as 2026–2027. */
export function useYearName(){
  const {year,years}=useWorkspace(),chosen=years.find(y=>y.id===year);
  return chosen?yearName(chosen as never):'';
}

/** Shows a short confirmation that stays visible while the next page opens. */
export const Announce=createContext<(text:string)=>void>(()=>{});

export function useData<T=Row[]>(path:string,enabled=true){
  return useQuery<T,Error>({queryKey:[path],queryFn:()=>request<T>(path),enabled});
}
export type Query<T>=ReturnType<typeof useData<T>>;

export function yearPath(path:string,year:string){
  return path+(year?(path.includes('?')?'&':'?')+'year='+encodeURIComponent(year):'');
}

// Forms with typed details that have not been saved.
export const unsaved=new Set<string>();
