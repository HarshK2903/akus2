export function normalizeTitle(text:string):string {
  const normalized=text.normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('en-US');
  if(!normalized)throw Error('Course title is required.');
  return normalized;
}
export function courseAddress(raw:string){
  const u=new URL(raw);
  if(u.protocol!=='https:' || u.username || u.password || u.port || u.search || u.hash) throw Error('Enter an official HTTPS course preview URL.');
  const known:Record<string,string>={'onlinecourses.nptel.ac.in':'','onlinecourses.swayam2.ac.in':'/e-learning'};
  if(!Object.hasOwn(known,u.hostname))throw Error('Unsupported course provider.');
  const prefix='/e-learning';
  const match=u.pathname.match(/^\/e-learning\/preview\/([a-z0-9_]{3,64})\/?$/) ?? (u.hostname==='onlinecourses.nptel.ac.in' ? u.pathname.match(/^\/([a-z0-9_]{3,64})\/preview\/?$/) : null);
  if(!match)throw Error('Use a supported course preview link.');
  return {id:match[1],host:u.hostname,url:u.origin+prefix+'/preview/'+match[1],endpoint:u.origin+prefix+'/api/coursepreview?course_id='+match[1]};
}
export function certificateAddress(raw:string){
  const u=new URL(raw);
  if(u.protocol!=='https:' || u.hostname!=='archive.nptel.ac.in' || u.port || u.username || u.password || u.search || u.hash || !/^\/noc\/Ecertificate\/[a-zA-Z0-9_./-]+$/.test(u.pathname)) throw Error('Use the official NPTEL certificate link.');
  return u.href;
}
export function academicYearStart(iso:string){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0,10)!==iso) throw Error('Enter a valid calendar date.');
  return Number(iso.slice(0,4))-(Number(iso.slice(5,7))<7?1:0);
}
export function csvCell(input:unknown){
  const s=String(input??'');
  return '"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
}

/** Takes a PostgreSQL date difference against the institutional calendar. */
export function countdown(days:number|null|undefined){
 if(days==null)return 'Date not announced';
 if(days===0)return 'Due today';
 const count=Math.abs(days),unit=count===1?'day':'days';
 return count+' '+unit+(days<0?' overdue':' remaining');
}

export function pageOf<T>(items:T[],page:number,pageSize:number){
 if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>200)throw RangeError('Invalid page or page size.');
 const start=(page-1)*pageSize;
 return {data:items.slice(start,start+pageSize),pagination:{page,pageSize,total:items.length}};
}
