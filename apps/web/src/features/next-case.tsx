import {ArrowRight} from 'lucide-react';
import {plural} from '../lib/format.ts';
import {useData} from '../lib/workspace.ts';
import {WLink} from '../components/Nav.tsx';

/** After a decision, leads straight to the next case of the same kind. */
export function NextCase({prefix}:{prefix:string}){
  const query=useData('/me/tasks'),rest=query.data?.filter(r=>r.path.startsWith(prefix));
  if(!rest?.length)return null;
  return <div className="next-case"><span>{plural(rest.length,'more case')} waiting for you.</span><WLink className="button" to={rest[0].path}>Next: {rest[0].applicant} <ArrowRight size={16} aria-hidden="true"/></WLink></div>;
}
