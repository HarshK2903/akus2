export type Row=Record<string,any>;

export class HttpError extends Error{
  status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}

type Payload={data?:any,pagination?:{total:number,pageSize:number},error?:{message?:string}};

/** Calls the AKUS API. Lists are read to their end, so every page works with the complete set. */
export async function request<T>(path:string,method='GET',body?:unknown,csrf?:string,key?:string):Promise<T>{
  const headers:Record<string,string>={accept:'application/json'};
  const form=body instanceof FormData;
  if(method!=='GET'){
    headers['x-csrf-token']=csrf||'';
    headers['idempotency-key']=key||crypto.randomUUID();
  }
  if(body!==undefined&&!form)headers['content-type']='application/json';
  async function send(url:string):Promise<Payload>{
    let response:Response;
    try{
      response=await fetch(url,{method,credentials:'same-origin',headers,body:form?body:body===undefined?undefined:JSON.stringify(body)});
    }catch{
      throw new HttpError(503,'AKUS could not be reached. Check your connection and try again.');
    }
    if(response.status===204)return {};
    const payload=await response.json().catch(()=>null);
    if(!response.ok)throw new HttpError(response.status,payload?.error?.message||'Service unavailable. Try again.');
    return payload;
  }
  const url=new URL('/api/v1'+path,window.location.origin);
  if(method==='GET')url.searchParams.set('pageSize','200');
  const first=await send(url.href);
  if(method==='GET'&&first.pagination&&Array.isArray(first.data)){
    const {total,pageSize}=first.pagination,pages=Math.ceil(total/pageSize);
    const rest=await Promise.all(Array.from({length:Math.max(0,pages-1)},(_,i)=>{
      const next=new URL(url);
      next.searchParams.set('page',String(i+2));
      return send(next.href);
    }));
    for(const page of rest)first.data.push(...page.data);
  }
  return first.data;
}
