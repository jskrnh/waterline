/* Account safety rules shared by the full app and Waterline Lite.

   1. PKCE sign-in. The default ("implicit") flow accepts any session put in the page address, so a crafted
      link could sign someone in to a stranger's account and sync their plan into it. With PKCE a sign-in
      only completes in the browser that asked for it.
   2. A plan on this device belongs to the account it last synced with (waterline:sync → uid).
      It is never uploaded to a different account. */
export const AUTH_OPTIONS={auth:{flowType:"pkce"}};

const PLAN="waterline:plan", SYNC="waterline:sync", BACKUPS="waterline:backups", LITE="waterline:lite";
const read=k=>{ try{ return JSON.parse(localStorage.getItem(k)||"null"); }catch(e){ return null; } };
const del=k=>{ try{ localStorage.removeItem(k); }catch(e){} };

/* the account this device's plan belongs to, or "" when it has never been synced */
export function planOwner(){ const s=read(SYNC); return s&&typeof s.uid==="string"?s.uid:""; }

/* Take one person's plan off the screen. Backups and Lite progress are set aside under their account id
   and come back when they sign in here again. */
export function setAside(uid){
  if(uid) for(const k of [BACKUPS,LITE]) try{
    const v=localStorage.getItem(k); if(v!==null){ localStorage.setItem(`${k}:${uid}`,v); localStorage.removeItem(k); }
  }catch(e){ return false; }                 // storage full: leave everything where it was
  del(PLAN); del(SYNC); return true;
}
export function bringBack(uid){
  const old=read(`${BACKUPS}:${uid}`), now=read(BACKUPS), lite=read(`${LITE}:${uid}`);
  try{
    if(Array.isArray(old)){
      const all=[...(Array.isArray(now)?now:[]),...old].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
      localStorage.setItem(BACKUPS,JSON.stringify(all.slice(0,40))); del(`${BACKUPS}:${uid}`); }
    if(lite){ localStorage.setItem(LITE,JSON.stringify(lite)); del(`${LITE}:${uid}`); }
  }catch(e){}
}
/* "Delete all my data" means every copy, including ones set aside for other sign-ins on this device */
export function eraseDevice(){
  try{ Object.keys(localStorage).filter(k=>[PLAN,SYNC,BACKUPS,LITE].some(p=>k===p||k.startsWith(p+":"))).forEach(del); }catch(e){}
}
/* Signing out has to work offline too: if the server can't be reached the session is still removed here. */
export async function endSession(sb,scope){
  let error=null; try{ ({error}=await sb.auth.signOut(scope?{scope}:undefined)); }catch(e){ error=e; }
  if(error) try{ Object.keys(localStorage).filter(k=>/^sb-.+-auth-token/.test(k)).forEach(del); }catch(e){}
  return !error;
}
/* Read before the client starts: did this page open from a sign-in link? */
export function cameFromLink(){
  const q=new URLSearchParams(location.search), h=new URLSearchParams(location.hash.slice(1));
  return q.has("code")||q.has("error_description")||h.has("access_token")||h.has("error_description");
}
export function cleanAddress(){
  const u=new URL(location.href); ["code","error","error_code","error_description"].forEach(k=>u.searchParams.delete(k));
  if(/(^#|&)(access_token|error_description)=/.test(u.hash)) u.hash="";
  history.replaceState(null,"",u.pathname+u.search+u.hash);
}
export const LINK_HELP="That sign-in link didn't work. Open it in the same browser you asked for it from, or request a new one.";

/* A plan can come from a file someone was sent, so it is never trusted to hold only what the app would write.
   Parts of it end up inside HTML attributes: ids become plain ids (the same cleaning everywhere, so links between
   items survive), and everything except a typed name loses the characters markup is made of. */
const IDS=new Set(["id","acct","to","activeId","baseId","wid"]);
const NAMES=new Set(["name","mainName"]);                  // typed by the person, and escaped wherever they are shown
const PLAIN=new Set(["start","end","date","first","by","anchor","cat","freq","type","kind","unit","dir","m","theme","target",...NAMES]);
export function cleanPlan(o,depth=0){
  if(!o||typeof o!=="object"||depth>12) return o;
  for(const k of Object.keys(o)){
    let v=o[k];
    if(v&&typeof v==="object"&&(IDS.has(k)||PLAIN.has(k))) v=o[k]="";       // a list or object where text belongs
    if(IDS.has(k)&&v!=null) o[k]=String(v).replace(/[^A-Za-z0-9_-]/g,"").slice(0,40);
    else if(typeof v==="string"&&!NAMES.has(k)) o[k]=v.replace(/[<>"'`&]/g,"");
    else if(v&&typeof v==="object") cleanPlan(v,depth+1);
  }
  return o;
}
