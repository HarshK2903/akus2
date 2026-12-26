import React,{useState} from 'react';
import {ChevronLeft,ChevronRight,Search,X} from 'lucide-react';
import type {Row} from '../lib/api.ts';
import {display,plural,statusColumns,words} from '../lib/format.ts';
import {Value} from './Status.tsx';
import {Empty} from './Feedback.tsx';
import {WLink} from './Nav.tsx';
import {Pick} from './Pick.tsx';

export type Column={label:string,render?:(row:Row)=>React.ReactNode,text?:(row:Row)=>string,sort?:(row:Row)=>unknown};
export type Columns=Record<string,string|Column>;
type View={text:string,page:number,sort:string,descending:boolean,chosen:Record<string,string>};
// Search, filters, sort and page are kept for each history entry, so Back returns to the same place in a list.
const views=new Map<string,View>();
const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
const size=15;

/** A name with a quieter second line, used as the first column of most lists. */
export function Titled({title,note}:{title:React.ReactNode,note?:React.ReactNode}){
  return <span className="titled"><strong>{title}</strong>{note&&<small>{note}</small>}</span>;
}
export function Table({rows,columns,link,empty='No records in this view.',brief=false,filters={},find='Search this list'}:{
  rows:Row[],columns:Columns,link?:(row:Row)=>string,empty?:React.ReactNode,brief?:boolean,filters?:Record<string,string>,find?:string
}){
  const keys=Object.keys(columns),facets=Object.keys(filters);
  const place=(window.history.state?.key??'first')+keys.join();
  const [view,setView]=useState<View>(()=>views.get(place)??{text:'',page:0,sort:'',descending:false,chosen:{}});
  const {text,page,sort,descending,chosen}=view;
  function change(next:Partial<View>){
    const changed={...view,...next};
    setView(changed);
    if(views.size>200)views.clear();
    views.set(place,changed);
  }
  if(!rows.length)return typeof empty==='string'?<Empty>{empty}</Empty>:<>{empty}</>;
  const column=(key:string)=>{const c=columns[key];return typeof c==='string'?{label:c} as Column:c;};
  const value=(row:Row,key:string)=>column(key).text?.(row)??display(row[key],key);
  const facet=(row:Row,key:string)=>row[key]==null||row[key]===''?'Not announced':String(row[key]);
  const term=text.trim().toLowerCase();
  const filtered=rows.filter(row=>facets.every(key=>!chosen[key]||facet(row,key)===chosen[key])
    &&(!term||keys.some(key=>value(row,key).toLowerCase().includes(term)||String(row[key]??'').toLowerCase().includes(term))));
  if(sort){
    const rank=(row:Row)=>{const c=column(sort);return c.sort?c.sort(row):c.text?c.text(row):row[sort];};
    filtered.sort((a,b)=>{
      const x=rank(a),y=rank(b);
      if((x??'')==='')return (y??'')===''?0:1;
      if((y??'')==='')return -1;
      return collator.compare(String(x),String(y))*(descending?-1:1);
    });
  }
  const last=Math.max(0,Math.ceil(filtered.length/size)-1),active=Math.min(page,last),narrowed=!!term||facets.some(key=>chosen[key]);
  const visible=filtered.slice(active*size,active*size+size);
  const useful=facets.filter(key=>new Set(rows.map(row=>facet(row,key))).size>1);
  return <div className="records">
    {!brief&&<div className="toolbar">
      <label className="search"><span className="sr">Search records</span><Search size={18} aria-hidden="true"/><input type="search" placeholder={find} value={text} onChange={e=>change({text:e.target.value,page:0})}/></label>
      {useful.map(key=><Pick key={key} label={filters[key]} value={chosen[key]??''} change={v=>change({chosen:{...chosen,[key]:v},page:0})}><option value="">All</option>
        {[...new Set(rows.map(row=>facet(row,key)))].sort(collator.compare).map(v=><option key={v} value={v}>{statusColumns.has(key)?words(v):v}</option>)}</Pick>)}
      {narrowed&&<button className="quiet" onClick={()=>change({text:'',chosen:{},page:0})}><X size={16} aria-hidden="true"/> Clear</button>}
    </div>}
    <div className="table-scroll" role="region" aria-label="Records" tabIndex={0}><table role="table"><thead role="rowgroup"><tr role="row">{keys.map(key=>
      <th key={key} scope="col" role="columnheader" aria-sort={key===sort?descending?'descending':'ascending':'none'}><button className="plain" onClick={()=>change({sort:key,descending:key===sort&&!descending})}>{column(key).label}</button></th>)}</tr></thead>
      <tbody role="rowgroup">{visible.map((row,i)=><tr key={row.id??i} role="row" className={link?'opens':undefined}
        onClick={link?e=>{if(!(e.target as Element).closest('a,button,summary')&&!String(window.getSelection()))e.currentTarget.querySelector('a')?.click();}:undefined}>
        {keys.map((key,n)=>{
          const content=column(key).render?.(row)??<Value value={row[key]} column={key}/>;
          return <td key={key} role="cell" data-label={column(key).label}>{n===0&&link?<WLink className="row-link" to={link(row)}>{content}</WLink>:content}</td>;
        })}</tr>)}
        {!filtered.length&&<tr role="row" className="none"><td role="cell" colSpan={keys.length}>{term?<>Nothing matches “{text.trim()}”.</>:'No records match these filters.'} <button className="link" onClick={()=>change({text:'',chosen:{},page:0})}>Clear search</button></td></tr>}
      </tbody></table></div>
    {(!brief||last>0)&&<div className="pager"><span aria-live="polite">{last>0?'Showing '+(active*size+1)+'–'+(active*size+visible.length)+' of '+filtered.length:plural(filtered.length,'record')}</span>
      {last>0&&<div><button disabled={active===0} onClick={()=>change({page:active-1})}><ChevronLeft size={16} aria-hidden="true"/> Previous</button><button disabled={active>=last} onClick={()=>change({page:active+1})}>Next <ChevronRight size={16} aria-hidden="true"/></button></div>}</div>}
  </div>;
}
