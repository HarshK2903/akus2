import type {Row} from '../lib/api.ts';
import {useAction} from '../components/action.tsx';
import {useConfirm} from '../components/Dialog.tsx';
import {Form} from '../components/Form.tsx';

const wording={
  draft:{open:'Discard this draft',reason:'Why you no longer need it',help:'No seat is held yet.',button:'Discard draft',title:'Discard this draft?',text:'You can start a new application for this course at any time.',action:'Discard draft',saved:'Draft discarded.'},
  course:{open:'Withdraw application',reason:'Withdrawal reason',help:'Before enrollment the seat is released at once. After enrollment your DRC Head or HoD decides what happens to the seat.',button:'Confirm withdrawal',title:'Withdraw this application?',text:'You will leave this course in AKUS. This cannot be undone, but you can apply again if a seat is free.',action:'Withdraw',saved:'Withdrawal recorded.'}
};
/** Leaves a course or discards a draft, after a question. */
export function Withdraw({application:r}:{application:Row}){
  const action=useAction(),confirm=useConfirm(),say=wording[r.status==='DRAFT'?'draft':'course'];
  return <details className="fold"><summary>{say.open}</summary>
    <Form danger label={say.button} busy={action.busy} fields={[{key:'reason',label:say.reason,help:say.help}]}
      submit={async form=>{
        if(await confirm({title:say.title,text:say.text,action:say.action,danger:true}))
          return action.run('/applications/'+r.id+'/withdraw','POST',{expectedVersion:r.version,reason:form.get('reason')},undefined,say.saved);
      }}/>{action.feedback}</details>;
}
