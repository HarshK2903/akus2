import React,{useContext,useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {HttpError,request,type Row} from '../lib/api.ts';
import {Announce,useWorkspace} from '../lib/workspace.ts';
import {Message} from './Feedback.tsx';

function Problem({error}:{error:Error}){
  const place=useRef<HTMLDivElement>(null);
  React.useEffect(()=>{place.current?.scrollIntoView?.({block:'center',behavior:'smooth'});},[error]);
  return <div ref={place}><Message error={error}/></div>;
}
/** Sends one change at a time. Repeating the same change after a lost reply is recognized by the server. */
export function useAction(){
  const {user}=useWorkspace(),client=useQueryClient(),announce=useContext(Announce);
  const [busy,setBusy]=useState(false),[error,setError]=useState<Error|null>(null);
  const pending=useRef(false),retry=useRef<{fingerprint:string,key:string}|null>(null);
  async function run(path:string,method:string,body:unknown,done?:(row:Row)=>void,saved='Saved.'){
    if(pending.current)return;
    pending.current=true;setBusy(true);setError(null);
    const content=body instanceof FormData
      ?[...body].map(([key,value])=>key+'='+(value instanceof File?value.name+value.size+value.lastModified:value)).join('&')
      :JSON.stringify(body);
    const fingerprint=path+method+content;
    if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,key:crypto.randomUUID()};
    try{
      const row=await request<Row>(path,method,body,user.csrf,retry.current.key);
      retry.current=null;
      if(saved)announce(saved);
      // The saved change is confirmed at once. The next page opens while its records are read again.
      await client.invalidateQueries({refetchType:'none'});
      // Remembered copies of the changed record are dropped, so no page opens with its earlier value.
      const changed=[...path.match(/[0-9a-f-]{36}/g)??[],row?.id,row?.application_id].filter(Boolean);
      client.removeQueries({type:'inactive',predicate:q=>changed.some(id=>String(q.queryKey[0]).includes(id))});
      done?.(row);
      await new Promise(resolve=>setTimeout(resolve));
      await client.refetchQueries({type:'active',stale:true},{cancelRefetch:false});
      return true;
    }catch(e){
      if(e instanceof HttpError&&[401,403,409].includes(e.status)){retry.current=null;void client.invalidateQueries();}
      setError(e instanceof Error?e:Error('Action failed.'));
      return false;
    }finally{
      pending.current=false;setBusy(false);
    }
  }
  return {run,busy,feedback:<div className="feedback" aria-live="polite">{error&&<Problem error={error}/>}</div>};
}
