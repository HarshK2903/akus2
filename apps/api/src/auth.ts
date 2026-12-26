import type { FastifyInstance,FastifyReply,FastifyRequest } from 'fastify';
import pg from 'pg';
import * as oidc from 'openid-client';
import {randomBytes,createHash} from 'node:crypto';
import {transaction} from './database.ts';
export const token=()=>randomBytes(32).toString('base64url');
export const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export function problem(statusCode:number,message:string){return Object.assign(new Error(message),{statusCode});}
export const base=new URL(process.env.APP_BASE_URL || 'http://localhost:3000');
if(base.protocol!=='https:' && !['localhost','127.0.0.1','[::1]'].includes(base.hostname))throw Error('HTTPS is required for LAN access.');
const cookieOptions={path:'/',httpOnly:true,sameSite:'lax' as const,secure:base.protocol==='https:' || process.env.COOKIE_SECURE==='true'};
export async function identity(db:pg.PoolClient,req:FastifyRequest){
 const session=req.cookies.akus_session;
 if(!session)throw problem(401,'Sign in with your institutional Google account.');
 const {rows:[user]}=await db.query(`SELECT s.id,s.name,s.employee_id,s.designation,s.official_email,k.csrf,e.id employment_id,
 d.department_id,dep.name department,coalesce((SELECT jsonb_object_agg(p.action,p.role) FROM review_permissions(s.id,d.department_id) p),'{}'::jsonb) review_permissions,ARRAY(SELECT DISTINCT role::text FROM current_authority a WHERE a.staff_id=s.id) roles
 FROM sessions k JOIN staff_members s ON k.staff_id=s.id AND s.provisioned JOIN current_employment e ON e.staff_id=s.id
 LEFT JOIN department_assignments d ON d.employment_id=e.id AND daterange(d.start_date,d.end_date,'[)') @> today()
 LEFT JOIN departments dep ON dep.id=d.department_id
 WHERE k.token_hash=$1 AND k.expires_at>clock_timestamp() AND k.revoked_at IS NULL`,[hash(session)]);
 if(!user)throw problem(401,'Your session has ended. Sign in again.');
 if(!['HEAD','GET','OPTIONS'].includes(req.method) && (req.headers.origin!==base.origin || req.headers['x-csrf-token']!==user.csrf))throw problem(403,'Refresh the page before submitting this action.');
 return user;
}
/** A regular DRC Head or HoD, or a staff member acting for the HoD, oversees their own department. */
export function oversees(user:{roles:string[],department_id:string|null,review_permissions:Record<string,string>},department=user.department_id){
 return !!department&&department===user.department_id&&(user.roles.some(r=>['HOD','DRC_HEAD'].includes(r))||Object.keys(user.review_permissions).length>0);
}
export function requireAdmin(user:{roles:string[]}){if(!user.roles.includes('ADMIN'))throw problem(403,'Current Admin appointment required.');}
export async function eligibleRosterMember(db:pg.PoolClient,email:string){
 const {rows:[staff]}=await db.query('SELECT s.id FROM staff_members s JOIN current_employment e ON e.staff_id=s.id WHERE official_email=$1 AND provisioned FOR UPDATE OF s',[email.toLowerCase()]);
 return staff;
}

export function authRoutes(app:FastifyInstance,pool:pg.Pool){
 const redirect=process.env.GOOGLE_REDIRECT_URI || base.origin+'/auth/google/callback';
 if(new URL(redirect).origin!==base.origin || new URL(redirect).pathname!=='/auth/google/callback')throw Error('Google redirect URI must match the configured origin and callback.');
 let provider:Promise<oidc.Configuration>|undefined;
 function config(){
   if(!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET)throw problem(503,'Institutional Google sign-in is awaiting configuration.');
   provider??=oidc.discovery(new URL('https://accounts.google.com'),process.env.GOOGLE_CLIENT_ID,process.env.GOOGLE_CLIENT_SECRET).catch(e=>{provider=undefined;throw e;});
   return provider;
 }
 const limits={config:{rateLimit:{max:15,timeWindow:'1 minute'}}};
 app.get('/auth/google/start',limits,async(_req,reply)=>{
   const cfg=await config(),state=oidc.randomState(),nonce=oidc.randomNonce(),verifier=oidc.randomPKCECodeVerifier(),browser=token();
   await pool.query("INSERT INTO oidc_attempts VALUES($1,$2,$3,$4,now()+interval '10 minutes')",[hash(state),hash(browser),nonce,verifier]);
   const params={redirect_uri:redirect,scope:'openid email profile',state,nonce,hd:'cmrit.ac.in',prompt:'select_account',code_challenge_method:'S256',code_challenge:await oidc.calculatePKCECodeChallenge(verifier)};
   return reply.setCookie('akus_oidc',browser,{...cookieOptions,maxAge:600}).redirect(oidc.buildAuthorizationUrl(cfg,params).href);
 });
 app.get('/auth/google/callback',limits,async(req,reply)=>{
   const url=new URL(req.url,base),state=url.searchParams.get('state'),browser=req.cookies.akus_oidc;
   reply.clearCookie('akus_oidc',cookieOptions);
   if(!state || !browser)return reply.redirect('/access-denied');
   const {rows:[attempt]}=await pool.query('DELETE FROM oidc_attempts WHERE state_hash=$1 AND browser_hash=$2 AND expires_at>now() RETURNING nonce,verifier',[hash(state),hash(browser)]);
   if(!attempt)return reply.redirect('/access-denied');
   let claims;
   try{const tokens=await oidc.authorizationCodeGrant(await config(),url,{expectedState:state,expectedNonce:attempt.nonce,pkceCodeVerifier:attempt.verifier,idTokenExpected:true});claims=tokens.claims();}
   catch{return denial(pool,req,reply,'OIDC_FAILED','/access-denied');}
   if(!claims || claims.hd!=='cmrit.ac.in' || claims.email_verified!==true || typeof claims.email!=='string' || !claims.email.toLowerCase().endsWith('@cmrit.ac.in'))return denial(pool,req,reply,'DOMAIN_DENIED','/access-denied');
   const {iss,sub,email}=claims;
   const session=token(), csrf=token();
   const ttl=Number(process.env.SESSION_TTL_HOURS||8);
   if(!Number.isFinite(ttl)||ttl<=0||ttl>168)throw problem(503,'Invalid session lifetime configuration.');
   const linked=await transaction(pool,async db=>{
     const staff=await eligibleRosterMember(db,email);
     if(!staff)return false;
     const {rows:identities}=await db.query('SELECT * FROM external_identities WHERE (issuer=$1 AND subject=$2) OR staff_id=$3',[iss,sub,staff.id]);
     if(identities.length && !(identities.length===1 && identities[0].staff_id===staff.id && identities[0].issuer===iss && identities[0].subject===sub))return false;
     if(!identities.length)await db.query('INSERT INTO external_identities(staff_id,issuer,subject,bound_email) VALUES($1,$2,$3,$4)',[staff.id,iss,sub,email]);
     if(req.cookies.akus_session)await db.query('UPDATE sessions SET revoked_at=now() WHERE token_hash=$1',[hash(req.cookies.akus_session)]);
     await db.query("INSERT INTO sessions(token_hash,staff_id,csrf,expires_at) VALUES($1,$2,$3,now()+$4*interval '1 hour')",[hash(session),staff.id,csrf,ttl]);
     await db.query("INSERT INTO authentication_events(staff_id,event,request_id) VALUES($1,'LOGIN',$2)",[staff.id,req.id]);
     return true;
   });
   if(!linked)return denial(pool,req,reply,'ROSTER_DENIED','/not-provisioned');
   return reply.setCookie('akus_session',session,{...cookieOptions,maxAge:ttl*3600}).redirect('/app/home');
 });
 app.post('/api/v1/auth/logout',async(req,reply)=>{
   await transaction(pool,async db=>{await identity(db,req);await db.query('UPDATE sessions SET revoked_at=now() WHERE token_hash=$1',[hash(req.cookies.akus_session!)]);});
   return reply.clearCookie('akus_session',cookieOptions).code(204).send();
 });
}
async function denial(pool:pg.Pool,req:FastifyRequest,reply:FastifyReply,event:string,destination:string){
 await pool.query('INSERT INTO authentication_events(event,request_id) VALUES($1,$2)',[event,req.id]);
 return reply.redirect(destination);
}
