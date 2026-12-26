import {useNavigate} from 'react-router';
import type {Row} from '../lib/api.ts';
import {words} from '../lib/format.ts';
import {useWorkspace,yearPath} from '../lib/workspace.ts';
import {useAction} from '../components/action.tsx';
import {Form,type Field} from '../components/Form.tsx';

export const classifications=['PASS','ELITE','ELITE_SILVER','ELITE_GOLD'].map(value=>({value,label:words(value)}));
/** The PDF and the details printed on it. Used for a first upload and for a replacement. */
export function CertificateForm({application,office,earlier}:{application:string,office?:string,earlier?:{version:number,evidence:Row}}){
  const action=useAction(),navigate=useNavigate(),{year}=useWorkspace(),v=earlier?.evidence;
  const fields:Field[]=[
    {key:'pdf',label:'Certificate PDF',type:'file',section:'1. The certificate',help:'The PDF downloaded from the official certificate page.'},
    {key:'verificationUrl',label:'Official certificate verification URL',type:'url',value:v?.verification_url,help:'The link behind the QR code on the certificate.'},
    {key:'holder',label:'Holder name on certificate',value:v?.holder,section:'2. What it says',help:'Copy these details exactly as printed.',half:true},
    {key:'title',label:'Course title on certificate',value:v?.title,half:true},
    {key:'score',label:'Final score (%)',type:'number',min:0,max:100,step:'0.01',value:v&&String(v.score),half:true},
    {key:'classification',label:'Certificate classification',type:'select',value:v?.classification,options:classifications,half:true},
    {key:'actualExam',label:'Actual examination date',type:'date',value:v?.actual_exam,half:true},
    {key:'issuedOn',label:'Certificate issue date',type:'date',value:v?.issued_on,half:true},
    ...(earlier?[{key:'reason',label:'What was wrong with the earlier certificate',type:'textarea' as const,section:'3. Why you are replacing it'}]:[])
  ];
  return <><Form fields={fields} busy={action.busy} working="Uploading and scanning…" label={earlier?'Submit replacement for verification':'Submit for verification'} submit={f=>{
    const {pdf,...data}=Object.fromEntries(f),body=new FormData();
    body.set('pdf',pdf);
    body.set('metadata',JSON.stringify({...data,score:Number(data.score),...(earlier&&{replaces:earlier.version})}));
    return action.run('/applications/'+application+'/certificates','POST',body,r=>void navigate(yearPath((office?'/'+office:'/app/nptel')+'/certificates/'+r.id,year)),'Certificate submitted for verification.');
  }}/>{action.feedback}</>;
}
