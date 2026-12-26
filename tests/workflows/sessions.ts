import {test,type Browser,type BrowserContext,type Page} from '@playwright/test';

/** Chooses one of the decision cards by its first words. */
export async function choose(page:Page,option:string){await page.getByRole('radio',{name:new RegExp('^'+option)}).check();}
/** Answers the question that opens inside the page before a lasting change. */
export async function agree(page:Page,action:string){await page.getByRole('dialog').getByRole('button',{name:action,exact:true}).click();}
/** The six points a reviewer confirms, by the key AKUS stores. */
export const confirmed:Record<string,string>={authenticity:'The certificate is on the official page',name:'The name matches',course:'The course matches',score:'The score matches',classification:'The type matches',timeliness:'The dates are in time'};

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
