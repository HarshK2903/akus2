import {test,type Browser,type BrowserContext,type Page} from '@playwright/test';

export async function withPages(browser:Browser,baseURL:string|undefined,states:(string|undefined)[],work:(...pages:Page[])=>Promise<void>){
 const contexts:BrowserContext[]=[];
 const failures:unknown[]=[];
 try{
  const pages=await test.step('Open the authorized role sessions',async()=>{
   const pages:Page[]=[];
   for(const storageState of states){
    if(!storageState)throw Error('Missing isolated role session');
    const context=await browser.newContext({baseURL,storageState});
    contexts.push(context);
    pages.push(await context.newPage());
   }
   return pages;
  });
  await work(...pages);
 }catch(error){failures.push(error);}
 const closed=await Promise.allSettled(contexts.map(context=>context.close()));
 for(const result of closed)if(result.status==='rejected')failures.push(result.reason);
 if(failures.length===1)throw failures[0];
 if(failures.length>1)throw new AggregateError(failures,'Role workflow and context cleanup: '+String(failures[0]));
}
