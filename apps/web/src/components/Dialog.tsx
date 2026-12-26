import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';

type Question={title:string,text?:React.ReactNode,action?:string,cancel?:string,danger?:boolean};
type Ask=(question:Question)=>Promise<boolean>;
/** Asks before an action that cannot simply be undone. Outside the workspace it uses the browser's own question. */
const Confirm=createContext<Ask>(async question=>window.confirm(question.title));
export function useConfirm(){return useContext(Confirm);}

export function ConfirmProvider({children}:{children:React.ReactNode}){
  const box=useRef<HTMLDialogElement>(null),answer=useRef<(yes:boolean)=>void>(()=>{});
  const [question,setQuestion]=useState<Question|null>(null);
  const ask=useCallback<Ask>(next=>new Promise(resolve=>{
    answer.current(false);
    answer.current=resolve;
    setQuestion(next);
  }),[]);
  useEffect(()=>{if(question&&!box.current?.open)box.current?.showModal();},[question]);
  function reply(yes:boolean){
    box.current?.close();
    setQuestion(null);
    answer.current(yes);
    answer.current=()=>{};
  }
  return <Confirm.Provider value={ask}>{children}
    <dialog ref={box} className="modal" aria-labelledby="confirm-title" onCancel={e=>{e.preventDefault();reply(false);}}
      onClick={e=>{if(e.target===box.current)reply(false);}}>
      {question&&<div className="modal-body">
        <h2 id="confirm-title">{question.title}</h2>
        {question.text&&<div className="modal-text">{question.text}</div>}
        <div className="modal-actions">
          <button type="button" onClick={()=>reply(false)}>{question.cancel??'Go back'}</button>
          <button type="button" className={question.danger?'danger':'primary'} onClick={()=>reply(true)}>{question.action??'Continue'}</button>
        </div>
      </div>}
    </dialog>
  </Confirm.Provider>;
}
