import React,{useEffect,useId,useRef,useState} from 'react';
import {useForm} from 'react-hook-form';
import {FileUp} from 'lucide-react';
import {display} from '../lib/format.ts';
import {unsaved} from '../lib/workspace.ts';
import {WLink} from './Nav.tsx';

export type Option={value:string,label:string,help?:string,tone?:'good'|'bad',
  /** A heading inside a drop-down list. Options with the same heading stand together. */
  group?:string};
export type Values=Record<string,unknown>;
function Choices({options}:{options:Option[]}){
  const show=(rows:Option[])=>rows.map(o=><option key={o.value} value={o.value}>{o.label}</option>),groups=[...new Set(options.map(o=>o.group))];
  return <>{groups.map(g=>g?<optgroup key={g} label={g}>{show(options.filter(o=>o.group===g))}</optgroup>:show(options.filter(o=>!o.group)))}</>;
}
export type Field={
  key:string,label:string,
  type?:'text'|'number'|'date'|'email'|'url'|'textarea'|'checkbox'|'file'|'select'|'choice',
  options?:Option[],value?:string,required?:boolean,min?:number|string,max?:number|string,step?:string,help?:React.ReactNode,
  /** Starts a titled group of fields. */
  section?:string,
  /** For a checkbox: what the certificate says and what AKUS holds, with a note when they differ. */
  compare?:{certificate:React.ReactNode,record?:React.ReactNode,note?:string},
  /** Shares its row with the next half-width field on wide screens. */
  half?:boolean,
  /** Shown only while this is true for the values entered so far. */
  when?:(values:Values)=>boolean,
  accept?:string
};

function FileInput(props:React.ComponentProps<'input'>){
  const box=useRef<HTMLDivElement>(null),[name,setName]=useState('');
  useEffect(()=>{
    const form=box.current?.closest('form'),clear=()=>setName('');
    form?.addEventListener('reset',clear);
    return ()=>form?.removeEventListener('reset',clear);
  },[]);
  return <div ref={box} className={name?'drop chosen':'drop'}><FileUp size={22} aria-hidden="true"/>
    <span aria-hidden="true">{name?<><strong>{name}</strong> Choose a different file</>:<><strong>Choose a file</strong> or drop it here</>}</span>
    <input {...props} type="file" onChange={e=>{const file=e.target.files?.[0];setName(file?file.name+' ('+Math.max(1,Math.round(file.size/1024)).toLocaleString('en-IN')+' KB)':'');void props.onChange?.(e);}}/></div>;
}

function wrongFormat(field:Field,value:unknown):string|true{
  const text=String(value??'').trim();
  if(!text||typeof value!=='string')return true;
  if(field.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text))return 'Enter a complete email address.';
  if(field.type==='url'&&!/^https?:\/\/[^\s.]+\.\S+$/i.test(text))return 'Enter a complete link that starts with https://.';
  if(field.type==='number'&&(!Number.isFinite(Number(text))||!field.step&&!Number.isInteger(Number(text))))return field.step?'Enter a number.':'Enter a whole number.';
  return true;
}

/**
 * A form with its labels, guidance and problems beside each field.
 * `label` names the action on the button. It can change with the chosen decision.
 */
export function Form({fields,label,submit,busy,children,clear=false,working='Saving…',danger=false,cancel}:{
  fields:Field[],label:string|((values:Values)=>string),submit:(form:FormData)=>void|Promise<boolean|void>,busy:boolean,
  children?:React.ReactNode,clear?:boolean,working?:string,danger?:boolean|((values:Values)=>boolean),cancel?:{to:string,label?:string}
}){
  const form=useRef<HTMLFormElement>(null),prefix=useId();
  const {register,handleSubmit,reset,watch,formState:{errors,isDirty}}=useForm({mode:'onBlur'});
  const dynamic=typeof label==='function'||typeof danger==='function'||fields.some(f=>f.when);
  const entered=dynamic?watch():{};
  const values:Values={...Object.fromEntries(fields.map(f=>[f.key,f.value??''])),...Object.fromEntries(Object.entries(entered).filter(([,v])=>v!==undefined&&v!==null))};
  const shown=fields.filter(f=>!f.when||f.when(values));
  const risky=typeof danger==='function'?danger(values):danger;
  useEffect(()=>{
    if(!isDirty)return;
    unsaved.add(prefix);
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue='';}
    window.addEventListener('beforeunload',warn);
    return ()=>{unsaved.delete(prefix);window.removeEventListener('beforeunload',warn);};
  },[isDirty,prefix]);
  const onSubmit=handleSubmit(async entries=>{
    if(!busy&&form.current&&await submit(new FormData(form.current))===true){if(clear)reset();else reset(entries,{keepValues:true});}
  });
  function limit(value:number|string|undefined,word:'more'|'less'){
    return value===undefined?undefined:{value,message:typeof value==='number'?'Enter '+value+' or '+word+'.':'Choose '+display(value)+' or '+(word==='more'?'later':'earlier')+'.'};
  }
  function control(f:Field){
    const id=prefix+'-'+f.key,problem=errors[f.key],required=f.required!==false;
    const described=[problem?id+'-error':'',f.help?id+'-help':''].filter(Boolean).join(' ')||undefined;
    const props={
      ...register(f.key,{
        required:required?f.type==='checkbox'?'Confirm this before continuing.':f.type==='file'?'Choose a file.':f.type==='choice'||f.type==='select'?'Choose one.':'Complete this field.':false,
        min:limit(f.min,'more') as never,max:limit(f.max,'less') as never,validate:value=>wrongFormat(f,value)
      }),
      id,required,'aria-invalid':!!problem,'aria-describedby':described
    };
    const optional=!required&&f.type!=='checkbox'&&<span className="optional" aria-hidden="true"> (optional)</span>;
    const notes=<>{f.help&&<span className="help" id={id+'-help'}>{f.help}</span>}{problem&&<span className="field-error" id={id+'-error'}>{String(problem.message)}</span>}</>;
    if(f.type==='checkbox'&&f.compare)return <div className={'match'+(f.compare.note?' differs':'')}><div className="field check"><input {...props} type="checkbox" defaultChecked={f.value==='yes'}/><label htmlFor={id}>{f.label}</label>{notes}</div>
      <div className="match-value"><span>On the certificate</span><strong>{f.compare.certificate}</strong></div>
      <div className="match-value">{f.compare.record&&<><span>In AKUS</span><strong>{f.compare.record}</strong></>}{f.compare.note&&<em>{f.compare.note}</em>}</div></div>;
    if(f.type==='checkbox')return <div className="field check"><input {...props} type="checkbox" defaultChecked={f.value==='yes'}/><label htmlFor={id}>{f.label}</label>{notes}</div>;
    if(f.type==='choice'){
      const {id:_,required:must,'aria-invalid':invalid,...radio}=props;
      return <div className="field" role="radiogroup" aria-labelledby={id+'-label'} aria-required={must} aria-invalid={invalid} aria-describedby={described}>
        <span className="field-label" id={id+'-label'}>{f.label}{optional}</span>
        <div className={f.options?.some(o=>o.label.length>18)?'choices long':'choices'}>{f.options?.map(o=><label key={o.value} className={'choice '+(o.tone??'')}>
          <input {...radio} type="radio" value={o.value} defaultChecked={f.value===o.value}/><span><strong>{o.label}</strong>{o.help&&<small>{o.help}</small>}</span></label>)}</div>{notes}</div>;
    }
    return <div className="field"><label htmlFor={id}>{f.label}{optional}</label>
      {f.type==='select'?<select {...props} defaultValue={f.value??''}><option value="">Select…</option><Choices options={f.options??[]}/></select>
        :f.type==='textarea'?<textarea {...props} defaultValue={f.value} rows={4}/>
        :f.type==='file'?<FileInput {...props} accept={f.accept??'application/pdf'}/>
        :<input {...props} type={f.type||'text'} defaultValue={f.value} min={f.min} max={f.max} step={f.step} inputMode={f.type==='number'?'decimal':undefined}/>}
      {notes}</div>;
  }
  return <form ref={form} onSubmit={onSubmit} noValidate className="form"><fieldset disabled={busy}>
    {shown.map(f=><React.Fragment key={f.key}>{f.section&&<h2 className="form-section">{f.section}</h2>}<div className={f.half?'cell half':'cell'}>{control(f)}</div></React.Fragment>)}
    {children&&<div className="cell">{children}</div>}
    <div className="form-actions"><button type="submit" className={risky?'danger':'primary'}>{busy?working:typeof label==='function'?label(values):label}</button>
      {cancel&&<WLink className="button quiet" to={cancel.to}>{cancel.label??'Cancel'}</WLink>}</div>
  </fieldset></form>;
}
