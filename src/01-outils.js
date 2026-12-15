/* ================= outils ================= */
const $=(s,r)=>(r||document).querySelector(s), $$=(s,r)=>[...(r||document).querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>dstr(new Date());
const okd=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const pD=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const ecart=(a,b)=>Math.round((pD(b)-pD(a))/864e5);
const fD=s=>okd(s)?pD(s).toLocaleDateString('fr-FR',{day:'numeric',month:'short'}):'';
const fAt=ms=>ms?new Date(ms).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
const hm=d=>pad(d.getHours())+'h'+pad(d.getMinutes());
const uid=()=>{const b=crypto.getRandomValues(new Uint8Array(5));return Date.now().toString(36)+Array.from(b,x=>x.toString(36).padStart(2,'0')).join('').slice(0,7)};
const pl=(n,a,b)=>n+' '+(n>1?b:a);
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const lsDel=k=>{try{localStorage.removeItem(k)}catch(e){}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S=v=>typeof v==='string'?v:v==null?'':String(v);
const N=(v,d)=>Number.isFinite(+v)&&v!==null&&v!==''?+v:(d||0);
const A=v=>Array.isArray(v)?v:[];
const slug=s=>S(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'tache';
const te=new TextEncoder(), td=new TextDecoder();
const u8b64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
const b64u8=s=>{const b=atob(s);const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
const b64url=s=>s.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64url=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return s};
async function kdf(pw,salt,iter){const base=await crypto.subtle.importKey('raw',te.encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:b64u8(salt),iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function chiffrer(key,str){const iv=rand(12);const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,te.encode(str)));return{iv:u8b64(iv),ct:u8b64(ct)}}
async function dechiffrer(key,o){return td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64u8(o.iv)},key,b64u8(o.ct)))}
const appareil=()=>window.matchMedia&&matchMedia('(pointer:coarse)').matches?'téléphone':'ordinateur';
const ghOwnerGuess=()=>/\.github\.io$/.test(location.hostname)?location.hostname.replace(/\.github\.io$/,''):'';

