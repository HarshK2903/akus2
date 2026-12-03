import type {FastifyInstance} from 'fastify';
export function documentRoutes(app:FastifyInstance){
 const paths:Record<string,Record<string,unknown>>={};
 app.addHook('onRoute',r=>{
  if(!r.url.startsWith('/api/v1/') && !r.url.startsWith('/health/') && !r.url.startsWith('/auth/google/'))return;
  const name=r.url.replace(/:([A-Za-z]+)/g,'{$1}');
  for(const method of Array.isArray(r.method)?r.method:[r.method]){
   if(method==='HEAD')continue;
   const write=!['GET','HEAD'].includes(method),auth=r.url.startsWith('/api/');
   const params:unknown[]=[...r.url.matchAll(/:([A-Za-z]+)/g)].map(m=>({in:'path',name:m[1],required:true,schema:{type:'string',format:'uuid'}}));
   if(auth&&write)params.push({in:'header',name:'X-CSRF-Token',required:true,schema:{type:'string'}});
   (paths[name]??={})[method.toLowerCase()]={operationId:method.toLowerCase()+'_'+name.replace(/[^a-z\d]+/gi,'_'),security:auth?[{session:[]}]:[],parameters:params,
   responses:{'200':{description:'Successful response'},'401':{description:'Session required'},'403':{description:'Authority or CSRF validation failed'},'409':{description:'Refresh the record'},'422':{description:'Invalid input or institutional state'}}};
  }
 });
 app.get('/openapi.json',async()=>({openapi:'3.1.0',info:{title:'AKUS institutional API',version:'0.1.0'},paths,components:{securitySchemes:{session:{type:'apiKey',in:'cookie',name:'akus_session'}}}}));
}
