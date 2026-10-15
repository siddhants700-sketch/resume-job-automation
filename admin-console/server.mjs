import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHmac, timingSafeEqual, randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const COOKIE='careerpilot_admin_session';
const AUTH_SELECT='SELECT id,email,password_hash,is_active,email_verified_at,signup_completed_at FROM "User" WHERE id=$1';
const PUBLIC_SELECT='id,email,full_name,role,is_active,created_at,email_verified_at';
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const fault=(status,message)=>Object.assign(new Error(message),{status});
export function validateEvent(body){
  const allowed=['eventId','userId','provider','model','inputTokens','outputTokens','costUsd','occurredAt','key'];
  if(!body||typeof body!=='object'||Object.keys(body).some(k=>!allowed.includes(k)))throw fault(400,'Invalid telemetry fields. Never send raw API keys.');
  for(const field of ['eventId','userId','provider','model'])if(typeof body[field]!=='string'||!body[field].trim()||body[field].length>200)throw fault(400,'Invalid event identity.');
  for(const field of ['inputTokens','outputTokens'])if(!Number.isSafeInteger(body[field])||body[field]<0)throw fault(400,'Invalid token counts.');
  if(body.costUsd!=null&&(!Number.isFinite(body.costUsd)||body.costUsd<0||body.costUsd>1e8))throw fault(400,'Invalid cost.');
  if(body.occurredAt!=null&&(!Number.isFinite(Date.parse(body.occurredAt))||Date.parse(body.occurredAt)>Date.now()+300000))throw fault(400,'Invalid event time.');
  if(body.key&&(!/^[a-f0-9]{64}$/.test(body.key.fingerprint)||typeof body.key.lastFour!=='string'||body.key.lastFour.length!==4||Object.keys(body.key).some(k=>!['fingerprint','lastFour'].includes(k))))throw fault(400,'Only a fingerprint and last four characters are accepted.');
  return body;
}
export function createApp({db,config,compare=bcrypt.compare,sendReset=async email=>{const r=await fetch('https://www.resumebuild.store/api/auth/forgot-password',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json'},body:JSON.stringify({email})});if(!r.ok)throw fault(502,'Password reset service failed.');const result=await r.json();if(result.resetDelivery!=='sent')throw fault(502,'Reset email was not sent. Check the website email configuration.');}}){
  const origin=new URL(config.origin).origin;
  const secure=origin.startsWith('https:');
  const allowedEmail=(config.email||'siddhants700@gmail.com').toLowerCase();
  const secret=config.secret;
  const attempts=new Map();const resetAttempts=new Map();
  const configured=Boolean(db&&secret&&secret.length>=32);
  const stamp=u=>createHmac('sha256',secret).update(u.password_hash).digest('hex');
  const sign=data=>createHmac('sha256',secret).update(data).digest('base64url');
  const cookie=(value,age)=>`${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure?'; Secure':''}`;
  async function tables(){const result=await db.query("SELECT to_regclass('careerpilot_admin_usage') IS NOT NULL AND to_regclass('careerpilot_admin_keys') IS NOT NULL AS available");return result.rows[0].available;}
  async function admin(req){
    if(!configured)throw fault(503,'Connect the CareerPilot database and configure the admin session secret first.');
    const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';
    const [data,signature,...extra]=token.split('.');
    if(extra.length||!data||!safeEqual(sign(data),signature))throw fault(401,'Sign in to continue.');
    let session;try{session=JSON.parse(Buffer.from(data,'base64url').toString());}catch{throw fault(401,'Sign in to continue.');}
    if(!Number.isFinite(session.exp)||session.exp<Date.now())throw fault(401,'Session expired. Sign in again.');
    const u=(await db.query(AUTH_SELECT,[session.id])).rows[0];
    if(!u||u.email.toLowerCase()!==allowedEmail||!u.is_active||!u.email_verified_at||!u.signup_completed_at||!safeEqual(stamp(u),session.stamp))throw fault(401,'Sign in to continue.');
    return u;
  }
  async function body(req){let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>16384)throw fault(413,'Request too large.');}try{return JSON.parse(text);}catch{throw fault(400,'Invalid JSON.');}}
  return http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const json=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
    try{
      const url=new URL(req.url,origin),p=url.pathname;
      if(req.method==='POST'&&p!=='/api/ingest'&&req.headers.origin!==origin)throw fault(403,'Request origin is not allowed.');
      if(req.method==='GET'&&p==='/api/setup')return json({configured,email:allowedEmail});
      if(req.method==='POST'&&p==='/api/login'){
        if(!configured)throw fault(503,'Database connection and admin session secret are not configured.');
        const now=Date.now(),address=req.socket.remoteAddress||'local';
        for(const[k,v]of attempts)if(v.until<now)attempts.delete(k);
        if(attempts.size>10000)throw fault(429,'Try again later.');
        const attempt=attempts.get(address)||{count:0,until:now+900000};if(attempt.count>=10)throw fault(429,'Too many login attempts. Try again in 15 minutes.');attempt.count++;attempts.set(address,attempt);
        const input=await body(req);
        if(typeof input.email!=='string'||input.email.trim().toLowerCase()!==allowedEmail||typeof input.password!=='string'||input.password.length>200)throw fault(401,'Invalid credentials or account not authorized.');
        const u=(await db.query('SELECT id,email,password_hash,is_active,email_verified_at,signup_completed_at FROM "User" WHERE lower(email)=$1',[allowedEmail])).rows[0];
        if(!u||!await compare(input.password,u.password_hash)||!u.is_active||!u.email_verified_at||!u.signup_completed_at)throw fault(401,'Invalid credentials or account not authorized.');
        attempts.delete(address);const data=Buffer.from(JSON.stringify({id:u.id,exp:now+3600000,stamp:stamp(u),nonce:randomBytes(16).toString('hex')})).toString('base64url');
        res.setHeader('Set-Cookie',cookie(`${data}.${sign(data)}`,3600));return json({ok:true});
      }
      if(req.method==='POST'&&p==='/api/logout'){res.setHeader('Set-Cookie',cookie('',0));return json({ok:true});}
      if(req.method==='POST'&&p==='/api/ingest'){
        if(!db||!config.ingestSecret||config.ingestSecret.length<32||!safeEqual(req.headers.authorization,`Bearer ${config.ingestSecret}`))throw fault(401,'Unauthorized.');
        const e=validateEvent(await body(req));if(!await tables())throw fault(503,'Telemetry tables have not been installed.');
        const client=await db.connect();try{await client.query('BEGIN');
          if(e.key){const key=await client.query('INSERT INTO careerpilot_admin_keys(fingerprint,user_id,provider,last_four) VALUES($1,$2,$3,$4) ON CONFLICT(fingerprint) DO UPDATE SET last_seen=now() WHERE careerpilot_admin_keys.user_id=EXCLUDED.user_id AND careerpilot_admin_keys.provider=EXCLUDED.provider RETURNING fingerprint',[e.key.fingerprint,e.userId,e.provider,e.key.lastFour]);if(!key.rowCount)throw fault(400,'Key ownership mismatch.');}
          await client.query('INSERT INTO careerpilot_admin_usage(provider,event_id,user_id,model,input_tokens,output_tokens,cost_usd,key_fingerprint,occurred_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9::timestamptz,now())) ON CONFLICT(provider,event_id) DO NOTHING',[e.provider,e.eventId,e.userId,e.model,e.inputTokens,e.outputTokens,e.costUsd??null,e.key?.fingerprint??null,e.occurredAt??null]);await client.query('COMMIT');
        }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}return json({ok:true});
      }
      if(p.startsWith('/api/')){
        const owner=await admin(req);
        const operation=p.match(/^\/api\/users\/([^/]+)\/(status|reset-email|activity)$/);
        if(operation){
          const id=decodeURIComponent(operation[1]),action=operation[2];
          if(action==='activity'&&req.method==='GET'){
            const applications=(await db.query('SELECT a.id,a.application_status,a.application_method,a.notes,a.created_at,a.submitted_at,j.company_name,j.job_title FROM "Application" a JOIN "JobListing" j ON j.id=a.job_listing_id WHERE a.user_id=$1 ORDER BY a.created_at DESC LIMIT 50',[id])).rows;
            const drafts=(await db.query('SELECT id,status,reason,missing_fields,created_at FROM "ApplicationDraft" WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50',[id])).rows;
            const audit=(await db.query('SELECT action,entity_type,entity_id,created_at FROM "AuditLog" WHERE user_id=$1 OR (entity_type IN ($2,$3) AND entity_id=$1) ORDER BY created_at DESC LIMIT 50',[id,'User','user'])).rows;
            return json({applications,drafts,audit});
          }
          if(req.method!=='POST')throw fault(405,'Method not allowed.');
          const input=await body(req);
          if(action==='reset-email'){
            const target=(await db.query('SELECT id,email,is_active FROM "User" WHERE id=$1',[id])).rows[0];
            if(!target)throw fault(404,'User not found.');
            if(!target.is_active)throw fault(400,'Reactivate the account before sending a reset email.');
            if(input.confirmEmail!==target.email)throw fault(400,'Confirm the recipient email.');
            const now=Date.now();for(const[k,until]of resetAttempts)if(until<=now)resetAttempts.delete(k);
            if(resetAttempts.has(id))throw fault(429,'Wait one minute before requesting another reset email.');
            resetAttempts.set(id,now+60000);await sendReset(target.email);
            await db.query('INSERT INTO "AuditLog" (id,user_id,action,entity_type,entity_id,metadata,created_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,now())',[randomUUID(),owner.id,'admin.reset_email_sent','User',id,'{}']);
            return json({ok:true,message:'Password-reset email sent to the user.'});
          }
          if(action==='status'){
            if(typeof input.active!=='boolean')throw fault(400,'Choose an active status.');
            if(id===owner.id)throw fault(403,'Your admin account is protected.');
            const client=await db.connect();try{
              await client.query('BEGIN');
              const target=(await client.query('SELECT id,email,role FROM "User" WHERE id=$1 FOR UPDATE',[id])).rows[0];
              if(!target)throw fault(404,'User not found.');
              if(target.email.toLowerCase()===allowedEmail||target.role==='master_admin')throw fault(403,'Admin accounts are protected.');
              await client.query('UPDATE "User" SET is_active=$2,updated_at=now() WHERE id=$1',[id,input.active]);
              await client.query('INSERT INTO "AuditLog" (id,user_id,action,entity_type,entity_id,metadata,created_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,now())',[randomUUID(),owner.id,input.active?'admin.user_reactivated':'admin.user_suspended','User',id,'{}']);
              await client.query('COMMIT');
            }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
            return json({ok:true});
          }
          throw fault(405,'Method not allowed.');
        }
        const deletion=p.match(/^\/api\/users\/([^/]+)\/delete$/);
        if(req.method==='POST'&&deletion){
          const id=decodeURIComponent(deletion[1]),input=await body(req);
          if(id===owner.id)throw fault(403,'You cannot delete your own admin account.');
          const client=await db.connect();
          try{
            await client.query('BEGIN');
            const target=(await client.query('SELECT id,email,role FROM "User" WHERE id=$1 FOR UPDATE',[id])).rows[0];
            if(!target)throw fault(404,'User not found.');
            if(target.email.toLowerCase()===allowedEmail||target.role==='master_admin')throw fault(403,'Admin accounts cannot be deleted here.');
            if(input.confirmEmail!==target.email)throw fault(400,'Enter the exact user email to confirm deletion.');
            await client.query('DELETE FROM "User" WHERE id=$1',[id]);
            await client.query('INSERT INTO "AuditLog" (id,user_id,action,entity_type,entity_id,metadata,created_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,now())',[randomUUID(),owner.id,'admin.user_deleted','User',id,JSON.stringify({source:'private_admin'})]);
            await client.query('COMMIT');
          }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
          return json({ok:true});
        }
        if(req.method!=='GET')throw fault(405,'Method not allowed.');
        if(p==='/api/me')return json({email:owner.email});
        if(p==='/api/users'){
          const search=(url.searchParams.get('q')||'').slice(0,200);const page=Math.max(0,Math.min(100000,Number.parseInt(url.searchParams.get('page')||'0')||0));
          const pattern='%'+search.replace(/[\\%_]/g,'\\$&')+'%';const params=[pattern];
          const filter=' WHERE email ILIKE $1 OR full_name ILIKE $1 OR id ILIKE $1';
          const count=(await db.query('SELECT count(*)::int AS total FROM "User"'+filter,params)).rows[0].total;
          const users=(await db.query(`SELECT ${PUBLIC_SELECT} FROM "User"${filter} ORDER BY created_at DESC,id LIMIT 50 OFFSET $2`,[pattern,page*50])).rows;
          return json({users,total:count,page,telemetryAvailable:await tables()});
        }
        if(p.startsWith('/api/users/')){
          const id=decodeURIComponent(p.slice('/api/users/'.length));const user=(await db.query(`SELECT ${PUBLIC_SELECT} FROM "User" WHERE id=$1`,[id])).rows[0];if(!user)throw fault(404,'User not found.');
          if(!await tables())return json({user,telemetryAvailable:false,usage:null,keys:[],events:[]});
          const usage=(await db.query('SELECT count(*)::int AS requests,COALESCE(sum(input_tokens),0)::text AS input_tokens,COALESCE(sum(output_tokens),0)::text AS output_tokens,sum(cost_usd)::text AS known_cost_usd,count(*) FILTER(WHERE cost_usd IS NULL)::int AS unpriced_requests,min(occurred_at) AS tracked_since FROM careerpilot_admin_usage WHERE user_id=$1',[id])).rows[0];
          const keys=(await db.query('SELECT provider,last_four,substring(fingerprint,1,12) AS fingerprint_id,first_seen,last_seen FROM careerpilot_admin_keys WHERE user_id=$1 ORDER BY last_seen DESC LIMIT 100',[id])).rows;
          const events=(await db.query('SELECT provider,model,input_tokens::text,output_tokens::text,cost_usd::text,occurred_at FROM careerpilot_admin_usage WHERE user_id=$1 ORDER BY occurred_at DESC LIMIT 100',[id])).rows;
          return json({user,telemetryAvailable:true,usage,keys,events});
        }
        throw fault(404,'Not found.');
      }
      const file={'/':'index.html','/app.js':'app.js','/style.css':'style.css'}[p];if(req.method!=='GET'||!file)throw fault(404,'Not found.');
      const data=await readFile(new URL(`./public/${file}`,import.meta.url));res.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});res.end(data);
    }catch(error){if(!res.headersSent)json({error:error.status?error.message:'Service unavailable. Check the database configuration.'},error.status||503);else res.end();}
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||4310);const db=process.env.DATABASE_URL?new pg.Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:5000,statement_timeout:10000}):null;
  const app=createApp({db,config:{origin:process.env.ADMIN_ORIGIN||`http://127.0.0.1:${port}`,email:process.env.ADMIN_EMAIL,secret:process.env.ADMIN_SESSION_SECRET,ingestSecret:process.env.ADMIN_INGEST_SECRET}});
  app.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(`CareerPilot Admin listening on port ${port}. Database ${db?'configured':'not configured'}.`));
}
