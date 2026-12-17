// Small dependency-free server for owner accounts and persistent sale listings.
// Start with: node server.js
'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const root = __dirname;
const dbPath = path.join(root, 'data.json');
const sessions = new Map();
const sessionAge = 7 * 24 * 60 * 60 * 1000;
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
let database = {users:[],properties:[]};
let writeQueue = Promise.resolve();

async function readDatabase() {
  try { const parsed=JSON.parse(await fs.readFile(dbPath,'utf8')); return {users:Array.isArray(parsed.users)?parsed.users:[],properties:Array.isArray(parsed.properties)?parsed.properties:[]}; }
  catch(error) { if(error.code==='ENOENT') return {users:[],properties:[]}; throw error; }
}
function persist() {
  const snapshot=JSON.stringify(database,null,2);
  writeQueue=writeQueue.then(async()=>{const temp=`${dbPath}.${crypto.randomBytes(5).toString('hex')}.tmp`;await fs.writeFile(temp,snapshot,{mode:0o600});await fs.rename(temp,dbPath);});
  return writeQueue;
}
function send(res,status,payload,extra={}) {
  const body=JSON.stringify(payload);
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra});res.end(body);
}
function safeUser(user) { return {id:user.id,name:user.name,email:user.email}; }
function cookieOptions(req) { return `Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(sessionAge/1000)}${req.socket.encrypted?'; Secure':''}`; }
function getUser(req) {
  const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const i=x.indexOf('=');return [x.slice(0,i),x.slice(i+1)];}));
  const token=cookies.fieldwork_session;
  const session=token&&sessions.get(token);
  if(!session)return null;
  if(session.expires<Date.now()){sessions.delete(token);return null;}
  session.expires=Date.now()+sessionAge;
  return database.users.find(user=>user.id===session.userId)||null;
}
async function bodyJson(req) {
  let text='';
  for await(const chunk of req){text+=chunk;if(text.length>24000)throw Object.assign(new Error('Request is too large.'),{status:413});}
  try{return JSON.parse(text||'{}');}catch{return null;}
}
function clean(value,max=200) { return typeof value==='string'?value.trim().slice(0,max):''; }
function validOrigin(req) {
  const origin=req.headers.origin;
  if(!origin)return true;
  try { const parsed=new URL(origin); return parsed.host===req.headers.host && (parsed.protocol==='http:'||parsed.protocol==='https:'); } catch { return false; }
}
function signedIn(req,res) { const user=getUser(req);if(!user){send(res,401,{error:'Please create an account or sign in first.'});return null;}return user; }
async function apiRequest(req,res,url) {
  if(req.method==='GET'&&url.pathname==='/api/properties') return send(res,200,{properties:database.properties.map(({ownerId,...p})=>p)});
  if(req.method==='GET'&&url.pathname==='/api/me') { const user=getUser(req);return send(res,200,{user:user?safeUser(user):null}); }
  if(!validOrigin(req)) return send(res,403,{error:'Request origin not allowed.'});
  if(req.method==='GET'&&url.pathname==='/api/my-listings'||req.method==='POST'&&['/api/signup','/api/login','/api/logout','/api/my-listings'].includes(url.pathname)||req.method==='DELETE'&&url.pathname.startsWith('/api/my-listings/')) {
    const data=req.method==='DELETE'?{}:await bodyJson(req);
    if(!data)return send(res,400,{error:'Please submit valid form details.'});
    if(req.method==='POST'&&url.pathname==='/api/signup') {
      const name=clean(data.name,80),email=clean(data.email,254).toLowerCase(),password=typeof data.password==='string'?data.password:'';
      if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)||password.length<8||password.length>200)return send(res,400,{error:'Enter your name, a valid email, and a password of at least 8 characters.'});
      if(database.users.some(user=>user.email===email))return send(res,409,{error:'An account with this email already exists. Please sign in.'});
      const salt=crypto.randomBytes(16).toString('hex');const hash=await scrypt(password,salt,64);
      const user={id:crypto.randomUUID(),name,email,salt,passwordHash:hash.toString('hex'),createdAt:new Date().toISOString()};database.users.push(user);await persist();
      const token=crypto.randomBytes(32).toString('hex');sessions.set(token,{userId:user.id,expires:Date.now()+sessionAge});
      return send(res,201,safeUser(user),{'Set-Cookie':`fieldwork_session=${token}; ${cookieOptions(req)}`});
    }
    if(req.method==='POST'&&url.pathname==='/api/login') {
      const email=clean(data.email,254).toLowerCase(),password=typeof data.password==='string'?data.password:'';
      const user=database.users.find(item=>item.email===email);
      if(!user||!password||!(await scrypt(password,user.salt,64)).equals(Buffer.from(user.passwordHash,'hex')))return send(res,401,{error:'Email or password doesn’t match.'});
      const token=crypto.randomBytes(32).toString('hex');sessions.set(token,{userId:user.id,expires:Date.now()+sessionAge});
      return send(res,200,safeUser(user),{'Set-Cookie':`fieldwork_session=${token}; ${cookieOptions(req)}`});
    }
    if(req.method==='POST'&&url.pathname==='/api/logout') {
      const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('fieldwork_session='))?.slice('fieldwork_session='.length);if(token)sessions.delete(token);
      return send(res,200,{ok:true},{'Set-Cookie':'fieldwork_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'});
    }
    const user=signedIn(req,res);if(!user)return;
    if(req.method==='GET'&&url.pathname==='/api/my-listings')return send(res,200,{properties:database.properties.filter(p=>p.ownerId===user.id).map(({ownerId,...p})=>p)});
    if(req.method==='POST'&&url.pathname==='/api/my-listings') {
      const title=clean(data.title,90),price=clean(data.price,40),location=clean(data.location,90),image=clean(data.image,500);
      if(title.length<4||price.length<2||location.length<2)return send(res,400,{error:'Add a property title, asking price, and area.'});
      if(image){try{const parsed=new URL(image);if(parsed.protocol!=='https:')throw new Error();}catch{return send(res,400,{error:'Photo links must start with https://.'});}}
      const p={id:crypto.randomUUID(),type:'sale',status:'For sale',title,price,location,beds:clean(data.beds,30),baths:clean(data.baths,30),area:clean(data.area,40),image:image||'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=82',description:clean(data.description,700),ownerId:user.id,createdAt:new Date().toISOString()};
      database.properties.unshift(p);await persist();const {ownerId,...publicProperty}=p;return send(res,201,{property:publicProperty});
    }
    if(req.method==='DELETE'&&url.pathname.startsWith('/api/my-listings/')) {
      const id=decodeURIComponent(url.pathname.slice('/api/my-listings/'.length));const index=database.properties.findIndex(p=>p.id===id&&p.ownerId===user.id);
      if(index<0)return send(res,404,{error:'That listing was not found on your account.'});database.properties.splice(index,1);await persist();return send(res,200,{ok:true});
    }
  }
  return send(res,404,{error:'Not found.'});
}
async function handle(req,res) {
  try {
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/'))return await apiRequest(req,res,url);
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{'Allow':'GET, HEAD'});return res.end('Method not allowed');}
    let requested=decodeURIComponent(url.pathname);if(requested==='/')requested='/index.html';
    const full=path.resolve(root,`.${requested}`);
    if(!full.startsWith(root+path.sep))return send(res,403,{error:'Not allowed.'});
    const content=await fs.readFile(full);res.writeHead(200,{'Content-Type':mime[path.extname(full)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'});if(req.method==='HEAD')return res.end();res.end(content);
  } catch(error) {
    if(!res.headersSent)send(res,error.status||500,{error:error.status?error.message:'Something went wrong. Please try again.'});else res.destroy();
  }
}
(async()=>{database=await readDatabase();const port=Number(process.env.PORT)||8080;const host=process.env.HOST||'127.0.0.1';http.createServer(handle).listen(port,host,()=>console.log(`Fieldwork website running at http://${host}:${port}`));})().catch(error=>{console.error('Could not start the website:',error.message);process.exitCode=1;});
