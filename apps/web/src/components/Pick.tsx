import React,{useId} from 'react';

/** A small labeled choice above a list or in the top bar. The label names the control without its options. */
export function Pick({label,value,change,children,className='facet'}:{
  label:string,value:string,change:(value:string)=>void,children:React.ReactNode,className?:string
}){
  const id=useId();
  return <div className={className}><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={e=>change(e.target.value)}>{children}</select></div>;
}
