/* ============================================================
   1. CONFIG — lives in config.js so an index.html update
   never wipes your Supabase keys.
   ============================================================ */
import { AUTH_OPTIONS, planOwner, setAside, bringBack, eraseDevice, endSession, cameFromLink, cleanAddress, LINK_HELP, cleanPlan } from "./account.js";
const fromLink=cameFromLink();
let SUPABASE_URL="", SUPABASE_ANON_KEY="", configFound=false;
try{
  const cfg=await import("./config.js");
  SUPABASE_URL=cfg.SUPABASE_URL||""; SUPABASE_ANON_KEY=cfg.SUPABASE_ANON_KEY||"";
  configFound=true;
}catch(err){ /* device-only */ }
let sb=null, user=null;
if(SUPABASE_URL&&SUPABASE_ANON_KEY){
  try{
    const{createClient}=await import("/vendor/supabase-js-2.118.0.js");
    sb=createClient(SUPABASE_URL,SUPABASE_ANON_KEY,AUTH_OPTIONS);
  }catch(err){ console.error("Waterline: Supabase client failed to load.",err); }
}

/* ============================================================
   2. STORE
   ============================================================ */
const KEY="waterline:plan";
const local=(()=>{
  let mem={}, ok=true;
  try{ localStorage.setItem("__t","1"); localStorage.removeItem("__t"); }catch(e){ ok=false; }
  return{ get(k){ try{ return ok?localStorage.getItem(k):(mem[k]??null); }catch(e){ return mem[k]??null; } },
    set(k,v){ try{ ok?localStorage.setItem(k,v):(mem[k]=v); }catch(e){ mem[k]=v; } },
    del(k){ try{ ok&&localStorage.removeItem(k); }catch(e){} delete mem[k]; } };
})();

/* ============================================================
   3. HELPERS
   ============================================================ */
const FREQS=[["weekly","Weekly"],["biweekly","Bi-Weekly"],["monthly","Monthly"],["quarterly","Every 3 months"],["yearly","Yearly"]];
const BLEN={weekly:7,biweekly:14};       // spending-money period lengths, in days
const CATS=[["","No category"],["need","Need"],["want","Want"],["debt","Debt payment"]];
const CATLABEL={need:"Need",want:"Want",debt:"Debt payment",save:"Saving","":"Uncategorised"};
const iso=d=>{const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10)};
const parseD=s=>{const[a,b,c]=String(s).split("-").map(Number);return new Date(a,(b||1)-1,c||1)};
const money=n=>{const r=Math.round(Number.isFinite(+n)?+n:0);return (r<0?"-":"")+"$"+Math.abs(r).toLocaleString("en-CA",{minimumFractionDigits:0,maximumFractionDigits:0});};
const money2=n=>{const r=Math.round((Number.isFinite(+n)?+n:0)*100)/100;return (r<0?"-":"")+"$"+Math.abs(r).toLocaleString("en-CA",{minimumFractionDigits:2,maximumFractionDigits:2});};
const plural=(n,w)=>`${n} ${w}${n===1?"":"s"}`;
const dLabel=d=>d.toLocaleDateString("en-CA",{month:"short",day:"numeric"});
const dLong=d=>d.toLocaleDateString("en-CA",{weekday:"long",month:"long",day:"numeric"});
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const id=()=>Math.random().toString(36).slice(2,9);
const $=s=>document.getElementById(s);
function safely(fn){ try{ fn(); }catch(err){ console.error("Waterline:",err); } }
/* ---- High-craft transitions (3.14.0), adapted from Transitions.dev ---- */
const cssMs=(name,fb)=>{ const v=parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)); return Number.isFinite(v)?v:fb; };
/* Transitions.dev — Number pop-in. A changed value re-enters digit by digit; the first paint and an unchanged value don't move. */
function popNumber(el,text){
  if(!el) return;
  if(el.dataset.val===text) return;
  const first=el.dataset.val===undefined; el.dataset.val=text;
  el.classList.add("t-digit-group"); el.classList.remove("is-animating");
  el.setAttribute("aria-label",text);
  const chars=[...text];
  el.replaceChildren(...chars.map((ch,i)=>{ const sp=document.createElement("span"); sp.className="t-digit"; sp.textContent=ch; sp.setAttribute("aria-hidden","true");
    if(i===chars.length-2) sp.dataset.stagger="1"; else if(i===chars.length-1) sp.dataset.stagger="2"; return sp; }));
  if(first||!el.offsetParent) return;
  void el.offsetWidth; el.classList.add("is-animating");
}
/* Transitions.dev — Text states swap: the old label exits up with blur, the new one enters from below. */
function swapText(el,next){
  if(!el) return;
  const target=el._swapTo!=null?el._swapTo:el.textContent;
  if(target===next) return;
  clearTimeout(el._swapT);
  if(!el.offsetParent){ el.textContent=next; el._swapTo=null; el.classList.remove("is-exit","is-enter-start"); return; }
  el._swapTo=next; el.classList.add("is-exit");
  el._swapT=setTimeout(()=>{ el.textContent=el._swapTo; el._swapTo=null; el.classList.remove("is-exit"); el.classList.add("is-enter-start");
    void el.offsetHeight; el.classList.remove("is-enter-start"); },cssMs("--text-swap-dur",150));
}
/* Transitions.dev — Error state shake: shake a field, tint its border, and let the tint fade after a few seconds. */
function shakeField(input){
  if(!input) return;
  input.classList.add("t-input","is-error"); input.classList.remove("is-shaking"); void input.offsetWidth; input.classList.add("is-shaking");
  const shakeMs=cssMs("--shake-dur-a",80)*2+cssMs("--shake-dur-b",60)*2;
  setTimeout(()=>input.classList.remove("is-shaking"),shakeMs+20);
  clearTimeout(input._revertT);
  input._revertT=setTimeout(()=>input.classList.remove("is-error"),shakeMs+cssMs("--revert-hold",3000));
  if(!input._clears){ input._clears=true; input.addEventListener("input",()=>{ clearTimeout(input._revertT); input.classList.remove("is-error"); }); }
  input.focus({preventScroll:true});
}

let doc=null, state=null, horizon=180, horizonM=6, ledgerRows=40, route="overview", ledgerView="cal", calMonth=null;

/* ============================================================
   4. MODEL
   ============================================================ */
function seedState(){
  const t=new Date(); t.setHours(0,0,0,0);
  const on=n=>{const d=new Date(t); d.setDate(d.getDate()+n); return iso(d)};
  return{ id:id(), name:"Current plan", balance:1500, start:iso(t),
    inflow:[{id:id(),name:"Paycheque",amount:2100,freq:"biweekly",start:on(4),cat:""}],
    outflow:[
      {id:id(),name:"Rent",amount:1700,freq:"monthly",start:on(10),cat:"need"},
      {id:id(),name:"Car payment",amount:159,freq:"biweekly",start:on(2),cat:"need"},
      {id:id(),name:"Insurance",amount:300,freq:"monthly",start:on(16),cat:"need"},
      {id:id(),name:"Phone and internet",amount:150,freq:"monthly",start:on(12),cat:"need"},
      {id:id(),name:"Groceries",amount:120,freq:"weekly",start:on(1),cat:"need"},
      {id:id(),name:"Takeout",amount:60,freq:"weekly",start:on(3),cat:"want"},
      {id:id(),name:"Card minimums",amount:175,freq:"monthly",start:on(8),cat:"debt"}
    ],
    oneoffs:[{id:id(),name:"Car repair",amount:450,date:on(26),dir:"out",cat:"need"}] };
}
function baseDoc(sc,debts){
  return{ scenarios:[sc], activeId:sc.id, baseId:sc.id, compare:false,
    debts:debts||[], loans:[], split:{need:70,want:20,save:10}, payoffMonths:36, seen:false, theme:"system", seedSet:true,
    debtPlan:{on:false,start:"",replace:true}, wealth:wealthDefaults(),
    budget:{period:"weekly",buffer:100,anchor:""}, spends:[] };
}
function seedDoc(){
  const d=baseDoc(seedState(),[
    {id:id(),name:"Credit card",balance:1800,apr:21.99,minimum:50},
    {id:id(),name:"Personal loan",balance:4200,apr:12.5,minimum:125}]);
  d.wealth=sampleWealth(); return d;
}
function emptyDoc(){
  const t=new Date(); t.setHours(0,0,0,0);
  const d=baseDoc({id:id(),name:"Current plan",balance:0,start:iso(t),inflow:[],outflow:[],oneoffs:[]},[]);
  d.seedSet=false;      // a blank plan opens with the starting balance card showing
  return d;
}
/* Accepts every earlier saved shape and lifts it forward. */
function normalise(raw){
  if(!raw||typeof raw!=="object") return null;
  cleanPlan(raw);                                 // before anything reads it
  let d;
  if(Array.isArray(raw.scenarios)&&raw.scenarios.length) d=raw;
  else{
    const sc={id:id(),name:"Current plan",balance:raw.balance??0,start:raw.start||iso(new Date()),
      inflow:Array.isArray(raw.inflow)?raw.inflow:[],outflow:Array.isArray(raw.outflow)?raw.outflow:[],oneoffs:[]};
    d={scenarios:[sc],activeId:sc.id,baseId:sc.id,compare:false};
  }
  d.scenarios.forEach(sc=>{
    if(!sc.id)sc.id=id(); if(!sc.name)sc.name="Plan";
    if(!/^\d{4}-\d{2}-\d{2}$/.test(sc.start||"")) sc.start=iso(new Date());
    ["inflow","outflow","oneoffs"].forEach(k=>{ if(!Array.isArray(sc[k])) sc[k]=[]; });
    ["inflow","outflow"].forEach(k=>{
      const keep=[];
      sc[k].forEach(it=>{
        if(!it.id) it.id=id();
        if(it.cat===undefined) it.cat="";
        if(typeof it.end!=="string") it.end="";
        if(it.cat==="save") it.cat="debt";      /* savings is computed now, not a category */
        if(it.freq==="once"){
          sc.oneoffs.push({id:id(),name:it.name||"One-off",amount:Math.abs(+it.amount||0),
            date:it.start||sc.start,dir:k==="inflow"?"in":"out",cat:it.cat||""});
        } else keep.push(it);
      });
      sc[k]=keep;
    });
    sc.oneoffs.forEach(o=>{ if(!o.id)o.id=id(); if(o.cat===undefined)o.cat="";
      if(o.cat==="save")o.cat="debt"; if(!o.dir)o.dir="out"; });
    if(!Array.isArray(sc.accounts)) sc.accounts=[];
    sc.accounts.forEach(a=>{ if(!a.id)a.id=id(); if(a.type!=="card")a.type="bank"; });
    if(typeof sc.mainName!=="string") sc.mainName="";
    const known=new Set(["main",...sc.accounts.map(a=>a.id)]);     // drop links to accounts that no longer exist
    [...sc.inflow,...sc.outflow,...sc.oneoffs].forEach(it=>{ if(it.acct&&!known.has(it.acct)) it.acct=""; if(it.to&&!known.has(it.to)) it.to=""; });
  });
  const ids=d.scenarios.map(x=>x.id);
  if(!ids.includes(d.activeId)) d.activeId=ids[0];
  if(!ids.includes(d.baseId)) d.baseId=ids[0];
  d.compare=!!d.compare;
  if(!Array.isArray(d.debts)) d.debts=[];
  d.debts.forEach(x=>{ if(!x.id)x.id=id(); });
  if(!Array.isArray(d.loans)) d.loans=[];
  d.loans.forEach(L=>{ if(!L.id)L.id=id(); if(L.kind!=="card")L.kind="loan"; if(typeof L.fc!=="boolean")L.fc=true;
    if(!LFREQ[L.freq])L.freq="monthly"; if(L.unit!=="m")L.unit="y"; if(typeof L.acct!=="string")L.acct=""; });
  if(!d.split||typeof d.split!=="object") d.split={need:70,want:20,save:10};
  ["need","want","save"].forEach(k=>{ if(typeof d.split[k]!=="number") d.split[k]={need:70,want:20,save:10}[k]; });
  if(typeof d.payoffMonths!=="number") d.payoffMonths=36;
  if(!d.debtPlan||typeof d.debtPlan!=="object") d.debtPlan={on:false,start:"",replace:true};
  d.wealth=wealthDefaults(d.wealth);
  d.debtPlan.on=!!d.debtPlan.on; if(typeof d.debtPlan.replace!=="boolean") d.debtPlan.replace=true;
  if(typeof d.debtPlan.start!=="string") d.debtPlan.start="";
  /* spending money: a weekly or bi-weekly allowance, and the extra spending logged against it */
  if(!d.budget||typeof d.budget!=="object") d.budget={};
  if(!BLEN[d.budget.period]) d.budget.period="weekly";
  if(typeof d.budget.buffer!=="number"||!(d.budget.buffer>=0)) d.budget.buffer=100;
  if(typeof d.budget.anchor!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d.budget.anchor)) d.budget.anchor="";
  d.spends=(Array.isArray(d.spends)?d.spends:[]).filter(x=>x&&typeof x==="object"&&/^\d{4}-\d{2}-\d{2}$/.test(x.date||""));
  d.spends.forEach(x=>{ if(!x.id)x.id=id(); x.amount=Math.abs(+x.amount||0); x.name=typeof x.name==="string"?x.name.slice(0,80):""; });
  d.seen=!!d.seen;
  /* plans saved before the pill existed: treat the balance as set once anything has been entered */
  if(typeof d.seedSet!=="boolean") d.seedSet=hasEntries(d)||d.scenarios.some(sc=>(+sc.balance||0)!==0);
  if(!["system","light","dark"].includes(d.theme)) d.theme="system";
  return d;
}
const byId=i=>doc.scenarios.find(x=>x.id===i);
function setActive(i){ doc.activeId=i; state=byId(i)||doc.scenarios[0]; }
const hasEntries=d=>!!d&&Array.isArray(d.scenarios)&&
  d.scenarios.some(sc=>(sc.inflow||[]).length+(sc.outflow||[]).length+(sc.oneoffs||[]).length>0);

/* ============================================================
   5. ENGINE
   ============================================================ */
function step(d,freq,dir){
  const n=new Date(d);
  if(freq==="weekly")n.setDate(n.getDate()+7*dir);
  else if(freq==="biweekly")n.setDate(n.getDate()+14*dir);
  else if(freq==="monthly"||freq==="quarterly"||freq==="yearly"){       // month-end safe: Jan 31 + 1 month is Feb 28
    const k=(freq==="monthly"?1:freq==="quarterly"?3:12)*dir, day=n.getDate();
    n.setDate(1); n.setMonth(n.getMonth()+k); n.setDate(Math.min(day,new Date(n.getFullYear(),n.getMonth()+1,0).getDate())); }
  else n.setDate(n.getDate()+3650*dir);
  return n;
}
function occurrences(item,from,to){
  const out=[]; if(!item.start||!item.amount) return out;
  if(item.end){ const e=parseD(item.end); if(e<to) to=e; }   // nothing fires after the end date
  const anchor=parseD(item.start);
  const begin=anchor>from?anchor:from;
  if(item.freq==="weekly"||item.freq==="biweekly"){
    let d=new Date(anchor),i=0;
    while(d>begin&&i++<3000) d=step(d,item.freq,-1);
    i=0;
    while(d<=to&&i++<3000){ if(d>=begin) out.push(new Date(d)); d=step(d,item.freq,1); }
    return out;
  }
  const gap=item.freq==="monthly"?1:item.freq==="quarterly"?3:12;
  const day=anchor.getDate();
  const at=k=>{const y=anchor.getFullYear(),m=anchor.getMonth()+k*gap,dim=new Date(y,m+1,0).getDate();
    return new Date(y,m,Math.min(day,dim))};
  let k=Math.floor(((begin.getFullYear()*12+begin.getMonth())-(anchor.getFullYear()*12+anchor.getMonth()))/gap)-1;
  if(k<0)k=0;
  let i=0;
  while(i++<3000){ const d=at(k); if(d>to) break; if(d>=begin) out.push(d); k++; }
  return out;
}
/* Accounts. Every plan has one main account (its starting balance is sc.balance). Extra accounts
   are optional; an item belongs to the main account unless it says otherwise, and a bill with a
   "to" account is a transfer: it leaves one account and lands in the other, and isn't spending. */
const MAIN="main";
const acctOf=x=>x.acct||MAIN;
const accts=sc=>(sc||state).accounts||[];
const acctName=(a,sc)=>a===MAIN?((sc||state).mainName||"Main account"):((accts(sc).find(x=>x.id===a)||{}).name||"Account");
const isMove=it=>!!it.to&&it.to!==acctOf(it);
const flow=(it,kind,a)=>kind==="in"?(acctOf(it)===a?1:0):(acctOf(it)===a?-1:0)+(isMove(it)&&it.to===a?1:0);
function acctStart(sc,a){ if(a===MAIN) return +sc.balance||0;
  const x=accts(sc).find(y=>y.id===a); return !x?0:x.type==="card"?-(+x.balance||0):(+x.balance||0); }
/* An item whose end date is before the plan starts no longer costs anything each month. */
const ended=(it,start)=>!!it.end&&parseD(it.end)<parseD(start||(state&&state.start)||iso(new Date()));
const monthly=(it,start)=>ended(it,start)?0:({weekly:(+it.amount||0)*52/12,biweekly:(+it.amount||0)*26/12,
  monthly:+it.amount||0,quarterly:(+it.amount||0)/3,yearly:(+it.amount||0)/12}[it.freq]||0);

/* ============================================================
   5b. PAYOFF — one engine for the Debt page and the forecast.
   It walks the real calendar from the plan's first payment date:
   - a debt on the Debt page list accrues a month's interest and is paid its minimum on the plan date;
   - a loan or card from "Loans and cards" keeps its own payments on its own dates (interest per period);
   - whatever is left of the monthly budget after those goes, on the plan date, to the highest-rate debt
     still owing (the avalanche). A debt that clears frees its share for the next one.
   Everything the forecast shows for the plan comes from these events, so a loan stops exactly when it's paid.
   ============================================================ */
const PER_YEAR={monthly:12,biweekly:26,weekly:52};
function payoffSim(debts,pay,start,cap){
  cap=cap||600; start=start||parseD(nextFirst());
  const loanOf=id=>(doc.loans||[]).find(L=>L.id===id);
  const list=debts.map(d=>{
    const L=d.loan&&loanOf(d.id), a=L&&amortize(L);
    if(L&&a.rows.length&&!a.err){
      const day0=addDays(start,-1), rows=a.rows.filter(r=>r.date>=start), before=a.rows.filter(r=>r.date<start).pop();
      // interest runs by the day between payments: `t` is where it was last counted, `acc` what has built up since
      const gap=a.freq==="weekly"?7:a.freq==="biweekly"?14:30.44;
      const t=before?before.date:addDays(rows.length?rows[0].date:start,-gap);
      return{id:d.id,name:loanLabel(L),loan:true,kind:L.kind,apr:+L.apr||0,bal:loanLeft(L,day0),
        rp:(+L.apr||0)/100/a.ppy,pmt:a.pay,rows,ri:0,eq:+d.minimum||Math.round(a.pay*a.ppy/12*100)/100,t,acc:0,gap};   // the same monthly figure the Debt page shows
    }
    return{id:d.id,name:d.name||"Debt",loan:false,apr:+d.apr||0,bal:+d.balance||0,r:(+d.apr||0)/1200,min:+d.minimum||0};
  }).filter(d=>d.bal>0.005);
  if(!list.length) return{months:0,paid:0,interest:0,order:[],events:[],end:null};
  const owedAtStart=list.reduce((t,d)=>t+d.bal,0);
  const floor=list.reduce((t,d)=>t+(d.loan?d.eq:d.min),0);
  if(pay<floor-0.005) return null;
  const byRate=[...list].sort((x,y)=>y.apr-x.apr);
  const events=[], order=[]; let paid=0, month=0;
  const give=(d,amt,date,extra)=>{ amt=Math.round(Math.min(amt,d.bal)*100)/100; if(amt<=0.004) return 0;
    d.bal=Math.max(0,d.bal-amt); if(d.bal<0.005) d.bal=0; paid+=amt;
    events.push({date,id:d.id,name:d.name,amt,extra:!!extra,loan:d.loan,kind:d.kind}); return amt; };
  const at=i=>{ const y=start.getFullYear(), m=start.getMonth()+i, n=new Date(y,m+1,0).getDate(); return new Date(y,m,Math.min(start.getDate(),n)); };
  // a loan's interest up to `date`, as a share of its current payment period (a full period = one period's rate)
  const accrue=(d,date)=>{ const next=d.rows[d.ri], prev=d.ri>0?d.rows[d.ri-1].date:d.t0||d.t;
    const len=next?Math.max(1,(next.date-prev)/864e5):d.gap, days=Math.max(0,(date-d.t)/864e5);
    d.acc+=d.bal*d.rp*Math.min(days,len)/len; d.t=date; };
  list.forEach(d=>{ if(d.loan) d.t0=d.t; });
  while(month<cap){
    const d0=at(month), d1=at(month+1);
    // plan date: debt-list minimums, then the rest of the budget to the highest rate
    let left=pay;
    list.forEach(d=>{ if(d.loan) { if(d.bal>0) left-=d.eq; return; } if(d.bal<=0) return;
      d.bal*=1+d.r; left-=give(d,Math.min(d.min,d.bal),d0,false); });
    for(const d of byRate){ if(left<=0.005) break; if(d.bal<=0) continue;
      if(d.loan){ accrue(d,d0); const owe=d.bal+d.acc; if(left>=owe-0.005){ d.bal+=d.acc; d.acc=0; } }   // paying it off settles the interest too
      left-=give(d,left,d0,true); }
    // the loans' own payments that fall before the next plan date
    const due=[]; list.forEach(d=>{ if(!d.loan) return; for(let k=d.ri;k<d.rows.length&&d.rows[k].date<d1;k++) due.push([d.rows[k].date,d,k]); });
    due.sort((x,y)=>x[0]-y[0]).forEach(([date,d,k])=>{ d.ri=k; if(d.bal<=0){ d.ri=k+1; return; }
      accrue(d,date); d.bal+=d.acc; d.acc=0; d.ri=k+1;
      give(d,k===d.rows.length-1?d.bal:Math.min(d.pmt,d.bal),date,false); });
    month++;
    list.forEach(d=>{ if(d.bal<=0&&!d.done){ d.done=true; order.push({id:d.id,name:d.name,month}); } });
    if(list.every(d=>d.bal<=0)) break;
  }
  if(list.some(d=>d.bal>0)) return null;
  return{months:month,paid,interest:paid-owedAtStart,order,events,end:events.length?events[events.length-1].date:start};
}
function nextFirst(){ const t=new Date(); return iso(new Date(t.getFullYear(),t.getMonth()+1,1)); }
let planCache={key:"",val:null};
/* the plan as dated payments; force=true builds it even when it's switched off (for previews) */
const planSettings=()=>{ if(doc&&!doc.debtPlan) doc.debtPlan={on:false,start:"",replace:true}; return doc&&doc.debtPlan; };
function debtPlan(force){
  const dp=planSettings(); if(!dp||(!dp.on&&!force)) return null;
  const f=debtFacts(); if(!f.total) return null;
  const start=dp.start||nextFirst();
  const key=JSON.stringify([f.list.map(d=>[d.id,d.name,+d.balance,+d.apr,+d.minimum]),doc.loans,doc.payoffMonths,start,dp.replace]);
  if(planCache.key!==key){
    const a=parseD(start);
    const pay=Math.ceil(requiredMonthly(f.list,doc.payoffMonths,a)*100-1e-6)/100;   // whole cents, rounded up so it still finishes on time
    const run=payoffSim(f.list,pay,a,doc.payoffMonths+3);
    planCache={key,val:run&&run.events.length?{pay,events:run.events,months:run.months,start:a,end:run.end,replace:dp.replace!==false}:null};
  }
  return planCache.val;
}
const pausedByPlan=(it,plan)=>!!plan&&plan.replace&&it.cat==="debt";
/* the plan's i-th monthly date (0 = the first payment), month-end safe; i past the schedule = after it ends */
function planMonth(plan,i){ const a=plan.start, y=a.getFullYear(), m=a.getMonth()+i, dim=new Date(y,m+1,0).getDate();
  return new Date(y,m,Math.min(a.getDate(),dim)); }
/* After the debt is gone: the plan's monthly payment carried on into investing (Debt page, Invest view). */
const INV_TYPES=["savings","tfsa","rrsp","fhsa","resp","invest","crypto"];
const invList=()=>((doc&&doc.wealth&&doc.wealth.assets)||[]).filter(a=>INV_TYPES.includes(a.type));
function investSettings(){
  const w=doc.wealth; if(!w.invest||typeof w.invest!=="object") w.invest={};
  const v=w.invest; if(typeof v.after!=="boolean") v.after=true;
  if(typeof v.target!=="string") v.target=""; if(typeof v.years!=="number") v.years=10;
  return v;
}
function investTarget(){
  const v=investSettings(), L=invList();
  return L.find(a=>a.id===v.target)||L.find(a=>a.type==="tfsa")||L.find(a=>a.type!=="savings")||L[0]||null;
}
const invName=a=>a?((a.name||"").trim()||aType(a.type)[1]):"Investments";
function afterDebt(plan){
  plan=plan||debtPlan(); if(!plan||!doc.wealth||!investSettings().after) return null;
  const tg=investTarget();
  return{pay:plan.pay,from:planMonth(plan,plan.months),target:tg,label:`To ${invName(tg)}`};
}

/* ============================================================
   5c. LOANS AND CARDS — amortization schedules
   A loan (amount, rate, term) or a card (balance, rate, monthly payment) becomes a dated
   schedule. Its payments land in the forecast, and what's still owed today counts as a debt
   on the Debt page. While the debt plan is in the forecast, the plan pays these instead.
   ============================================================ */
const LFREQ={monthly:12,biweekly:26,weekly:52};
const LFREQS=[["monthly","Monthly"],["biweekly","Bi-Weekly"],["weekly","Weekly"]];
const r2=v=>Math.round(v*100)/100;
const today0=()=>{ const t=new Date(); t.setHours(0,0,0,0); return t; };
function loanDate(first,freq,k){                   // the k-th payment (0-based), month-end safe
  const a=parseD(first);
  if(freq!=="monthly"){ const d=new Date(a); d.setDate(d.getDate()+k*(freq==="weekly"?7:14)); return d; }
  const y=a.getFullYear(), m=a.getMonth()+k, dim=new Date(y,m+1,0).getDate();
  return new Date(y,m,Math.min(a.getDate(),dim));
}
const loanMonths=L=>Math.max(0,(+L.term||0)*(L.unit==="m"?1:12));
const loanLabel=L=>(L.name||"").trim()||(L.kind==="card"?"Credit card":"Loan");
const amCache=new Map();
function amortize(L){
  const key=JSON.stringify([L.kind,+L.amount||0,+L.apr||0,+L.term||0,L.unit,+L.payment||0,L.first,L.freq]);
  const hit=amCache.get(L.id); if(hit&&hit.key===key) return hit.val;
  const val=amortizeRaw(L); amCache.set(L.id,{key,val}); return val;
}
function amortizeRaw(L){
  const card=L.kind==="card", freq=card?"monthly":(LFREQ[L.freq]?L.freq:"monthly"), ppy=LFREQ[freq];
  const amt=+L.amount||0, r=Math.max(0,+L.apr||0)/100/ppy;
  const out={rows:[],pay:0,interest:0,paid:0,freq,ppy,err:"",end:null};
  if(amt<=0){ out.err="amount"; return out; }
  if(!L.first){ out.err="first"; return out; }
  let pay,n;
  if(card){
    pay=r2(+L.payment||0);
    if(pay<=0){ out.err="payment"; return out; }
    out.minInt=r2(amt*r);
    if(pay<=out.minInt+0.004){ out.err="low"; out.pay=pay; return out; }
    n=1200;                                         // 100 years: anything longer never really clears
  } else {
    n=Math.round(loanMonths(L)*ppy/12);
    if(n<1){ out.err="term"; return out; }
    pay=r>0?amt*r/(1-Math.pow(1+r,-n)):amt/n;
    pay=r2(pay);                                    // whole cents, as a lender quotes it; the last payment settles the rest
  }
  out.pay=pay;
  let bal=amt;
  for(let k=0;k<n&&bal>0.005;k++){
    const int=r2(bal*r);
    let p=pay;
    if(p>=bal+int-0.005||(!card&&k===n-1)) p=r2(bal+int);   // the last payment is whatever is left
    const prin=r2(p-int); bal=Math.max(0,r2(bal-prin));
    out.rows.push({n:k+1,date:loanDate(L.first,freq,k),pay:p,int,prin,bal});
    out.interest+=int; out.paid+=p;
  }
  if(bal>0.005) out.err="long";
  out.interest=r2(out.interest); out.paid=r2(out.paid);
  if(out.rows.length) out.end=out.rows[out.rows.length-1].date;
  return out;
}
/* what's still owed on a date: the balance after the last payment made by then */
function loanLeft(L,at){
  const a=amortize(L); let left=+L.amount||0;
  for(const rw of a.rows){ if(rw.date<=at) left=rw.bal; else break; }
  return left;
}
/* each loan and card as a debt, so totals, the payoff planner, Wealth and the Report include them */
function loanDebts(){
  const t=today0();
  return (doc.loans||[]).map(L=>{ const a=amortize(L);
    return{id:L.id,name:loanLabel(L),balance:r2(loanLeft(L,t)),apr:+L.apr||0,
      minimum:r2((a.pay||+L.payment||0)*(a.ppy||12)/12),loan:true}; });
}
/* the payments a scenario's forecast should carry; none while the debt plan is paying them */
const loanAcct=(L,sc)=>L.acct&&accts(sc).some(x=>x.id===L.acct&&x.type!=="card")?L.acct:MAIN;
function loanMonthly(sc){
  if(debtPlan()) return 0;
  const from=parseD(sc.start);
  return (doc.loans||[]).reduce((s,L)=>{ if(!L.fc) return s; const a=amortize(L);
    return a.end&&a.end>=from?s+a.pay*a.ppy/12:s; },0);
}

function project(sc,opt){
  sc=sc||state; opt=opt||{}; const A=opt.account||MAIN;     // every page shows the main account unless asked
  const plan=opt.plan==="none"||A!==MAIN?null:debtPlan(opt.plan==="force");
  const planRuns=opt.plan==="none"?false:!!debtPlan(opt.plan==="force");   // it pays the loans and cards too
  const from=parseD(sc.start), to=new Date(from); to.setDate(to.getDate()+horizon);
  const map=new Map();
  const push=(d,name,amt,oid,cat,freq,sid)=>{
    const k=iso(d);
    if(!map.has(k)) map.set(k,{date:new Date(d),items:[],delta:0});
    const e=map.get(k); e.items.push(sid?{name,amt,oid,cat:cat||"",freq,sid}:{name,amt,oid,cat:cat||"",freq}); e.delta+=amt;
  };
  sc.inflow.forEach(it=>{ const k=flow(it,"in",A); if(k)
    occurrences(it,from,to).forEach(d=>push(d,it.name||"Income",k*(+it.amount||0),null,it.cat,it.freq)); });
  sc.outflow.forEach(it=>{ if(pausedByPlan(it,plan)) return;   // the plan already pays these debts
    const k=flow(it,"out",A); if(k)
    occurrences(it,from,to).forEach(d=>push(d,it.name||"Bill",k*(+it.amount||0),null,it.cat,it.freq)); });
  if(plan) plan.events.forEach(e=>{ if(e.date<from||e.date>to) return;
    push(e.date,e.extra&&e.loan?`${e.name} (extra)`:e.name,-e.amt,null,"debt",e.loan&&!e.extra?(e.kind==="card"?"card":"loan"):"plan"); });
  /* once the plan has cleared every debt, the same payment keeps going out, into investing */
  const aft=plan?afterDebt(plan):null;
  if(aft) for(let i=plan.months;i<plan.months+1200;i++){
    const d=planMonth(plan,i); if(d>to) break; if(d>=from) push(d,aft.label,-aft.pay,null,"save","invest");
  }
  const planAt=planRuns?debtPlan(opt.plan==="force"):null;
  (doc.loans||[]).forEach(L=>{ if(!L.fc||loanAcct(L,sc)!==A) return;
    amortize(L).rows.forEach(rw=>{ if(planAt&&rw.date>=planAt.start) return;   // from then on the plan schedules it
      if(rw.date>=from&&rw.date<=to) push(rw.date,loanLabel(L),-rw.pay,null,"debt",L.kind==="card"?"card":"loan"); });
  });
  (sc.oneoffs||[]).forEach(o=>{
    if(!o.date||!o.amount||acctOf(o)!==A) return;
    const d=parseD(o.date); if(d<from||d>to) return;
    push(d,o.name||"One-off",(o.dir==="in"?1:-1)*Math.abs(+o.amount||0),o.id,o.cat);
  });
  /* spending logged on the Overview's Spending money card: real money gone, so every plan carries it */
  if(A===MAIN) (doc.spends||[]).forEach(x=>{
    if(!x.date||!x.amount) return;
    const d=parseD(x.date); if(d<from||d>to||(opt.skip&&d>=opt.skip[0]&&d<=opt.skip[1])) return;
    push(d,x.name||"Spending",-Math.abs(+x.amount||0),null,"want","spend",x.id);
  });
  const days=[...map.values()].sort((a,b)=>a.date-b.date);
  let bal=acctStart(sc,A);
  const series=[{date:new Date(from),bal,items:[],delta:0}];
  let low={bal,date:new Date(from)}, under=0, firstUnder=bal<0?new Date(from):null;
  days.forEach(d=>{ if(d.date<from) return; bal+=d.delta;
    series.push({date:d.date,bal,items:d.items,delta:d.delta});
    if(bal<0&&!firstUnder) firstUnder=d.date;
    if(bal<low.bal) low={bal,date:d.date}; });
  for(let i=0;i<series.length;i++){
    if(series[i].bal<0){ const nxt=i+1<series.length?series[i+1].date:to;
      under+=Math.max(0,Math.round((nxt-series[i].date)/864e5)); }
  }
  return{series,low,under,from,to,firstUnder};
}
/* every calendar day, with the balance carried through quiet days */
function dayMap(p){
  const moves=new Map();
  p.series.forEach(s=>{ if(s.items.length) moves.set(iso(s.date),s); });
  const out=new Map();
  let bal=p.series[0].bal;
  const d=new Date(p.from);
  while(d<=p.to){
    const k=iso(d), m=moves.get(k);
    if(m) bal=m.bal;
    out.set(k,{bal,delta:m?m.delta:0,items:m?m.items:[]});
    d.setDate(d.getDate()+1);
  }
  return out;
}

/* ============================================================
   6. CHART
   ============================================================ */
function cssVar(n){ return getComputedStyle(document.documentElement).getPropertyValue(n).trim()||"#86868b"; }
function stepPath(s,X,Y,t1){
  let d=`M ${X(s[0].date.getTime())} ${Y(s[0].bal)}`;
  for(let i=1;i<s.length;i++) d+=` L ${X(s[i].date.getTime())} ${Y(s[i-1].bal)} L ${X(s[i].date.getTime())} ${Y(s[i].bal)}`;
  return d+` L ${X(t1)} ${Y(s[s.length-1].bal)}`;
}
/* The balance just after time t (carried forward through quiet days). */
function balanceAt(series,t){
  let bal=series[0].bal;
  for(const d of series){ if(d.date.getTime()<=t) bal=d.bal; else break; }
  return bal;
}
/* Only the part of a series inside [t0,t1], with the balance carried in at t0. */
function windowSeries(series,t0,t1){
  const out=[{date:new Date(t0),bal:balanceAt(series,t0),items:[],delta:0}];
  series.forEach(d=>{ const t=d.date.getTime(); if(t>t0&&t<=t1) out.push(d); });
  return out;
}
/* opt (for the zoom window): {t0, t1, h, sel} — a visible range in ms, a height, a selected time. */
function drawChart(target,p,gp,opt){
  const svg=$(target);
  if(!svg) return;
  if(!p||!p.series||p.series.length<2){ svg.innerHTML=""; return; }
  const t0=opt?opt.t0:p.from.getTime(), t1=opt?opt.t1:p.to.getTime();
  const s=opt?windowSeries(p.series,t0,t1):p.series;
  const gs=gp&&gp.series.length>1?(opt?windowSeries(gp.series,t0,t1):gp.series):null;
  /* Draw at the size the chart is actually shown, so text keeps its shape on every screen. */
  const W=Math.max(280,Math.round(svg.getBoundingClientRect().width||svg.parentNode.clientWidth||960));
  const narrow=W<560;
  const H=opt&&opt.h?opt.h:(narrow?Math.round(Math.min(320,Math.max(230,W*0.78))):Math.round(Math.min(340,Math.max(260,W*0.31))));
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`); svg.setAttribute("preserveAspectRatio","xMidYMid meet");
  svg.style.height=H+"px";
  const FS=narrow?11:12, FB=narrow?13:14;
  const PR=narrow?10:16, PT=narrow?24:20, PB=24;
  const vals=s.map(d=>d.bal).concat(gs?gs.map(d=>d.bal):[]);
  let lo=Math.min(0,...vals), hi=Math.max(0,...vals);
  const pad=(hi-lo)*.12||100; lo-=pad; hi+=pad;
  const widest=Math.max(money(Math.round(lo)).length,money(Math.round(hi)).length);
  const PL=Math.round(widest*FS*0.6)+14;
  const faint=cssVar("--ink-faint"), inkc=cssVar("--ink"), hair=cssVar("--hair"),
        acc=cssVar("--accent"), sig=cssVar("--signal"), panel=cssVar("--panel");
  const X=t=>PL+((t-t0)/(t1-t0))*(W-PL-PR);
  const Y=v=>PT+(1-(v-lo)/(hi-lo))*(H-PT-PB);
  svg._geo={PL,PR,W,H,PT,PB,t0,t1};                 // for turning a tap into a date
  const zeroY=Y(0);
  const dPath=stepPath(s,X,Y,t1);
  const fill=dPath+` L ${X(t1)} ${zeroY} L ${X(t0)} ${zeroY} Z`;
  const gLowIn=gp&&gp.low.date.getTime()>=t0&&gp.low.date.getTime()<=t1;
  const ghost=gs
    ? `<path d="${stepPath(gs,X,Y,t1)}" fill="none" stroke="${faint}" stroke-width="1.8" stroke-dasharray="5 4" stroke-linejoin="round"/>
       ${gLowIn?`<circle cx="${X(gp.low.date.getTime())}" cy="${Y(gp.low.bal)}" r="4" fill="none" stroke="${faint}" stroke-width="1.8"/>`:""}`:"";
  /* ticks: months for long ranges, days or weeks when zoomed in; labels thinned so they never collide */
  const spanDays=(t1-t0)/864e5, plotW=W-PL-PR;
  let grid="";
  if(spanDays>62){
    const every=Math.max(1,Math.ceil((FS*2.6+8)/(plotW/(spanDays/30.44))));
    const st=new Date(t0); let cur=new Date(st.getFullYear(),st.getMonth()+1,1), mi=0;
    while(cur.getTime()<t1){
      const x=X(cur.getTime());
      grid+=`<line x1="${x}" y1="${PT}" x2="${x}" y2="${H-PB}" stroke="${hair}" stroke-width="1"/>`;
      if(mi%every===0&&x<W-PR-FS*1.6&&x>PL+FS*1.6){
        const lab=cur.toLocaleDateString("en-CA",{month:"short"})+(cur.getMonth()===0&&every<3?" ’"+String(cur.getFullYear()).slice(2):"");
        grid+=`<text x="${x}" y="${H-8}" text-anchor="middle" font-size="${FS}" fill="${faint}">${lab}</text>`;
      }
      cur=new Date(cur.getFullYear(),cur.getMonth()+1,1); mi++;
    }
  } else {
    const need=FS*3.6+10, perDay=plotW/spanDays;
    const step=[1,2,7,14,28].find(n=>n*perDay>=need)||28;
    const st=new Date(t0); let cur=new Date(st.getFullYear(),st.getMonth(),st.getDate()+1);
    if(step>=7){ while(cur.getDay()!==1) cur.setDate(cur.getDate()+1); }   // weeks start on Monday
    let k=0;
    while(cur.getTime()<t1){
      const x=X(cur.getTime());
      if(k%step===0){
        grid+=`<line x1="${x}" y1="${PT}" x2="${x}" y2="${H-PB}" stroke="${hair}" stroke-width="1"/>`;
        if(x<W-PR-FS*2&&x>PL+FS*2) grid+=`<text x="${x}" y="${H-8}" text-anchor="middle" font-size="${FS}" fill="${faint}">${dLabel(cur)}</text>`;
      }
      cur.setDate(cur.getDate()+1); k++;
    }
  }
  let yl=""; [hi,(hi+lo)/2,lo].forEach(v=>{
    yl+=`<text x="${PL-9}" y="${Y(v)+4}" text-anchor="end" font-size="${FS}" fill="${faint}">${money(Math.round(v))}</text>`; });
  /* lowest point (when it's in view) */
  let lowSvg="";
  const lowT=p.low.date.getTime();
  if(lowT>=t0&&lowT<=t1){
    const lx=X(lowT), ly=Y(p.low.bal);
    const amtTxt=money(Math.round(p.low.bal)), dateTxt=dLabel(p.low.date);
    const bw=Math.max(amtTxt.length*FB*0.6,dateTxt.length*FS*0.58)+6, bh=FB+FS+8;
    const pts=[]; for(let i=1;i<s.length;i++){            // the step path, sampled every few pixels
      const xa=X(s[i-1].date.getTime()), xb=X(s[i].date.getTime()), ya=Y(s[i-1].bal), yb=Y(s[i].bal);
      for(let x=xa;x<=xb;x+=3) pts.push([x,ya]);
      for(let y=Math.min(ya,yb);y<=Math.max(ya,yb);y+=3) pts.push([xb,y]); }
    const cands=[];
    [ly-10-bh, ly+10, zeroY+5, zeroY-bh-5, ly-bh/2].forEach(y0=>{
      for(let i=0;i<=14;i++) [1,-1].forEach(dx=>{
        const x0=dx>0?lx+9+i*16:lx-9-bw-i*16;
        if(!(x0>=PL&&x0+bw<=W-PR&&y0>=PT-2&&y0+bh<=H-PB+2)) return;
        const hits=pts.filter(([x,y])=>x>=x0-3&&x<=x0+bw+3&&y>=y0-3&&y<=y0+bh+3).length
          +((zeroY>y0-2&&zeroY<y0+bh+2)?8:0);               // don't sit on the zero line either
        const cx=x0+(dx>0?0:bw), cy=y0+bh/2;
        cands.push({dx,x0,y0,score:hits*10+Math.hypot(cx-lx,cy-ly)/12});
      });
    });
    cands.sort((a,b)=>a.score-b.score);
    const best=cands[0]||{dx:lx>W/2?-1:1,x0:lx>W/2?lx-9-bw:lx+9,y0:Math.max(PT,ly-10-bh)};
    const flipL=best.dx<0, lxT=flipL?best.x0+bw:best.x0;
    const far=Math.hypot(lxT-lx,(best.y0+bh/2)-ly)>26;
    lowSvg=`<line x1="${lx}" y1="${PT}" x2="${lx}" y2="${H-PB}" stroke="${sig}" stroke-width="1" stroke-dasharray="3 3"/>
      <circle cx="${lx}" cy="${ly}" r="5" fill="${sig}"/>
      ${far?`<line x1="${lx}" y1="${ly}" x2="${flipL?lxT+3:lxT-3}" y2="${best.y0+bh/2}" stroke="${sig}" stroke-width="1" opacity=".7"/>`:""}
      <g paint-order="stroke" stroke="${panel}" stroke-width="4" stroke-linejoin="round">
      <text x="${lxT}" y="${best.y0+FB}" text-anchor="${flipL?"end":"start"}" font-size="${FB}" font-weight="600" fill="${sig}">${amtTxt}</text>
      <text x="${lxT}" y="${best.y0+FB+FS+4}" text-anchor="${flipL?"end":"start"}" font-size="${FS}" fill="${sig}">${dateTxt}</text></g>`;
  }
  /* today: a quiet vertical line with a label, and a dot where today's balance sits */
  let todaySvg="";
  const tt=today0().getTime();
  if(tt>=t0&&tt<=t1){
    const tx=X(tt), ty=Y(balanceAt(p.series,tt)), edge=tx-PL<FS*2.4, redge=W-PR-tx<FS*2.4;
    todaySvg=`<g class="todayln"><line x1="${tx}" y1="${PT-4}" x2="${tx}" y2="${H-PB}" stroke="${inkc}" stroke-width="1.2" opacity=".55"/>
      <text x="${edge?tx+4:redge?tx-4:tx}" y="${PT-8}" text-anchor="${edge?"start":redge?"end":"middle"}" font-size="${FS}" font-weight="500" fill="${inkc}">Today</text>
      <circle cx="${tx}" cy="${ty}" r="4.5" fill="${panel}" stroke="${acc}" stroke-width="2.2"/></g>`;
  }
  /* the selected day (zoom window only) */
  let selSvg="";
  if(opt&&opt.sel!=null&&opt.sel>=t0&&opt.sel<=t1){
    const sx=X(opt.sel), sy=Y(balanceAt(p.series,opt.sel));
    selSvg=`<line x1="${sx}" y1="${PT-6}" x2="${sx}" y2="${H-PB}" stroke="${inkc}" stroke-width="1.2"/>
      <circle cx="${sx}" cy="${sy}" r="7" fill="${panel}" stroke="${inkc}" stroke-width="2.4"/>`;
  }
  svg.innerHTML=`<g font-family="Inter,system-ui,sans-serif">
    <clipPath id="bz-${target}"><rect x="0" y="${zeroY}" width="${W}" height="${Math.max(0,H-zeroY)}"/></clipPath>
    <clipPath id="pa-${target}"><rect x="${PL}" y="0" width="${W-PL-PR}" height="${H}"/></clipPath>
    ${grid}
    <g clip-path="url(#pa-${target})"><path d="${fill}" fill="${acc}" opacity=".16" clip-path="url(#bz-${target})"/></g>
    <line x1="${PL}" y1="${zeroY}" x2="${W-PR}" y2="${zeroY}" stroke="${inkc}" stroke-width="1.4"/>
    <text x="${W-PR}" y="${zeroY-7}" text-anchor="end" font-size="${FS}" fill="${inkc}">zero</text>
    <g clip-path="url(#pa-${target})">${ghost}
    <path d="${dPath}" fill="none" stroke="${acc}" stroke-width="${opt?2.2:2.4}" stroke-linejoin="round"/></g>
    ${yl}
    ${todaySvg}
    ${lowSvg}
    ${selSvg}
  </g>`;
}

/* ============================================================
   6b. CHART WINDOW — tap the forecast chart to open it: zoom, pick a day, see the overview
   ============================================================ */
const DAY=864e5;
const CW={open:false,p:null,gp:null,dm:null,min:0,max:0,t0:0,t1:0,sel:null};
function cwOpen(src){
  const p=project(); if(!p||!p.series||p.series.length<2) return;
  CW.p=p; CW.gp=src==="chart"?forecastGhost():baseline(); CW.dm=dayMap(p);
  CW.min=p.from.getTime(); CW.max=p.to.getTime(); CW.t0=CW.min; CW.t1=CW.max;
  CW.sel=p.low.date.getTime(); CW.open=true;
  $("cwTitle").textContent=src==="chart2"?`Balance forecast · ${state.name}`:"Balance forecast";
  $("cwVeil").dataset.open="1"; document.body.style.overflow="hidden";
  cwDraw(); setTimeout(()=>$("cwClose").focus({preventScroll:true}),30);
}
function cwClose(){ CW.open=false; $("cwVeil").dataset.open="0"; document.body.style.overflow=""; }
function cwHeight(){
  const w=$("cwChart").getBoundingClientRect().width;
  return w<560?Math.round(Math.min(330,Math.max(230,innerHeight*0.4))):Math.round(Math.min(380,Math.max(190,Math.min(860,innerHeight*0.92)-470)));   // leave room for at least two payments below
}
let cwRaf=0;
function cwDraw(){
  if(!CW.open) return;
  cancelAnimationFrame(cwRaf);
  cwRaf=requestAnimationFrame(()=>{
    safely(()=>drawChart("cwChart",CW.p,CW.gp,{t0:CW.t0,t1:CW.t1,h:cwHeight(),sel:CW.sel}));
    safely(cwMini); safely(cwDetail); safely(cwChips);
  });
}
function cwClamp(t0,span){
  span=Math.max(7*DAY,Math.min(CW.max-CW.min,span));
  t0=Math.max(CW.min,Math.min(CW.max-span,t0));
  return [t0,t0+span];
}
function cwZoom(f,center){
  const c=center!=null?center:(CW.sel!=null&&CW.sel>=CW.t0&&CW.sel<=CW.t1?CW.sel:(CW.t0+CW.t1)/2);
  const r=(c-CW.t0)/(CW.t1-CW.t0), span=(CW.t1-CW.t0)*f;
  [CW.t0,CW.t1]=cwClamp(c-span*r,span); cwDraw();
}
function cwTimeAt(clientX){
  const svg=$("cwChart"), g=svg._geo; if(!g) return CW.t0;
  const r=svg.getBoundingClientRect(), x=(clientX-r.left)*(g.W/r.width);
  const f=Math.min(1,Math.max(0,(x-g.PL)/(g.W-g.PL-g.PR)));
  return g.t0+f*(g.t1-g.t0);
}
/* snap a tap to the nearest day where money moves, if one is within a finger's width */
function cwSnap(t){
  const g=$("cwChart")._geo, d=new Date(t); d.setHours(0,0,0,0);
  const perDay=g?(g.W-g.PL-g.PR)/((g.t1-g.t0)/DAY):10, reach=Math.ceil(14/perDay);
  for(let i=0;i<=reach;i++) for(const sgn of i?[1,-1]:[1]){
    const c=new Date(d); c.setDate(c.getDate()+i*sgn);
    const e=CW.dm.get(iso(c)); if(e&&e.items.length) return c.getTime();
  }
  return Math.min(CW.max,Math.max(CW.min,d.getTime()));
}
function cwSelect(t,keepInView){
  CW.sel=t;
  if(keepInView&&(t<CW.t0||t>CW.t1)){ const span=CW.t1-CW.t0; [CW.t0,CW.t1]=cwClamp(t-span/2,span); }
  cwDraw();
}
function cwStepPay(dir){            // previous / next day on which money moves
  const d=new Date(CW.sel);
  for(let i=1;i<=400;i++){ d.setDate(d.getDate()+dir);
    if(d.getTime()<CW.min||d.getTime()>CW.max) return;
    const e=CW.dm.get(iso(d)); if(e&&e.items.length){ cwSelect(d.getTime(),true); return; } }
}
function cwMini(){
  const svg=$("cwMini"), s=CW.p.series;
  const W=Math.max(200,Math.round(svg.getBoundingClientRect().width)), H=56, P=4;
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  const vals=s.map(d=>d.bal); let lo=Math.min(0,...vals), hi=Math.max(0,...vals); const pad=(hi-lo)*.1||50; lo-=pad; hi+=pad;
  const X=t=>P+(t-CW.min)/(CW.max-CW.min)*(W-2*P), Y=v=>P+(1-(v-lo)/(hi-lo))*(H-2*P);
  const x0=X(CW.t0), x1=X(CW.t1), acc=cssVar("--accent"), bg=cssVar("--paper"), sig=cssVar("--signal");
  svg._geo={W,P};
  const lowX=X(CW.p.low.date.getTime()), lowY=Y(CW.p.low.bal);
  svg.innerHTML=`<line x1="${P}" x2="${W-P}" y1="${Y(0)}" y2="${Y(0)}" stroke="${cssVar("--line")}" stroke-width="1"/>
    <path d="${stepPath(s,X,Y,CW.max)}" fill="none" stroke="${acc}" stroke-width="1.4" opacity=".9"/>
    <circle cx="${lowX}" cy="${lowY}" r="2.6" fill="${sig}"/>
    <rect x="0" y="0" width="${Math.max(0,x0)}" height="${H}" fill="${bg}" opacity=".72"/>
    <rect x="${x1}" y="0" width="${Math.max(0,W-x1)}" height="${H}" fill="${bg}" opacity=".72"/>
    <rect x="${x0}" y="1" width="${Math.max(6,x1-x0)}" height="${H-2}" rx="6" fill="none" stroke="${acc}" stroke-width="2"/>
    <rect x="${x0-3}" y="${H/2-9}" width="6" height="18" rx="3" fill="${acc}"/>
    <rect x="${x1-3}" y="${H/2-9}" width="6" height="18" rx="3" fill="${acc}"/>`;
}
function cwChips(){
  const span=(CW.t1-CW.t0)/DAY, all=(CW.max-CW.min)/DAY;
  document.querySelectorAll("[data-cw]").forEach(b=>{
    const v=b.dataset.cw==="all"?all:+b.dataset.cw;
    b.classList.toggle("on",!b.hidden&&Math.abs(span-Math.min(v,all))<1.5);
    b.hidden=b.dataset.cw!=="all"&&+b.dataset.cw>=all-1;
  });
  $("cwIn").disabled=span<=7.5; $("cwOut").disabled=span>=all-0.5;
}
function cwDetail(){
  const ws=windowSeries(CW.p.series,CW.t0,CW.t1);
  let low=ws[0]; ws.forEach(d=>{ if(d.bal<low.bal) low=d; });
  const endBal=balanceAt(CW.p.series,CW.t1);
  const short=t=>new Date(t).toLocaleDateString("en-CA",{month:"short",day:"numeric",year:new Date(t).getFullYear()!==new Date(CW.min).getFullYear()?"numeric":undefined});
  const day=new Date(CW.sel), e=CW.dm.get(iso(day))||{bal:balanceAt(CW.p.series,CW.sel),delta:0,items:[]};
  const freqL=f=>(FREQS.find(x=>x[0]===f)||["",""])[1];
  const items=[...e.items].sort((a,b)=>(b.amt>0)-(a.amt>0)||Math.abs(b.amt)-Math.abs(a.amt));
  const hasPrev=(()=>{ const d=new Date(day); for(let i=0;i<400;i++){ d.setDate(d.getDate()-1); if(d.getTime()<CW.min) return false; const x=CW.dm.get(iso(d)); if(x&&x.items.length) return true; } return false; })();
  const hasNext=(()=>{ const d=new Date(day); for(let i=0;i<400;i++){ d.setDate(d.getDate()+1); if(d.getTime()>CW.max) return false; const x=CW.dm.get(iso(d)); if(x&&x.items.length) return true; } return false; })();
  $("cwDetail").innerHTML=`
    <div class="cwsum">
      <span>Showing <b>${short(CW.t0)} – ${short(CW.t1)}</b></span>
      <span>Lowest <b class="${low.bal<0?"neg":""}">${money2(low.bal)}</b> on ${dLabel(low.date)}</span>
      <span>Ends at <b class="${endBal<0?"neg":""}">${money2(endBal)}</b></span>
    </div>
    <div class="cwday">
      <div class="cwdh">
        <div class="h4">${day.toLocaleDateString("en-CA",{weekday:"long",month:"long",day:"numeric",year:"numeric"})}</div>
        <span class="cwstep"><button id="cwPrev" ${hasPrev?"":"disabled"} aria-label="Previous payment day">&lsaquo; Previous</button><button id="cwNext" ${hasNext?"":"disabled"} aria-label="Next payment day">Next &rsaquo;</button></span>
      </div>
      <div class="cwdh" style="margin-top:4px">
        ${e.delta?`<span class="net ${e.delta>0?"pos":"neg"}">${e.delta>0?"+":""}${money2(e.delta)} that day</span>`:`<span class="net" style="color:var(--ink-faint)">No payments that day</span>`}
        <span class="bal" style="margin-left:auto">balance after <b class="${e.bal<0?"neg":""}">${money2(e.bal)}</b></span>
      </div>
      ${items.length?`<ul class="dlist">${items.map(i=>{
        const c=i.amt>0?"gain":(i.cat||"ink-faint");
        const what=i.freq==="spend"?"logged spending":i.freq==="plan"?"debt plan payment":i.freq==="invest"?"investing, after your debt plan":i.freq==="loan"?"loan payment":i.freq==="card"?"card payment":i.oid?(i.amt>0?"one-off income":"one-off")+(i.cat&&i.amt<0?` · ${CATLABEL[i.cat].toLowerCase()}`:"")
          :`${freqL(i.freq).toLowerCase()} ${i.amt>0?"income":"bill"}${i.cat&&i.amt<0?` · ${CATLABEL[i.cat].toLowerCase()}`:""}`;
        return `<li style="grid-template-columns:9px minmax(0,1fr) auto"><i style="background:var(--${c})"></i>
          <span class="nm" title="${esc(i.name)}">${esc(i.name)}<small>${esc(what)}</small></span>
          <span class="mv ${i.amt>0?"pos":"neg"}">${i.amt>0?"+":"−"}${money2(Math.abs(i.amt))}</span></li>`;}).join("")}</ul>`
        :`<p class="cwempty">Nothing lands on this day. Use Previous / Next to jump between payment days.</p>`}
    </div>`;
}
/* pointers on the chart: one finger or the mouse picks a day; two fingers pinch to zoom */
const cwPtr=new Map(); let cwPinch=null;
const cwSvg=$("cwChart");
cwSvg.addEventListener("pointerdown",e=>{
  try{ cwSvg.setPointerCapture(e.pointerId); }catch(err){}
  cwPtr.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(cwPtr.size===1) cwSelect(cwSnap(cwTimeAt(e.clientX)));
  else if(cwPtr.size===2){
    const [a,b]=[...cwPtr.values()];
    cwPinch={d:Math.max(20,Math.abs(a.x-b.x)),t0:CW.t0,t1:CW.t1,c:cwTimeAt((a.x+b.x)/2)};
  }
});
cwSvg.addEventListener("pointermove",e=>{
  if(!cwPtr.has(e.pointerId)) return;
  cwPtr.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(cwPtr.size>=2&&cwPinch){
    const [a,b]=[...cwPtr.values()], d=Math.max(20,Math.abs(a.x-b.x));
    const span=(cwPinch.t1-cwPinch.t0)*cwPinch.d/d;
    // keep the moment that started under the fingers under them: pinch zooms, moving both fingers pans
    const g=cwSvg._geo, r=cwSvg.getBoundingClientRect(), mx=((a.x+b.x)/2-r.left)*(g.W/r.width);
    const fx=Math.min(1,Math.max(0,(mx-g.PL)/(g.W-g.PL-g.PR)));
    [CW.t0,CW.t1]=cwClamp(cwPinch.c-fx*span,span); cwDraw();
  } else if(cwPtr.size===1) cwSelect(cwSnap(cwTimeAt(e.clientX)));
});
const cwUp=e=>{ cwPtr.delete(e.pointerId); if(cwPtr.size<2) cwPinch=null; };
cwSvg.addEventListener("pointerup",cwUp); cwSvg.addEventListener("pointercancel",cwUp);
cwSvg.addEventListener("wheel",e=>{
  e.preventDefault();
  if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){           // sideways scroll pans
    const span=CW.t1-CW.t0, g=cwSvg._geo, px=g?(g.W-g.PL-g.PR):600;
    [CW.t0,CW.t1]=cwClamp(CW.t0+e.deltaX/px*span,span); cwDraw(); return;
  }
  cwZoom(Math.exp(e.deltaY*0.0018),cwTimeAt(e.clientX));
},{passive:false});
/* the overview strip: drag the window, or tap to jump there */
let cwMiniDrag=null;
const cwMiniEl=$("cwMini");
const cwMiniT=clientX=>{ const r=cwMiniEl.getBoundingClientRect(), g=cwMiniEl._geo||{W:r.width,P:4};
  const x=(clientX-r.left)*(g.W/r.width); return CW.min+Math.min(1,Math.max(0,(x-g.P)/(g.W-2*g.P)))*(CW.max-CW.min); };
cwMiniEl.addEventListener("pointerdown",e=>{
  try{ cwMiniEl.setPointerCapture(e.pointerId); }catch(err){}
  const t=cwMiniT(e.clientX), span=CW.t1-CW.t0;
  if(t<CW.t0||t>CW.t1) [CW.t0,CW.t1]=cwClamp(t-span/2,span);
  cwMiniDrag={off:t-CW.t0}; cwDraw();
});
cwMiniEl.addEventListener("pointermove",e=>{
  if(!cwMiniDrag) return;
  const span=CW.t1-CW.t0; [CW.t0,CW.t1]=cwClamp(cwMiniT(e.clientX)-cwMiniDrag.off,span); cwDraw();
});
const cwMiniUp=()=>{ cwMiniDrag=null; };
cwMiniEl.addEventListener("pointerup",cwMiniUp); cwMiniEl.addEventListener("pointercancel",cwMiniUp);
/* buttons and keys */
$("cwVeil").addEventListener("click",e=>{
  if(e.target.id==="cwVeil"||e.target.closest("#cwClose")){ cwClose(); return; }
  if(e.target.closest("#cwIn")){ cwZoom(1/1.6); return; }
  if(e.target.closest("#cwOut")){ cwZoom(1.6); return; }
  if(e.target.closest("#cwPrev")){ cwStepPay(-1); return; }
  if(e.target.closest("#cwNext")){ cwStepPay(1); return; }
  const r=e.target.closest("[data-cw]");
  if(r){ if(r.dataset.cw==="all"){ CW.t0=CW.min; CW.t1=CW.max; }
    else{ const span=+r.dataset.cw*DAY, c=CW.sel!=null?CW.sel:CW.min; [CW.t0,CW.t1]=cwClamp(c-span/3,span); }
    cwDraw(); }
});
document.addEventListener("keydown",e=>{
  if(!CW.open) return;
  if(e.key==="Escape"){ cwClose(); return; }
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
    e.preventDefault(); const dir=e.key==="ArrowLeft"?-1:1;
    if(e.shiftKey){ cwStepPay(dir); return; }
    const d=new Date(CW.sel); d.setDate(d.getDate()+dir);
    if(d.getTime()>=CW.min&&d.getTime()<=CW.max) cwSelect(d.getTime(),true); return; }
  if(e.key==="+"||e.key==="="){ cwZoom(1/1.6); return; }
  if(e.key==="-"||e.key==="_"){ cwZoom(1.6); return; }
});
/* tapping the inline charts opens the window */
["chart","chart2"].forEach(id=>{ const el=$(id); if(el) el.addEventListener("click",()=>cwOpen(id)); });

/* ============================================================
   7. BUDGET  (the driver)
   ============================================================ */
const spanMonths=()=>Math.max(1,horizon/30.44);
/* forecast length: 1 month to 3 years, set with the slider on Forecast and kept on this device */
const HMAX=36, CALDAYS=1096;
const hLabel=m=>m%12===0?plural(m/12,"year"):m>12?`${m} months (${(m/12).toFixed(1).replace(/\.0$/,"")} years)`:plural(m,"month");
const hShort=m=>m%12===0?plural(m/12,"year"):plural(m,"month");
function setHorizon(m){ horizonM=Math.min(HMAX,Math.max(1,Math.round(+m)||6)); horizon=Math.round(horizonM*30.44); }
try{ setHorizon(+localStorage.getItem("waterline:horizonM")||6); }catch(e){ setHorizon(6); }
function budgetTotals(sc){
  sc=sc||state;
  const income=sc.inflow.reduce((a,i)=>a+monthly(i,sc.start),0);
  const t={need:0,want:0,debt:0,"":0};
  const plan=debtPlan();
  sc.outflow.forEach(it=>{ if(!pausedByPlan(it,plan)&&!isMove(it)) t[it.cat||""]+=monthly(it,sc.start); });
  if(plan) t.debt+=plan.pay;
  t.debt+=loanMonthly(sc);
  const span=spanMonths();
  (sc.oneoffs||[]).forEach(o=>{ if(o.dir!=="out") return; t[o.cat||""]+=Math.abs(+o.amount||0)/span; });
  const out=t.need+t.want+t.debt+t[""];
  return{income,t,out,save:income-out};
}
const GRIP=`<svg viewBox="0 0 10 16" width="10" height="16"><g fill="currentColor"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></g></svg>`;
const listOf=kind=>kind==="in"?state.inflow:state.outflow;
function endCell(it,open){
  if(!it.end&&!open) return `<span class="endc"><button class="endbtn" title="Add an end date">No end date</button></span>`;
  return `<span class="endc"><input class="en" type="date" value="${esc(it.end)}" min="${esc(it.start||"")}" aria-label="Last payment">
    ${it.end?`<button class="endx" title="Remove end date" aria-label="Remove end date"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>`:""}</span>`;
}
function rows(kind){
  const list=listOf(kind);
  const el=$(kind==="in"?"inList":"outList");
  if(!list.length){ el.innerHTML=`<p class="empty">Nothing here yet.</p>`; paintPay(kind); paintSortHeads(kind); return; }
  el.innerHTML=list.map((it,i)=>`
    <div class="erow pay${it.id===openRow?" open":""}" data-id="${it.id}" data-kind="${kind}">
      <button class="grip" title="Drag to reorder" aria-label="Move ${esc(it.name||"item")} — use arrow keys">${GRIP}</button>
      <button class="sum" data-sum="${it.id}" aria-expanded="${it.id===openRow}"></button>
      <span class="nmc"><input inputmode="decimal" maxlength="80" class="nm" value="${esc(it.name)}" placeholder="${kind==="in"?"Paycheque":"Rent"}" aria-label="Name">
        <small class="pv" data-pv="${it.id}"></small>${accts().length?acctPicker(it,kind):""}</span>
      <input class="amt" type="number" step="0.01" value="${esc(it.amount)}" aria-label="Amount">
      <select class="fq" aria-label="How often">${FREQS.map(([v,l])=>`<option value="${v}"${v===it.freq?" selected":""}>${l}</option>`).join("")}</select>
      <select class="cat" data-c="${esc(it.cat||"")}" aria-label="Category">${CATS.map(([v,l])=>`<option value="${v}"${v===(it.cat||"")?" selected":""}>${l}</option>`).join("")}</select>
      <input class="st" type="date" value="${esc(it.start)}" aria-label="First payment">
      ${endCell(it)}
      <button class="kill" title="Remove" aria-label="Remove"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
    </div>`).join("");
  paintPay(kind); paintSortHeads(kind);
}
function acctPicker(it,kind){
  const ids=[MAIN,...accts().map(a=>a.id)], from=acctOf(it);
  const opt=(v,sel)=>`<option value="${v}"${v===sel?" selected":""}>${esc(acctName(v))}</option>`;
  return `<span class="acx"><label>${kind==="in"?"Into":"From"} <select class="ac" aria-label="${kind==="in"?"Paid into account":"Paid from account"}">${ids.map(v=>opt(v,from)).join("")}</select></label>`+
    (kind==="out"?`<label>Moves to <select class="to" aria-label="Transfer to account"><option value="">Not a transfer</option>${ids.filter(v=>v!==from).map(v=>opt(v,it.to||"")).join("")}</select></label>`:"")+`</span>`;
}
/* The preview line under each name, and the totals footer. Text only, so typing never loses focus. */
function itemPreview(it){
  const start=state.start, m=monthly(it,start);
  if(pausedByPlan(it,debtPlan())) return `Paused — your <a href="#/debt">debt plan</a> pays this debt until ${debtPlan().end.toLocaleDateString("en-CA",{month:"short",year:"numeric"})}`;
  if(!it.amount||!it.start) return "";
  if(ended(it,start)) return `Ended ${dLabel(parseD(it.end))} — not counted`;
  if(isMove(it)) return `Moves ≈ <b>${money(Math.round(m))}</b>/mo to ${esc(acctName(it.to))} · not counted as spending`;
  let txt=`≈ <b>${money(Math.round(m))}</b>/mo · ${money(Math.round(m*12))}/yr`;
  if(it.end){
    const n=occurrences(it,parseD(start),parseD(it.end)).length;
    txt=`≈ <b>${money(Math.round(m))}</b>/mo · ${n} payment${n===1?"":"s"} left · <b>${money2(n*(+it.amount||0))}</b> in total`;
  }
  return txt;
}
let openRow=null;
const FQS={weekly:"/wk",biweekly:" bi-weekly",monthly:"/mo",quarterly:"/qtr",yearly:"/yr"};
function sumHTML(it,kind){
  const from=parseD(state.start), far=new Date(from); far.setDate(far.getDate()+400);
  const nx=it.start&&+it.amount?occurrences(it,from,far)[0]:null;
  const fl=((FREQS.find(f=>f[0]===it.freq)||["",""])[1]);
  const bits=[fl];
  if(ended(it)) bits.push("ended");
  else if(nx) bits.push("next "+dLabel(nx));
  if(it.end&&!ended(it)) bits.push("ends "+parseD(it.end).toLocaleDateString("en-CA",{month:"short",year:"numeric"}));
  const dot=kind==="in"?"var(--gain)":`var(--${isMove(it)?"ink-faint":it.cat||"ink-faint"})`;
  return `<i class="cdot" style="background:${dot}"></i>
    <span class="sn"><b>${esc(it.name||"Untitled")}</b><small><span class="sfq">${esc(bits[0])}</span><span class="sadv">${esc(bits.slice(1).map(x=>" · "+x).join(""))}</span></small></span>
    <span class="sa"><b>${kind==="in"?"+":""}${money2(+it.amount||0)}</b><small>${FQS[it.freq]||""}</small></span>
    <svg class="schev" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function paintPay(kind){
  const list=listOf(kind);
  list.forEach(it=>{ const sm=document.querySelector(`[data-sum="${it.id}"]`); if(sm) sm.innerHTML=sumHTML(it,kind); });
  list.forEach(it=>{ const el=document.querySelector(`[data-pv="${it.id}"]`); if(!el) return;
    el.classList.toggle("ended",ended(it)); el.innerHTML=itemPreview(it); });
  const foot=$(kind==="in"?"inFoot":"outFoot"); if(!foot) return;
  const live=list.filter(it=>+it.amount&&!ended(it)&&!isMove(it));
  if(!list.length){ foot.innerHTML=""; return; }
  const per=live.reduce((a,it)=>a+monthly(it),0);
  const moved=list.filter(it=>+it.amount&&!ended(it)&&isMove(it)).reduce((a,it)=>a+monthly(it),0);
  const from=parseD(state.start), d30=new Date(from); d30.setDate(d30.getDate()+30);
  const next30=live.reduce((a,it)=>a+occurrences(it,from,d30).length*(+it.amount||0),0);
  const ends=list.filter(it=>it.end&&!ended(it)).length;
  const offs=(state.oneoffs||[]).filter(o=>o.dir===(kind==="in"?"in":"out"));
  const offM=offs.reduce((a,o)=>a+Math.abs(+o.amount||0),0)/spanMonths();
  const offNote=(offs.length?` · plus ${money(Math.round(offM))}/mo of one-offs on the Forecast`:"")+(moved?` · ${money(Math.round(moved))}/mo moved between accounts, not counted`:"");
  foot.innerHTML=`<span class="tl">Total<small>${live.length} ${kind==="in"?"source":"payment"}${live.length===1?"":"s"}${ends?` · ${ends} with an end date`:""}${offNote}</small></span>
    <span>per month<b>${money2(per)}</b></span>
    <span>per year<b>${money(Math.round(per*12))}</b></span>
    <span>next 30 days<b>${money2(next30)}</b></span>`;
}

/* ---- sorting: click a column; the order it produces is saved, and you can drag from there ---- */
const sortState={in:null,out:null};
const SORTERS={
  name:it=>(it.name||"").toLowerCase(),
  amount:it=>monthly(it),
  freq:it=>({weekly:1,biweekly:2,monthly:3,quarterly:4,yearly:5}[it.freq]||9),
  cat:it=>({need:1,want:2,debt:3,"":4}[it.cat||""]),
  start:it=>it.start||"9999",
  end:it=>it.end||"9999"
};
function sortList(kind,key){
  const cur=sortState[kind];
  const dir = cur&&cur.key===key ? (cur.dir==="asc"?"desc":"asc") : (key==="amount"?"desc":"asc");
  sortState[kind]={key,dir};
  const f=SORTERS[key], k=dir==="asc"?1:-1;
  listOf(kind).sort((a,b)=>{ const x=f(a),y=f(b); return (x<y?-1:x>y?1:0)*k; });
  rows(kind); save();
  flag("Sorted — drag the handles to fine-tune",2200);
}
function paintSortHeads(kind){
  document.querySelectorAll(`.sorth[data-kind="${kind}"]`).forEach(b=>{
    const st=sortState[kind], on=!!st&&st.key===b.dataset.sort;
    b.classList.toggle("on",on); b.classList.toggle("asc",on&&st.dir==="asc");
    b.setAttribute("aria-pressed",String(!!on)); b.setAttribute("aria-label",b.textContent.trim()+(on?(st.dir==="asc"?", sorted ascending":", sorted descending"):", sort"));
    b.title = b.dataset.sort==="amount" ? "Sort by monthly cost" : "Sort";
  });
}

/* ---- drag to reorder: pointer events, so it works with a mouse, a finger or a pen ---- */
let drag=null;
function moveItem(kind,from,to){
  const list=listOf(kind); if(to<0||to>=list.length||from===to) return;
  const [it]=list.splice(from,1); list.splice(to,0,it);
  sortState[kind]=null;
}
document.addEventListener("pointerdown",e=>{
  const g=e.target.closest(".erow.pay .grip"); if(!g||e.button>0) return;
  const row=g.closest(".erow"); e.preventDefault();
  const box=row.getBoundingClientRect();
  drag={row,kind:row.dataset.kind,list:row.parentNode,startY:e.clientY,offset:e.clientY-box.top,pid:e.pointerId,moved:false};
  try{ g.setPointerCapture(e.pointerId); }catch(err){}
});
document.addEventListener("pointermove",e=>{
  if(!drag||e.pointerId!==drag.pid) return;
  const dy=e.clientY-drag.startY;
  if(!drag.moved){ if(Math.abs(dy)<4) return;
    drag.moved=true; drag.row.classList.add("dragging"); document.body.classList.add("dragging-row"); }
  // swap with a neighbour once the pointer passes its midpoint
  const sibs=[...drag.list.querySelectorAll(".erow.pay")];
  const i=sibs.indexOf(drag.row);
  const prev=sibs[i-1], next=sibs[i+1];
  const before=drag.row.getBoundingClientRect().top;
  if(prev){ const r=prev.getBoundingClientRect(); if(e.clientY<r.top+r.height/2) drag.list.insertBefore(drag.row,prev); }
  if(next){ const r=next.getBoundingClientRect(); if(e.clientY>r.top+r.height/2) drag.list.insertBefore(next,drag.row); }
  const after=drag.row.getBoundingClientRect().top;
  drag.startY+=after-before;                       // keep the row under the finger after a swap
  drag.row.style.transform=`translateY(${e.clientY-drag.startY}px)`;
  // nudge the page when dragging near the edges
  if(e.clientY<80) window.scrollBy(0,-12); else if(e.clientY>innerHeight-60) window.scrollBy(0,12);
});
function endDrag(e){
  if(!drag||(e&&e.pointerId!==drag.pid)) return;
  const d=drag; drag=null;
  d.row.style.transform=""; d.row.classList.remove("dragging"); document.body.classList.remove("dragging-row");
  if(!d.moved) return;
  const order=[...d.list.querySelectorAll(".erow.pay")].map(r=>r.dataset.id);
  const list=listOf(d.kind), byid=new Map(list.map(x=>[x.id,x]));
  const next=order.map(i=>byid.get(i)).filter(Boolean);
  if(next.length===list.length){ list.splice(0,list.length,...next); }
  sortState[d.kind]=null; rows(d.kind); save();
  const r=document.querySelector(`.erow[data-id="${d.row.dataset.id}"]`); if(r) r.classList.add("moved");
  flag("Order saved",1400);
}
document.addEventListener("pointerup",endDrag);
document.addEventListener("pointercancel",endDrag);
/* keyboard: focus a handle, then arrow up/down */
document.addEventListener("keydown",e=>{
  const g=e.target.closest&&e.target.closest(".erow.pay .grip"); if(!g) return;
  if(e.key!=="ArrowUp"&&e.key!=="ArrowDown") return;
  e.preventDefault();
  const row=g.closest(".erow"), kind=row.dataset.kind, list=listOf(kind);
  const i=list.findIndex(x=>x.id===row.dataset.id), j=i+(e.key==="ArrowUp"?-1:1);
  if(j<0||j>=list.length) return;
  moveItem(kind,i,j); rows(kind); save();
  const ng=document.querySelector(`.erow[data-id="${row.dataset.id}"] .grip`); if(ng) ng.focus();
});
function renderBudget(){
  rows("in"); rows("out");
  paintHeadTotals();
  budgetFigures();
  safely(renderToday);
  safely(renderSpend);
}
/* ============================================================
   7b. SPENDING MONEY
   A weekly or bi-weekly amount that's safe to spend on top of the plan. It comes from the forecast:
   the lowest the balance goes from today on, less a buffer, shared across the periods left before
   the next pay lands. Spending logged here is taken off that amount and out of the forecast.
   ============================================================ */
const addDays=(d,n)=>{ const x=new Date(d); x.setDate(x.getDate()+n); return x; };
const dayGap=(a,b)=>Math.round((b-a)/864e5);
/* where periods start unless the person picks a day: the latest pay day, the next one, or else Monday */
function payAnchor(){
  const t=today0(); let last=null, next=null;
  state.inflow.forEach(it=>{ if(acctOf(it)!==MAIN||!(+it.amount>0)) return;
    occurrences(it,addDays(t,-62),addDays(t,62)).forEach(d=>{
      if(d<=t){ if(!last||d>last) last=d; } else if(!next||d<next) next=d; }); });
  return last||next||addDays(t,-((t.getDay()+6)%7));
}
function spendPeriod(at){
  const b=doc.budget, len=BLEN[b.period]||7, a=b.anchor?parseD(b.anchor):payAnchor();
  const start=addDays(a,Math.floor(dayGap(a,at)/len)*len);
  return{start,end:addDays(start,len-1),len};
}
/* the forecast stretched, if needed, so it reaches past `end` even when the starting balance is old */
function projectTo(end,opt){
  const was=horizon;
  try{ horizon=Math.max(horizon,dayGap(parseD(state.start),end)); return project(state,opt); }finally{ horizon=was; }
}
function allowance(){
  const t=today0(), b=doc.budget, per=spendPeriod(t);
  const inPer=x=>{ const d=parseD(x.date); return d>=per.start&&d<=per.end; };
  const spends=doc.spends.filter(inPer).sort((x,y)=>y.date.localeCompare(x.date));
  const spent=spends.reduce((a,x)=>a+Math.abs(+x.amount||0),0);
  const from=parseD(state.start), t0=t<from?from:t, look=180, end=addDays(t0,look);
  // this period's own spending is left out, so the amount stays put while you log against it
  const p=projectTo(end,{skip:[per.start,per.end]});
  let low={bal:balanceAt(p.series,t0.getTime()),date:t0}, pay=null;
  p.series.forEach(x=>{ if(x.date<=t0||x.date>end) return;
    if(x.bal<low.bal) low={bal:x.bal,date:x.date};
    if(!pay&&x.items.some(i=>i.amt>0&&!i.oid)) pay=x.date; });
  // what's spare is spread evenly over the periods up to your lowest point: money spent in any of them
  // comes off that low, so splitting it any shorter would leave later weeks with nothing
  const n=Math.max(1,Math.ceil((dayGap(per.start,low.date)+1)/per.len));
  const spare=low.bal-(+b.buffer||0);
  const total=Math.max(0,Math.floor(spare/n));
  return{per,spends,spent,total,left:total-spent,daysLeft:dayGap(t,per.end)+1,low,spare,n,pay};
}
/* Today: the balance today and every payment in the next seven days, with the balance after each */
/* The conditions band: the Today card takes the colour of what's ahead (clear, tight, under),
   says it in one line, and shows the next seven days as a forecast strip of each day's low. */
function paintConditions(days,startBal,buf,t){
  const card=$("todayCard"), p=project(), low=p.low, under=p.firstUnder;
  const state3=under?"under":low.bal<buf?"tight":"clear";
  card.classList.remove("wx-clear","wx-tight","wx-under"); card.classList.add("wx-"+state3);
  const dd=d=>d.toLocaleDateString("en-CA",{weekday:"short",month:"short",day:"numeric"});
  const ahead=horizonM>=12?(horizonM%12?`${horizonM} months`:plural(horizonM/12,"year")):plural(horizonM,"month");
  $("tdCond").innerHTML=state3==="under"
    ?`<b>Under on ${dd(under)}.</b> Lowest ${money2(low.bal)} on ${dd(low.date)}.`
    :state3==="tight"?`<b>Tight around ${dd(low.date)}.</b> Down to ${money2(low.bal)}, under your ${money(buf)} buffer.`
    :`<b>Clear for the next ${ahead}.</b> Lowest ${money2(low.bal)} on ${dd(low.date)}.`;
  /* each day's low: the start-of-day balance or any balance after a payment that day */
  let prev=startBal; const lows=days.map(x=>{ const vals=[prev,...x.rs.map(r=>r.bal)].filter(v=>v!==null&&v!==undefined);
    const lo=vals.length?Math.min(...vals):null; prev=x.bal; return lo; });
  const real=lows.filter(v=>v!==null), min=real.length?Math.min(...real):null;
  const lowIdx=min===null?-1:lows.indexOf(min);
  const short=v=>{ const a=Math.abs(v), sg=v<0?"−":""; return a>=10000?`${sg}$${(a/1000).toFixed(1).replace(/\.0$/,"")}k`:`${sg}$${Math.round(a).toLocaleString("en-CA")}`; };
  const tiny=v=>{ const a=Math.abs(v), sg=v<0?"−":""; return a>=1000?`${sg}$${(a/1000).toFixed(a>=10000?0:1).replace(/\.0$/,"")}k`:`${sg}$${Math.round(a)}`; };
  $("tdStrip").innerHTML=days.map((x,i)=>{ const lo=lows[i], cls=[lo!==null&&lo<0?"neg":lo!==null&&lo<buf?"low":"",i===lowIdx&&real.length>1?"min":"",i===0?"now":""].join(" ").trim();
    const name=i===0?"Today":x.d.toLocaleDateString("en-CA",{weekday:"short"});
    return `<li class="${cls}" aria-label="${esc(dd(x.d))}: lowest ${lo===null?"no balance yet":money2(lo)}${x.out?`, ${money2(x.out)} going out`:""}">
      <span class="wd">${name}</span><span class="dn">${x.d.getDate()}</span>
      <b class="lo">${lo===null?"—":`<i class="lf">${short(lo)}</i><i class="ls">${tiny(lo)}</i>`}</b><span class="mv">${x.out?`−${tiny(x.out).replace("−","")}`:x.inn?`+${tiny(x.inn)}`:"&nbsp;"}</span></li>`; }).join("");
}
function renderToday(){
  const card=$("todayCard"); if(!card) return;
  const t=today0(), from=parseD(state.start), end=addDays(t,6);
  $("tdDate").textContent=t.toLocaleDateString("en-CA",{weekday:"long",month:"long",day:"numeric"});
  const has=state.inflow.length+state.outflow.length+(state.oneoffs||[]).length+doc.spends.length>0;
  card.hidden=!has;
  if(!has) return;
  const p=projectTo(end), buf=+doc.budget.buffer||0;
  let bal=t<=from?p.series[0].bal:balanceAt(p.series,addDays(t,-1).getTime()+1);
  if(t<from) bal=null;
  const startBal=bal;
  const rowsOut=[]; let tin=0, tout=0, todayBal=bal;
  p.series.forEach(x=>{ if(x.date<t||x.date>end||!x.items.length) return;
    const items=[...x.items].sort((a,b)=>(b.amt>0)-(a.amt>0));
    items.forEach(i=>{ bal=(bal??0)+i.amt; if(i.amt>0) tin+=i.amt; else tout-=i.amt;
      rowsOut.push({d:x.date,i,bal}); });
    if(+x.date===+t) todayBal=bal; });
  if(t<from) todayBal=null;
  const big=$("tdBal");
  popNumber(big,todayBal===null?"—":money2(todayBal)); big.classList.toggle("neg",todayBal!==null&&todayBal<0);
  $("tdSub").hidden=todayBal!==null; $("tdSub").textContent=todayBal===null?`Your plan starts on ${dLabel(from)}.`:"";
  $("tdWeek").hidden=!tdShow; $("tdFold").setAttribute("aria-expanded",String(tdShow));
  swapText($("tdFoldTxt"),tdShow?"Hide this week":`Next 7 days${tout?` · −${money(tout)} out`:tin?` · +${money(tin)} in`:""}`);
  const day=d=>+d===+t?"Today":+d===+addDays(t,1)?"Tomorrow":d.toLocaleDateString("en-CA",{weekday:"short",month:"short",day:"numeric",year:d.getFullYear()!==t.getFullYear()?"numeric":undefined});
  const byDay=new Map(); rowsOut.forEach(r=>{ const k=+r.d; if(!byDay.has(k)) byDay.set(k,[]); byDay.get(k).push(r); });
  let run=startBal; const days=[];
  for(let k=0;k<7;k++){
    const d=addDays(t,k), rs=byDay.get(+d)||[]; let out=0, inn=0;
    rs.forEach(r=>{ if(r.i.amt>0) inn+=r.i.amt; else out-=r.i.amt; });
    if(rs.length) run=rs[rs.length-1].bal;
    days.push({d,rs,out,inn,bal:run});
  }
  safely(()=>paintConditions(days,startBal,buf,t));
  const short=v=>{ const a=Math.abs(v), sg=v<0?"−":""; return a>=1000?`${sg}$${(a/1000).toFixed(a>=10000?0:1).replace(/\.0$/,"")}k`:`${sg}$${Math.round(a)}`; };
  const both=(full,sh)=>`<i class="cfull">${full}</i><i class="cshort">${sh}</i>`;
  const balCls=v=>v===null?"":v<0?"neg":v<buf?"low":"";
  const detail=x=>`<ul class="tdx">${x.rs.map(r=>`<li><span>${esc(r.i.name)}</span><span class="${r.i.amt>0?"pos":""}">${r.i.amt>0?"+":"−"}${money2(Math.abs(r.i.amt))}</span><b class="${balCls(r.bal)}">${money2(r.bal)}</b></li>`).join("")}</ul>`;
  const form=x=>tdAdd===iso(x.d)?`<form class="tdform" data-tdform="${iso(x.d)}" autocomplete="off" novalidate>
      <span class="tiny">Add spending on ${esc(day(x.d))}</span>
      <input name="amt" class="t-input" type="number" step="0.01" min="0" inputmode="decimal" placeholder="Amount" aria-label="Amount" required>
      <input name="nm" type="text" maxlength="80" placeholder="What for (optional)" aria-label="What it was for">
      <button class="btn fill sm" type="submit">Add</button><button class="linkbtn" type="button" data-tdcancel>Cancel</button></form>`:"";
  const addBtn=x=>`<button class="tdadd" type="button" data-tdadd="${iso(x.d)}" aria-label="Add spending on ${esc(day(x.d))}" title="Add spending"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M6 2.5v7M2.5 6h7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>`;
  const what=x=>{ if(!x.rs.length) return "Nothing due";
    const counts=new Map(); x.rs.forEach(r=>counts.set(r.i.name,(counts.get(r.i.name)||0)+1));
    const names=[...counts].map(([n,c])=>c>1?`${n} ×${c}`:n);
    return names.slice(0,2).join(", ")+(names.length>2?` +${names.length-2} more`:""); };
  const amt=x=>(x.inn?`<span class="pos">+${money2(x.inn)}</span>`:"")+(x.out?`<span>−${money2(x.out)}</span>`:"")||`<span class="dash">—</span>`;
  const view=tdView==="cal"?"cal":"list";
  card.querySelectorAll("[data-tdview]").forEach(c=>{ const on=c.dataset.tdview===view; c.classList.toggle("on",on); c.setAttribute("aria-pressed",String(on)); });
  const allOpen=days.filter(x=>x.rs.length).every(x=>tdOpen.has(iso(x.d)));
  const ex=$("tdExpand"); ex.hidden=view!=="list"||!rowsOut.length; ex.textContent=allOpen?"Collapse all":"Expand all";
  ex.setAttribute("aria-expanded",String(allOpen));
  $("tdList").hidden=view!=="list"; $("tdCal").hidden=view!=="cal";
  if(view==="list"){
    $("tdList").innerHTML=days.map(x=>{ const k=iso(x.d), open=x.rs.length&&tdOpen.has(k), tag=x.rs.length?"button":"div";
      return `<li class="${x.rs.length?"has":"nil"}"><div class="tdline"><${tag} class="tdrow" ${x.rs.length?`type="button" data-tdday="${k}" aria-expanded="${open}"`:""}>
        <span class="td">${esc(day(x.d))}</span><span class="tn">${esc(what(x))}${x.rs.length>1?`<small>${x.rs.length} items</small>`:""}</span>
        <span class="ta">${amt(x)}</span><b class="tb ${balCls(x.bal)}">${x.bal===null?"—":money2(x.bal)}</b></${tag}>${addBtn(x)}</div>
        ${open?detail(x):""}${form(x)}</li>`; }).join("");
  }else{
    /* a month at a time, from this month to 3 years ahead */
    const cp=projectTo(new Date(t.getFullYear(),t.getMonth()+37,0)), dm=dayMap(cp);
    const first=new Date(t.getFullYear(),t.getMonth(),1), last=new Date(t.getFullYear(),t.getMonth()+36,1);
    if(!tdMonth||tdMonth<first) tdMonth=first; if(tdMonth>last) tdMonth=last;
    const y=tdMonth.getFullYear(), mo=tdMonth.getMonth(), nd=new Date(y,mo+1,0).getDate(), lead=tdMonth.getDay();
    const inMonth=k=>{ const d=parseD(k); return d.getFullYear()===y&&d.getMonth()===mo; };
    if(!tdSel||!inMonth(tdSel)) tdSel=(y===t.getFullYear()&&mo===t.getMonth())?iso(t):iso(tdMonth);
    const entry=d=>{ const k=iso(d), e=dm.get(k); if(!e) return {d,rs:[],out:0,inn:0,bal:null};
      let rb=e.bal-e.delta, out=0, inn=0;
      const rs=[...e.items].sort((a,b)=>(b.amt>0)-(a.amt>0)).map(i=>{ if(i.amt>0) inn+=i.amt; else out-=i.amt; return {d,i,bal:rb+=i.amt}; });
      return {d,rs,out,inn,bal:e.bal}; };
    const cells=[]; for(let i=0;i<lead;i++) cells.push(`<span class="tdcell pad" aria-hidden="true"></span>`);
    for(let n=1;n<=nd;n++){
      const d=new Date(y,mo,n), k=iso(d), x=entry(d), past=d<t;
      cells.push(`<button type="button" class="tdcell ${k===tdSel?"on":""} ${k===iso(t)?"today":""} ${past?"past":""} ${x.rs.length?"":"quiet"}" data-tdsel="${k}" aria-pressed="${k===tdSel}" aria-label="${esc(dLong(d))}">
        <span class="cd">${n}</span>
        <span class="co">${x.out?both(`−${money(x.out)}`,short(-x.out).replace("$","")):""}</span>${x.inn?`<span class="ci pos">${both(`+${money(x.inn)}`,"+"+short(x.inn).replace("$",""))}</span>`:""}
        <b class="cb ${balCls(x.bal)}">${x.bal===null?"":both(money(x.bal),short(x.bal))}</b></button>`);
    }
    const atFirst=+tdMonth===+first, atLast=+tdMonth===+last;
    $("tdCal").innerHTML=`<div class="tdmnav"><button type="button" class="iconbtn" data-tdmon="-1" aria-label="Previous month" ${atFirst?"disabled":""}>&lsaquo;</button>
        <b>${tdMonth.toLocaleDateString("en-CA",{month:"long",year:"numeric"})}</b>
        <button type="button" class="iconbtn" data-tdmon="1" aria-label="Next month" ${atLast?"disabled":""}>&rsaquo;</button>
        ${atFirst?"":`<button type="button" class="linkbtn" data-tdmon="0">This month</button>`}</div>
      <div class="tdgrid tdmonth"><span class="tdwk">Sun</span><span class="tdwk">Mon</span><span class="tdwk">Tue</span><span class="tdwk">Wed</span><span class="tdwk">Thu</span><span class="tdwk">Fri</span><span class="tdwk">Sat</span>${cells.join("")}</div>`+
      (()=>{ const x=entry(parseD(tdSel));
        return `<div class="tdsel"><div class="tdselh"><b>${esc(day(x.d))}</b><span>Balance after <b class="${balCls(x.bal)}">${x.bal===null?"—":money2(x.bal)}</b></span>
          ${tdAdd===tdSel||x.bal===null?"":`<button class="chip" type="button" data-tdadd="${tdSel}">+ Add spending</button>`}</div>
          ${x.rs.length?detail(x):`<p class="tiny">${x.bal===null?"Before your starting balance.":"Nothing due this day."}</p>`}${form(x)}</div>`; })();
  }
  const f=card.querySelector(".tdform input[name=amt]"); if(f&&tdFocus){ f.focus({preventScroll:true}); tdFocus=false; }
  $("tdFoot").innerHTML=`<span>Next 7 days: ${tin?`<b class="pos">+${money(tin)}</b> in, `:""}<b>−${money(tout)}</b> out</span><span>Balance ${dLabel(end)} <b class="${bal<0?"neg":""}">${bal===null?"—":money2(bal)}</b></span>`;
}
let tdView=(()=>{ try{ return localStorage.getItem("waterline:todayView")||"list"; }catch(e){ return "list"; } })();
const tdOpen=new Set(); let tdSel="", tdAdd="", tdFocus=false, tdMonth=null;
let tdShow=(()=>{ try{ return localStorage.getItem("waterline:todayWeek")==="1"; }catch(e){ return false; } })();
$("todayCard").addEventListener("click",e=>{
  if(e.target.closest("#tdFold")){ tdShow=!tdShow; try{ localStorage.setItem("waterline:todayWeek",tdShow?"1":"0"); }catch(_){} safely(renderToday); return; }
  const v=e.target.closest("[data-tdview]"); if(v){ tdView=v.dataset.tdview; try{ localStorage.setItem("waterline:todayView",tdView); }catch(_){} safely(renderToday); return; }
  if(e.target.closest("#tdExpand")){
    const ks=[...$("tdList").querySelectorAll("[data-tdday]")].map(b=>b.dataset.tdday), all=ks.every(k=>tdOpen.has(k));
    ks.forEach(k=>all?tdOpen.delete(k):tdOpen.add(k)); safely(renderToday); return; }
  const row=e.target.closest("[data-tdday]"); if(row){ const k=row.dataset.tdday; tdOpen.has(k)?tdOpen.delete(k):tdOpen.add(k); safely(renderToday); return; }
  const mon=e.target.closest("[data-tdmon]"); if(mon){ const n=+mon.dataset.tdmon, t=today0();
    tdMonth=n?new Date(tdMonth.getFullYear(),tdMonth.getMonth()+n,1):new Date(t.getFullYear(),t.getMonth(),1); tdSel=""; tdAdd=""; safely(renderToday); return; }
  const sel=e.target.closest("[data-tdsel]"); if(sel){ tdSel=sel.dataset.tdsel; if(tdAdd&&tdAdd!==tdSel) tdAdd=""; safely(renderToday); return; }
  const add=e.target.closest("[data-tdadd]"); if(add){ tdAdd=tdAdd===add.dataset.tdadd?"":add.dataset.tdadd; tdFocus=!!tdAdd; safely(renderToday); return; }
  if(e.target.closest("[data-tdcancel]")){ tdAdd=""; safely(renderToday); }
});
$("todayCard").addEventListener("submit",e=>{
  const f=e.target.closest("[data-tdform]"); if(!f) return; e.preventDefault();
  const amt=Math.round(Math.abs(+f.elements.amt.value||0)*100)/100; if(!amt){ shakeField(f.elements.amt); return; }
  const date=f.dataset.tdform;
  if(state.start&&date<state.start){ flag("That's before your starting balance date",2200); return; }
  const sp={id:id(),date,amount:amt,name:f.elements.nm.value.trim().slice(0,80)}; doc.spends.push(sp);
  tdAdd=""; tdOpen.add(date); spendChanged(); safely(renderToday);
  loggedToast(sp,()=>{ spendChanged(); safely(renderToday); });
});
let spendMore=false;
function spendRow(x){
  return `<li><span class="sd">${dLabel(parseD(x.date))}</span><span class="sn">${esc(x.name||"Spending")}</span>
    <b>−${money2(x.amount)}</b><button class="x" data-killspend="${x.id}" aria-label="Remove ${esc(x.name||"spending")} ${money2(x.amount)}"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></li>`;
}
function renderSpend(){
  const card=$("spendCard"); if(!card) return;
  const b=doc.budget, wk=b.period==="weekly";
  card.querySelectorAll("[data-sper]").forEach(c=>{ const on=c.dataset.sper===b.period; c.classList.toggle("on",on); c.setAttribute("aria-pressed",String(on)); });
  card.querySelectorAll("[data-sbuf]").forEach(c=>{ const on=+c.dataset.sbuf===b.buffer; c.classList.toggle("on",on); c.setAttribute("aria-pressed",String(on)); });
  if(document.activeElement!==$("spBuf")) $("spBuf").value=[0,50,100].includes(b.buffer)?"":b.buffer;
  if(document.activeElement!==$("spStart")) $("spStart").value=iso(spendPeriod(today0()).start);
  $("spStartReset").hidden=!b.anchor;
  if(!$("spDate").value) $("spDate").value=iso(today0());
  const has=state.inflow.length+state.outflow.length>0;
  const a=allowance(), per=a.per;
  $("spRange").textContent=`${dLabel(per.start)} – ${dLabel(per.end)}`;
  $("spKicker").textContent=!has?"Spending money":a.left<0?(wk?"Over this week by":"Over these two weeks by"):(wk?"Left to spend this week":"Left to spend these two weeks");
  const big=$("spLeft"); popNumber(big,has?money(Math.abs(a.left)):"—"); big.classList.toggle("neg",has&&a.left<0);
  const perDay=a.left>0&&a.daysLeft>1?` · about ${money(a.left/a.daysLeft)} a day for ${plural(a.daysLeft,"day")}`:"";
  $("spSub").textContent=!has?"":`${money(a.spent)} spent of ${money(a.total)}${perDay}`;
  const bar=$("spBar"); bar.hidden=!has||!a.total&&!a.spent;
  const pct=a.total?Math.min(100,a.spent/a.total*100):(a.spent?100:0);
  bar.firstElementChild.style.width=pct+"%"; bar.classList.toggle("over",a.left<0); bar.classList.toggle("near",a.left>=0&&pct>=80);
  bar.setAttribute("aria-valuenow",String(Math.round(pct)));
  const buf=b.buffer?`, less your ${money(b.buffer)} buffer`:"";
  const split=a.n>1?`, shared evenly over the ${plural(a.n,wk?"week":"two-week period")} until then`:"";
  $("spNote").innerHTML=!has?"Add your income and bills below and Waterline works out how much you can spend each week, on top of the bills, without dipping below your buffer."
    :a.spare<=0?`<b>Nothing spare right now.</b> Your forecast drops to ${money(a.low.bal)} on ${dLabel(a.low.date)}, which is ${b.buffer?`below your ${money(b.buffer)} buffer`:"as low as it can go"}. Anything you log still comes off the forecast.`
    :`This is on top of the bills in your plan. Your balance's lowest point from today is ${money(a.low.bal)} on ${dLabel(a.low.date)}${buf}${split}. Unspent money carries forward.`;
  const older=doc.spends.filter(x=>parseD(x.date)<per.start).sort((x,y)=>y.date.localeCompare(x.date));
  $("spList").innerHTML=a.spends.map(spendRow).join("")||(has?`<li class="none">Nothing logged ${wk?"this week":"in these two weeks"} yet.</li>`:"");
  $("spOld").innerHTML=spendMore?older.slice(0,40).map(spendRow).join(""):"";
  const m=$("spMore"); m.hidden=!older.length; m.textContent=spendMore?"Hide earlier spending":`Show earlier spending (${older.length})`;
  m.setAttribute("aria-expanded",String(spendMore));
}
function spendChanged(){ safely(renderSpend); safely(renderToday); save(); }
$("spendCard").addEventListener("click",e=>{
  const per=e.target.closest("[data-sper]"); if(per){ doc.budget.period=per.dataset.sper; spendChanged(); return; }
  const bf=e.target.closest("[data-sbuf]"); if(bf){ doc.budget.buffer=+bf.dataset.sbuf; spendChanged(); return; }
  if(e.target.closest("#spStartReset")){ doc.budget.anchor=""; spendChanged(); flag("Periods start on pay day",1400); return; }
  if(e.target.closest("#spMore")){ spendMore=!spendMore; safely(renderSpend); return; }
  if(e.target.closest("#spSetBtn")){ const s=$("spSet"), open=s.hidden; s.hidden=!open; e.target.closest("#spSetBtn").setAttribute("aria-expanded",String(open)); return; }
  const k=e.target.closest("[data-killspend]"); if(k){
    const i=doc.spends.findIndex(x=>x.id===k.dataset.killspend); if(i<0) return;
    const [gone]=doc.spends.splice(i,1); spendChanged();
    undoToast(`Removed ${nameOf(gone,"spending")} (${money2(gone.amount)})`,()=>{ doc.spends.splice(Math.min(i,doc.spends.length),0,gone); safely(renderSpend); });
  }
});
$("spBuf").addEventListener("change",e=>{ const v=Math.max(0,Math.round(+e.target.value||0)); doc.budget.buffer=v; e.target.blur(); spendChanged(); });
$("spStart").addEventListener("change",e=>{ if(!/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) return; doc.budget.anchor=e.target.value; e.target.blur(); spendChanged(); });
$("spLog").addEventListener("submit",e=>{
  e.preventDefault();
  const amt=Math.round(Math.abs(+$("spAmt").value||0)*100)/100;
  if(!amt){ shakeField($("spAmt")); flag("Enter an amount",1400); return; }
  const date=/^\d{4}-\d{2}-\d{2}$/.test($("spDate").value)?$("spDate").value:iso(today0());
  const sp={id:id(),date,amount:amt,name:$("spName").value.trim().slice(0,80)}; doc.spends.push(sp);
  $("spAmt").value=""; $("spName").value=""; $("spDate").value=iso(today0());
  spendChanged(); $("spAmt").focus({preventScroll:true});
  loggedToast(sp,()=>spendChanged());
});
/* Everything on Overview that is worked out from the rows: tiles, pie, the month in one line. */
function budgetFigures(){
  const {income,t,out,save}=budgetTotals(), sp=doc.split;
  const pct=v=>income>0?(v/income*100):0;
  const gap=(got,target)=>{
    if(income<=0) return "Add your income to see this as a share.";
    const over=got-target;
    if(Math.abs(over)<2) return `Right on your ${target}% target.`;
    return over>0?`${over.toFixed(0)} points above your ${target}% target.`
                 :`${Math.abs(over).toFixed(0)} points under target.`;
  };
  const tile=(k,label,val,target,copy)=>{
    const got=pct(val);
    return `<div class="bucket ${k}">
      <div class="h4" style="color:var(--${k})">${label}</div>
      <span class="big num">${money(Math.round(val))}</span>
      <span class="pct">${income>0?got.toFixed(0)+"% of income":"—"}${target!=null?` · target ${target}%`:""}</span>
      <div class="meter"><i style="width:${Math.min(100,Math.max(0,got))}%"></i>
        ${target!=null?`<span class="tgt" style="left:${Math.min(100,target)}%"></span>`:""}</div>
      <p>${copy}</p></div>`;
  };
  $("buckets").innerHTML=
    tile("need","Needs",t.need,sp.need,gap(pct(t.need),sp.need))+
    tile("want","Wants",t.want,sp.want,gap(pct(t.want),sp.want))+
    tile("debt","Debt payments",t.debt,null,
      debtPlan()?`From your <a href="#/debt">debt plan</a> — debt-free by ${debtPlan().end.toLocaleDateString("en-CA",{month:"short",year:"numeric"})}.`
      :t.debt>0?"Comes straight out of what you could save.":"Nothing going to debt right now.")+
    tile("save","Savings",save,sp.save,
      save<0?"You are short each month. Something else is covering the gap.":gap(pct(save),sp.save));

  $("tNeed").value=sp.need; $("tWant").value=sp.want; $("tSave").value=sp.save;
  const sum=sp.need+sp.want+sp.save;
  $("tSum").innerHTML = sum===100 ? `<span style="color:var(--gain)">= 100%</span>`
    : `<span style="color:var(--amber)">= ${sum}% — targets should total 100</span>`;

  const unc=[];
  state.outflow.forEach(it=>{ if(!it.cat) unc.push(it.name||"(unnamed)"); });
  (state.oneoffs||[]).forEach(o=>{ if(o.dir==="out"&&!o.cat) unc.push(o.name||"(unnamed)"); });
  $("uncatFlag").innerHTML = unc.length
    ? `<div class="note warn"><strong>${unc.length} item${unc.length>1?"s":""} still uncategorised</strong> —
       ${esc(unc.slice(0,5).join(", "))}${unc.length>5?` and ${unc.length-5} more`:""}.
       Until they have a category they sit outside the split above.</div>` : "";

  $("budgetTot").textContent=money(Math.round(out))+" / mo out";
  safely(renderDonut);

  const tone=save<0?"var(--signal)":"var(--gain)";
  $("budgetSummary").innerHTML=`
    <p style="font-size:19px;line-height:1.55;max-width:66ch;letter-spacing:-.012em">
      You take in <b>${money(Math.round(income))}</b> a month and send out <b>${money(Math.round(out))}</b>,
      which leaves <b style="color:${tone}">${money(Math.round(save))}</b>.
      ${income>0?` Needs take ${pct(t.need).toFixed(0)}%, wants ${pct(t.want).toFixed(0)}%,
      and debt payments ${pct(t.debt).toFixed(0)}% of your pay.`:""}
      ${save<0?` The gap is being covered by something — credit, savings, or someone else. Worth naming which.`
       :(t.debt>0?` Clear the debt and that ${money(Math.round(t.debt))} a month becomes savings.`:"")}
    </p>`;
}

/* ---- the donut: one overview of where the month goes ---- */
let sliceMode="cat";
function budgetSlices(mode,sc){
  sc=sc||state;
  const {income,t,out,save}=budgetTotals(sc), span=spanMonths(), list=[];
  if(mode==="item"){
    const lines=[];
    sc.outflow.filter(it=>!isMove(it)).forEach(it=>lines.push({label:it.name||"(unnamed)",cat:it.cat||"",val:monthly(it,sc.start),
      sub:(FREQS.find(f=>f[0]===it.freq)||["",""])[1]}));
    (sc.oneoffs||[]).filter(o=>o.dir==="out").forEach(o=>lines.push({label:o.name||"(unnamed)",cat:o.cat||"",
      val:Math.abs(+o.amount||0)/span,sub:"one-off, spread"}));
    if(!debtPlan()) (doc.loans||[]).forEach(L=>{ const a=amortize(L);
      if(L.fc&&a.end&&a.end>=parseD(sc.start)) lines.push({label:loanLabel(L),cat:"debt",val:a.pay*a.ppy/12,sub:L.kind==="card"?"card payment":"loan payment"}); });
    lines.sort((a,b)=>b.val-a.val);
    const top=lines.slice(0,9), rest=lines.slice(9);
    if(rest.length) top.push({label:"Everything else",cat:"",val:rest.reduce((s,x)=>s+x.val,0),sub:plural(rest.length,"item")});
    const seen={};
    top.forEach(l=>{ const k=l.cat||"ink-faint"; seen[k]=(seen[k]||0)+1;
      const mix=Math.max(38,100-(seen[k]-1)*17);
      list.push({...l,key:k,color:`color-mix(in srgb,var(--${k}) ${mix}%,var(--panel))`}); });
  } else {
    [["need","Needs"],["want","Wants"],["debt","Debt payments"],["","Uncategorised"]].forEach(([k,l])=>{
      if(t[k]>0.005) list.push({label:l,cat:k,key:k||"ink-faint",val:t[k],color:`var(--${k||"ink-faint"})`}); });
  }
  if(save>0.005) list.push({label:"Left over",cat:"save",key:"save",val:save,color:"var(--save)",sub:"savings"});
  return{list,income,out,save};
}
function arcPath(cx,cy,r,a0,a1){
  const p=a=>[cx+r*Math.sin(a),cy-r*Math.cos(a)];
  const [x0,y0]=p(a0),[x1,y1]=p(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1-a0>Math.PI?1:0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
/* Pure SVG so the report can reuse it with fixed print colours. */
function donutSVG(list,opt){
  opt=opt||{}; const S=200, c=S/2, ring=opt.ring||30, r=c-ring/2-2, track=opt.track||"var(--hair)";
  const total=list.reduce((s,x)=>s+x.val,0);
  let svg=`<svg viewBox="0 0 ${S} ${S}" role="img" aria-label="${esc(opt.label||"Budget breakdown")}">
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${track}" stroke-width="${ring}"/>`;
  if(total>0){
    const gap=list.length>1?0.018:0;
    let a=0;
    list.forEach((s,i)=>{
      const sweep=s.val/total*Math.PI*2;
      if(list.length===1) svg+=`<circle data-i="${i}" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${ring}"/>`;
      else if(sweep>gap*1.5) svg+=`<path data-i="${i}" d="${arcPath(c,c,r,a+gap/2,a+sweep-gap/2)}" fill="none" stroke="${s.color}" stroke-width="${ring}"><title>${esc(s.label)}: ${money(Math.round(s.val))}</title></path>`;
      a+=sweep;
    });
  }
  return svg+`</svg>`;
}
function renderDonut(){
  const {list,income,out,save}=budgetSlices(sliceMode);
  document.querySelectorAll("[data-slice]").forEach(b=>b.classList.toggle("on",b.dataset.slice===sliceMode));
  const base=Math.max(income,out);
  const mid = !list.length
    ? `<b>—</b><span>add bills to see where it goes</span>`
    : save>=0 ? `<b>${money(Math.round(save))}</b><span>left of ${money(Math.round(income))} coming in</span>`
              : `<b style="color:var(--signal)">${money(Math.round(-save))}</b><span>more going out than coming in</span>`;
  $("donutBox").innerHTML=donutSVG(list)+`<div class="mid">${mid}</div>`;
  const midB=$("donutBox").querySelector(".mid b"); if(midB){const L=midB.textContent.length; midB.classList.toggle("long",L>8&&L<=11); midB.classList.toggle("xlong",L>11);}
  $("donutLegend").innerHTML = list.length
    ? list.map((s,i)=>`<div class="lrow" data-li="${i}"><i style="background:${s.color}"></i>
        <span class="nm" title="${esc(s.label)}">${esc(s.label)}${s.sub?`<small>${esc(s.sub)}</small>`:""}</span>
        <span class="amt">${money2(s.val)}</span>
        <span class="shr">${income>0?(s.val/income*100).toFixed(1)+"%":(base>0?(s.val/base*100).toFixed(1)+"%":"—")}</span></div>`).join("")
      +`<div class="lrow tot"><i></i><span class="nm">${income>0?"Share of income":"Share of spending"}</span>
        <span class="amt">${money2(income>0?income:out)}</span><span class="shr">${income>0?"in":"out"}</span></div>`
    : `<p class="empty" style="padding:0">Nothing to break down yet. Add a bill above.</p>`;
}
function hiSlice(i){
  document.querySelectorAll("#donutBox [data-i]").forEach(p=>p.style.opacity=(i==null||p.dataset.i===String(i))?"":"0.25");
  document.querySelectorAll("#donutLegend [data-li]").forEach(r=>r.classList.toggle("dim",i!=null&&r.dataset.li!==String(i)));
}

/* ============================================================
   8. FORECAST
   ============================================================ */
function comparing(){ return doc.compare&&doc.baseId!==doc.activeId&&!!byId(doc.baseId) }
function baseline(){ return comparing()?project(byId(doc.baseId)):null }
function paintCompare(p,gp){
  const strip=$("cmpStrip"); if(!strip) return;
  strip.dataset.on=gp?"1":"0";
  if(!gp) return;
  $("cmpBaseName").textContent=gp.noPlan?"Without the debt plan":byId(doc.baseId).name;
  $("cmpThisName").textContent=gp.noPlan?"With it":state.name;
  $("cmpBaseVal").textContent=money2(gp.low.bal);
  $("cmpThisVal").textContent=money2(p.low.bal);
  const diff=p.low.bal-gp.low.bal, el=$("cmpDelta");
  if(Math.abs(diff)<0.005){ el.textContent="Same lowest point"; el.className="delta"; }
  else{ el.textContent=`${money2(Math.abs(diff))} ${diff>0?"better":"worse"} at the bottom`;
        el.className="delta "+(diff>0?"pos":"neg"); }
}
function updateVerdict(p){
  const lEl=$("sLow"); lEl.textContent=money2(p.low.bal); lEl.className=p.low.bal<0?"neg":"";
  $("sDays").textContent=p.under;
  const b=budgetTotals(), nEl=$("sNet");
  nEl.textContent=(b.save>=0?"+":"")+money(Math.round(b.save)); nEl.className=b.save<0?"neg":"pos";
  const box=$("verdict"), title=$("vTitle"), body=$("vBody");
  const n=state.inflow.length+state.outflow.length+(state.oneoffs||[]).length+(doc.loans||[]).filter(L=>L.fc).length;
  if(!n){ box.classList.remove("under");
    title.textContent="Nothing to forecast yet";
    body.innerHTML=`Add your income and bills on the <a href="#/overview">Overview page</a> and this fills in.`; }
  else if(p.low.bal<0){ box.classList.add("under");
    const fu=p.firstUnder||p.low.date, same=+fu===+p.low.date;
    title.textContent=`You go under on ${dLong(fu)}`;
    body.textContent=same
      ? `The balance bottoms out at ${money2(p.low.bal)}. Cover ${money2(Math.abs(p.low.bal))} before then and every payment clears.`
      : `It keeps falling to ${money2(p.low.bal)} on ${dLong(p.low.date)}. Cover ${money2(Math.abs(p.low.bal))} by ${dLabel(fu)} and every payment clears.`; }
  else{ box.classList.remove("under");
    title.textContent="You stay above zero";
    body.textContent=`The tightest moment is ${dLong(p.low.date)} at ${money2(p.low.bal)}. That is your real buffer, not the month-end figure.`; }
}
/* Forecast list: one row per day that has money moving, totals combined, tap or Expand all for each
   payment with the balance after it, and + to log spending on that day */
const fcOpen=new Set(); let fcAdd="", fcFocus=false;
const fcForm=k=>`<form class="tdform" data-fcform="${k}" autocomplete="off" novalidate>
    <span class="tiny">Log spending on ${dLabel(parseD(k))}</span>
    <input name="amt" class="t-input" type="number" step="0.01" min="0" inputmode="decimal" placeholder="Amount" aria-label="Amount" required>
    <input name="nm" type="text" maxlength="80" placeholder="What for (optional)" aria-label="What it was for">
    <button class="btn fill sm" type="submit">Add</button><button class="linkbtn" type="button" data-fccancel>Cancel</button></form>`;
function ledger(p){
  const t=today0(), tk=iso(t), buf=+doc.budget.buffer||0;
  const balCls=v=>v<0?"neg":v<buf?"low":"";
  const days=p.series.filter(d=>d.items.length||iso(d.date)===tk), show=days.slice(0,ledgerRows);
  $("moreBtn").style.display=days.length>ledgerRows?"block":"none";
  const list=$("fcList");
  const anyItems=days.some(d=>d.items.length);
  const allOpen=anyItems&&show.filter(d=>d.items.length).every(d=>fcOpen.has(iso(d.date)));
  const ex=$("fcExpand"); ex.hidden=!anyItems; ex.textContent=allOpen?"Collapse all":"Expand all"; ex.setAttribute("aria-expanded",String(allOpen));
  if(!days.length){ list.innerHTML=`<li class="nil"><div class="tdline"><div class="tdrow"><span class="tn">Nothing lands in this window yet.</span></div></div></li>`; return; }
  const lowK=iso(p.low.date);
  list.innerHTML=show.map(d=>{
    const k=iso(d.date), items=[...d.items].sort((a,b)=>(b.amt>0)-(a.amt>0));
    let out=0, inn=0, rb=d.bal-d.delta; const after=items.map(i=>{ if(i.amt>0) inn+=i.amt; else out-=i.amt; return rb+=i.amt; });
    const counts=new Map(); items.forEach(i=>counts.set(i.name,(counts.get(i.name)||0)+1));
    const names=[...counts].map(([n,c])=>c>1?`${n} ×${c}`:n);
    const what=!items.length?"Nothing due":names.slice(0,2).join(", ")+(names.length>2?` +${names.length-2} more`:"");
    const amt=(inn?`<span class="pos">+${money2(inn)}</span>`:"")+(out?`<span>−${money2(out)}</span>`:"")||`<span class="dash">—</span>`;
    const open=items.length&&fcOpen.has(k), tag=items.length?"button":"div";
    const lbl=k===tk?"Today":d.date.toLocaleDateString("en-CA",{weekday:"short",month:"short",day:"numeric",year:d.date.getFullYear()!==t.getFullYear()?"numeric":undefined});
    const detail=open?`<ul class="tdx">${items.map((i,ix)=>`<li><span>${i.oid?`<button class="linkbtn" data-off="${i.oid}" title="Edit this one-off">${esc(i.name)}</button>`:esc(i.name)}${i.sid?` <button class="x" data-fckill="${i.sid}" aria-label="Remove ${esc(i.name)}"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>`:""}</span>
      <span class="${i.amt>0?"pos":""}">${i.amt>0?"+":"−"}${money2(Math.abs(i.amt))}</span><b class="${balCls(after[ix])}">${money2(after[ix])}</b></li>`).join("")}</ul>`:"";
    return `<li class="${items.length?"has":"nil"}${k===lowK?" lowday":""}"><div class="tdline"><${tag} class="tdrow" ${items.length?`type="button" data-fcday="${k}" aria-expanded="${!!open}"`:""}>
      <span class="td">${esc(lbl)}</span><span class="tn">${esc(what)}${items.length>1?`<small>${items.length} items</small>`:""}${k===lowK?`<small class="lowtag">lowest point</small>`:""}</span>
      <span class="ta">${amt}</span><b class="tb ${balCls(d.bal)}">${money2(d.bal)}</b></${tag}>
      <button class="tdadd" type="button" data-fcadd="${k}" aria-label="Log spending on ${esc(lbl)}" title="Log spending"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M6 2.5v7M2.5 6h7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>
      ${detail}${fcAdd===k&&!selDayPanelOwns(k)?fcForm(k):""}</li>`;
  }).join("");
  const f=list.querySelector(".tdform input[name=amt]"); if(f&&fcFocus){ f.focus({preventScroll:true}); fcFocus=false; }
}
/* the add-spending form shows in the calendar's day panel when the calendar is open, else in the list */
const selDayPanelOwns=k=>ledgerView==="cal"&&selDay===k;
document.addEventListener("click",e=>{
  if(route!=="forecast") return;
  if(e.target.closest("#fcExpand")){
    const ks=[...$("fcList").querySelectorAll("[data-fcday]")].map(b=>b.dataset.fcday), all=ks.every(k=>fcOpen.has(k));
    ks.forEach(k=>all?fcOpen.delete(k):fcOpen.add(k)); ledger(project()); return; }
  const row=e.target.closest("[data-fcday]"); if(row){ const k=row.dataset.fcday; fcOpen.has(k)?fcOpen.delete(k):fcOpen.add(k); ledger(project()); return; }
  const add=e.target.closest("[data-fcadd]"); if(add){ fcAdd=fcAdd===add.dataset.fcadd?"":add.dataset.fcadd; fcFocus=!!fcAdd; renderForecast(); return; }
  if(e.target.closest("[data-fccancel]")){ fcAdd=""; renderForecast(); return; }
  const kill=e.target.closest("[data-fckill]"); if(kill){ e.stopPropagation();
    const i=doc.spends.findIndex(x=>x.id===kill.dataset.fckill); if(i<0) return;
    const [gone]=doc.spends.splice(i,1); renderForecast(); save();
    undoToast(`Removed ${nameOf(gone,"spending")} (${money2(gone.amount)})`,()=>{ doc.spends.splice(Math.min(i,doc.spends.length),0,gone); renderForecast(); save(); });
  }
});
document.addEventListener("submit",e=>{
  const f=e.target.closest("[data-fcform]"); if(!f) return; e.preventDefault();
  const amt=Math.round(Math.abs(+f.elements.amt.value||0)*100)/100; if(!amt){ shakeField(f.elements.amt); return; }
  const date=f.dataset.fcform;
  if(state.start&&date<state.start){ flag("That's before your starting balance date",2200); return; }
  const sp={id:id(),date,amount:amt,name:f.elements.nm.value.trim().slice(0,80)}; doc.spends.push(sp);
  fcAdd=""; fcOpen.add(date); renderForecast(); save();
  loggedToast(sp,()=>renderForecast());
});
/* the length slider: redraw as it moves, remember it when let go */
let hRaf=0;
function paintHorizon(){ const r=$("hRange"); if(!r) return; r.value=horizonM; $("hVal").textContent=hLabel(horizonM);
  r.style.setProperty("--p",((horizonM-1)/(HMAX-1)*100)+"%"); r.setAttribute("aria-valuetext",hLabel(horizonM)); }
$("hRange").addEventListener("input",e=>{ setHorizon(e.target.value); paintHorizon();
  cancelAnimationFrame(hRaf); hRaf=requestAnimationFrame(renderForecast); });
$("hRange").addEventListener("change",()=>{ try{ localStorage.setItem("waterline:horizonM",String(horizonM)); }catch(e){} paintPeek&&safely(paintPeek); });
document.addEventListener("click",e=>{ const j=e.target.closest("[data-hjump]"); if(!j) return;
  setHorizon(+j.dataset.hjump); paintHorizon(); try{ localStorage.setItem("waterline:horizonM",String(horizonM)); }catch(err){} renderForecast(); });
function kShort(n){ const a=Math.abs(n), sg=n<0?"−":"+";
  return sg+(a>=1000?(a/1000).toFixed(a>=10000?0:1).replace(/\.0$/,"")+"k":String(Math.round(a))); }
const calProj=p=>{ const end=addDays(today0(),CALDAYS); return p&&p.to>=end?p:projectTo(end); };
function renderCalendar(p){
  const lowKey0=p?iso(p.low.date):"";
  p=calProj(p);
  const dm=dayMap(p);
  const firstMonth=new Date(p.from.getFullYear(),p.from.getMonth(),1);
  const lastMonth=new Date(p.to.getFullYear(),p.to.getMonth(),1);
  if(!calMonth) calMonth=new Date(firstMonth);
  if(calMonth<firstMonth) calMonth=new Date(firstMonth);
  if(calMonth>lastMonth) calMonth=new Date(lastMonth);
  const first=new Date(calMonth.getFullYear(),calMonth.getMonth(),1);
  const dim=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
  const lead=first.getDay();
  $("calMonth").textContent=first.toLocaleDateString("en-CA",{month:"long",year:"numeric"});
  $("calPrev").disabled=first<=firstMonth;
  $("calNext").disabled=first>=lastMonth;
  const todayKey=iso(new Date()), lowKey=lowKey0;
  let html="";
  for(let i=0;i<lead;i++) html+=`<div class="cell blank"></div>`;
  for(let day=1;day<=dim;day++){
    const d=new Date(first.getFullYear(),first.getMonth(),day), k=iso(d), e=dm.get(k);
    const sel=k===selDay?" sel":"";
    if(!e){ html+=`<button class="cell${sel}" data-day="${k}" disabled style="cursor:default;opacity:.55"><span class="d">${day}</span></button>`; continue; }
    const cls=[k===lowKey?"low":(e.bal<0?"below":""),k===todayKey?"today":"",sel.trim()].filter(Boolean).join(" ");
    const dots=e.items.length
      ? `<span class="has">${e.items.slice(0,6).map(i=>`<i class="${i.oid?"one":""}"></i>`).join("")}</span>`:"";
    const delta=e.delta!==0
      ? `<span class="delta"${k===lowKey?"":` style="color:${e.delta>0?"var(--gain)":"var(--ink)"}"`}>${e.delta>0?"+":""}${money(Math.round(e.delta))}</span>`:"";
    html+=`<button class="cell ${cls}" data-day="${k}" title="${esc(e.items.map(i=>i.name).join(", "))}">
      <span class="d">${day}</span>${dots}${delta}${e.delta!==0?`<span class="dk">${kShort(e.delta)}</span>`:""}<span class="runbal">${money(Math.round(e.bal))}</span></button>`;
  }
  const tail=(7-((lead+dim)%7))%7;
  for(let i=0;i<tail;i++) html+=`<div class="cell blank"></div>`;
  $("calGrid").innerHTML=html;
  renderDayPanel(dm);
}
/* the expanded day: every movement, plus add income / expense right there */
let selDay=null;
function renderDayPanel(dm){
  const panel=$("dayPanel");
  const e=selDay?dm.get(selDay):null;
  if(!e){ if(selDay&&!e) selDay=null; homeOneoff(); panel.hidden=true; return; }
  panel.hidden=false;
  const d=parseD(selDay);
  const items=[...e.items].sort((a,b)=>(b.amt>0)-(a.amt>0)||Math.abs(b.amt)-Math.abs(a.amt));
  let rb=e.bal-e.delta; const after=items.map(i=>rb+=i.amt);
  const freqL=f=>(FREQS.find(x=>x[0]===f)||["",""])[1];
  $("dayPanelBody").innerHTML=`
    <div class="dhead"><div class="h4">${d.toLocaleDateString("en-CA",{weekday:"long",month:"long",day:"numeric"})}</div>
      ${e.delta?`<span class="net ${e.delta>0?"pos":"neg"}">${e.delta>0?"+":""}${money2(e.delta)} net</span>`:""}
      <span class="bal">balance after <b style="${e.bal<0?"color:var(--signal)":""}">${money2(e.bal)}</b></span>
      <button class="x" id="dayClose" aria-label="Close day"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>
    <ul class="dlist">${items.length?items.map((i,ix)=>{
      const c=i.amt>0?"gain":(i.cat||"ink-faint");
      const what=i.freq==="spend"?"logged spending":i.freq==="plan"?"debt plan payment":i.freq==="invest"?"investing, after your debt plan":i.freq==="loan"?"loan payment":i.freq==="card"?"card payment":i.oid?(i.amt>0?"one-off income":"one-off")+(i.cat?` · ${CATLABEL[i.cat].toLowerCase()}`:"")
        :`${freqL(i.freq).toLowerCase()} ${i.amt>0?"income":"bill"}${i.cat&&i.amt<0?` · ${CATLABEL[i.cat].toLowerCase()}`:""}`;
      const acts=i.oid?`<span class="acts"><button data-editoff="${i.oid}">Edit</button><button class="rm" data-killoff="${i.oid}">Remove</button></span>`
        :i.sid?`<span class="acts"><button class="rm" data-fckill="${i.sid}">Remove</button></span>`
        :i.freq==="loan"||i.freq==="card"?`<span class="acts"><a href="#/debt" style="font-size:12.5px;color:var(--ink-faint);padding:4px 7px">On Debt</a></span>`
        :`<span class="acts"><a href="#/overview" style="font-size:12.5px;color:var(--ink-faint);padding:4px 7px">On Overview</a></span>`;
      return `<li><i style="background:var(--${c})"></i><span class="nm" title="${esc(i.name)}">${esc(i.name)}<small>${esc(what)}</small></span>
        <span class="mv ${i.amt>0?"pos":"neg"}">${i.amt>0?"+":"−"}${money2(Math.abs(i.amt))}<small class="rb ${after[ix]<0?"neg":""}">${money2(after[ix])}</small></span>${acts}</li>`;
    }).join(""):`<li class="none">Nothing lands on this day.</li>`}</ul>
    <div class="dayadd">
      <button class="btn fill sm" data-fcadd="${selDay}">Log spending</button>
      <button class="btn ghost sm" data-dayadd="out">Add an expense</button>
      <button class="btn ghost sm" data-dayadd="in">Add income</button>
    </div>${fcAdd===selDay?fcForm(selDay):""}`;
  const f=$("dayPanelBody").querySelector(".tdform input[name=amt]"); if(f&&fcFocus){ f.focus({preventScroll:true}); fcFocus=false; }
}
/* what to draw as the dashed comparison line: a What-if baseline, or else the forecast without the debt plan */
function forecastGhost(){
  const gp=baseline(); if(gp) return gp;
  if(debtPlan()){ const g=project(state,{plan:"none"}); g.noPlan=true; return g; }
  return null;
}
function paintPlanBar(){
  const bar=$("planBar"); if(!bar) return;
  const f=debtFacts(), plan=debtPlan(), pv=plan||debtPlan(true);
  if(!f.total||!pv){ bar.hidden=true; return; }
  bar.hidden=false;
  const end=pv.end.toLocaleDateString("en-CA",{month:"short",year:"numeric"});
  bar.className="planbar"+(plan?" on":"");
  bar.innerHTML=plan
    ? `<span class="pdot"></span><span><b>Your debt plan is in this forecast</b> — ${money2(plan.pay)} a month to debts from ${dLabel(plan.start)}, debt-free by ${end}.${afterDebt(plan)?` Then the same amount goes to ${esc(invName(afterDebt(plan).target))} every month.`:""}${plan.replace?" Your Debt payment bills are paused while it runs.":""}${(doc.loans||[]).some(L=>L.fc)?" It pays your loans and cards instead of their own schedules.":""} The dashed line is the forecast without it.</span>
       <span class="pacts"><a class="chip" href="#/debt">Adjust</a><button class="chip" id="planOffBar">Turn off</button></span>`
    : `<span class="pdot"></span><span><b>See your debt plan here.</b> Paying ${money2(pv.pay)} a month clears everything by ${end}.</span>
       <span class="pacts"><button class="chip on" id="planOnBar">Add it to the forecast</button></span>`;
}
function renderForecast(){
  safely(paintHorizon);
  const p=project(), gp=forecastGhost();
  safely(paintPlanBar);
  safely(()=>updateVerdict(p));
  safely(()=>ledger(p));
  safely(()=>renderCalendar(p));
  safely(()=>paintCompare(p,gp));
  safely(()=>drawChart("chart",p,gp));
  safely(renderAccounts);
  $("calView").hidden=ledgerView!=="cal";
  $("listView").hidden=ledgerView==="cal";
  $("viewTitle").textContent=ledgerView==="cal"?"Calendar":"Day by day";
  document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("on",b.dataset.view===ledgerView));
}

/* ============================================================
   9. WHAT-IF
   ============================================================ */
function renderWhatIf(){
  $("scenTabs").innerHTML=doc.scenarios.map(sc=>
    `<button class="chip ${sc.id===doc.activeId?"on":""}" data-scen="${sc.id}">${esc(sc.name)}${sc.id===doc.baseId&&doc.scenarios.length>1?" · baseline":""}</button>`).join("");
  $("baseSel").innerHTML=doc.scenarios.map(sc=>
    `<option value="${sc.id}"${sc.id===doc.baseId?" selected":""}>${esc(sc.name)}</option>`).join("");
  $("cmpToggle").checked=!!doc.compare;
  $("dropScen").hidden=doc.scenarios.length<2;

  const p=project(), gp=baseline();
  safely(()=>drawChart("chart2",p,gp));

  const b=budgetTotals(state);
  const bb=gp?budgetTotals(byId(doc.baseId)):null;
  const dd=(a,c)=>{ const x=a-c; return `<span class="${x>0?"pos":x<0?"neg":""}">${x>0?"+":""}${money(Math.round(x))}</span>`; };
  $("whatifStats").innerHTML=`
    <div class="stat"><div class="h4">Lowest point</div><b class="num ${p.low.bal<0?"neg":""}">${money2(p.low.bal)}</b>
      <span>${dLong(p.low.date)}${gp?` · baseline ${money2(gp.low.bal)}`:""}</span></div>
    <div class="stat"><div class="h4">Left each month</div><b class="num ${b.save<0?"neg":"pos"}">${money(Math.round(b.save))}</b>
      <span>${bb?`baseline ${money(Math.round(bb.save))} · ${dd(b.save,bb.save)}`:"after every bill"}</span></div>`;

  if(!gp){
    $("diffBody").innerHTML=`<tr><td colspan="4" class="empty">Turn on compare, or duplicate this plan, to see a line-by-line difference.</td></tr>`;
    return;
  }
  const base=byId(doc.baseId);
  const key=it=>(it.name||"").trim().toLowerCase();
  const mapOf=sc=>{
    const m=new Map();
    sc.outflow.forEach(it=>m.set(key(it),{it,m:monthly(it,sc.start),dir:"out"}));
    sc.inflow.forEach(it=>m.set("in:"+key(it),{it,m:-monthly(it,sc.start),dir:"in"}));
    return m;
  };
  const A=mapOf(base), B=mapOf(state);
  const names=[...new Set([...A.keys(),...B.keys()])];
  const fq=it=>(FREQS.find(f=>f[0]===it.freq)||["","—"])[1].toLowerCase();
  const diffs=names.map(n=>{
    const a=A.get(n), b2=B.get(n);
    const am=a?a.m:0, bm=b2?b2.m:0;
    const ref=(b2||a);
    return{ name:ref.it.name||"(unnamed)",
      aTxt:a?`${money2(Math.abs(a.m))} ${fq(a.it)}`:"not in baseline",
      bTxt:b2?`${money2(Math.abs(b2.m))} ${fq(b2.it)}`:"removed",
      delta:bm-am };
  }).filter(x=>Math.abs(x.delta)>0.005).sort((a,b2)=>Math.abs(b2.delta)-Math.abs(a.delta));
  $("diffBody").innerHTML = diffs.length ? diffs.map(x=>`
    <tr><td>${esc(x.name)}</td><td style="color:var(--ink-soft)">${x.aTxt}</td><td>${x.bTxt}</td>
      <td class="r"><span class="${x.delta>0?"neg":"pos"}">${x.delta>0?"+":""}${money2(x.delta)}</span></td></tr>`).join("")
    : `<tr><td colspan="4" class="empty">These two plans have the same recurring items. Any difference is in the one-offs or the starting balance.</td></tr>`;
}

/* ============================================================
   10. DEBT
   ============================================================ */
/* The Debt page's figures: months to clear, interest and the order debts fall, from the same engine as the plan. */
const planStart=()=>parseD((doc.debtPlan&&doc.debtPlan.start)||nextFirst());
function runPayoff(debts,pay,cap){ const r=payoffSim(debts,pay,planStart(),cap||600); return r&&{months:r.months,paid:r.paid,interest:r.interest,order:r.order}; }
/* the smallest monthly budget that clears everything within `target` months (to the cent) */
function requiredMonthly(debts,target,start){
  const total=debts.reduce((s,d)=>s+(+d.balance||0),0);
  if(total<=0) return 0;
  start=start||planStart();
  let lo=0,hi=total*1.6+500;
  while(hi-lo>0.005){ const mid=(lo+hi)/2, r=payoffSim(debts,mid,start,target+1);
    if(r&&r.months<=target) hi=mid; else lo=mid; }
  return hi;
}
function debtFacts(){
  const d=[...doc.debts,...loanDebts()].filter(x=>(+x.balance||0)>0);
  const total=d.reduce((s,x)=>s+(+x.balance||0),0);
  const monthInt=d.reduce((s,x)=>s+(+x.balance||0)*(+x.apr||0)/100/12,0);
  const mins=d.reduce((s,x)=>s+(+x.minimum||0),0);
  const blended=total>0?d.reduce((s,x)=>s+(+x.balance||0)*(+x.apr||0),0)/total:0;
  return{list:d,total,monthInt,mins,blended};
}
function suggestMonths(){
  const f=debtFacts(); if(!f.total) return null;
  const b=budgetTotals();
  const minOnly=runPayoff(f.list,f.mins,600);
  const ceiling=minOnly?minOnly.months:72;
  const afford=b.save>0?f.mins+b.save:f.mins*1.25;
  for(let m=6;m<=Math.min(72,ceiling);m++){
    if(requiredMonthly(f.list,m)<=afford) return{months:m,afford,basis:b.save>0?"budget":"stretch",ceiling};
  }
  return{months:Math.min(72,ceiling),afford,basis:b.save>0?"budget":"stretch",ceiling};
}
function renderDebtRows(){
  const sorted=[...doc.debts].sort((a,b)=>(+b.apr||0)-(+a.apr||0)), ex=exOn;
  const ro=ex?" disabled":"";
  $("debtList").innerHTML = sorted.length ? sorted.map((d,i)=>{
    const int=(+d.balance||0)*(+d.apr||0)/100/12;
    const hot=(+d.apr||0)>=25, cool=(+d.apr||0)<10;
    return `<div class="erow drow${ex?" exrow":""}" data-debt="${ex?"":d.id}">
      <span style="display:flex;align-items:center;min-width:0">
        <span class="rank ${i===0?"r1":""}">${i+1}</span>
        <input class="dn" value="${esc(d.name)}" placeholder="Card or loan" aria-label="Debt name"${ro}>${ex?'<span class="extag">Example</span>':""}</span>
      <label class="fld db"><span class="mlabel">Balance</span>
        <input inputmode="decimal" class="amt" type="number" step="0.01" value="${esc(d.balance)}" aria-label="Balance" data-f="balance"${ro}></label>
      <label class="fld dr"><span class="mlabel">Rate %</span>
        <input inputmode="decimal" class="amt" type="number" step="0.01" value="${esc(d.apr)}" aria-label="Interest rate" data-f="apr"${ro}></label>
      <label class="fld dm"><span class="mlabel">Minimum</span>
        <input inputmode="decimal" class="amt" type="number" step="0.01" value="${esc(d.minimum)}" aria-label="Minimum payment" data-f="minimum"${ro}></label>
      <span class="cost ${hot?"hot":cool?"cool":""}"><span class="mlabel">Costs you</span>${money2(int)}/mo</span>
      ${ex?"<span></span>":'<button class="kill" title="Remove" aria-label="Remove"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>'}
    </div>`;
  }).join("") : `<p class="empty">No debts listed. Add one and Waterline will order them by what they cost you.</p>`;
}
function renderDebtFigures(){
  const f=debtFacts();
  $("debtTot").textContent=f.mins?money(Math.round(f.mins))+" / mo minimums":"";
  $("debtStats").innerHTML=`
    <div class="stat"><div class="h4">Total owed</div><b class="num">${money(Math.round(f.total))}</b>
      <span>${f.list.length} ${f.list.length===1?"debt":"debts"}</span></div>
    <div class="stat"><div class="h4">Costs you</div><b class="num">${money(Math.round(f.monthInt))}</b>
      <span>every month, in interest alone</span></div>
    <div class="stat"><div class="h4">Blended rate</div><b class="num">${f.blended.toFixed(2)}%</b>
      <span>${money(Math.round(f.monthInt*12))} a year to stand still</span></div>`;

  const months=doc.payoffMonths;
  $("horizRange").value=months;
  $("horizLabel").innerHTML=`${months} <small>month${months===1?"":"s"}${months>=24?` · ${(months/12).toFixed(months%12?1:0)} yr`:""}</small>`;

  if(!f.total){
    $("needFig").textContent="—";
    ["needInt","needPaid","needVs","needWhen"].forEach(k=>$(k).textContent="—");
    $("suggestBox").innerHTML=`<p style="font-size:14px;color:var(--ink-soft)">Add a debt above and this works out the payment.</p>`;
    $("orderBody").innerHTML=`<tr><td colspan="4" class="empty">Nothing to clear.</td></tr>`;
    return;
  }
  const need=requiredMonthly(f.list,months);
  const run=runPayoff(f.list,need,months+2);
  const minOnly=runPayoff(f.list,f.mins,600);
  const atMins=need<=f.mins+0.5;

  $("needFig").innerHTML=`${money2(need)} <small>/ mo</small>`;
  $("needInt").textContent=run?money(Math.round(run.interest)):"—";
  $("needPaid").textContent=run?money(Math.round(run.paid)):"—";
  if(minOnly&&run){
    const saved=minOnly.interest-run.interest;
    $("needVs").innerHTML = saved>1?`<span class="pos">${money(Math.round(saved))} less interest</span>`
      :(saved<-1?`<span class="neg">${money(Math.round(-saved))} more interest</span>`:"about the same");
  } else $("needVs").textContent="—";
  if(run){ const end=new Date(); end.setMonth(end.getMonth()+run.months);
    $("needWhen").textContent=end.toLocaleDateString("en-CA",{month:"long",year:"numeric"}); }
  else $("needWhen").textContent="—";

  const sg=suggestMonths();
  let box="";
  if(atMins&&minOnly){
    box=`<div class="note bad">Your minimum payments alone clear this in <b>${plural(minOnly.months,"month")}</b>.
      A longer finish line does not lower the payment — ${money(Math.round(f.mins))} a month is the floor.
      ${months>minOnly.months?`<br><button class="chip" id="useFloor">Set it to ${plural(minOnly.months,"month")}</button>`:""}</div>`;
  } else if(sg){
    const needAt=requiredMonthly(f.list,sg.months);
    box=`<div class="note good"><b>A realistic finish line is ${plural(sg.months,"month")}</b> — about ${money2(needAt)} a month.
      ${sg.basis==="budget"
        ? `That is your minimums plus the ${money(Math.round(budgetTotals().save))} your budget actually leaves over.`
        : `That is a stretch above your ${money(Math.round(f.mins))} of minimums. Fill in the Overview page and this gets sharper.`}
      <br><button class="chip" id="useSuggest">Use ${plural(sg.months,"month")}</button></div>`;
  }
  $("suggestBox").innerHTML=box;

  if(run&&run.order.length){
    const today=new Date();
    $("orderBody").innerHTML=run.order.map(o=>{
      const d=f.list.find(x=>x.id===o.id)||{};
      const when=new Date(today.getFullYear(),today.getMonth()+o.month,1);
      return `<tr><td class="dt">${when.toLocaleDateString("en-CA",{month:"short",year:"numeric"})}
        <span style="color:var(--ink-faint)">· month ${o.month}</span></td>
        <td>${esc(o.name||"—")}</td><td class="r">${(+d.apr||0).toFixed(2)}%</td>
        <td class="r">${money2(+d.balance||0)}</td></tr>`;
    }).join("");
  } else $("orderBody").innerHTML=`<tr><td colspan="4" class="empty">Raise the payment until everything clears.</td></tr>`;
}
function renderPlanCard(){
  const box=$("planBody"); if(!box) return;
  const dp=planSettings(), f=debtFacts();
  $("planOn").checked=!!dp.on; $("planOn").disabled=!f.total||exOn;
  if(exOn){ box.innerHTML=`<p class="tiny" style="font-size:14px">Once you add your own debts, you can play their payoff plan into your forecast here.</p>`; return; }
  if(!f.total){ box.innerHTML=`<p class="tiny" style="font-size:14px">Add a debt above, and you can play its payoff plan into your forecast.</p>`; return; }
  const pv=debtPlan(true);
  if(!pv){ box.innerHTML=`<p class="tiny" style="font-size:14px">This finish line isn't reachable yet. Move the slider until a monthly payment shows above.</p>`; return; }
  const debtBills=state.outflow.filter(it=>it.cat==="debt"&&+it.amount&&!ended(it));
  const billsMo=debtBills.reduce((a,it)=>a+monthly(it),0);
  const withP=project(state,{plan:"force"}), without=project(state,{plan:"none"});
  const diff=withP.low.bal-without.low.bal;
  const end=pv.end.toLocaleDateString("en-CA",{month:"long",year:"numeric"});
  // what you pay toward debt today: the Debt payment bills the plan pauses, plus loans already in the forecast
  const loansNow=f.list.filter(d=>d.loan&&((doc.loans||[]).find(L=>L.id===d.id)||{}).fc).reduce((a,d)=>a+(+d.minimum||0),0);
  const nowMo=(dp.replace?billsMo:0)+loansNow, extra=pv.pay-nowMo;
  // where each month's payment goes: loans' own payments, the list's minimums, and the rest to the highest rate
  const loanPart=f.list.filter(d=>d.loan).reduce((a,d)=>a+(+d.minimum||0),0), minPart=f.list.filter(d=>!d.loan).reduce((a,d)=>a+(+d.minimum||0),0);
  const top=[...f.list].sort((a,b)=>(+b.apr||0)-(+a.apr||0))[0], rest=Math.max(0,pv.pay-loanPart-minPart);
  const split=[loanPart>0.005?`${money2(loanPart)} for your loans' own payments`:"",minPart>0.005?`${money2(minPart)} in minimums`:"",
    rest>0.005?`${money2(rest)} extra to ${esc(top.name||"the highest rate")} (${(+top.apr||0).toFixed(2)}%), then the next highest as each clears`:""].filter(Boolean);
  let verdict;
  if(withP.low.bal<0&&without.low.bal>=0) verdict=`<div class="note bad"><b>Paying at this pace takes you below zero on ${dLong(withP.firstUnder||withP.low.date)}</b>, down to ${money2(withP.low.bal)}. Try a longer finish line, or start the plan a little later.</div>`;
  else if(withP.low.bal<0) verdict=`<div class="note warn">You already go below zero without the plan; with it, the lowest point is <b>${money2(withP.low.bal)}</b> (${diff>=0?"no worse":money2(-diff)+" lower"}).</div>`;
  else verdict=`<div class="note good"><b>You stay above zero with the plan.</b> Your tightest day is ${dLong(withP.low.date)} at ${money2(withP.low.bal)}${Math.abs(diff)>0.5?` — ${money2(Math.abs(diff))} ${diff<0?"lower":"higher"} than without it`:""}.</div>`;
  box.innerHTML=`
    <div class="planstats">
      <div><span class="caplabel">Paid to debts each month</span><b>${money2(pv.pay)}</b>
        <small>${nowMo>0.005?`instead of ${money2(nowMo)} you pay now · ${extra>=0?"+":"−"}${money2(Math.abs(extra))} a month`:"on top of your other bills"}</small></div>
      <div><span class="caplabel">Lowest balance (next ${hShort(horizonM)})</span><b class="${withP.low.bal<0?"neg":""}">${money2(withP.low.bal)}</b>
        <small>without the plan: ${money2(without.low.bal)}</small></div>
      <div><span class="caplabel">Debt-free</span><b>${end}</b><small>${plural(pv.months,"monthly payment")}</small></div>
    </div>
    <p class="plansplit"><b>Each month:</b> ${split.join(" + ")}.</p>
    ${verdict}
    <div class="planopts">
      <label>First payment <input type="date" id="planStart" value="${esc(dp.start||iso(pv.start))}"></label>
      <label class="chk"><input type="checkbox" id="planReplace" ${dp.replace?"checked":""}>
        <span>Pause my <b>Debt payment</b> bills while the plan runs${debtBills.length?` <small>(${esc(debtBills.map(it=>it.name||"unnamed").join(", "))} · ${money2(billsMo)}/mo)</small>`:` <small>(you have none)</small>`}</span></label>
      ${(doc.loans||[]).length?`<span class="tiny" style="flex-basis:100%">Loans and cards keep their own payment dates; the extra lands on the first-payment date each month.</span>`:""}
    </div>
    <div class="planfoot">${dp.on?`<a class="btn fill sm" href="#/forecast">See it on the Forecast</a>`:`<button class="btn fill sm" id="planOnBtn">Add it to the forecast</button>`}
      <span class="tiny">Changing the finish line above changes the plan everywhere.</span></div>`;
}
function setPlan(on){
  planSettings().on=!!on;
  if(on&&!doc.debtPlan.start) doc.debtPlan.start=nextFirst();
  planCache.key=""; render();
  flag(on?"Debt plan added to your forecast":"Debt plan removed from your forecast",2200);
}
/* ---- Example debts: a first-time plan with no debts sees how the Debt page works.
   They are shown on this page only, never saved, and never reach the forecast, net worth or reports. ---- */
const EXKEY="waterline:noDebtExamples";
const EXDEBTS=[
  {id:"ex1",name:"Visa card",balance:3200,apr:20.99,minimum:96},
  {id:"ex2",name:"Store card",balance:850,apr:29.99,minimum:30},
  {id:"ex3",name:"Line of credit",balance:5400,apr:9.45,minimum:110},
  {id:"ex4",name:"Student loan",balance:12600,apr:6.2,minimum:145}];
let exHidden=false; try{ exHidden=localStorage.getItem(EXKEY)==="1"; }catch(e){}
const debtExamples=()=>!sandbox&&!exHidden&&!doc.debts.length&&!(doc.loans||[]).length;
let exOn=false;                                   // true only while the page is drawn with the examples
function withExamples(fn){
  if(exOn||!debtExamples()) return fn();
  const real=doc.debts; doc.debts=EXDEBTS.map(d=>({...d})); planCache.key=""; exOn=true;
  try{ return fn(); } finally{ doc.debts=real; planCache.key=""; exOn=false; }
}
function renderDebtExBanner(){
  const box=$("debtEx"); if(!box) return;
  const on=debtExamples();
  box.hidden=!on;
  if(on) box.innerHTML=`<div class="exnote"><span><b>These are example debts.</b> They show how this page works. They're not part of your plan and don't change your forecast.</span>
    <span class="exbtns"><button class="btn fill" data-add="debt">Add my first debt</button><button class="btn ghost" id="exHide">Hide examples</button></span></div>`;
}
function renderDebt(){ paintDebtMode(); if(debtMode==="invest"){ safely(renderInvest); return; }
  renderDebtExBanner(); withExamples(()=>{ renderDebtRows(); safely(renderLoans); renderDebtFigures(); safely(renderPlanCard); });
  safely(paintFolds); }
/* What you owe, and Loans and cards, fold shut to their header and total. Each device remembers;
   a section with nothing in it yet stays open so its Add buttons show. */
const foldKey=id=>"waterline:fold:"+id;
function foldState(card){
  let v=null; try{ v=localStorage.getItem(foldKey(card.id)); }catch(e){}
  if(v!==null) return v==="1";
  return card.id==="oweCard"?!!(doc.debts||[]).length:!!(doc.loans||[]).length;
}
function paintFolds(){
  document.querySelectorAll("#debtMode .foldcard").forEach(c=>{
    const f=foldState(c); c.classList.toggle("folded",f);
    const b=c.querySelector("[data-cfold]"); if(b){ b.setAttribute("aria-expanded",String(!f)); b.setAttribute("aria-label",f?"Open this section":"Fold this section"); }
  });
}
$("debtMode").addEventListener("click",e=>{
  const c=e.target.closest(".foldcard"); if(!c) return;
  const btn=e.target.closest("[data-cfold]"), hdr=e.target.closest(".foldcard>header");
  if(!btn&&!(hdr&&c.classList.contains("folded"))) return;
  if(hdr&&!btn&&e.target.closest("a,input,select,button")) return;
  const f=!c.classList.contains("folded");
  try{ localStorage.setItem(foldKey(c.id),f?"1":"0"); }catch(err){}
  paintFolds();
});

/* ============================================================
   10d. DEBT / INVEST switch on the Debt page
   Invest shows the investments from the Wealth list and what the debt plan's payment
   becomes once every debt is cleared: the same amount, invested every month.
   ============================================================ */
let debtMode=(()=>{ try{ return localStorage.getItem("waterline:debtMode")==="invest"?"invest":"debt"; }catch(e){ return "debt"; } })();
function paintDebtMode(){
  const inv=debtMode==="invest";
  $("debtMode").hidden=inv; $("investMode").hidden=!inv;
  $("dmTitle").textContent=inv?"Invest":"Debt";
  $("dmLede").textContent=inv?"What you have invested, where the money goes once your debt is gone, and what it could grow to."
    :"Every balance in one place, ordered by what it costs you to keep — and what it takes to be rid of it.";
  document.querySelectorAll("#dmSwitch [data-dm]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.dm===debtMode)));
}
function setDebtMode(m){ debtMode=m==="invest"?"invest":"debt"; try{ localStorage.setItem("waterline:debtMode",debtMode); }catch(e){} safely(renderDebt); }
const monYr=d=>d.toLocaleDateString("en-CA",{month:"long",year:"numeric"});
/* month by month: each investment grows at its own rate; contributions land in the target */
function investRun(months){
  const L=invList(), v=investSettings(), aft=afterDebt(), tg=investTarget(), t=today0();
  const aftM=aft?(aft.from.getFullYear()-t.getFullYear())*12+aft.from.getMonth()-t.getMonth():Infinity;
  const A=L.map(a=>({id:a.id,v:num(a.value),g:Math.pow(1+num(a.growth)/100,1/12)}));
  const tot=[A.reduce((s,x)=>s+x.v,0)]; let put=0;
  for(let m=1;m<=months;m++){
    A.forEach(x=>{ x.v*=x.g; });
    if(m>=aftM&&aft){ const x=A.find(y=>tg&&y.id===tg.id); if(x) x.v+=aft.pay; put+=aft.pay; }
    tot.push(A.reduce((s,x)=>s+x.v,0));
  }
  return{tot,put,aftM,aft,start:tot[0],years:v.years};
}
function renderInvest(){
  const v=investSettings(), L=invList(), tg=investTarget(), plan=debtPlan(), pv=plan||debtPlan(true), aft=afterDebt(plan);
  const yrs=v.years, n=yrs*12, run=investRun(n);
  const stat=(k,b,sub)=>`<div class="stat"><div class="h4">${k}</div><b class="num">${b}</b><div class="tiny">${sub}</div></div>`;
  $("invStats").innerHTML=
    stat("Invested today",money(Math.round(run.start)),L.length?plural(L.length,"account"):"Nothing listed yet")+
    stat("After your debt",aft?`${money(aft.pay)}<small style="font-size:.5em;color:var(--ink-faint)">/mo</small>`:"—",
      aft?`from ${monYr(aft.from)}`:plan?"Switched off below":"Debt plan not in the forecast")+
    stat(`In ${plural(yrs,"year")}`,money(Math.round(run.tot[n])),run.put?`${money(Math.round(run.put))} of it put in from your debt payment`:"growth only, nothing added");
  /* after the debt */
  $("invAfter").checked=!!v.after; $("invAfter").disabled=!pv;
  let ab="";
  if(!pv) ab=`<p class="spnote">Add your debts on the Debt view and pick a finish line. When the plan clears them, its monthly payment can carry on into investing.</p>`;
  else if(!plan) ab=`<p class="spnote">Your debt plan pays <b>${money(pv.pay)}</b> a month and finishes in <b>${monYr(pv.end)}</b>. Add it to the forecast and that ${money(pv.pay)} keeps going, into investing, from the month after.</p>
      <div class="planfoot"><button class="btn fill sm" id="invPlanOn">Add the debt plan to the forecast</button></div>`;
  else if(!v.after) ab=`<p class="spnote">Off. When your plan finishes in <b>${monYr(plan.end)}</b>, the <b>${money(plan.pay)}</b> a month stays in your account.</p>`;
  else ab=`<p class="spnote">Your last debt payment is in <b>${monYr(plan.end)}</b>. From <b>${monYr(aft.from)}</b>, the same <b>${money(aft.pay)}</b> a month goes to <b>${esc(invName(tg))}</b> instead. It's in your forecast as "${esc(aft.label)}".</p>
      ${L.length?"":`<p class="note warn">Add an investment on the <a href="#/wealth">Wealth page</a> so the money has somewhere to go. Until then it's counted as "Investments".</p>`}`;
  $("invAfterBody").innerHTML=ab;
  /* the list, linked to the Wealth page */
  $("invTot").textContent=L.length?money(Math.round(run.start)):"";
  $("invList").innerHTML=L.length?`<div class="invrows" role="radiogroup" aria-label="Where the money goes">${L.map(a=>{
      const on=tg&&a.id===tg.id;
      return `<label class="invrow${on?" on":""}"><input type="radio" name="invt" value="${a.id}"${on?" checked":""} data-invt="${a.id}">
        <span class="nm">${esc(invName(a))}<small>${aType(a.type)[1]} · grows ${num(a.growth)}%/yr</small></span>
        <span class="vl num">${money(Math.round(num(a.value)))}</span>
        <span class="tg">${on?"Gets the money":"Send it here"}</span></label>`; }).join("")}</div>`
    :`<p class="empty">No investments yet. Add a TFSA, RRSP, savings or investment account on the Wealth page and it shows up here.</p>`;
  /* projection */
  $("invYears").value=yrs; $("invYearsLab").textContent=plural(yrs,"year");
  $("invProjSub").textContent=aft?"with your debt payment invested once the debt is gone":"each account at its own growth rate";
  const labels=[], pts=[], y0=new Date().getFullYear(), m0=new Date().getMonth(), step=yrs<=3?1:12;
  for(let i=0;i<=n;i+=step){ labels.push(step===1?new Date(y0,m0+i,1).toLocaleDateString("en-CA",{month:"short",year:"2-digit"}):String(y0+i/12)); pts.push(run.tot[i]); }
  if(L.length||aft) wChart($("invChart"),labels,[{pts,color:"--accent",fill:true}],{label:"Projected investments",h:220});
  else $("invChart").innerHTML="";
  const kv=(a,b)=>`<div class="kv"><span>${a}</span><b class="num">${b}</b></div>`;
  $("invKv").innerHTML=kv(`Investments in ${plural(yrs,"year")}`,money(Math.round(run.tot[n])))+
    kv("Put in from your debt payment",money(Math.round(run.put)))+
    kv("Growth",money(Math.round(run.tot[n]-run.start-run.put)));
}

/* ---- Loans and cards: the inputs are drawn once; typing repaints only the figures ---- */
const loanEdit=new Set();                          // ids of loans and cards opened for editing
const loanOpen=new Map();                          // id -> "all" | "year" while its schedule is showing
const loanOf=row=>row&&(doc.loans||[]).find(L=>L.id===row.dataset.loan);
const mYear=d=>d.toLocaleDateString("en-CA",{month:"short",year:"numeric"});
function loanHTML(L){
  const card=L.kind==="card";
  const fld=(lab,html)=>`<label class="fld"><span class="mlabel">${lab}</span>${html}</label>`;
  const num=(f,lab,ph)=>fld(lab,`<input class="amt" type="number" step="0.01" min="0" inputmode="decimal" data-lf="${f}" value="${esc(L[f]??"")}" placeholder="${ph}" aria-label="${lab}">`);
  const ids=[MAIN,...accts().filter(a=>a.type!=="card").map(a=>a.id)], from=loanAcct(L,state);
  const payFrom=ids.length>1?fld("Pay from",`<select data-lf="acct">${ids.map(v=>`<option value="${v}"${v===from?" selected":""}>${esc(acctName(v))}</option>`).join("")}</select>`):"";
  return `<div class="lnrow" data-loan="${L.id}">
    <button type="button" class="lnmini" data-ltog aria-expanded="false" data-lmini></button>
    <div class="lnfull">
    <div class="lnhead">
      <span class="lnkind">${card?"Card":"Loan"}</span>
      <input maxlength="80" class="lnname" data-lf="name" value="${esc(L.name)}" placeholder="${card?"Visa, Mastercard…":"Car loan, student loan…"}" aria-label="Name">
      <label class="lnfc" title="Put these payments in the forecast"><span>In forecast</span>
        <span class="switch"><input type="checkbox" data-lf="fc" ${L.fc?"checked":""} aria-label="Put these payments in the forecast"><span></span></span></label>
      <button class="kill" data-lkill title="Remove" aria-label="Remove"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
      <button type="button" class="lnfold" data-ltog aria-expanded="true" title="Fold up" aria-label="Fold up"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 7.5 6 4.5 9 7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </div>
    <div class="lngrid">
      ${card?num("amount","Balance owed","0.00"):num("amount","Amount borrowed","0.00")}
      ${num("apr","Rate % (APR)","0.00")}
      ${card?num("payment","Monthly payment","0.00")
        :fld("Term",`<span class="lnterm"><input class="amt" type="number" step="1" min="0" inputmode="numeric" data-lf="term" value="${esc(L.term??"")}" placeholder="5" aria-label="Term">
          <select data-lf="unit" aria-label="Term in"><option value="y"${L.unit!=="m"?" selected":""}>years</option><option value="m"${L.unit==="m"?" selected":""}>months</option></select></span>`)}
      ${card?"":fld("Payments",`<select data-lf="freq">${LFREQS.map(([v,l])=>`<option value="${v}"${v===L.freq?" selected":""}>${l}</option>`).join("")}</select>`)}
      ${fld("First payment",`<input type="date" data-lf="first" value="${esc(L.first||"")}" aria-label="First payment">`)}
      ${payFrom}
    </div>
    <div class="lnsum" data-lsum></div>
    <div class="lnbar" data-lbar></div>
    <div class="lnsched" data-lsched hidden></div>
    </div>
  </div>`;
}
function loanSummary(L,a){
  const card=L.kind==="card";
  const msg={amount:card?"Enter the balance owed to see the payoff schedule.":"Enter the amount borrowed to see the schedule.",
    first:"Pick the date of the first payment.",term:"Enter how long the loan runs.",
    payment:"Enter the monthly payment you plan to make."}[a.err];
  if(msg) return `<span>${msg}</span>`;
  if(a.err==="low") return `<div class="note bad"><b>${money2(a.pay)} a month doesn't cover the interest</b>, which is about ${money2(a.minInt)} a month at ${(+L.apr||0).toFixed(2)}%. Pay more than that or the balance never falls.</div>`;
  if(a.err==="long") return `<div class="note bad"><b>At ${money2(a.pay)} a month this takes more than 100 years to clear.</b> Raise the payment.</div>`;
  const t=today0(), left=loanLeft(L,t), done=a.rows.filter(r=>r.date<=t).length;
  const fq=card?"a month":({monthly:"a month",biweekly:"every 2 weeks",weekly:"a week"})[a.freq];
  const stat=(v,l)=>`<span><b>${v}</b>${l}</span>`;
  let h=stat(money2(a.pay),card?"a month":`payment ${fq}`)
    +stat(a.rows.length,`payments${done?` · ${done} made`:""}`)
    +stat(mYear(a.end),done>=a.rows.length?"paid off":"paid off by")
    +stat(money2(a.interest),"total interest")
    +stat(money2(left),"owed today");
  if(L.fc&&debtPlan()) h+=`<div class="note warn">Your debt plan is in the forecast. This ${card?"card":"loan"}'s own payments stay on their dates, and any extra the plan puts toward it lands on the plan date.</div>`;
  else if(L.fc){                                    // the same payment already sitting on Overview would count twice
    const nm=loanLabel(L).toLowerCase();
    const dup=state.outflow.find(it=>!ended(it)&&((it.name||"").trim().toLowerCase()===nm
      ||(it.cat==="debt"&&it.freq===a.freq&&Math.abs((+it.amount||0)-a.pay)<0.5)));
    if(dup) h+=`<div class="note warn"><b>${esc(dup.name||"A bill")}</b> on Overview looks like this payment (${money2(+dup.amount||0)} ${(FREQS.find(f=>f[0]===dup.freq)||["",""])[1].toLowerCase()}). If it is, remove it there so it isn't counted twice.
      <br><button class="chip" data-lrmbill="${dup.id}">Remove that bill</button></div>`;
  }
  return h;
}
function loanTable(a,view){
  const t=today0(), next=a.rows.find(r=>r.date>t);
  if(view==="year"){
    const ys=new Map();
    a.rows.forEach(r=>{ const y=r.date.getFullYear(); const e=ys.get(y)||{y,n:0,pay:0,int:0,prin:0,bal:0};
      e.n++; e.pay+=r.pay; e.int+=r.int; e.prin+=r.prin; e.bal=r.bal; ys.set(y,e); });
    return `<table><thead><tr><th>Year</th><th class="r">Payments</th><th class="r">Paid</th><th class="r">Interest</th><th class="r">Principal</th><th class="r">Balance at year end</th></tr></thead><tbody>
      ${[...ys.values()].map(e=>`<tr class="${e.y<t.getFullYear()?"past":e.y===t.getFullYear()?"next":""}"><td>${e.y}</td><td class="r">${e.n}</td><td class="r">${money2(e.pay)}</td><td class="r">${money2(e.int)}</td><td class="r">${money2(e.prin)}</td><td class="r">${money2(e.bal)}</td></tr>`).join("")}
      </tbody><tfoot><tr><td>Total</td><td class="r">${a.rows.length}</td><td class="r">${money2(a.paid)}</td><td class="r">${money2(a.interest)}</td><td class="r">${money2(r2(a.paid-a.interest))}</td><td></td></tr></tfoot></table>`;
  }
  return `<table><thead><tr><th>#</th><th>Date</th><th class="r">Payment</th><th class="r">Interest</th><th class="r">Principal</th><th class="r">Balance</th></tr></thead><tbody>
    ${a.rows.map(r=>`<tr class="${r.date<=t?"past":r===next?"next":""}"><td>${r.n}</td><td>${r.date.toLocaleDateString("en-CA",{month:"short",day:"numeric",year:"numeric"})}</td><td class="r">${money2(r.pay)}</td><td class="r">${money2(r.int)}</td><td class="r">${money2(r.prin)}</td><td class="r">${money2(r.bal)}</td></tr>`).join("")}
    </tbody><tfoot><tr><td></td><td>Total</td><td class="r">${money2(a.paid)}</td><td class="r">${money2(a.interest)}</td><td class="r">${money2(r2(a.paid-a.interest))}</td><td></td></tr></tfoot></table>`;
}
function paintLoan(L){
  const row=$("loanList").querySelector(`[data-loan="${L.id}"]`); if(!row) return;
  const a=amortize(L), ok=a.rows.length&&!a.err, view=loanOpen.get(L.id);
  const open=loanEdit.has(L.id)||!ok;
  row.classList.toggle("open",open);
  const card=L.kind==="card", fq=card?"a month":({monthly:"a month",biweekly:"every 2 weeks",weekly:"a week"})[a.freq]||"a month";
  const owed=loanLeft(L,today0()), end=a.end&&a.end.toLocaleDateString("en-CA",{month:"short",year:"numeric"});
  row.querySelector("[data-lmini]").innerHTML=`<span class="lnkind">${card?"Card":"Loan"}</span>
    <span class="lmn">${esc(loanLabel(L))}<small>${ok?`${money(Math.round(owed))} owed · paid off ${end}`:"Needs details"}${L.fc?"":" · not in forecast"}</small></span>
    <span class="lmp">${ok?`${money2(a.pay)}<small>${fq}</small>`:""}</span>
    <svg class="lmc" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  row.querySelector("[data-lmini]").setAttribute("aria-label",`${loanLabel(L)}, show details`);
  row.querySelector("[data-lsum]").innerHTML=loanSummary(L,a);
  row.querySelector("[data-lbar]").innerHTML=ok?`<button class="linkbtn" data-lshow aria-expanded="${!!view}">${view?"Hide the schedule":"Show the schedule"}</button>
    ${view?`<span class="chiprow" style="margin-left:auto"><button class="chip${view==="all"?" on":""}" data-lview="all">Every payment</button><button class="chip${view==="year"?" on":""}" data-lview="year">By year</button><button class="chip" data-lcsv>Download CSV</button></span>`:""}`:"";
  const box=row.querySelector("[data-lsched]");
  box.hidden=!(ok&&view);
  if(ok&&view){ box.innerHTML=loanTable(a,view);
    const nx=box.querySelector("tr.next"); if(nx&&view==="all"&&!box.dataset.scrolled){ box.dataset.scrolled="1"; box.scrollTop=Math.max(0,nx.offsetTop-80); } }
  else{ box.innerHTML=""; delete box.dataset.scrolled; }
}
function paintLoanTot(){
  const ls=doc.loans||[], t=today0();
  const owed=ls.reduce((s,L)=>s+loanLeft(L,t),0);
  $("loanTot").textContent=ls.length?money(Math.round(owed))+" owed":"";
}
function renderLoans(){
  const box=$("loanList"); if(!box) return;
  const ls=doc.loans||(doc.loans=[]);
  box.innerHTML=ls.length?ls.map(loanHTML).join("")
    :`<p class="empty">Add a loan with its amount, rate and term, or a credit card with the payment you plan to make. Waterline builds the schedule and puts every payment in your forecast.</p>`;
  ls.forEach(paintLoan); paintLoanTot();
}
/* after any edit: this loan's figures, the debt totals and planner, and the plan card */
function loanChanged(L){ planCache.key=""; if(L) paintLoan(L); paintLoanTot(); safely(renderDebtFigures); safely(renderPlanCard); save(); }
$("loanCard").addEventListener("input",e=>{
  const f=e.target.dataset.lf, L=loanOf(e.target.closest(".lnrow"));
  if(!L||!["name","amount","apr","term","payment"].includes(f)) return;
  L[f]=e.target.value; loanChanged(L);
});
$("loanCard").addEventListener("change",e=>{
  const f=e.target.dataset.lf, L=loanOf(e.target.closest(".lnrow"));
  if(!L||!["unit","freq","first","acct","fc"].includes(f)) return;
  if(f==="fc"){ L.fc=e.target.checked; flag(L.fc?"Payments added to your forecast":"Payments taken out of your forecast",2000); }
  else if(f==="acct") L.acct=e.target.value===MAIN?"":e.target.value;
  else L[f]=e.target.value;
  loanChanged(L);
});
$("loanCard").addEventListener("click",e=>{
  const add=e.target.closest("[data-ladd]");
  if(add){
    const card=add.dataset.ladd==="card";
    const L={id:id(),kind:card?"card":"loan",name:"",amount:"",apr:"",term:card?"":5,unit:"y",payment:"",
      first:nextFirst(),freq:"monthly",acct:"",fc:true};
    doc.loans.push(L); loanEdit.add(L.id); renderLoans(); loanChanged(null);
    const inp=$("loanList").querySelector(`[data-loan="${L.id}"] .lnname`); if(inp) inp.focus();
    return;
  }
  const row=e.target.closest(".lnrow"), L=loanOf(row); if(!L) return;
  if(e.target.closest("[data-ltog]")){
    if(loanEdit.has(L.id)) loanEdit.delete(L.id); else loanEdit.add(L.id);
    paintLoan(L);
    const f=row.querySelector(loanEdit.has(L.id)?".lnfold":".lnmini"); if(f) f.focus({preventScroll:true});
    return;
  }
  if(e.target.closest("[data-lkill]")){
    const i=doc.loans.indexOf(L); doc.loans.splice(i,1); loanOpen.delete(L.id);
    renderLoans(); loanChanged(null);
    undoToast(`Removed ${nameOf(L,L.kind==="card"?"card":"loan")}`,()=>{ doc.loans.splice(Math.min(i,doc.loans.length),0,L); planCache.key=""; render(); });
    return;
  }
  if(e.target.closest("[data-lshow]")){ if(loanOpen.has(L.id)) loanOpen.delete(L.id); else loanOpen.set(L.id,"all"); paintLoan(L); return; }
  const v=e.target.closest("[data-lview]");
  if(v){ loanOpen.set(L.id,v.dataset.lview); paintLoan(L); return; }
  if(e.target.closest("[data-lcsv]")){
    const a=amortize(L);
    const csv=["Payment,Date,Payment amount,Interest,Principal,Balance",
      ...a.rows.map(r=>[r.n,iso(r.date),r.pay.toFixed(2),r.int.toFixed(2),r.prin.toFixed(2),r.bal.toFixed(2)].join(","))].join("\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
    const link=Object.assign(document.createElement("a"),{href:url,download:`${loanLabel(L).replace(/[^\w\- ]+/g,"").trim()||"schedule"} schedule.csv`});
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    return;
  }
  const rm=e.target.closest("[data-lrmbill]");
  if(rm){
    const sc=state, i=sc.outflow.findIndex(x=>x.id===rm.dataset.lrmbill); if(i<0) return;
    const [gone]=sc.outflow.splice(i,1); loanChanged(L);
    undoToast(`Removed ${nameOf(gone,"bill")} from Overview`,()=>{ sc.outflow.splice(Math.min(i,sc.outflow.length),0,gone); render(); });
  }
});

/* ============================================================
   10b. REPORT — two A4 pages, printed to PDF by the browser
   ============================================================ */
const RC={need:"#1764c4",want:"#6aa3e8",debt:"#b3261e",save:"#0d2e57","":"#8a909c",
  "ink-faint":"#566376",gain:"#137a4d",signal:"#b3261e"};
function reportObservations(ctx){
  const {b,p,f,sp,run,need}=ctx, out=[], pc=v=>b.income>0?v/b.income*100:0;
  if(p.low.bal<0) out.push(`<b>The balance first goes below zero on ${dLong(p.firstUnder||p.low.date)}</b> and bottoms at ${money2(p.low.bal)} on ${dLabel(p.low.date)}. Having ${money2(-p.low.bal)} more by ${dLabel(p.firstUnder||p.low.date)} keeps every payment clearing.`);
  else out.push(`<b>The balance never goes below zero</b> in this window. The real buffer is ${money2(p.low.bal)} on ${dLong(p.low.date)}, not the month-end figure.`);
  if(b.save<0) out.push(`<b>Outgoings exceed income by ${money(Math.round(-b.save))} a month.</b> Something — credit, savings, or another person — is covering that gap, and it compounds.`);
  if(b.income>0&&pc(b.t.need)>sp.need+2) out.push(`<b>Needs take ${pc(b.t.need).toFixed(0)}% of income</b> against a ${sp.need}% target. The largest is ${esc(ctx.topNeed||"rent")} — fixed costs move the needle more than trimming wants.`);
  if(b.income>0&&pc(b.t.want)>sp.want+2) out.push(`<b>Wants run ${(pc(b.t.want)-sp.want).toFixed(0)} points over target</b> — about ${money(Math.round(b.t.want-b.income*sp.want/100))} a month above plan.`);
  if(f.total>0){
    const top=[...f.list].sort((a,c)=>(+c.apr||0)-(+a.apr||0))[0];
    out.push(`<b>Debt costs ${money(Math.round(f.monthInt))} a month in interest alone.</b> ${esc(top.name||"The top debt")} at ${(+top.apr||0).toFixed(2)}% is the one to send every spare dollar to first.`);
    if(run&&need>f.mins+1) out.push(`<b>Paying ${money2(need)} a month</b> instead of the ${money2(f.mins)} minimums clears everything in ${plural(run.months,"month")}.`);
  }
  const unc=state.outflow.filter(x=>!x.cat).length;
  if(unc) out.push(`<b>${unc} bill${unc>1?"s are":" is"} uncategorised</b> and sit${unc>1?"":"s"} outside the split.`);
  return out.slice(0,5);
}
function renderReport(){
  const b=budgetTotals(), p=project(), f=debtFacts(), sp=doc.split, today=new Date();
  const pc=v=>b.income>0?v/b.income*100:0;
  const dShort=d=>d.toLocaleDateString("en-CA",{month:"short",day:"numeric",year:"numeric"});
  const W=doc.wealth, hasW=W.assets.length+W.liabs.length+W.goals.length>0, pages=hasW?3:2;
  const head=n=>`<div class="rhead"><span class="bk">Waterline</span><span class="ti">Financial overview · ${esc(state.name)}</span><span class="pg">Page ${n} of ${pages}</span></div>`;
  const foot=`<div class="rfoot">Prepared ${dShort(today)} at wtrline.com from figures entered by the user. Projections assume every income and bill arrives as entered; they do not include interest on the bank balance, fees, or overdraft charges. A planning aid, not financial advice.</div>`;

  /* ---- page 1 ---- */
  const cat=budgetSlices("cat").list.map(s=>({...s,color:RC[s.cat]||RC[""]}));
  const allItems=budgetSlices("item").list.filter(s=>s.cat!=="save");
  const under=p.low.bal<0;
  const stat=(h,v,small,cls)=>`<div class="${cls||""}"><div class="h4">${h}</div><b>${v}</b><small>${small}</small></div>`;
  const bar=(label,k,val,target)=>{
    const got=pc(val), w=Math.max(0,Math.min(100,got));
    return `<div class="rbar"><span>${label}</span>
      <span class="track"><i style="width:${w}%;background:${RC[k]}"></i>${target!=null?`<b style="position:absolute;top:-2px;bottom:-2px;left:${Math.min(100,target)}%;width:1.5px;background:#1d1d1f"></b>`:""}</span>
      <span class="v">${b.income>0?got.toFixed(0)+"%":"—"} ${target!=null?`<em>/ ${target}%</em>`:""}</span></div>`;
  };
  const n=state.inflow.length+state.outflow.length+(state.oneoffs||[]).length;
  const page1=o=>{ const items=allItems.slice(0,o.items); return head(1) + (n===0
    ? `<h2>Nothing to report yet</h2><p class="mini">Add income and bills on the Overview page and this fills in.</p>${foot}`
    : `<h2 style="margin-bottom:2px">Where you stand</h2>
    <p class="mini" style="margin-bottom:12px">Forecast from ${dShort(p.from)} to ${dShort(p.to)} · starting balance ${money2(+state.balance||0)}</p>
    <div class="rverdict ${under?"under":""}"><b>${under?`You go under on ${dLong(p.firstUnder||p.low.date)}`:"You stay above zero"}</b>
      <span>${under?`The balance bottoms out at ${money2(p.low.bal)} on ${dLong(p.low.date)} and spends ${p.under} day${p.under===1?"":"s"} below zero across the window.`
        :`The tightest day is ${dLong(p.low.date)} at ${money2(p.low.bal)}.`}</span></div>
    <div class="rstats">
      ${stat("Coming in",money(Math.round(b.income)),"per month")}
      ${stat("Going out",money(Math.round(b.out)),"per month")}
      ${stat("Left over",(b.save<0?"−":"")+money(Math.round(Math.abs(b.save))),b.income>0?`${pc(b.save).toFixed(0)}% of income`:"per month",b.save<0?"neg":"pos")}
      ${stat("Lowest point",money(Math.round(p.low.bal)),dLabel(p.low.date),under?"neg":"")}
    </div>
    <section><h3>Where the money goes</h3>
      <div class="rsplit">
        <div style="width:43mm;height:43mm;flex:none">${donutSVG(cat,{ring:34,track:"#e8e8ed",label:"Spending by category"})}</div>
        <div class="bars" style="padding-left:6px">
          <table><thead><tr><th>Category</th><th class="r">Monthly</th><th class="r">Of income</th><th class="r">Target</th></tr></thead><tbody>
          ${cat.map(s=>{const tg=s.cat==="need"?sp.need:s.cat==="want"?sp.want:s.cat==="save"?sp.save:null;
            return `<tr><td><span class="dot" style="background:${s.color}"></span>${esc(s.label)}</td><td class="r">${money2(s.val)}</td>
            <td class="r">${b.income>0?pc(s.val).toFixed(1)+"%":"—"}</td><td class="r">${tg!=null?tg+"%":"—"}</td></tr>`;}).join("")}
          </tbody></table>
        </div>
      </div>
    </section>
    <section><h3>Against your ${sp.need} / ${sp.want} / ${sp.save} split</h3>
      ${bar("Needs","need",b.t.need,sp.need)}${bar("Wants","want",b.t.want,sp.want)}${bar("Debt","debt",b.t.debt,null)}${bar("Savings","save",Math.max(0,b.save),sp.save)}
      <p class="mini">Black marks are your targets. Debt payments carry no target — they come out of what you would otherwise save.</p>
    </section>
    <section><h3>Largest outgoings</h3>
      <table><thead><tr><th>Item</th><th>Category</th><th>How often</th><th class="r">Per month</th><th class="r">Of income</th></tr></thead><tbody>
      ${items.map(s=>`<tr><td>${esc(s.label)}</td><td><span class="dot" style="background:${RC[s.cat]||RC[""]}"></span>${CATLABEL[s.cat]||"—"}</td>
        <td>${esc(s.sub||"")}</td><td class="r">${money2(s.val)}</td><td class="r">${b.income>0?pc(s.val).toFixed(1)+"%":"—"}</td></tr>`).join("")}
      </tbody></table>
    </section>
    ${foot}`); };

  /* ---- page 2 ---- */
  const months=doc.payoffMonths;
  const need=f.total?requiredMonthly(f.list,months):0;
  const run=f.total?runPayoff(f.list,need,months+2):null;
  const minOnly=f.total?runPayoff(f.list,f.mins,600):null;
  const topNeed=(state.outflow.filter(x=>x.cat==="need").sort((a,c)=>monthly(c)-monthly(a))[0]||{}).name;
  const obs=reportObservations({b,p,f,sp,run,need,topNeed});
  const allDebts=[...f.list].sort((a,c)=>(+c.apr||0)-(+a.apr||0));
  const allMoves=p.series.filter(d=>d.items.length);
  const endDate=run?new Date(today.getFullYear(),today.getMonth()+run.months,1):null;
  const page2=o=>{ const debts=allDebts.slice(0,o.debts), moves=allMoves.slice(0,o.moves);
  const more=allDebts.length-debts.length;
  const debtBlock = !f.total
    ? `<section><h3>Debt</h3><p>No debts entered. Anything left over each month is yours to save.</p></section>`
    : `<section><h3>Debt</h3>
      <div class="rstats">
        ${stat("Total owed",money(Math.round(f.total)),`${f.list.length} ${f.list.length===1?"debt":"debts"}`)}
        ${stat("Interest / month",money(Math.round(f.monthInt)),"to stand still","neg")}
        ${stat("Blended rate",f.blended.toFixed(2)+"%",`${money(Math.round(f.monthInt*12))} a year`)}
        ${stat("Minimums",money(Math.round(f.mins)),"per month")}
      </div>
      <table><thead><tr><th>Debt, highest rate first</th><th class="r">Balance</th><th class="r">Rate</th><th class="r">Minimum</th><th class="r">Interest / mo</th></tr></thead><tbody>
      ${debts.map(d=>`<tr><td>${esc(d.name||"—")}</td><td class="r">${money2(+d.balance||0)}</td><td class="r">${(+d.apr||0).toFixed(2)}%</td>
        <td class="r">${money2(+d.minimum||0)}</td><td class="r">${money2((+d.balance||0)*(+d.apr||0)/1200)}</td></tr>`).join("")}
      ${more>0?`<tr><td colspan="5" style="color:#6b6b70">and ${more} more, lower-rate ${more===1?"debt":"debts"} — totals above include ${more===1?"it":"them"}</td></tr>`:""}
      </tbody></table>
    </section>
    <section><h3>Clearing it in ${plural(months,"month")}</h3>
      <div class="two">
        <div>
          <p style="font-size:15pt;font-weight:600;letter-spacing:-.022em;margin-bottom:2px">${money2(need)} <span style="font-size:9.4pt;font-weight:400;color:#6e6e73">a month</span></p>
          <p class="mini" style="margin-bottom:8px">${run?`Debt-free by ${endDate.toLocaleDateString("en-CA",{month:"long",year:"numeric"})}.`:"Not reachable at this payment."}</p>
          <table><tbody>
            <tr><td>Total interest</td><td class="r">${run?money2(run.interest):"—"}</td></tr>
            <tr><td>Total paid back</td><td class="r">${run?money2(run.paid):"—"}</td></tr>
            <tr><td>Minimums only</td><td class="r">${minOnly?`${plural(minOnly.months,"month")}, ${money(Math.round(minOnly.interest))} interest`:"never clears"}</td></tr>
          </tbody></table>
        </div>
        <div>
          <table><thead><tr><th>Order cleared</th><th class="r">When</th></tr></thead><tbody>
          ${run&&run.order.length?run.order.slice(0,o.order).map(o=>`<tr><td>${esc(o.name||"—")}</td>
            <td class="r">${new Date(today.getFullYear(),today.getMonth()+o.month,1).toLocaleDateString("en-CA",{month:"short",year:"numeric"})}</td></tr>`).join("")
            :`<tr><td colspan="2">—</td></tr>`}
          </tbody></table>
        </div>
      </div>
    </section>`;
  return head(2) + `
    ${debtBlock}
    <section><h3>Coming up</h3>
      <table><thead><tr><th>Date</th><th>What moves</th><th class="r">Change</th><th class="r">Balance</th></tr></thead><tbody>
      ${moves.length?moves.map(d=>{const low=+d.date===+p.low.date;
        const what=d.items.map(i=>i.name).join(", ");
        return `<tr style="${low?"font-weight:600;color:#b3261e":d.bal<0?"color:#b3261e":""}"><td>${dLabel(d.date)}</td>
          <td style="max-width:84mm;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(what)}</td>
          <td class="r">${d.delta>=0?"+":""}${money2(d.delta)}</td><td class="r">${money2(d.bal)}</td></tr>`;}).join("")
        :`<tr><td colspan="4">Nothing lands in this window.</td></tr>`}
      </tbody></table>
    </section>
    <section><h3>What stands out</h3>
      <ul style="padding-left:15px;margin:0">${obs.slice(0,o.obs).map(x=>`<li style="margin-bottom:5px">${x}</li>`).join("")}</ul>
    </section>
    ${foot}`; };

  /* ---- page 3: net worth, from the Wealth page ---- */
  const page3=o=>{
    const t=wTotals(), m=iso(today).slice(0,7), prev=[...W.history].reverse().find(x=>x.m<m);
    const chg=prev?t.net-(prev.a-prev.l):null;
    const run=wProject(600), {fi}=wFI(run);
    const by={}; W.assets.forEach(a=>{ const v=+a.value||0; if(v>0){ const g=aType(a.type)[2]; by[g]=(by[g]||0)+v; } });
    const assets=[...W.assets].sort((a,c)=>(+c.value||0)-(+a.value||0));
    const owe=[...f.list.map(d=>({name:d.name||"Debt",kind:"Debt page",bal:+d.balance||0,apr:+d.apr||0})),
      ...W.liabs.map(l=>({name:l.name||"Liability",kind:(L_TYPES.find(x=>x[0]===l.type)||["","Other"])[1],bal:+l.balance||0,apr:+l.apr||0}))].sort((a,c)=>c.bal-a.bal);
    const more=(n,shown,what)=>n>shown?`<tr><td colspan="4" style="color:#6b6b70">and ${n-shown} more ${what} — the totals include them</td></tr>`:"";
    return head(3)+`<h2 style="margin-bottom:2px">Net worth</h2>
    <p class="mini" style="margin-bottom:12px">Balances as entered, on ${dShort(today)} · cards and loans from the Debt page included</p>
    <div class="rstats">
      ${stat("Net worth",money(Math.round(t.net)),chg===null?"first snapshot":`${chg>=0?"+":"−"}${money(Math.abs(Math.round(chg)))} since ${monLab(prev.m)}`,t.net<0?"neg":"")}
      ${stat("You own",money(Math.round(t.assets)),`${W.assets.length} ${W.assets.length===1?"asset":"assets"}`)}
      ${stat("You owe",money(Math.round(t.liab)),`${owe.length} ${owe.length===1?"balance":"balances"}`)}
      ${stat(`In ${W.proj.years} years`,money(Math.round(run.net[W.proj.years*12])),"projected")}
    </div>
    <div class="two">
      <section><h3>What you own</h3>
        <table><thead><tr><th>Asset</th><th>Type</th><th class="r">Value</th></tr></thead><tbody>
        ${assets.slice(0,o.assets).map(a=>`<tr><td>${esc(a.name||"—")}</td><td>${aType(a.type)[1]}</td><td class="r">${money2(+a.value||0)}</td></tr>`).join("")||`<tr><td colspan="3">None entered</td></tr>`}
        ${more(assets.length,o.assets,"assets")}</tbody></table></section>
      <section><h3>What you owe</h3>
        <table><thead><tr><th>Balance</th><th>From</th><th class="r">Rate</th><th class="r">Owed</th></tr></thead><tbody>
        ${owe.slice(0,o.owe).map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(d.kind)}</td><td class="r">${d.apr?d.apr.toFixed(2)+"%":"—"}</td><td class="r">${money2(d.bal)}</td></tr>`).join("")||`<tr><td colspan="4">Nothing owed</td></tr>`}
        ${more(owe.length,o.owe,"balances")}</tbody></table></section>
    </div>
    ${t.assets>0?`<section><h3>Where it sits</h3><table><thead><tr><th>Kind</th><th class="r">Value</th><th class="r">Share</th></tr></thead><tbody>
      ${Object.keys(A_GROUPS).filter(k=>by[k]).map(k=>`<tr><td>${A_GROUPS[k][0]}</td><td class="r">${money2(by[k])}</td><td class="r">${(by[k]/t.assets*100).toFixed(0)}%</td></tr>`).join("")}
      </tbody></table></section>`:""}
    ${W.goals.length?`<section><h3>Goals</h3><table><thead><tr><th>Goal</th><th class="r">Target</th><th class="r">Saved</th><th class="r">By</th><th class="r">Needs</th></tr></thead><tbody>
      ${W.goals.slice(0,o.goals).map(g=>{ const nd=goalNeed(g); return `<tr><td>${esc(g.name||"—")}</td><td class="r">${money2(+g.target||0)}</td><td class="r">${money2(+g.saved||0)}</td>
        <td class="r">${g.by?parseD(g.by).toLocaleDateString("en-CA",{month:"short",year:"numeric"}):"—"}</td><td class="r">${nd.left===0?"Done":nd.mo?money(Math.round(nd.mo))+"/mo":"—"}</td></tr>`; }).join("")}
      </tbody></table></section>`:""}
    <section><h3>Where it's heading</h3><table><tbody>
      ${[1,5,10].filter(y=>y<=Math.max(10,W.proj.years)).map(y=>`<tr><td>Net worth in ${y} year${y===1?"":"s"}</td><td class="r">${money2(run.net[y*12])}</td></tr>`).join("")}
      <tr><td>Everything owed paid off</td><td class="r">${run.freeAt===null?(t.liab?"Not at these payments":"Nothing owed"):run.freeAt<24?`in ${plural(run.freeAt,"month")}`:`in ${(run.freeAt/12).toFixed(1)} years`}</td></tr>
      <tr><td>Financial independence (25× a year's spending)</td><td class="r">${fi}</td></tr>
      </tbody></table>
      <p class="mini">Assumes ${money(Math.round(run.monthly))} a month saved at ${+W.proj.ret||0}% a year, assets growing at their own rates, and debts paid at their minimums.</p></section>
    ${foot}`; };

  /* Fit each page to one A4 sheet: render into an off-screen print-width box and
     trim the longest lists until it fits. Whatever is trimmed is the least important. */
  const box=reportMeasure(), LIMIT=267*96/25.4;   // A4 minus 13mm margins is 271mm; keep 4mm in hand
  const fits=html=>{ box.innerHTML=html; return box.scrollHeight<=LIMIT; };
  const o1={items:9};
  while(!fits(page1(o1))&&o1.items>3) o1.items--;
  const o2={debts:8,order:8,moves:12,obs:5};
  const steps=[["moves",6],["obs",3],["order",4],["debts",4],["moves",3],["obs",2]];
  for(const [k,min] of steps){ while(!fits(page2(o2))&&o2[k]>min) o2[k]--; }
  for(const [k,max] of [["debts",8],["order",8],["moves",12]]){
    while(o2[k]<max&&fits(page2({...o2,[k]:o2[k]+1}))) o2[k]++; }
  while(o1.items<12&&fits(page1({items:o1.items+1}))) o1.items++;
  const o3={assets:14,owe:10,goals:8};
  if(hasW) for(const [k,min] of [["assets",5],["owe",4],["goals",3]]){ while(!fits(page3(o3))&&o3[k]>min) o3[k]--; }
  box.innerHTML="";
  $("rpt1").innerHTML=page1(o1);
  $("rpt2").innerHTML=page2(o2);
  $("rpt3").hidden=!hasW; $("rpt3").innerHTML=hasW?page3(o3):"";
  $("rpt2").style.breakAfter=$("rpt2").style.pageBreakAfter=hasW?"":"auto";   // no blank page after page 2
  /* on phones some report tables scroll sideways: make those reachable from the keyboard */
  requestAnimationFrame(()=>document.querySelectorAll("#page-report .sheetpage section").forEach(sec=>{
    const wide=sec.scrollWidth>sec.clientWidth+1;
    if(wide){ sec.tabIndex=0; sec.setAttribute("role","region");
      sec.setAttribute("aria-label",((sec.querySelector("h3")||{}).textContent||"Report section").trim()); }
    else{ sec.removeAttribute("tabindex"); sec.removeAttribute("role"); sec.removeAttribute("aria-label"); }
  }));
}
function reportMeasure(){
  let m=$("rptMeasure");
  if(!m){ m=document.createElement("article"); m.id="rptMeasure"; m.className="sheetpage measure";
    m.setAttribute("aria-hidden","true"); document.body.appendChild(m); }
  return m;
}
$("pdfBtn").addEventListener("click",()=>{
  safely(renderReport);
  const was=document.title;
  document.title=`Waterline report ${iso(new Date())}`;   // becomes the suggested PDF filename
  const restore=()=>{ document.title=was; window.removeEventListener("afterprint",restore); };
  window.addEventListener("afterprint",restore);
  setTimeout(()=>window.print(),30);
});
$("reportRefresh").addEventListener("click",()=>{ safely(renderReport); flag("Report rebuilt",1400); });
/* Debt / Invest switch and the Invest view */
$("dmSwitch").addEventListener("click",e=>{ const b=e.target.closest("[data-dm]"); if(b) setDebtMode(b.dataset.dm); });
$("investMode").addEventListener("click",e=>{ if(e.target.id==="invPlanOn") setPlan(true); });
$("investMode").addEventListener("change",e=>{
  const v=investSettings();
  if(e.target.id==="invAfter"){ v.after=e.target.checked; render();
    flag(v.after?"Your debt payment will be invested once the debt is gone":"Investing after debt switched off",2200); return; }
  if(e.target.dataset.invt){ v.target=e.target.dataset.invt; render(); flag(`Sending it to ${invName(investTarget())}`,1800); return; }
  if(e.target.id==="invYears") save();
});
$("invYears").addEventListener("input",e=>{ investSettings().years=Math.max(1,Math.min(40,+e.target.value||10)); safely(renderInvest); });

/* ============================================================
   10c. BANK CSV IMPORT
   The file is read here in the browser and never uploaded or saved. Waterline finds the date,
   description and amount columns, groups payments that repeat on a steady rhythm, and offers
   them as income and bills. Nothing is added until you pick what to keep.
   ============================================================ */
function parseCSV(text){
  text=String(text).replace(/^﻿/,"");
  const head=text.slice(0,4000), delim=[",",";","\t"].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
  const rows=[]; let row=[], f="", q=false;
  const end=()=>{ row.push(f); f=""; if(row.some(x=>x.trim()!=="")) rows.push(row.map(x=>x.trim())); row=[]; };
  for(let i=0;i<text.length;i++){ const c=text[i];
    if(q){ if(c==='"'){ if(text[i+1]==='"'){ f+='"'; i++; } else q=false; } else f+=c; }
    else if(c==='"') q=true;
    else if(c===delim){ row.push(f); f=""; }
    else if(c==="\n"||c==="\r"){ if(c==="\r"&&text[i+1]==="\n") i++; end(); }
    else f+=c; }
  end();
  // banks put account details above the table: keep the rows with the usual column count
  const n={}; rows.forEach(r=>{ n[r.length]=(n[r.length]||0)+1; });
  const w=+Object.keys(n).sort((a,b)=>n[b]-n[a]||b-a)[0];
  return rows.filter(r=>r.length===w);
}
function dateParts(s){
  s=String(s||"").trim(); let m;
  if((m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return{y:+m[1],a:+m[2],b:+m[3],ymd:true};
  if((m=s.match(/^(\d{4})(\d{2})(\d{2})$/))) return{y:+m[1],a:+m[2],b:+m[3],ymd:true};
  if((m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/))) return{y:m[3].length===2?2000+ +m[3]:+m[3],a:+m[1],b:+m[2]};
  if(/[a-z]{3}/i.test(s)&&/\d{4}/.test(s)){ const t=Date.parse(s); if(!isNaN(t)){ const d=new Date(t); return{y:d.getFullYear(),a:d.getMonth()+1,b:d.getDate(),ymd:true}; } }
  return null;
}
function toDate(p,dmy){
  if(!p) return null;
  const [mo,da]=p.ymd||!dmy?[p.a,p.b]:[p.b,p.a];
  if(mo<1||mo>12||da<1||da>31) return null;
  return new Date(p.y,mo-1,da);
}
function parseAmt(s){
  s=String(s||"").trim(); if(!/\d/.test(s)) return null;
  let neg=/^\(.*\)$/.test(s)||/^-|-$/.test(s.replace(/\s/g,""))||/\bDR\b/i.test(s);
  if(/\bCR\b/i.test(s)) neg=false;
  const n=parseFloat(s.replace(/[^0-9.,]/g,"").replace(/,(?=\d{3}(\D|$))/g,"").replace(",","."));
  return isNaN(n)?null:neg?-n:n;
}
/* best guess at which column is which; the window lets you change it */
function guessColumns(rows){
  const first=rows[0]||[];
  const header=!first.some(c=>dateParts(c))&&first.some(c=>/[a-z]/i.test(c));
  const data=header?rows.slice(1):rows, cols=first.length;
  const names=header?first:first.map((_,j)=>`Column ${j+1}`);
  const stat=j=>{ let dates=0,nums=0,filled=0,len=0,txt=0,bigInt=0;
    data.forEach(r=>{ const v=r[j]||""; if(!v) return; filled++;
      if(dateParts(v)) dates++;
      else if(parseAmt(v)!==null&&/^[\s$()+\-.,0-9CRDR]+$/i.test(v)){ nums++; if(/\d{9,}/.test(v.replace(/[,.\s]/g,""))&&!/[.,]\d{2}$/.test(v)) bigInt++; }
      else{ txt++; len+=v.length; } });
    return{j,dates,nums,filled,avg:txt?len/txt:0,bigInt,name:(names[j]||"").toLowerCase()}; };
  const st=[...Array(cols).keys()].map(stat), N=Math.max(1,data.length);
  const date=st.filter(c=>c.dates/N>0.6).sort((a,b)=>b.dates-a.dates)[0];
  const skip=c=>/balance|solde|account|card|number|cheque|check/i.test(c.name)||c.bigInt>c.nums/2;
  const nums=st.filter(c=>c!==date&&c.nums>0&&c.nums>=c.filled*0.8&&!skip(c));
  const pick=re=>nums.find(c=>re.test(c.name));
  let amount=-1, out=-1, inn=-1;
  const o=pick(/debit|withdraw|paid out|money out|^out/), i=pick(/credit|deposit|paid in|money in|^in\b/), a=pick(/amount|montant|cad|value/);
  if(o&&i){ out=o.j; inn=i.j; }
  else if(a) amount=a.j;
  else{ // two columns where each row fills exactly one: money out, then money in
    let pair=null;
    for(let x=0;x<nums.length&&!pair;x++) for(let y=x+1;y<nums.length&&!pair;y++){
      const one=data.filter(r=>!!(r[nums[x].j]||"").trim()!==!!(r[nums[y].j]||"").trim()).length;
      if(one/N>0.9) pair=[nums[x].j,nums[y].j]; }
    if(pair){ out=pair[0]; inn=pair[1]; } else if(nums.length) amount=nums[0].j;
  }
  const desc=st.filter(c=>c!==date&&!nums.includes(c)).sort((a,b)=>b.avg-a.avg)[0];
  // day-first only when some date can't be month-first
  const dmy=date?data.some(r=>{ const p=dateParts(r[date.j]); return p&&!p.ymd&&p.a>12; }):false;
  return{header,names,date:date?date.j:-1,desc:desc?desc.j:-1,amount,out,inn,dmy};
}
function readTransactions(rows,m){
  const data=m.header?rows.slice(1):rows, list=[];
  data.forEach(r=>{
    const d=toDate(dateParts(r[m.date]),m.dmy); if(!d) return;
    let amt=null;
    if(m.amount>=0){ const v=parseAmt(r[m.amount]); if(v!==null) amt=m.flip?-v:v; }
    else{ const o=parseAmt(r[m.out]), i=parseAmt(r[m.inn]); if(o!==null||i!==null) amt=Math.abs(i||0)-Math.abs(o||0); }
    if(amt===null||Math.abs(amt)<0.005) return;
    list.push({date:d,desc:(r[m.desc]||"").trim(),amt});
  });
  return list.sort((a,b)=>a.date-b.date);
}
const NOISE=/\b(pos|purchase|payment|pmt|pre-?auth(orized)?|preauthorized|debit|interac|e-?transfer|visa|mastercard|ach|online|bill pay(ment)?|tfr|ref|id|inc|ltd|corp|ca|on|qc|bc|ab|www|com)\b/g;
const descKey=s=>s.toLowerCase().replace(/\d{3,}|#\S+|\*\S*/g," ").replace(NOISE," ").replace(/[^a-z& ]+/g," ").replace(/\s+/g," ").trim().split(" ").slice(0,3).join(" ")||s.toLowerCase().slice(0,24);
const niceName=s=>s.replace(/\[[^\]]*\]|\(?\d{3}\)?[-. ]?\d{3}[-. ]?\d{0,4}|\d{4,}|#\S+|\*\S*|\.com\b/gi," ")
  .replace(/\b(pre-?auth(ori[sz]ed)?|preauthori[sz]ed|pos|purchase|interac|e-?transfer|dep(osit)?)\b/gi," ")
  .replace(/[-.,/ ]+$/,"").replace(/\s+/g," ").trim().toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()).slice(0,32)||"Payment";
const RHYTHMS=[["weekly",5,9,3],["biweekly",12,16,3],["monthly",26,35,3],["quarterly",80,100,2],["yearly",350,380,2]];
const CAT_WORDS=[[/rent|mortgage|insur|hydro|enbridge|utility|water|gas|phone|mobile|rogers|bell|telus|fido|koodo|freedom|internet|grocer|loblaw|metro|sobeys|no frills|costco|walmart|pharma|daycare|tuition|transit|presto/,"need"],
  [/netflix|spotify|disney|prime|apple|youtube|crave|xbox|playstation|steam|uber eats|doordash|skip|restaurant|cafe|coffee|starbucks|tim hortons|gym|fitness/,"want"],
  [/loan|credit|card|line of|lending|financ|capital one|amex|easyfinancial|fairstone/,"debt"]];
function findRecurring(tx,plan){
  const groups=new Map();
  tx.forEach(t=>{ const k=descKey(t.desc)+(t.amt>0?"+":"-"); if(!groups.has(k)) groups.set(k,[]); groups.get(k).push(t); });
  const last=tx.length?tx[tx.length-1].date:new Date(), out=[];
  const med=a=>{ const s=[...a].sort((x,y)=>x-y), h=s.length>>1; return s.length%2?s[h]:(s[h-1]+s[h])/2; };
  groups.forEach((g,k)=>{
    if(g.length<2) return;
    const gaps=g.slice(1).map((t,i)=>Math.round((t.date-g[i].date)/864e5)).filter(x=>x>0); if(!gaps.length) return;
    const gap=med(gaps), r=RHYTHMS.find(([,lo,hi])=>gap>=lo&&gap<=hi); if(!r) return;
    const [freq,lo,hi,minN]=r;
    if(g.length<minN||gaps.filter(x=>x>=lo-2&&x<=hi+2).length/gaps.length<0.6) return;
    const amts=g.map(t=>Math.abs(t.amt)), amount=Math.round(med(amts)*100)/100;
    const steady=amts.filter(a=>Math.abs(a-amount)<=amount*0.2).length/amts.length;
    if(steady<0.6) return;
    const kind=g[0].amt>0?"in":"out", lastSeen=g[g.length-1].date;
    const stopped=(last-lastSeen)/864e5>gap*2.2;
    let next=new Date(lastSeen), i=0; const from=parseD(state.start);
    while(next<from&&i++<400) next=step(next,freq,1);
    const raw=g.map(t=>t.desc).sort((a,b)=>g.filter(t=>t.desc===b).length-g.filter(t=>t.desc===a).length)[0];
    const text=raw.toLowerCase(), cat=kind==="in"?"":((CAT_WORDS.find(([re])=>re.test(text))||[])[1]||"");
    const mine=(kind==="in"?plan.inflow:plan.outflow).find(it=>it.freq===freq&&Math.abs((+it.amount||0)-amount)<=Math.max(2,amount*0.05)
      ||descKey(it.name||"")===descKey(raw));
    out.push({key:k,kind,name:niceName(raw),amount,freq,cat,start:iso(next),seen:g.length,lastSeen,stopped,
      varies:steady<1,already:mine?mine.name||"an item":null,pick:!stopped&&!mine});
  });
  return out.sort((a,b)=>(a.kind===b.kind?0:a.kind==="in"?-1:1)||b.amount-a.amount);
}

/* ---- the import window ---- */
const csv={file:"",rows:null,map:null,found:[]};
function openCsv(){ $("csvVeil").dataset.open="1"; paintCsv(); setTimeout(()=>{ const f=$("csvVeil").querySelector("#csvPick,#csvAdd"); if(f) f.focus(); },30); }
function closeCsv(){ $("csvVeil").dataset.open="0"; $("csvOpen").focus({preventScroll:true}); }
function loadCsvFile(file){
  if(!file) return;
  if(file.size>5e6){ csvMsg("That file is over 5 MB. Export a shorter date range and try again.",true); return; }
  const r=new FileReader();
  r.onload=()=>{ const rows=parseCSV(r.result);
    if(rows.length<3){ csvMsg("That file doesn't look like a bank statement CSV.",true); return; }
    csv.file=file.name; csv.rows=rows; csv.map=guessColumns(rows);
    const m=csv.map;
    if(m.amount>=0){ const v=(m.header?rows.slice(1):rows).map(x=>parseAmt(x[m.amount])).filter(x=>x!==null);
      m.flip=v.length>0&&v.filter(x=>x>0).length/v.length>0.7; }   // mostly positive: spending is shown as positive
    rescan(); };
  r.onerror=()=>csvMsg("Couldn't read that file.",true);
  r.readAsText(file);
}
function rescan(){ const was=document.activeElement&&document.activeElement.id;
  csv.tx=readTransactions(csv.rows,csv.map); csv.found=findRecurring(csv.tx,state); paintCsv();
  const back=was&&$(was); (back&&$("csvVeil").contains(back)?back:$("csvTitle")).focus({preventScroll:true}); }
function csvMsg(t,err){ const m=$("csvMsg"); if(m){ m.textContent=t; m.className="msg"+(err?" err":""); } }
function paintCsv(){
  const body=$("csvBody");
  if(!csv.rows){
    body.innerHTML=`<label class="csvdrop" id="csvDrop"><input type="file" id="csvFile" accept=".csv,text/csv" hidden>
        <b>Choose a CSV file</b><span>or drop it here. Most banks offer “Download transactions” as CSV.</span>
        <span class="btn fill sm" id="csvPick" tabindex="0" role="button">Choose file</span></label>
      <p class="mini">Read on this device only. The file isn't uploaded or saved, and nothing is added until you choose.</p>
      <p class="msg" id="csvMsg" role="alert"></p>`;
    return;
  }
  const m=csv.map, tx=csv.tx, cols=m.names.map((n,j)=>[j,n||`Column ${j+1}`]);
  const sel=(id,v,lbl,none)=>`<label>${lbl}<select id="${id}">${none?`<option value="-1">${none}</option>`:""}${cols.map(([j,n])=>`<option value="${j}"${j===v?" selected":""}>${esc(n)}</option>`).join("")}</select></label>`;
  const two=m.amount<0;
  const span=tx.length?Math.max(1,(tx[tx.length-1].date-tx[0].date)/864e5/30.44):1;
  const tin=tx.filter(t=>t.amt>0).reduce((a,t)=>a+t.amt,0)/span, tout=-tx.filter(t=>t.amt<0).reduce((a,t)=>a+t.amt,0)/span;
  const b=budgetTotals(), picked=csv.found.filter(f=>f.pick).length;
  const row=(f,i)=>`<div class="csvrow${f.pick?"":" off"}" data-i="${i}">
      <input type="checkbox" data-k="pick" ${f.pick?"checked":""} aria-label="Add ${esc(f.name)}">
      <input maxlength="80" data-k="name" value="${esc(f.name)}" aria-label="Name">
      <label class="fld"><span class="mlabel">Amount</span><input class="amt" type="number" step="0.01" data-k="amount" value="${f.amount}" aria-label="Amount"></label>
      <label class="fld"><span class="mlabel">How often</span><select data-k="freq" aria-label="How often">${FREQS.map(([v,l])=>`<option value="${v}"${v===f.freq?" selected":""}>${l}</option>`).join("")}</select></label>
      <label class="fld"><span class="mlabel">Category</span>${f.kind==="in"?`<span class="csvin">Income</span>`:`<select data-k="cat" aria-label="Category">${CATS.map(([v,l])=>`<option value="${v}"${v===f.cat?" selected":""}>${l}</option>`).join("")}</select>`}</label>
      <label class="fld"><span class="mlabel">Next</span><input type="date" data-k="start" value="${f.start}" aria-label="Next payment"></label>
      <small>${f.seen} times · last ${dLabel(f.lastSeen)}${f.varies?" · amount varies, median shown":""}${f.already?` · <b>looks like “${esc(f.already)}” in your plan</b>`:""}${f.stopped?" · <b>seems to have stopped</b>":""}</small>
    </div>`;
  const ins=csv.found.map((f,i)=>[f,i]).filter(([f])=>f.kind==="in"), outs=csv.found.map((f,i)=>[f,i]).filter(([f])=>f.kind==="out");
  body.innerHTML=`<p class="csvsum"><b>${tx.length} transactions</b>${tx.length?` · ${dLabel(tx[0].date)} ${tx[0].date.getFullYear()} to ${dLabel(tx[tx.length-1].date)} ${tx[tx.length-1].date.getFullYear()}`:""} · ${esc(csv.file)} <button class="linkbtn" id="csvAgain">Choose another file</button></p>
    <details class="csvmap"${tx.length?"":" open"}><summary>Columns${tx.length?"":" — check these, nothing could be read"}</summary>
      <div class="csvcols">${sel("mDate",m.date,"Date")}${sel("mDesc",m.desc,"Description")}
        ${two?sel("mOut",m.out,"Money out")+sel("mIn",m.inn,"Money in"):sel("mAmt",m.amount,"Amount")}
        <label><span>Layout</span><select id="mLayout"><option value="1"${two?"":" selected"}>One amount column</option><option value="2"${two?" selected":""}>Separate money out and in</option></select></label>
        <label><span>Dates</span><select id="mDmy"><option value="0"${m.dmy?"":" selected"}>Month first (11/03)</option><option value="1"${m.dmy?" selected":""}>Day first (03/11)</option></select></label>
        ${two?"":`<label class="chk"><input type="checkbox" id="mFlip"${m.flip?" checked":""}> Spending is shown as positive numbers</label>`}</div></details>
    ${tx.length?`<div class="csvavg"><span>Statement average<b>${money(Math.round(tin))} in · ${money(Math.round(tout))} out</b><small>a month</small></span>
      <span>Your plan<b>${money(Math.round(b.income))} in · ${money(Math.round(b.out))} out</b><small>a month</small></span></div>`:""}
    ${csv.found.length?`${ins.length?`<h3 class="csvh">Repeating income</h3>${ins.map(([f,i])=>row(f,i)).join("")}`:""}
      ${outs.length?`<h3 class="csvh">Repeating bills</h3>${outs.map(([f,i])=>row(f,i)).join("")}`:""}`
      :`<p class="empty">${tx.length?"No payments repeat on a steady rhythm in this file. A longer date range (three months or more) helps.":"Pick the date and amount columns above."}</p>`}
    <div class="csvacts"><button class="btn fill" id="csvAdd"${picked?"":" disabled"}>Add ${picked} to my plan</button>
      <span class="mini">${csv.found.length?"Ticked items become recurring income and bills. You can edit them after.":""}</span></div>
    <p class="msg" id="csvMsg" role="alert"></p>`;
}
(()=>{
  const veil=$("csvVeil");
  $("csvOpen").addEventListener("click",openCsv);
  $("csvClose").addEventListener("click",closeCsv);
  veil.addEventListener("click",e=>{
    if(e.target===veil){ closeCsv(); return; }
    if(e.target.id==="csvAgain"){ csv.rows=null; csv.found=[]; paintCsv(); return; }
    if(e.target.id==="csvAdd"){
      const pick=csv.found.filter(f=>f.pick&&+f.amount>0); if(!pick.length) return;
      const added=pick.map(f=>{ const it={id:id(),name:f.name,amount:+f.amount,freq:f.freq,start:f.start,end:"",cat:f.kind==="in"?"":f.cat};
        (f.kind==="in"?state.inflow:state.outflow).push(it); return [f.kind,it.id]; });
      csv.rows=null; csv.found=[]; closeCsv(); renderBudget(); save();
      undoToast(`Added ${added.length} from your statement`,()=>{ added.forEach(([k,i])=>{ const l=k==="in"?state.inflow:state.outflow, j=l.findIndex(x=>x.id===i); if(j>=0) l.splice(j,1); }); render(); });
    }
  });
  document.addEventListener("keydown",e=>{
    if(veil.dataset.open!=="1") return;
    if(e.key==="Escape"){ closeCsv(); return; }
    if(e.target.id==="csvPick"&&(e.key==="Enter"||e.key===" ")){ e.preventDefault(); $("csvFile").click(); }
  });
  veil.addEventListener("change",e=>{
    const t=e.target, m=csv.map;
    if(t.id==="csvFile"){ loadCsvFile(t.files[0]); return; }
    const r=t.closest(".csvrow");
    if(r){ const f=csv.found[+r.dataset.i], k=t.dataset.k; if(!f||!k) return;
      f[k]=k==="pick"?t.checked:t.value; if(k==="pick"){ r.classList.toggle("off",!t.checked);
        const n=csv.found.filter(x=>x.pick).length, b=$("csvAdd"); b.textContent=`Add ${n} to my plan`; b.disabled=!n; }
      return; }
    if(!m) return;
    if(t.id==="mDate") m.date=+t.value; if(t.id==="mDesc") m.desc=+t.value;
    if(t.id==="mAmt") m.amount=+t.value; if(t.id==="mOut") m.out=+t.value; if(t.id==="mIn") m.inn=+t.value;
    if(t.id==="mDmy") m.dmy=t.value==="1"; if(t.id==="mFlip") m.flip=t.checked;
    if(t.id==="mLayout"){ if(t.value==="2"){ m.amount=-1; if(m.out<0) m.out=0; if(m.inn<0) m.inn=Math.min(1,m.names.length-1); } else { m.amount=Math.max(0,m.out); } }
    rescan();
  });
  veil.addEventListener("input",e=>{ const r=e.target.closest(".csvrow"), k=e.target.dataset.k;
    if(r&&k&&k!=="pick"&&e.target.tagName==="INPUT") csv.found[+r.dataset.i][k]=e.target.value; });
  veil.addEventListener("dragover",e=>{ if(e.target.closest("#csvDrop")){ e.preventDefault(); e.target.closest("#csvDrop").classList.add("over"); } });
  veil.addEventListener("dragleave",e=>{ const d=e.target.closest("#csvDrop"); if(d) d.classList.remove("over"); });
  veil.addEventListener("drop",e=>{ if(!e.target.closest("#csvDrop")) return; e.preventDefault(); loadCsvFile(e.dataTransfer.files[0]); });
})();

/* ============================================================
   10b. WEALTH (preview) — net worth, goals, projection
   Additive only: nothing here changes the forecast or the debt plan.
   ============================================================ */
const A_GROUPS={cash:["Cash","--need"],reg:["Registered","--gain"],inv:["Investments","--amber"],
  prop:["Property","--want"],veh:["Vehicles","--debt"],other:["Other","--ink-faint"]};
const A_TYPES=[["chequing","Chequing","cash",0],["savings","Savings","cash",2],["tfsa","TFSA","reg",5],
  ["rrsp","RRSP","reg",5],["fhsa","FHSA","reg",5],["resp","RESP","reg",5],["invest","Investments","inv",5],
  ["crypto","Crypto","inv",0],["home","Home / property","prop",3],["vehicle","Vehicle","veh",-15],
  ["business","Business equipment","other",-10],["other","Other","other",0]];
const L_TYPES=[["mortgage","Mortgage"],["car","Car loan"],["loc","Line of credit"],["student","Student loan"],
  ["family","Owed to family"],["other","Other"]];
const aType=k=>A_TYPES.find(t=>t[0]===k)||A_TYPES[A_TYPES.length-1];
const REG=["tfsa","rrsp","fhsa","resp"];
const num=v=>+v||0;
function wealthDefaults(w){
  w=(w&&typeof w==="object")?w:{};
  ["assets","liabs","goals","history"].forEach(k=>{ if(!Array.isArray(w[k])) w[k]=[]; });
  ["assets","liabs","goals"].forEach(k=>w[k].forEach(x=>{ if(!x.id) x.id=id(); }));
  if(!w.proj||typeof w.proj!=="object") w.proj={};
  if(typeof w.proj.years!=="number") w.proj.years=10;
  if(w.proj.monthly===undefined) w.proj.monthly="";
  if(w.proj.ret===undefined) w.proj.ret=5;
  if(!w.invest||typeof w.invest!=="object") w.invest={after:true,target:"",years:10};
  return w;
}
function sampleWealth(){
  const t=new Date(), m=k=>iso(new Date(t.getFullYear(),t.getMonth()+k,1));
  const w=wealthDefaults({
    assets:[{id:id(),name:"Chequing",type:"chequing",value:1250,growth:0},
      {id:id(),name:"High-interest savings",type:"savings",value:2400,growth:2},
      {id:id(),name:"TFSA",type:"tfsa",value:6800,growth:5,room:4200},
      {id:id(),name:"RRSP",type:"rrsp",value:3100,growth:5,room:9000},
      {id:id(),name:"2019 Civic",type:"vehicle",value:14000,growth:-15},
      {id:id(),name:"3D printers",type:"business",value:1800,growth:-10}],
    liabs:[{id:id(),name:"Car loan",type:"car",balance:9800,apr:6.9,payment:344}],
    goals:[{id:id(),name:"Emergency fund",target:6000,saved:2400,by:m(12)},
      {id:id(),name:"New printer",target:1200,saved:300,by:m(6)}]});
  // six months of made-up history so the chart has a shape
  [-5,-4,-3,-2,-1].forEach((k,i)=>{ const d=new Date(t.getFullYear(),t.getMonth()+k,1);
    w.history.push({m:iso(d).slice(0,7),a:26900+i*520,l:17600-i*370}); });
  return w;
}
function wTotals(){
  const w=doc.wealth, f=debtFacts();
  const assets=w.assets.reduce((s,a)=>s+num(a.value),0);
  const other=w.liabs.reduce((s,l)=>s+num(l.balance),0);
  const liab=f.total+other;
  return{assets,debts:f.total,other,liab,net:assets-liab};
}
function wSnap(){
  const w=doc.wealth; if(!w.assets.length&&!w.liabs.length&&!doc.debts.length&&!(doc.loans||[]).length) return;
  const t=wTotals(), m=iso(new Date()).slice(0,7);
  const a=Math.round(t.assets), l=Math.round(t.liab);
  const cur=w.history.find(h=>h.m===m);
  if(cur){ if(cur.a===a&&cur.l===l) return; cur.a=a; cur.l=l; }
  else{ w.history.push({m,a,l}); w.history.sort((x,y)=>x.m<y.m?-1:1); if(w.history.length>240) w.history.shift(); }
}
const mk=n=>{ const a=Math.abs(n), s=n<0?"-":"";
  return a>=1e6?`${s}$${(a/1e6).toFixed(a>=1e7?0:1)}M`:a>=1e3?`${s}$${(a/1e3).toFixed(a>=1e5?0:1).replace(/\.0$/,"")}k`:`${s}$${Math.round(a)}`; };
const monLab=m=>{ const[y,mo]=m.split("-").map(Number); return new Date(y,mo-1,1).toLocaleDateString("en-CA",{month:"short",year:"2-digit"}); };

/* a small line chart; series = [{pts:[y…], color:"--accent", dash, fill}] sharing one x axis of labels */
function wChart(el,labels,series,opt){
  opt=opt||{}; const W=Math.max(280,el.clientWidth-36||600), H=opt.h||210, pl=50, pr=12, pt=12, pb=24;
  const all=series.flatMap(s=>s.pts); let lo=Math.min(...all), hi=Math.max(...all);
  if(lo>0&&lo<hi*0.5) lo=0; if(hi===lo){ hi+=1; lo-=1; }
  const pad=(hi-lo)*0.08; lo-=lo===0?0:pad; hi+=pad;
  const n=labels.length, X=i=>pl+(W-pl-pr)*(n<2?0.5:i/(n-1)), Y=v=>pt+(H-pt-pb)*(1-(v-lo)/(hi-lo));
  let g="";
  for(let k=0;k<=3;k++){ const v=lo+(hi-lo)*k/3, y=Y(v);
    g+=`<line x1="${pl}" x2="${W-pr}" y1="${y}" y2="${y}" style="stroke:var(--hair)"/><text x="${pl-8}" y="${y+4}" text-anchor="end">${mk(v)}</text>`; }
  if(lo<0&&hi>0) g+=`<line x1="${pl}" x2="${W-pr}" y1="${Y(0)}" y2="${Y(0)}" style="stroke:var(--line)" stroke-dasharray="3 3"/>`;
  const ticks=n<=(W<520?4:7)?[...Array(n).keys()]:[0,Math.round((n-1)/3),Math.round(2*(n-1)/3),n-1];
  ticks.forEach(i=>{ g+=`<text x="${X(i)}" y="${H-6}" text-anchor="${i===0?"start":i===n-1?"end":"middle"}">${esc(labels[i])}</text>`; });
  series.forEach(s=>{
    const d=s.pts.map((v,i)=>`${i?"L":"M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
    if(s.fill) g+=`<path d="${d} L${X(n-1)} ${Y(Math.max(lo,0))} L${X(0)} ${Y(Math.max(lo,0))}Z" style="fill:var(${s.color});opacity:.10"/>`;
    g+=`<path d="${d}" fill="none" style="stroke:var(${s.color})" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" ${s.dash?'stroke-dasharray="5 4"':""}/>`;
    if(s.dots) s.pts.forEach((v,i)=>{ g+=`<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" style="fill:var(--panel);stroke:var(${s.color})" stroke-width="2"/>`; });
  });
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(opt.label||"Chart")}">${g}</svg>`+(opt.legend||"");
}

function wRows(){
  const w=doc.wealth;
  const opts=(list,v)=>list.map(t=>`<option value="${t[0]}"${t[0]===v?" selected":""}>${t[1]}</option>`).join("");
  $("wAssets").innerHTML=w.assets.length?w.assets.map(a=>`<div class="erow wrow" data-w="assets" data-wid="${a.id}">
      <input maxlength="80" class="wn" data-f="name" value="${esc(a.name)}" placeholder="e.g. TD chequing" aria-label="Asset name">
      <label class="fld"><span class="mlabel">Type</span><select data-f="type" aria-label="Asset type">${opts(A_TYPES,a.type)}</select></label>
      <label class="fld"><span class="mlabel">Value</span><input inputmode="decimal" class="amt" type="number" step="0.01" data-f="value" value="${esc(a.value)}" aria-label="Value"></label>
      <label class="fld wg"><span class="mlabel">Grows %/yr</span><input class="amt" type="number" step="0.5" data-f="growth" value="${esc(a.growth)}" aria-label="Growth or depreciation per year"></label>
      <button class="kill" title="Remove" aria-label="Remove"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>`).join("")
    :`<p class="empty">Add your accounts, investments, car or home.</p>`;

  const f=debtFacts();
  $("wDebtLinked").innerHTML=f.list.length?`<div class="wsub">From your Debt page · <a href="#/debt">edit there</a></div>`+
    f.list.map(d=>`<div class="erow wrow lb linked"><span class="nmro">${esc(d.name||"Debt")}</span>
      <span class="ro l"><span class="mlabel">Type</span>Debt page</span>
      <span class="ro"><span class="mlabel">Balance</span>${money(Math.round(num(d.balance)))}</span>
      <span class="ro"><span class="mlabel">Rate %</span>${num(d.apr).toFixed(2)}</span>
      <span class="ro"><span class="mlabel">Payment/mo</span>${money(Math.round(num(d.minimum)))}</span><span></span></div>`).join(""):"";

  $("wLiabs").innerHTML=w.liabs.length?w.liabs.map(l=>`<div class="erow wrow lb" data-w="liabs" data-wid="${l.id}">
      <input maxlength="80" class="wn" data-f="name" value="${esc(l.name)}" placeholder="e.g. Mortgage" aria-label="Liability name">
      <label class="fld"><span class="mlabel">Type</span><select data-f="type" aria-label="Liability type">${opts(L_TYPES,l.type)}</select></label>
      <label class="fld"><span class="mlabel">Balance</span><input class="amt" type="number" step="0.01" data-f="balance" value="${esc(l.balance)}" aria-label="Balance"></label>
      <label class="fld"><span class="mlabel">Rate %</span><input class="amt" type="number" step="0.01" data-f="apr" value="${esc(l.apr)}" aria-label="Interest rate"></label>
      <label class="fld"><span class="mlabel">Payment/mo</span><input inputmode="decimal" class="amt" type="number" step="0.01" data-f="payment" value="${esc(l.payment)}" aria-label="Monthly payment"></label>
      <button class="kill" title="Remove" aria-label="Remove"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>`).join("")
    :`<p class="empty">${f.list.length?"Cards and loans come from your Debt page. Add a mortgage or car loan here.":"Nothing owed yet. Debts from your Debt page show up here too."}</p>`;

  $("wGoals").innerHTML=w.goals.length?w.goals.map(g=>`<div class="erow wrow gl" data-w="goals" data-wid="${g.id}">
      <input maxlength="80" class="wn" data-f="name" value="${esc(g.name)}" placeholder="e.g. Emergency fund" aria-label="Goal name">
      <label class="fld"><span class="mlabel">Target</span><input inputmode="decimal" class="amt" type="number" step="10" data-f="target" value="${esc(g.target)}" aria-label="Target amount"></label>
      <label class="fld"><span class="mlabel">Saved so far</span><input inputmode="decimal" class="amt" type="number" step="10" data-f="saved" value="${esc(g.saved)}" aria-label="Saved so far"></label>
      <label class="fld"><span class="mlabel">By</span><input type="date" data-f="by" value="${esc(g.by)}" aria-label="Target date"></label>
      <span class="gstat" data-gs="${g.id}"></span>
      <button class="kill" title="Remove" aria-label="Remove"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
      <span class="gbar"><i data-gb="${g.id}"></i></span></div>`).join("")
    :`<p class="empty">An emergency fund, a down payment, a new printer: add a target and a date.</p>`;
}
function goalNeed(g){
  const left=Math.max(0,num(g.target)-num(g.saved));
  if(!left) return{left:0,mo:0,months:0};
  if(!g.by) return{left,mo:null,months:null};
  const t=new Date(); t.setHours(0,0,0,0); const b=parseD(g.by);
  const months=Math.max(1,(b.getFullYear()-t.getFullYear())*12+b.getMonth()-t.getMonth());
  return{left,mo:left/months,months,late:b<t};
}
function wGoalsPaint(){
  const w=doc.wealth; let total=0;
  w.goals.forEach(g=>{
    const n=goalNeed(g), pct=num(g.target)>0?Math.min(100,num(g.saved)/num(g.target)*100):0;
    const s=document.querySelector(`[data-gs="${g.id}"]`), b=document.querySelector(`[data-gb="${g.id}"]`);
    if(b) b.style.width=pct.toFixed(1)+"%";
    if(!s) return;
    s.className="gstat"+(n.left===0?" ok":n.late?" late":"");
    s.innerHTML=`<span class="mlabel">Needs</span>`+(n.left===0?"Done":n.mo===null?`${money(Math.round(n.left))} to go`:n.late?"Date passed":`${money(Math.round(n.mo))}/mo`);
    if(n.mo) total+=n.mo;
  });
  $("wGoalTot").textContent=total?money(Math.round(total))+" / mo":"";
  const left=budgetTotals().save;
  $("wGoalFoot").innerHTML=w.goals.length&&total?`<div class="wfoot"><span>All goals together need</span><b>${money(Math.round(total))} a month</b></div>
    <div class="wfoot" style="border-top:0;padding-top:0"><span>Your budget leaves over</span><b class="${left<total?"neg":"pos"}">${money(Math.round(left))} a month</b></div>`:"";
}
function wStats(){
  const t=wTotals(), w=doc.wealth, h=w.history;
  const m=iso(new Date()).slice(0,7), prev=[...h].reverse().find(x=>x.m<m);
  let chg="";
  if(prev){ const dv=t.net-(prev.a-prev.l);
    chg=`<span class="${dv>=0?"up":"down"}">${dv>=0?"+":"−"}${money(Math.abs(Math.round(dv)))} since ${monLab(prev.m)}</span>`; }
  else chg=`<span>${w.assets.length} ${w.assets.length===1?"asset":"assets"} listed</span>`;
  // the forecast and the debt plan, read only
  let low="—", lowSub="Add income and bills on Overview";
  if(hasEntries(doc)){ const p=project(); low=money(Math.round(p.low.bal));
    lowSub=`${p.low.bal<0?"goes under":"tightest"} on ${dLabel(p.firstUnder||p.low.date)}`; }
  let free="—", freeSub="No debts on the Debt page";
  const f=debtFacts();
  if(f.total){ const need=requiredMonthly(f.list,doc.payoffMonths), run=runPayoff(f.list,need,doc.payoffMonths+2);
    if(run){ const e=new Date(); e.setMonth(e.getMonth()+run.months);
      free=e.toLocaleDateString("en-CA",{month:"short",year:"numeric"}); freeSub=`at ${money(Math.round(need))}/mo, your ${doc.payoffMonths}-month plan`; } }
  let gl="—", glSub="No goals yet";
  if(w.goals.length){ const tg=w.goals.reduce((s,g)=>s+num(g.target),0), sv=w.goals.reduce((s,g)=>s+Math.min(num(g.saved),num(g.target)),0);
    gl=tg?Math.round(sv/tg*100)+"%":"—"; glSub=`saved across ${w.goals.length} ${w.goals.length===1?"goal":"goals"}`; }
  const tile=(lab,val,sub,cls,href)=>`<div class="stat">${href?`<a href="${href}">`:""}<div class="h4">${lab}</div><b class="num ${cls||""}">${val}</b>${sub}${href?"</a>":""}</div>`;
  $("wStats").innerHTML=
    tile("Net worth",money(Math.round(t.net)),chg,t.net<0?"neg":"")+
    tile("You own",money(Math.round(t.assets)),`<span>across ${w.assets.length} ${w.assets.length===1?"asset":"assets"}</span>`)+
    tile("You owe",money(Math.round(t.liab)),`<span>${t.debts?`${money(Math.round(t.debts))} from the Debt page`:"cards, loans and more"}</span>`)+
    tile("Lowest point ahead",low,`<span>${lowSub}</span>`,low!=="—"&&low.startsWith("-")?"neg":"","#/forecast")+
    tile("Debt-free",free,`<span>${freeSub}</span>`,"","#/debt")+
    tile("Goals",gl,`<span>${glSub}</span>`);
  $("wAssetTot").textContent=w.assets.length?money(Math.round(t.assets)):"";
  $("wLiabTot").textContent=t.liab?money(Math.round(t.liab)):"";
}
function wMix(){
  const w=doc.wealth, by={};
  w.assets.forEach(a=>{ const v=num(a.value); if(v>0){ const g=aType(a.type)[2]; by[g]=(by[g]||0)+v; } });
  const tot=Object.values(by).reduce((s,v)=>s+v,0);
  if(!tot){ $("wMix").innerHTML=`<p class="empty">Add an asset with a value and the mix shows here.</p>`; return; }
  const keys=Object.keys(A_GROUPS).filter(k=>by[k]);
  $("wMix").innerHTML=`<div class="mixbar" role="img" aria-label="Asset mix">${keys.map(k=>`<i style="width:${(by[k]/tot*100).toFixed(2)}%;background:var(${A_GROUPS[k][1]})"></i>`).join("")}</div>
    <div class="mixleg">${keys.map(k=>`<div><i class="dot" style="background:var(${A_GROUPS[k][1]})"></i><span>${A_GROUPS[k][0]}</span><b>${money(Math.round(by[k]))}</b><small>${Math.round(by[k]/tot*100)}%</small></div>`).join("")}</div>`;
}
function wHistory(){
  const h=doc.wealth.history, el=$("wHist");
  if(!h.length){ el.innerHTML=`<p class="empty">Add an asset or a debt and this month's snapshot is saved.</p>`; return; }
  if(h.length<2){ el.innerHTML=`<p class="wnote" style="padding-top:20px">Your first snapshot is saved for ${monLab(h[0].m)}: <b>${money(h[0].a-h[0].l)}</b>.
    Update your balances next month and the line starts to draw.</p>`; return; }
  el.innerHTML=`<div class="wchart"></div>`;
  wChart(el.firstChild,h.map(x=>monLab(x.m)),[{pts:h.map(x=>x.a-x.l),color:"--accent",fill:true,dots:h.length<=24}],{label:"Net worth by month"});
}
/* month by month: assets grow or depreciate at their own rate, debts pay down at their minimums,
   and what you put away each month earns the return you set */
function wProject(months){
  const w=doc.wealth, pr=w.proj;
  const monthly=pr.monthly===""?Math.max(0,budgetTotals().save):num(pr.monthly), r=num(pr.ret)/1200;
  const A=w.assets.map(a=>({v:num(a.value),g:Math.pow(1+num(a.growth)/100,1/12),inv:["reg","inv"].includes(aType(a.type)[2])}));
  const D=[...debtFacts().list.map(d=>({b:num(d.balance),r:num(d.apr)/1200,p:num(d.minimum)})),
    ...w.liabs.map(l=>({b:num(l.balance),r:num(l.apr)/1200,p:num(l.payment)}))];
  let pool=0; const net=[], inv=[]; let freeAt=null;
  const aft=afterDebt(), t=today0();
  const aftM=aft?(aft.from.getFullYear()-t.getFullYear())*12+aft.from.getMonth()-t.getMonth():Infinity;   // months from now
  const snap=()=>{ const a=A.reduce((s,x)=>s+x.v,0), d=D.reduce((s,x)=>s+Math.max(0,x.b),0);
    net.push(a+pool-d); inv.push(A.reduce((s,x)=>s+(x.inv?x.v:0),0)+pool); return d; };
  snap();
  for(let m=1;m<=months;m++){
    A.forEach(x=>{ x.v*=x.g; });
    D.forEach(x=>{ if(x.b<=0) return; x.b*=1+x.r; x.b-=Math.min(x.p,x.b); });
    pool=pool*(1+r)+monthly+(m>=aftM?aft.pay:0);
    const d=snap(); if(d<=0.5&&freeAt===null&&D.length) freeAt=m;
  }
  return{net,inv,monthly,freeAt};
}
/* financial independence: invested money reaching 25 times a year of spending (the 4% rule of thumb) */
function wFI(run){
  const yearly=budgetTotals().out*12, target=yearly*25, t=new Date();
  if(!(yearly>0)) return{fi:"—",target};
  const k=run.inv.findIndex(v=>v>=target);
  return{target,fi:k<0?"Not within 50 years at this pace":k===0?"Already there":`in about ${(k/12).toFixed(k<120?1:0)} years (${t.getFullYear()+Math.floor((t.getMonth()+k)/12)})`};
}
function wProjection(){
  const pr=doc.wealth.proj, yrs=pr.years;
  $("wYears").value=yrs; $("wYearsLab").innerHTML=`${yrs} <small>year${yrs===1?"":"s"}</small>`;
  if(document.activeElement!==$("wMonthly")) $("wMonthly").value=pr.monthly;
  const lo=Math.round(Math.max(0,budgetTotals().save));
  $("wMonthly").placeholder=String(lo);
  $("wMonLab").textContent=pr.monthly===""?`Blank uses your ${money(lo)} monthly leftover`:"Clear it to use your monthly leftover";
  if(document.activeElement!==$("wRet")) $("wRet").value=pr.ret;
  const run=wProject(Math.max(yrs*12,600)), n=yrs*12;
  const labels=[], net=[], inv=[], y0=new Date().getFullYear();
  for(let i=0;i<=n;i+=(yrs<=3?1:12)){ labels.push(yrs<=3?new Date(y0,new Date().getMonth()+i,1).toLocaleDateString("en-CA",{month:"short",year:"2-digit"}):String(y0+i/12)); net.push(run.net[i]); inv.push(run.inv[i]); }
  wChart($("wProjChart"),labels,[{pts:net,color:"--accent",fill:true},{pts:inv,color:"--gain",dash:true}],
    {label:"Projected net worth",legend:`<div class="mixleg" style="padding:6px 4px 0;grid-template-columns:repeat(auto-fit,minmax(150px,max-content))">
      <div style="border:0"><i class="dot" style="background:var(--accent)"></i><span>Net worth</span></div>
      <div style="border:0"><i class="dot" style="background:var(--gain)"></i><span>Invested and saved</span></div></div>`});
  const {fi,target}=wFI(run);
  const kv=(a,b)=>`<div class="kv"><span>${a}</span><b>${b}</b></div>`;
  $("wProjKv").innerHTML=
    kv(`Net worth in ${yrs} year${yrs===1?"":"s"}`,money(Math.round(run.net[n])))+
    kv("Change from today",(run.net[n]-run.net[0]>=0?"+":"−")+money(Math.abs(Math.round(run.net[n]-run.net[0]))))+
    kv("Invested and saved by then",money(Math.round(run.inv[n])))+
    kv("Everything owed paid off",run.freeAt===null?(wTotals().liab?"Not at these payments":"Nothing owed"):`in ${run.freeAt<24?plural(run.freeAt,"month"):(run.freeAt/12).toFixed(1)+" years"}`)+
    kv(`Financial independence <small style="color:var(--ink-faint)">(25× a year's spending, ${mk(target)})</small>`,fi)+
    kv("Assumed saving",`${money(Math.round(run.monthly))}/mo at ${num(pr.ret)}%`);
}
function wRoom(){
  const list=doc.wealth.assets.filter(a=>REG.includes(a.type));
  $("wRoom").innerHTML=list.length?list.map(a=>`<div class="erow wrow rm" data-w="assets" data-wid="${a.id}">
      <span class="nmro">${esc(a.name||aType(a.type)[1])} <small style="color:var(--ink-faint);font-weight:400">${aType(a.type)[1]}</small></span>
      <span class="ro"><span class="mlabel">Value</span>${money(Math.round(num(a.value)))}</span>
      <label class="fld"><span class="mlabel">Room left</span><input inputmode="decimal" class="amt" type="number" step="100" data-f="room" value="${esc(a.room??"")}" placeholder="from CRA" aria-label="Contribution room left"></label>
      <span class="ro l" style="font-size:13px">${num(a.room)>0?`${money(Math.round(num(a.room)))} you can still put in`:"Check CRA My Account"}</span></div>`).join("")
    :`<p class="empty">Add a TFSA, RRSP, FHSA or RESP above to track how much room is left.</p>`;
}
function wFigures(){ wSnap(); safely(wStats); safely(wMix); safely(wHistory); safely(wGoalsPaint); safely(wProjection); }
function renderWealth(){ wRows(); safely(wRoom); wFigures(); }

(()=>{
  const page=$("page-wealth");
  page.addEventListener("input",e=>{
    const t=e.target;
    if(t.id==="wYears"){ doc.wealth.proj.years=+t.value; safely(wProjection); save(); return; }
    if(t.id==="wMonthly"){ doc.wealth.proj.monthly=t.value; safely(wProjection); save(); return; }
    if(t.id==="wRet"){ doc.wealth.proj.ret=t.value; safely(wProjection); save(); return; }
    const row=t.closest("[data-w]"), f=t.dataset.f; if(!row||!f||t.tagName==="SELECT") return;
    const it=doc.wealth[row.dataset.w].find(x=>x.id===row.dataset.wid); if(!it) return;
    it[f]=t.value;
    if(f==="room") safely(wRoom);
    wFigures(); save();
  });
  page.addEventListener("change",e=>{
    const t=e.target; if(t.tagName!=="SELECT") return;
    const row=t.closest("[data-w]"); if(!row) return;
    const it=doc.wealth[row.dataset.w].find(x=>x.id===row.dataset.wid); if(!it) return;
    if(row.dataset.w==="assets"){
      const was=aType(it.type)[3];
      if(it.growth===""||it.growth===undefined||num(it.growth)===was) it.growth=aType(t.value)[3];
    }
    it.type=t.value; renderWealth(); save();
  });
  page.addEventListener("click",e=>{
    const add=e.target.closest("[data-wadd]");
    if(add){ const k=add.dataset.wadd, w=doc.wealth;
      if(k==="assets") w.assets.push({id:id(),name:"",type:"savings",value:"",growth:2});
      if(k==="liabs") w.liabs.push({id:id(),name:"",type:"mortgage",balance:"",apr:"",payment:""});
      if(k==="goals") w.goals.push({id:id(),name:"",target:"",saved:"",by:""});
      renderWealth(); save();
      const host=$({assets:"wAssets",liabs:"wLiabs",goals:"wGoals"}[k]);
      const last=host.querySelector(".erow:last-of-type .wn"); if(last) last.focus();
      return; }
    const kill=e.target.closest(".kill"), row=kill&&kill.closest("[data-w]");
    if(row){ e.stopPropagation();
      const list=doc.wealth[row.dataset.w], i=list.findIndex(x=>x.id===row.dataset.wid); if(i<0) return;
      const [gone]=list.splice(i,1); renderWealth(); save();
      undoToast(`Removed ${nameOf(gone,{assets:"asset",liabs:"liability",goals:"goal"}[row.dataset.w])}`,
        ()=>{ list.splice(Math.min(i,list.length),0,gone); render(); });
    }
  });
  let wr=0; addEventListener("resize",()=>{ if(route!=="wealth") return; clearTimeout(wr);
    wr=setTimeout(()=>{ safely(wHistory); safely(wProjection); },150); });
})();

/* ============================================================
   11. WELCOME DEMO
   ============================================================ */
function drawDemo(animate){
  const svg=$("demoSvg"); if(!svg) return;
  const acc=cssVar("--accent"), sig=cssVar("--signal"), faint=cssVar("--ink-faint"), inkc=cssVar("--ink");
  const pts="M70 110 H200 V150 H300 V232 H430 V262 H520 V140 H640 V168 H740 V96 H860";
  svg.innerHTML=`<g font-family="Inter,system-ui,sans-serif">
    <clipPath id="dbz"><rect x="0" y="180" width="900" height="140"/></clipPath>
    <path d="${pts} V180 H70 Z" fill="${acc}" opacity=".15" clip-path="url(#dbz)"/>
    <line x1="70" y1="180" x2="860" y2="180" stroke="${inkc}" stroke-width="1.3"/>
    <text x="860" y="172" text-anchor="end" font-size="12" fill="${faint}">zero</text>
    <path id="demoLine" d="${pts}" fill="none" stroke="${acc}" stroke-width="3"
      stroke-linejoin="round" stroke-linecap="round"/>
    <circle id="demoDot" cx="475" cy="262" r="6.5" fill="${sig}" opacity="${animate?0:1}"/>
    <text id="demoVal" x="500" y="256" font-size="18" font-weight="600" fill="${sig}" opacity="${animate?0:1}">&#8722;$1,812.50</text>
    <text id="demoDay" x="500" y="278" font-size="13" fill="${sig}" opacity="${animate?0:1}">the lowest point</text>
  </g>`;
  if(!animate) return;
  const line=svg.querySelector("#demoLine");
  if(line&&typeof line.getTotalLength==="function"){
    try{
      const L=Math.ceil(line.getTotalLength());
      line.style.strokeDasharray=L; line.style.strokeDashoffset=L;
      line.animate([{strokeDashoffset:L},{strokeDashoffset:0}],
        {duration:1800,easing:"cubic-bezier(.4,.05,.3,1)",fill:"forwards"});
    }catch(e){}
  }
  ["demoDot","demoVal","demoDay"].forEach((k,i)=>{
    const el=svg.querySelector("#"+k); if(!el) return;
    try{ el.animate([{opacity:0},{opacity:1}],{duration:400,delay:1500+i*120,fill:"forwards"}); }
    catch(e){ el.setAttribute("opacity",1); }
  });
}

/* ============================================================
   12. THEME
   ============================================================ */
const SUN=`<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>`;
const MOON=`<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/></svg>`;
const AUTO=`<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 010 17z" fill="currentColor" stroke="none"/></svg>`;
function applyTheme(){
  const t=doc?doc.theme:"system";
  if(t==="system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme",t);
  const btn=$("themeBtn");
  /* Transitions.dev — Icon swap: all three icons stay stacked; the current one scales and un-blurs in */
  if(!btn.querySelector(".t-icon-swap")) btn.innerHTML=`<span class="t-icon-swap" data-state="${t}"><span class="t-icon" data-icon="system">${AUTO}</span><span class="t-icon" data-icon="light">${SUN}</span><span class="t-icon" data-icon="dark">${MOON}</span></span>`;
  btn.querySelector(".t-icon-swap").dataset.state=t;
  btn.title = t==="system"?"Theme: follows your device":`Theme: ${t}`;
  btn.setAttribute("aria-label",btn.title);
  // "system" keeps one colour per scheme; a forced theme paints both the same
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{
    const dark=(m.media||"").includes("dark");
    m.setAttribute("content", t==="dark"||(t==="system"&&dark)?"#000000":"#ffffff");
  });
}

/* ============================================================
   13. ROUTER
   ============================================================ */
const PAGES=["welcome","overview","forecast","whatif","debt","wealth","report"];
const TITLES={welcome:"Waterline — find the day you go under",overview:"Overview — Waterline",report:"Report — Waterline",
  forecast:"Forecast — Waterline",whatif:"What-if — Waterline",debt:"Debt — Waterline",wealth:"Wealth — Waterline"};
function go(){
  const want=location.hash.replace(/^#\/?/,"").split("/")[0];
  const ALIAS={budget:"overview"};               // old links and bookmarks keep working
  const asked=ALIAS[want]||want;
  route=PAGES.includes(asked)?asked:(doc.seen?"overview":"welcome");
  PAGES.forEach(p=>$("page-"+p).classList.toggle("on",p===route));
  document.querySelectorAll("#routes a, #navMenu .mitem").forEach(a=>a.classList.toggle("on",a.dataset.r===route));
  const pn={overview:"Overview",forecast:"Forecast",whatif:"What-if",debt:"Debt",wealth:"Wealth",report:"Report",welcome:"About"}[route]||"";
  $("pageName").textContent=pn;
  document.title=TITLES[route];
  render();
  window.scrollTo(0,0);
}
function render(){
  if(route!=="overview") seedOpen=false;
  safely(paintSeed);
  if(route==="overview") safely(renderBudget);
  if(route==="forecast") safely(renderForecast);
  if(route==="whatif")   safely(renderWhatIf);
  if(route==="debt")     safely(renderDebt);
  if(route==="wealth")   safely(renderWealth);
  if(route==="report")   safely(renderReport);
  if(route==="welcome")  { safely(paintWelcome); safely(()=>drawDemo(true)); safely(armReveal); }
  save();
}

/* ============================================================
   14. SYNC
   ============================================================ */
let saveTimer=null, savePaused=false;
function flag(t,ms=1600){ const n=$("savedNote"); n.textContent=t;
  if(ms) setTimeout(()=>{ if(n.textContent===t) n.textContent=""; },ms); }
/* phone folds: one button opens or closes its section */
document.addEventListener("click",e=>{ const b=e.target.closest(".foldbtn"); if(!b) return;
  const t=$(b.getAttribute("aria-controls")); if(!t) return;
  const open=!t.classList.contains("open"); t.classList.toggle("open",open); b.setAttribute("aria-expanded",String(open));
  b.textContent=open?(b.classList.contains("inline")?"Hide the breakdown":"Hide"):(b.classList.contains("inline")?"Show the breakdown":"Show"); });
/* Questions before anything hard to undo, asked in the app rather than a browser pop-up. */
let askDone=null, askFrom=null;
function ask(title,body,ok,danger){
  return new Promise(res=>{
    if(askDone) askDone(false);
    askDone=res; askFrom=document.activeElement;
    $("askTitle").textContent=title; $("askBody").textContent=body||"";
    const b=$("askOk"); b.textContent=ok||"OK"; b.classList.toggle("danger",!!danger);
    $("askVeil").dataset.open="1"; $("askNo").focus();
  });
}
function closeAsk(v){
  if(!askDone) return;
  $("askVeil").dataset.open="0"; const d=askDone; askDone=null; d(v);
  if(askFrom&&document.contains(askFrom)) try{ askFrom.focus(); }catch(e){}
}
$("askOk").addEventListener("click",()=>closeAsk(true));
$("askNo").addEventListener("click",()=>closeAsk(false));
$("askVeil").addEventListener("click",e=>{ if(e.target.id==="askVeil") closeAsk(false); });
document.addEventListener("keydown",e=>{
  if(!askDone) return;
  if(e.key==="Escape"){ e.stopPropagation(); closeAsk(false); }
  if(e.key==="Tab"){ const a=$("askNo"), b=$("askOk");
    if(e.shiftKey&&document.activeElement===a){ e.preventDefault(); b.focus(); }
    else if(!e.shiftKey&&document.activeElement===b){ e.preventDefault(); a.focus(); } }
},true);
/* A delete happens at once, with a few seconds to take it back. */
let toastT=0, toastUndo=null;
/* Transitions.dev — Toast open/close: rises in on the slower clock, drops away on the faster one.
   done=true adds the Transitions.dev Success check in front of the message. */
function undoToast(msg,undo,done){
  const t=$("toast"), chk=$("toastCheck");
  toastUndo=undo; $("toastMsg").textContent=msg; clearTimeout(t._hideT);
  t.classList.toggle("done",!!done);
  if(t.hidden){ t.hidden=false; void t.offsetWidth; }
  t.classList.add("is-open");
  if(done){ chk.setAttribute("data-state","out"); void chk.offsetWidth; chk.setAttribute("data-state","in"); }
  clearTimeout(toastT); toastT=setTimeout(hideToast,6000);
}
function hideToast(){ const t=$("toast"); toastUndo=null; clearTimeout(toastT); t.classList.remove("is-open"); clearTimeout(t._hideT);
  t._hideT=setTimeout(()=>{ if(!t.classList.contains("is-open")) t.hidden=true; },cssMs("--toast-close",250)); }
/* spending just logged: a check, what was logged, and Undo */
function loggedToast(sp,after){
  undoToast(`Logged ${money2(sp.amount)}${sp.name?` · ${sp.name}`:""}`,()=>{ const i=doc.spends.findIndex(x=>x.id===sp.id); if(i>=0) doc.spends.splice(i,1); after(); },true);
}
$("toastUndo").addEventListener("click",()=>{ const u=toastUndo; hideToast(); if(u){ safely(u); save(); flag("Restored",1600); } });
const nameOf=(x,fallback)=>`“${(x&&x.name||"").trim()||fallback}”`;
/* About page: each row rises into place once the whole card fits on screen, so it never animates
   half-hidden below the fold. Rows taller than the screen start once their top passes a third of the way up. */
const RV_SHIFT=36;                       /* matches the starting translate in the CSS */
let rvPending=[], rvTick=0;
function rvCheck(){
  rvTick=0;
  const vh=innerHeight;
  rvPending=rvPending.filter(el=>{
    const r=el.getBoundingClientRect(), top=r.top-RV_SHIFT, bottom=r.bottom-RV_SHIFT;
    const fits=r.height<=vh-24, whole=top>=-4&&bottom<=vh-12;
    if((fits&&whole)||(!fits&&top<=vh*0.33)||bottom<0){ el.classList.add("in"); return false; }
    return true;
  });
  if(!rvPending.length) removeEventListener("scroll",rvOnScroll);
}
function rvOnScroll(){ if(!rvTick) rvTick=requestAnimationFrame(rvCheck); }
function armReveal(){
  if(matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  document.documentElement.classList.add("rvready");
  rvPending=[...document.querySelectorAll("#page-welcome .rv:not(.in)")];
  if(!rvPending.length) return;
  addEventListener("scroll",rvOnScroll,{passive:true}); addEventListener("resize",rvOnScroll,{passive:true});
  requestAnimationFrame(rvCheck);
}
/* forecast peek: keeps the main answer in view (card on desktop Overview, bar on phones) */
let peekSeen=false;
const peekIO=("IntersectionObserver" in window)?new IntersectionObserver(es=>{
  es.forEach(e=>{ peekSeen=e.isIntersecting&&e.intersectionRatio>0.25; });
  const b=$("fcBar"); if(b) b.classList.toggle("away",peekSeen&&route==="overview");   // the Today band already shows it
},{threshold:[0,0.25,0.5,1]}):null;
if(peekIO&&$("todayCard")) peekIO.observe($("todayCard"));
let peekRT=0; addEventListener("resize",()=>{ clearTimeout(peekRT); peekRT=setTimeout(()=>safely(paintPeek),150); });
document.addEventListener("focusin",e=>{ if(e.target.matches("input,select,textarea")) document.body.classList.add("typing"); });
document.addEventListener("focusout",()=>setTimeout(()=>{ const a=document.activeElement;
  if(!a||!a.matches("input,select,textarea")) document.body.classList.remove("typing"); },0));
function sparkInto(svg,p){
  if(!svg||!p||!p.series||p.series.length<2){ if(svg) svg.innerHTML=""; return; }
  const r=svg.getBoundingClientRect(), W=Math.round(r.width)||300, H=Math.round(r.height)||56;
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  const s=p.series, t0=p.from.getTime(), t1=p.to.getTime(), m=5;
  const vals=s.map(d=>d.bal); let lo=Math.min(0,...vals), hi=Math.max(0,...vals);
  const X=t=>(t-t0)/(t1-t0)*W, Y=v=>m+(1-(v-lo)/((hi-lo)||1))*(H-2*m);
  let d=`M0 ${Y(s[0].bal).toFixed(1)}`;
  for(let i=1;i<s.length;i++){ const x=X(s[i].date.getTime()).toFixed(1); d+=` L${x} ${Y(s[i-1].bal).toFixed(1)} L${x} ${Y(s[i].bal).toFixed(1)}`; }
  d+=` L${W} ${Y(s[s.length-1].bal).toFixed(1)}`;
  svg.innerHTML=`<path class="ar" d="${d} L${W} ${H} L0 ${H}Z"/><line class="z" x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}"/><path class="ln" d="${d}"/>`+
    `<circle cx="${X(p.low.date.getTime())}" cy="${Y(p.low.bal)}" r="4" fill="var(--signal)" stroke="var(--panel)" stroke-width="1.5"/>`;
}
function paintPeek(){
  if(route==="overview"){ safely(renderToday); safely(renderSpend); }
  const n=state.inflow.length+state.outflow.length+(state.oneoffs||[]).length;
  let p=null; try{ p=project(); }catch(e){}
  const has=n&&p&&p.series&&p.series.length>1;
  const head=!has?"Add income and bills to see it":p.low.bal<0?`You go under on ${dLabel(p.firstUnder||p.low.date)}`:`Lowest point ${money2(p.low.bal)}`;
  const sub=!has?"":p.low.bal<0?`Falls to ${money2(p.low.bal)} on ${dLong(p.low.date)}`:`on ${dLong(p.low.date)}, in the next ${hShort(horizonM)}`;
  const a=$("fcPeek");
  if(a){ a.querySelector(".pk-h").textContent=head; a.querySelector(".pk-h").classList.toggle("neg",has&&p.low.bal<0);
    a.querySelector(".pk-s").textContent=sub; sparkInto(a.querySelector(".spark"),has?p:null); }
  const b=$("fcBar");
  if(b){ b.hidden=!(has&&["overview","debt"].includes(route)); document.body.classList.toggle("hasfcbar",!b.hidden);
    b.classList.toggle("away",peekSeen&&route==="overview");   // the Today band already shows it
    b.querySelector(".fb-t small").textContent=has&&p.low.bal<0?"Goes under":"Lowest point";
    const h=b.querySelector(".pk-h2"); h.textContent=has?`${money2(p.low.bal)} · ${dLabel(p.low.date)}`:""; h.classList.toggle("neg",has&&p.low.bal<0);
    sparkInto(b.querySelector(".spark"),has?p:null); }
}

function save(){
  queueMicrotask(()=>safely(paintPeek));
  if(savePaused||sandbox) return;           // the sample preview is never saved
  clearTimeout(saveTimer);
  saveTimer=setTimeout(async()=>{
    if(sandbox) return;
    const fp=fingerprint(doc);
    const edited=fp!==fingerprint(loadLocal()&&normalise(loadLocal()));
    if(edited||!doc.savedAt) doc.savedAt=new Date().toISOString();   // the clock only moves on a real edit
    local.set(KEY,JSON.stringify(doc));
    dailyBackup();
    if(sb&&user&&!linking){
      if(planOwner()&&planOwner()!==user.id){ syncWithAccount(); return; }   // someone else's plan: never upload it
      const sy=readSync(), mine=sy&&sy.uid===user.id&&sy.at;
      if(mine&&sy.fp===fp) return;                   // the account already has exactly this
      const at=new Date().toISOString();
      // replace only the copy this device last synced; if another device saved since, reconcile (which keeps a backup)
      const{data,error}=await (mine
        ? sb.from("plans").update({data:doc,updated_at:at}).eq("user_id",user.id).eq("updated_at",sy.at).select("user_id")
        : sb.from("plans").upsert({user_id:user.id,data:doc,updated_at:at}));
      if(!error&&mine&&!(data&&data.length)){ if(syncing) setTimeout(save,2000); else syncWithAccount(); return; }
      if(!error) writeSync(fp,at);
      flag(error?"Saved on this device only":"Saved to your account");
    } else if(edited) flag("Saved on this device");
  },600);
}
async function loadCloud(){
  if(!sb||!user) return null;
  const{data,error}=await sb.from("plans").select("data,updated_at").eq("user_id",user.id).maybeSingle();
  if(error) return null;
  if(!data||!data.data) return null;
  return{doc:data.data,at:data.updated_at||null};
}
async function pushCloud(d){
  if(!sb||!user) return;
  try{ const at=new Date().toISOString();
    const{error}=await sb.from("plans").upsert({user_id:user.id,data:d,updated_at:at});
    if(!error) writeSync(fingerprint(d),at); }
  catch(e){ console.error("Waterline:",e); }
}
function loadLocal(){ try{ const raw=local.get(KEY); return raw?JSON.parse(raw):null; }catch(e){ return null; } }

/* ============================================================
   14b. BACKUPS and the sample preview
   Nothing the user entered is ever replaced without a copy being kept first.
   ============================================================ */
const BKEY="waterline:backups", BMAX=20;
const worthKeeping=d=>!!d&&Array.isArray(d.scenarios)&&
  (hasEntries(d)||(d.debts||[]).length>0||(d.loans||[]).length>0||!!(d.wealth&&(d.wealth.assets||[]).length+(d.wealth.liabs||[]).length+(d.wealth.goals||[]).length)||d.scenarios.some(sc=>(+sc.balance||0)!==0));
const realDoc=()=>sandbox?sandbox.real:doc;
function loadBackups(){ try{ const r=JSON.parse(local.get(BKEY)||"[]"); return Array.isArray(r)?r:[]; }catch(e){ return []; } }
function storeBackups(list){
  list.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  while(list.length>BMAX){                 // over the cap: drop the oldest automatic copy first
    let i=-1; for(let j=list.length-1;j>=0;j--) if(list[j].auto){ i=j; break; }
    list.splice(i>=0?i:list.length-1,1);
  }
  try{ local.set(BKEY,JSON.stringify(list)); return true; }catch(e){ return false; }
}
function backup(label,opts){
  opts=opts||{}; const from=opts.from||realDoc(), auto=opts.auto!==false;
  if(!worthKeeping(from)) return null;
  const list=loadBackups(), fp=fingerprint(from);
  if(auto&&list.length&&list[0].fp===fp) return list[0];      // unchanged since the newest copy
  const entry={id:id(),at:new Date().toISOString(),label,auto,fp,plan:JSON.parse(JSON.stringify(from))};
  list.unshift(entry); storeBackups(list); paintBackupCount();
  return entry;
}
function dailyBackup(){
  const list=loadBackups(), newest=list[0];
  if(!newest||Date.now()-Date.parse(newest.at)>864e5) backup("Daily backup");
}
const stamp=t=>{ const d=new Date(t); return isNaN(d)?"":
  d.toLocaleDateString("en-CA",{month:"short",day:"numeric",year:d.getFullYear()!==new Date().getFullYear()?"numeric":undefined})+
  ", "+d.toLocaleTimeString("en-CA",{hour:"numeric",minute:"2-digit"}); };
function paintBackupCount(){
  const el=$("bkMenuSub"); if(!el) return;
  const list=loadBackups();
  el.textContent=list.length?`${list.length} saved · newest ${stamp(list[0].at)}`:"Save, download or restore your plan";
}
function downloadPlan(plan,when){
  const body={app:"Waterline",site:"https://wtrline.com",format:1,exportedAt:new Date().toISOString(),plan};
  const blob=new Blob([JSON.stringify(body,null,2)],{type:"application/json"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download=`waterline-backup-${iso(when?new Date(when):new Date())}.json`;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },800);
}
function restorePlan(raw,what){
  let incoming=null;
  try{ incoming=normalise(JSON.parse(JSON.stringify(raw))); }catch(e){}
  if(!incoming||!Array.isArray(incoming.scenarios)||!incoming.scenarios.length){
    bkMsg("That doesn't look like a Waterline backup.",true); return false; }
  if(sandbox) exitSample(true);
  backup("Before restoring");
  const theme=doc.theme;
  doc=incoming; doc.seen=true; doc.seedSet=true; doc.theme=theme;
  setActive(doc.activeId); calMonth=null; ledgerRows=40; selDay=null;
  applyTheme(); fillSeed(); render();
  flag(`Restored ${what}`,2600); bkMsg(`Restored ${what}. Your previous plan was backed up first.`);
  renderBackups();
  return true;
}
function bkMsg(t,err){ const m=$("bkMsg"); m.textContent=t||""; m.className="msg"+(err?" err":""); }
function renderBackups(){
  const list=loadBackups();
  $("bkList").innerHTML = list.length ? list.map(b=>{
    let blurb=""; try{ blurb=planBlurb(normalise(JSON.parse(JSON.stringify(b.plan)))); }catch(e){}
    return `<div class="bkrow" data-bk="${b.id}"><span class="bi"><b>${esc(b.label)}${b.auto?'<span class="tag">auto</span>':""}</b>
      <small>${esc(stamp(b.at))}${blurb?" · "+esc(blurb):""}</small></span>
      <span class="bb"><button data-bkrestore="${b.id}">Restore</button><button data-bkdl="${b.id}">Download</button>
      <button class="rm" data-bkdel="${b.id}" aria-label="Delete this backup"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></span></div>`;
  }).join("") : `<div class="bkempty">No backups yet. They appear here automatically once you've entered a plan.</div>`;
  paintBackupCount();
}
function openBackups(){ bkMsg(""); renderBackups(); $("bkVeil").dataset.open="1"; $("bkNow").focus(); }
function closeBackups(){ $("bkVeil").dataset.open="0"; }

/* ---- sample preview: shown in memory only, never saved, real plan held aside ---- */
let sandbox=null;
function previewSample(){
  if(!sandbox){
    clearTimeout(saveTimer);
    sandbox={real:doc};
    const s=seedDoc(); s.seen=true; s.theme=doc.theme; doc=s;
    setActive(doc.activeId); calMonth=null; ledgerRows=40; selDay=null; fillSeed();
    $("sandbar").hidden=false;
  }
  if(location.hash==="#/overview") go(); else location.hash="#/overview";
}
function exitSample(quiet){
  if(!sandbox) return;
  const theme=doc.theme;
  doc=sandbox.real; doc.theme=theme; sandbox=null;
  $("sandbar").hidden=true;
  setActive(doc.activeId); calMonth=null; ledgerRows=40; selDay=null; applyTheme(); fillSeed();
  if(!quiet){ render(); flag("Back to your plan",1800); }
}
/* "Start from scratch" with a plan in hand: ask, and keep a copy */
async function freshPlan(){
  const real=realDoc();
  if(worthKeeping(real)&&!(await ask("Start a new blank plan?","Your current plan is saved to Backups first, so you can restore it any time.","Start blank"))) return;
  if(sandbox) exitSample(true);
  backup("Before starting a blank plan");
  closeBackups(); startWith(emptyDoc());
  flag("Blank plan started — your old one is in Backups",3000);
}
function paintWelcome(){
  const have=worthKeeping(realDoc());
  $("ctaNew").hidden=have; $("ctaHave").hidden=!have; $("ctaSafe").hidden=!have;
  $("demoStart2").hidden=have; $("goMine2").hidden=!have;
}

/* ============================================================
   15. AUTH
   ============================================================ */
const veil=$("veil");
function openAuth(){ veil.dataset.open="1"; $("authEmail").focus(); }
function closeAuth(){ veil.dataset.open="0"; $("authMsg").textContent=""; $("authPass").value=""; if(authMode==="recover"){ authMode="link"; paintAuth(); } }
function displayName(u){
  const m=u.user_metadata||{};
  const n=m.full_name||m.name||m.given_name||m.preferred_username;
  if(n) return String(n).trim().split(/\s+/)[0];
  return (u.email||"").split("@")[0]||"you";
}
function paintAccount(){
  const g=$("googleBtn"), o=document.querySelector(".or");
  if(g) g.hidden=!sb; if(o) o.style.display=sb?"":"none";
  const inBtn=$("signInBtn"), outBtn=$("signOutBtn"), delBtn=$("deleteBtn"), who=$("whoami");
  const nm=$("acctName"), sub=$("acctSub");
  if(user){
    const full=(user.user_metadata&&(user.user_metadata.full_name||user.user_metadata.name))||displayName(user);
    who.textContent=displayName(user);
    const av=$("avatar"); av.textContent=displayName(user).charAt(0).toUpperCase(); av.classList.add("on");
    nm.textContent=full; sub.textContent=user.email||"Signed in";
    inBtn.hidden=true; outBtn.hidden=false; delBtn.hidden=false;
    $("resetSub").textContent="From this device and your account";
  }else{
    who.textContent="Account";
    const av=$("avatar"); av.classList.remove("on");
    av.innerHTML='<svg viewBox="0 0 20 20" width="15" height="15"><circle cx="10" cy="7.2" r="3.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.8 17c.9-3.2 3.3-4.9 6.2-4.9s5.3 1.7 6.2 4.9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    nm.textContent="Not signed in";
    sub.textContent = sb ? "Your plan is saved on this device only."
      : (configFound ? "Accounts are unavailable right now." : "Your plan is saved on this device only.");
    inBtn.hidden=!sb; outBtn.hidden=true; delBtn.hidden=true;
    $("resetSub").textContent="Every plan, budget and debt on this device";
  }
}
/* What actually matters when deciding whether two plans differ. Theme, the seen
   flag and save stamps are left out, so cosmetic drift never triggers a question. */
function fingerprint(d){
  if(!d||!Array.isArray(d.scenarios)) return "";
  const ac=x=>x.acct||x.to?[x.acct||"",x.to||""]:[];
  const slim=sc=>({n:sc.name,b:+sc.balance||0,s:sc.start,
    i:(sc.inflow||[]).map(x=>[x.name||"",+x.amount||0,x.freq,x.start,x.cat||"",x.end||"",...ac(x)]),
    o:(sc.outflow||[]).map(x=>[x.name||"",+x.amount||0,x.freq,x.start,x.cat||"",x.end||"",...ac(x)]),
    a:(sc.accounts||[]).length?sc.accounts.map(a=>[a.name||"",a.type,+a.balance||0,+a.limit||0]):undefined,
    m:sc.mainName||undefined,
    f:(sc.oneoffs||[]).map(x=>[x.name||"",+x.amount||0,x.date,x.dir,x.cat||""])});
  return JSON.stringify({sc:d.scenarios.map(slim),
    dt:(d.debts||[]).map(x=>[x.name||"",+x.balance||0,+x.apr||0,+x.minimum||0]),
    ln:(d.loans||[]).length?d.loans.map(L=>[L.kind,L.name||"",+L.amount||0,+L.apr||0,+L.term||0,L.unit||"",
      +L.payment||0,L.first||"",L.freq||"",L.acct||"",!!L.fc]):undefined,
    dp:d.debtPlan?[!!d.debtPlan.on,d.debtPlan.start||"",d.debtPlan.replace!==false]:null,
    sp:d.split,pm:d.payoffMonths,
    bg:d.budget&&(d.budget.period!=="weekly"||d.budget.buffer!==100||d.budget.anchor)?[d.budget.period,d.budget.buffer,d.budget.anchor]:undefined,
    sd:(d.spends||[]).length?d.spends.map(x=>[x.date,+x.amount||0,x.name||""]):undefined,
    w:d.wealth?[d.wealth.assets,d.wealth.liabs,d.wealth.goals,d.wealth.proj,d.wealth.history,d.wealth.invest]:null});
}
function planBlurb(d,at){
  if(!hasEntries(d)) return "Empty.";
  let items=0; d.scenarios.forEach(sc=>{ items+=sc.inflow.length+sc.outflow.length+sc.oneoffs.length; });
  const bits=[`${items} budget ${items===1?"line":"lines"}`];
  if(d.scenarios.length>1) bits.push(`${d.scenarios.length} scenarios`);
  if(d.debts.length) bits.push(`${d.debts.length} ${d.debts.length===1?"debt":"debts"}`);
  if((d.loans||[]).length) bits.push(`${d.loans.length} ${d.loans.length===1?"loan or card":"loans and cards"}`);
  if(at){ const t=new Date(at);
    if(!isNaN(t)) bits.push(`saved ${t.toLocaleDateString("en-CA",{month:"short",day:"numeric"})}, ${t.toLocaleTimeString("en-CA",{hour:"numeric",minute:"2-digit"})}`); }
  return bits.join(" · ");
}
/* ---- quiet sync ----
   The device remembers the fingerprint of the plan it last exchanged with the account.
   - this device unchanged since then  -> the account's copy is simply newer: load it
   - the account unchanged since then  -> this device has newer edits: send them
   - both edited                        -> the newer edit wins; the other goes to Backups
   No question is ever asked. */
const SKEY="waterline:sync";
function readSync(){ try{ return JSON.parse(local.get(SKEY)||"null"); }catch(e){ return null; } }
function writeSync(fp,at){ if(user) local.set(SKEY,JSON.stringify({uid:user.id,fp,at})); }
function adopt(d,note){
  if(sandbox) exitSample(true);
  const theme=doc?doc.theme:"system";
  doc=d; doc.theme=theme; doc.seen=true;
  setActive(doc.activeId); calMonth=null; selDay=null; applyTheme(); fillSeed();
  local.set(KEY,JSON.stringify(doc));
  savePaused=true; render(); savePaused=false;
  if(note) flag(note,3200);
}
let syncing=false, lastSyncCheck=0, linking=false;   // linking: waiting for a yes before a device plan joins an account
async function syncWithAccount(){
  if(!sb||!user||syncing) return;
  syncing=true; lastSyncCheck=Date.now();
  const uid=user.id, owner=planOwner();
  try{
    clearTimeout(saveTimer);
    if(owner&&owner!==uid){                           // this device holds another person's plan: set it aside, don't merge it
      if(sandbox) exitSample(true);
      backup("Set aside when another account signed in");
      if(!setAside(owner)){ await leaveAccount("This device's storage is full, so the accounts can't be kept apart. You've been signed out."); return; }
      blankPlan();
    } else if(!owner&&worthKeeping(realDoc())){       // a plan that has never been in an account: ask first
      linking=true;
      const yes=await ask("Add this device's plan to your account?",`You're signed in as ${user.email||"your account"}. The plan on this device will be saved there. If the account already has a plan, the newer one is used and the other goes to Backups.\n\nIf that isn't your account, choose Cancel. You'll be signed out and nothing is uploaded.`,"Add my plan");
      linking=false;
      if(!user||user.id!==uid) return;
      if(!yes){ await leaveAccount("Signed out. Your plan is still on this device only."); return; }
    }
    bringBack(uid); paintBackupCount();
    const res=await loadCloud();
    if(!user||user.id!==uid) return;                  // signed out while loading
    const real=sandbox?sandbox.real:doc;
    const lfp=fingerprint(real), sy=readSync(), mine=sy&&sy.uid===user.id;
    if(!res){                                         // nothing in the account yet
      if(worthKeeping(real)) await pushCloud(real);
      return;
    }
    const cloud=normalise(res.doc), cfp=fingerprint(cloud);
    if(cfp===lfp){ writeSync(cfp,res.at); return; }   // already the same
    const localEdited = !worthKeeping(real) ? false : !(mine&&sy.fp===lfp);
    const cloudEdited = !(mine&&sy.fp===cfp);
    if(!localEdited){                                 // this device is just behind
      adopt(cloud, worthKeeping(real)?"Updated with changes from your other device":"");
      writeSync(cfp,res.at); return;
    }
    if(!cloudEdited){                                 // the account is just behind
      await pushCloud(real); return;
    }
    // both edited since the last sync: newest edit wins, the other copy is kept in Backups
    const localAt=Date.parse(real.savedAt||0)||0, cloudAt=Date.parse(res.at||0)||0;
    if(cloudAt>=localAt){
      backup("This device's copy, replaced by a newer one from your account",{from:real});
      adopt(cloud,"Loaded your newer plan from your account. This device's copy is in Backups.");
      writeSync(cfp,res.at);
    } else {
      backup("Account copy, replaced by newer edits on this device",{from:cloud});
      await pushCloud(real);
      flag("Your newer edits on this device were saved. The older account copy is in Backups.",3600);
    }
  } catch(e){ console.error("Waterline:",e); }
  finally{ syncing=false; linking=false; }
}
/* back to an empty plan on screen; whatever was here has already been set aside or deleted */
function blankPlan(){
  const theme=doc.theme;
  doc=emptyDoc(); doc.seen=true; doc.theme=theme;
  setActive(doc.activeId); calMonth=null; selDay=null; ledgerRows=40; applyTheme(); fillSeed(); paintBackupCount();
}
async function leaveAccount(note){
  await endSession(sb,"local"); user=null; reconciledFor=null; paintAccount(); if(note) flag(note,4200);
}
let reconciledFor=null;
async function onSignedIn(){
  const uid=user?user.id:null;
  if(!uid||reconciledFor===uid) return;
  reconciledFor=uid;
  await syncWithAccount();
  render();
}
/* coming back to the tab picks up edits made on other devices */
document.addEventListener("visibilitychange",()=>{
  if(!document.hidden&&user&&Date.now()-lastSyncCheck>10000) syncWithAccount();
});
window.addEventListener("focus",()=>{ if(user&&Date.now()-lastSyncCheck>10000) syncWithAccount(); });
let authMode="link", isSignup=false;
function paintAuth(){
  const pass=$("authPass"), primary=$("primaryAuth"), toggle=$("modeToggle"),
        signup=$("signupToggle"), forgot=$("forgotBtn"), blurb=$("authBlurb");
  const rec=authMode==="recover"; $("authTitle").textContent=rec?"Choose a new password":"Sign in";
  $("authEmail").hidden=toggle.hidden=rec; $("googleBtn").hidden=rec||!sb; document.querySelector(".or").style.display=rec||!sb?"none":"";
  if(rec){
    pass.hidden=false; signup.hidden=forgot.hidden=true; pass.value=""; pass.setAttribute("autocomplete","new-password");
    primary.textContent="Save new password"; blurb.textContent="8 characters or more. Your other devices will be signed out.";
  }else if(authMode==="link"){
    pass.hidden=true; signup.hidden=true; forgot.hidden=true;
    primary.textContent="Send me a sign-in link";
    toggle.textContent="Use a password instead";
    blurb.textContent="We'll email you a link. No password to remember.";
  }else{
    pass.hidden=false; signup.hidden=false; forgot.hidden=isSignup;
    pass.setAttribute("autocomplete",isSignup?"new-password":"current-password");
    primary.textContent=isSignup?"Create account":"Sign in";
    toggle.textContent="Email me a link instead";
    signup.textContent=isSignup?"I already have an account":"Create an account";
    blurb.textContent=isSignup?"Pick a password of 8 characters or more.":"Sign in with your email and password.";
  }
  $("authMsg").textContent=""; $("authMsg").className="msg";
}
$("signInBtn").addEventListener("click",()=>{ closeMenu(); openAuth(); });

/* Simple / Advanced detail level, remembered on this device */
function viewMode(){ try{ return localStorage.getItem("waterline:mode")||"simple"; }catch(e){ return "simple"; } }
function applyMode(m){
  document.body.classList.toggle("simple",m==="simple");
  document.querySelectorAll(".modeswitch [data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===m)));
}
applyMode(viewMode());
document.addEventListener("click",e=>{ const b=e.target.closest(".modeswitch [data-mode]"); if(!b) return;
  try{ localStorage.setItem("waterline:mode",b.dataset.mode); }catch(err){} applyMode(b.dataset.mode); });

/* pages menu (phones) */
function closeNavMenu(){ $("navMenu").hidden=true; $("menuBtn").setAttribute("aria-expanded","false"); $("menuBtn").setAttribute("aria-label","Open pages menu"); }
$("menuBtn").addEventListener("click",e=>{
  e.stopPropagation(); const open=$("navMenu").hidden;
  if(open){ closeMenu&&closeMenu(); $("navMenu").hidden=false; $("menuBtn").setAttribute("aria-expanded","true"); $("menuBtn").setAttribute("aria-label","Close pages menu");
    if(e.detail===0) $("navMenu").querySelector("a").focus(); }
  else closeNavMenu();
});
document.addEventListener("click",e=>{ if(!$("navMenu").hidden&&!e.target.closest("#navMenu,#menuBtn")) closeNavMenu(); },true);
$("navMenu").addEventListener("click",e=>{ if(e.target.closest(".mitem")) closeNavMenu(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&!$("navMenu").hidden){ closeNavMenu(); $("menuBtn").focus(); } });
window.addEventListener("hashchange",closeNavMenu);

/* account menu */
function openMenu(){ closeNavMenu(); $("acctMenu").hidden=false; $("acctBtn").setAttribute("aria-expanded","true"); }
function closeMenu(){ $("acctMenu").hidden=true; $("acctBtn").setAttribute("aria-expanded","false"); }
$("acctBtn").addEventListener("click",e=>{ e.stopPropagation(); $("acctMenu").hidden?openMenu():closeMenu(); });
document.addEventListener("click",e=>{
  if($("acctMenu").hidden) return;
  if(!e.target.closest("#acct")) closeMenu();
  else if(e.target.closest(".aitem")) closeMenu();
},true);
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&!$("acctMenu").hidden){ closeMenu(); $("acctBtn").focus(); } });
window.addEventListener("hashchange",closeMenu);
$("closeAuth").addEventListener("click",closeAuth);
veil.addEventListener("click",e=>{ if(e.target===veil) closeAuth(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&veil.dataset.open==="1") closeAuth(); });
$("modeToggle").addEventListener("click",()=>{ authMode=authMode==="link"?"password":"link"; isSignup=false; paintAuth(); });
$("signupToggle").addEventListener("click",()=>{ isSignup=!isSignup; paintAuth(); });
$("googleBtn").addEventListener("click",async()=>{
  const msg=$("authMsg"); msg.className="msg";
  if(!sb){ msg.className="msg err"; msg.textContent="Accounts are not configured on this copy."; return; }
  const{error}=await sb.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin}});
  if(error){ msg.className="msg err"; msg.textContent=error.message; }
});
$("forgotBtn").addEventListener("click",async()=>{
  const email=$("authEmail").value.trim(), msg=$("authMsg"); msg.className="msg";
  if(!email.includes("@")){ msg.className="msg err"; msg.textContent="Enter your email address first."; return; }
  if(!sb) return;
  const{error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin});
  if(error){ msg.className="msg err"; msg.textContent=error.message; }
  else msg.textContent="Password reset link sent. Check your email.";
});
/* Transitions.dev — Shimmer text: a waiting message gets a soft sweep until the next message replaces it */
function pending(msg,text){ const s=document.createElement("span"); s.className="t-shimmer"; s.dataset.text=text; s.textContent=text; msg.replaceChildren(s); }
$("primaryAuth").addEventListener("click",async()=>{
  const email=$("authEmail").value.trim(), pass=$("authPass").value, msg=$("authMsg");
  msg.className="msg";
  if(authMode==="recover"){
    if(pass.length<8){ msg.className="msg err"; msg.textContent="Password must be at least 8 characters."; shakeField($("authPass")); return; }
    pending(msg,"Saving…");
    const{error}=await sb.auth.updateUser({password:pass});
    if(error){ msg.className="msg err"; msg.textContent=error.message; return; }
    try{ await sb.auth.signOut({scope:"others"}); }catch(e){}
    closeAuth(); flag("New password saved",2600); return;
  }
  if(!email.includes("@")){ msg.className="msg err"; msg.textContent="Enter a valid email address."; shakeField($("authEmail")); return; }
  if(!sb){ msg.className="msg err"; msg.textContent="Accounts are not configured on this copy."; return; }
  if(authMode==="link"){
    pending(msg,"Sending…");
    const{error}=await sb.auth.signInWithOtp({email,options:{emailRedirectTo:window.location.origin}});
    if(error){ msg.className="msg err"; msg.textContent=error.message; }
    else msg.textContent="Check your email for the sign-in link. You can close this window.";
    return;
  }
  if(pass.length<8){ msg.className="msg err"; msg.textContent="Password must be at least 8 characters."; shakeField($("authPass")); return; }
  pending(msg,isSignup?"Creating your account…":"Signing in…");
  const{data,error}= isSignup
    ? await sb.auth.signUp({email,password:pass,options:{emailRedirectTo:window.location.origin}})
    : await sb.auth.signInWithPassword({email,password:pass});
  if(error){ msg.className="msg err"; msg.textContent=error.message; return; }
  if(isSignup&&data&&data.user&&!data.session){ msg.textContent="Account created. Check your email to confirm, then sign in."; return; }
  msg.textContent="Signed in.";
});
$("signOutBtn").addEventListener("click",async()=>{
  if(!sb||!user) return;
  if(sandbox) exitSample(true);
  clearTimeout(saveTimer);
  const uid=user.id, inAccount=()=>{ const sy=readSync(); return !worthKeeping(doc)||!!(sy&&sy.uid===uid&&sy.fp===fingerprint(doc)); };
  if(!inAccount()){ doc.savedAt=new Date().toISOString(); await syncWithAccount(); }
  if(!user||user.id!==uid) return;
  if(!inAccount()&&!(await ask("Sign out without saving?","Your latest changes couldn't be saved to your account. A copy will be kept on this device and comes back under Backups when you sign in here again.","Sign out"))) return;
  // the plan leaves this device, so the next person to use it can't see it or have it merged into their account
  clearTimeout(saveTimer); savePaused=true;
  backup("When you signed out");
  if(setAside(uid)) blankPlan();
  user=null; reconciledFor=null;
  await endSession(sb);
  paintAccount(); render(); savePaused=false;
  flag("Signed out. Your plan is in your account.",2600);
});
$("deleteBtn").addEventListener("click",async()=>{
  if(!sb||!user) return;
  if(!(await ask("Delete your account?","This deletes your account, the plan saved in it, and the plan and backups on this device. It can't be undone.\n\nTo keep a copy, choose Cancel and use Backups → Download backup file first.","Delete account",true))) return;
  savePaused=true; clearTimeout(saveTimer);
  if(sandbox) exitSample(true);
  // removes the sign-in record too; a database without that function (schema.sql) still clears the plan
  let{error}=await sb.rpc("delete_my_account"), whole=!error;
  if(error) ({error}=await sb.from("plans").delete().eq("user_id",user.id));
  if(error){ savePaused=false; console.error(error); flag("Couldn't delete your account. Check your connection and try again.",4200); return; }
  await endSession(sb,whole?"local":undefined);
  user=null; reconciledFor=null; eraseDevice(); blankPlan();
  paintAccount(); closeAuth(); render();
  savePaused=false;
  flag(whole?"Account deleted":"Plan deleted. To remove your email address too, write to privacy@wtrline.com.",whole?2600:7000);
});
async function wipeEverything(){
  const signedIn=!!(sb&&user);
  const n=loadBackups().length;
  if(!(await ask("Delete all your data?",(signedIn
    ? "Every scenario, budget and debt will be deleted from this device and from your account"
    : "Everything stored on this device will be deleted")
    +(n?`, including the ${n} backup${n===1?"":"s"} kept here`:"")
    +".\n\nThis can't be undone. To keep a copy, choose Cancel and use Backups → Download backup file first.","Delete everything",true))) return;
  if(sandbox) exitSample(true);
  savePaused=true; clearTimeout(saveTimer);
  if(signedIn){                              // the account first: if that fails, nothing here is lost
    const{error}=await sb.from("plans").delete().eq("user_id",user.id);
    if(error){ savePaused=false; flag("Could not clear your account copy. Nothing was deleted.",4000); console.error(error); return; }
  }
  eraseDevice(); local.del(KEY); local.del(BKEY); paintBackupCount();
  const theme=doc.theme;
  doc=emptyDoc(); doc.theme=theme; setActive(doc.activeId); ledgerRows=40; calMonth=null;
  applyTheme(); fillSeed();
  savePaused=false;
  if(location.hash==="#/welcome") go(); else location.hash="#/welcome";
  flag(signedIn?"Everything deleted":"Cleared from this device",2600);
}

/* ============================================================
   16. EVENTS
   ============================================================ */
function paintHeadTotals(){
  /* The card headers used to repeat each table's monthly total; the Total row below now carries it alone. */
}
function budgetLight(){
  paintHeadTotals();
  safely(()=>{ paintPay("in"); paintPay("out"); });
  safely(budgetFigures);
  save();
}
document.addEventListener("input",e=>{
  const row=e.target.closest(".erow");
  if(row&&row.dataset.id){
    const list=row.dataset.kind==="in"?state.inflow:state.outflow;
    const it=list.find(x=>x.id===row.dataset.id); if(!it) return;
    if(e.target.classList.contains("nm")) it.name=e.target.value;
    if(e.target.classList.contains("amt")) it.amount=e.target.value;
    if(e.target.classList.contains("st")) it.start=e.target.value;
    if(e.target.classList.contains("en")) it.end=e.target.value;
    budgetLight(); return;
  }
  if(row&&row.dataset.debt){
    const d=doc.debts.find(x=>x.id===row.dataset.debt); if(!d) return;
    if(e.target.classList.contains("dn")) d.name=e.target.value;
    const f=e.target.dataset.f;
    if(f==="balance") d.balance=e.target.value;
    if(f==="apr") d.apr=e.target.value;
    if(f==="minimum") d.minimum=e.target.value;
    safely(()=>renderDebtFigures());
    safely(()=>{
      const cell=$("debtList").querySelector(`[data-debt="${d.id}"] .cost`);
      if(cell){ const lab=cell.querySelector(".mlabel");
        cell.textContent=money2((+d.balance||0)*(+d.apr||0)/100/12)+"/mo";
        if(lab) cell.prepend(lab); }
    });
    save(); return;
  }
  if(e.target.id==="seedBal"||e.target.id==="seedDate"){ if(!doc.seedSet){ doc.seedSet=true; seedOpen=true; } }
  if(e.target.id==="seedBal"){ state.balance=e.target.value; paintSeed(); save(); return; }
  if(e.target.id==="seedDate"){ state.start=e.target.value; calMonth=null; paintSeed(); save(); return; }
  if(["tNeed","tWant","tSave"].includes(e.target.id)){
    const k={tNeed:"need",tWant:"want",tSave:"save"}[e.target.id];
    doc.split[k]=Math.max(0,Math.min(100,+e.target.value||0));
    renderBudget(); save();
  }
});
/* an emptied end-date box turns back into "No end date" once you leave it */
$("bkFile").addEventListener("change",()=>{
  const f=$("bkFile").files[0]; if(!f) return;
  const r=new FileReader();
  r.onload=()=>{
    let raw=null; try{ raw=JSON.parse(r.result); }catch(e){ bkMsg("That file isn't a Waterline backup (it isn't valid JSON).",true); return; }
    const plan=raw&&raw.plan?raw.plan:raw;
    if(!plan||!Array.isArray(plan.scenarios)&&!Array.isArray(plan.inflow)){ bkMsg("That file isn't a Waterline backup.",true); return; }
    ask(`Replace your plan with “${f.name}”?`,"Your current plan is backed up first.","Replace").then(y=>{ if(y) restorePlan(plan,`"${f.name}"`); });
  };
  r.onerror=()=>bkMsg("Couldn't read that file.",true);
  r.readAsText(f);
});
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&$("bkVeil").dataset.open==="1") closeBackups(); });
$("seedCard").addEventListener("keydown",e=>{ if(e.key==="Enter"&&e.target.matches("input")){ e.preventDefault(); $("seedDone").click(); } });
document.addEventListener("focusout",e=>{
  if(!e.target.matches||!e.target.matches(".erow input.en")) return;
  const row=e.target.closest(".erow");
  setTimeout(()=>{ const it=listOf(row.dataset.kind).find(x=>x.id===row.dataset.id);
    if(it&&!it.end&&document.activeElement!==e.target) renderBudget();
    else if(it&&it.end&&e.target.value&&!row.querySelector(".endx")) renderBudget(); },120);
});
document.addEventListener("change",e=>{
  if(e.target.id==="planOn"){ setPlan(e.target.checked); return; }
  if(e.target.id==="planReplace"){ doc.debtPlan.replace=e.target.checked; planCache.key=""; render(); return; }
  if(e.target.id==="planStart"){ if(e.target.value){ doc.debtPlan.start=e.target.value; planCache.key=""; render(); } return; }
  if(e.target.id==="cmpToggle"){ doc.compare=e.target.checked; renderWhatIf(); save(); return; }
  if(e.target.id==="baseSel"){ doc.baseId=e.target.value; renderWhatIf(); save(); return; }
  if(e.target.id==="offCat"){ e.target.dataset.c=e.target.value; return; }
  const row=e.target.closest(".erow");
  if(row&&row.dataset.id){
    const list=row.dataset.kind==="in"?state.inflow:state.outflow;
    const it=list.find(x=>x.id===row.dataset.id); if(!it) return;
    if(e.target.classList.contains("fq")){ it.freq=e.target.value; renderBudget(); save(); }
    if(e.target.classList.contains("en")&&it.end&&it.start&&it.end<it.start){
      it.end=it.start; e.target.value=it.start; flag("End date can't be before the first payment",2400); budgetLight(); }
    if(e.target.classList.contains("cat")){ it.cat=e.target.value; e.target.dataset.c=it.cat; renderBudget(); save(); }
    if(e.target.classList.contains("ac")){ it.acct=e.target.value===MAIN?"":e.target.value; if(it.to===acctOf(it)) it.to=""; renderBudget(); save(); }
    if(e.target.classList.contains("to")){ it.to=e.target.value; renderBudget(); save(); }
  }
});
$("horizRange").addEventListener("input",e=>{
  const m=+e.target.value; doc.payoffMonths=m;
  $("horizLabel").innerHTML=`${m} <small>month${m===1?"":"s"}${m>=24?` · ${(m/12).toFixed(m%12?1:0)} yr`:""}</small>`;
});
$("horizRange").addEventListener("change",()=>{ withExamples(()=>{ renderDebtFigures(); safely(renderPlanCard); }); save(); });
$("themeBtn").addEventListener("click",()=>{
  const order=["system","light","dark"];
  doc.theme=order[(order.indexOf(doc.theme)+1)%3];
  applyTheme(); save();
  if(route==="forecast") safely(()=>drawChart("chart",project(),forecastGhost()));
  if(route==="whatif")   safely(()=>drawChart("chart2",project(),baseline()));
  if(route==="welcome")  safely(()=>drawDemo(false));
});

document.addEventListener("mouseover",e=>{
  const t=e.target.closest&&e.target.closest("#donutLegend [data-li], #donutBox [data-i]");
  if(t) hiSlice(t.dataset.li??t.dataset.i);
});
document.addEventListener("mouseout",e=>{
  if(e.target.closest&&e.target.closest("#donutLegend [data-li], #donutBox [data-i]")) hiSlice(null);
});
document.addEventListener("click",e=>{
  const ko=e.target.closest("[data-killoff]");
  if(ko){ e.stopPropagation();
    const sc=state, i=sc.oneoffs.findIndex(o=>o.id===ko.dataset.killoff); if(i<0) return;
    const [gone]=sc.oneoffs.splice(i,1);
    renderForecast(); save();
    undoToast(`Deleted ${nameOf(gone,"one-off")}`,()=>{ sc.oneoffs.splice(Math.min(i,sc.oneoffs.length),0,gone); render(); });
    return; }
  const chip=e.target.closest("[data-off]");
  if(chip){ editOneoff(chip.dataset.off); return; }
  const eo=e.target.closest("[data-editoff]");
  if(eo){ editOneoff(eo.dataset.editoff,$("daySlot")); return; }
  const da=e.target.closest("[data-dayadd]");
  if(da){ openOneoff(selDay,da.dataset.dayadd,$("daySlot")); return; }
  if(e.target.id==="dayClose"){ selDay=null; closeOneoff(); renderCalendar(project()); return; }
  const cell=e.target.closest("[data-day]");
  if(cell){
    const k=cell.dataset.day;
    selDay = selDay===k ? null : k;
    if($("daySlot").contains($("addOff"))) closeOneoff();
    renderCalendar(project());
    if(selDay) try{ $("dayPanel").scrollIntoView({block:"nearest",behavior:"smooth"}); }catch(err){}
    return; }
  const sl=e.target.closest("[data-slice]");
  if(sl){ sliceMode=sl.dataset.slice; safely(renderDonut); return; }

  if(e.target.closest("#seedPill")){ openSeed(); return; }
  if(e.target.closest("#fcSeedPill")){ seedOpen=true; location.hash="#/overview"; setTimeout(openSeed,60); return; }
  if(e.target.id==="seedDone"){ doc.seedSet=true; seedOpen=false; paintSeed(); save();
    try{ $("seedPill").scrollIntoView({block:"center",behavior:"smooth"}); }catch(err){}
    flag("Starting balance saved",1600); return; }
  if(e.target.id==="planOnBtn"||e.target.id==="planOnBar"){ setPlan(true); return; }
  if(e.target.id==="planOffBar"){ setPlan(false); return; }
  const sm=e.target.closest(".sum");
  if(sm){ const row=sm.closest(".erow"), id=row.dataset.id, opening=!row.classList.contains("open");
    document.querySelectorAll(".erow.pay.open").forEach(r=>{ r.classList.remove("open"); r.querySelector(".sum").setAttribute("aria-expanded","false"); });
    if(opening){ row.classList.add("open"); sm.setAttribute("aria-expanded","true"); }
    openRow=opening?id:null; return; }
  const sh=e.target.closest(".sorth");
  if(sh){ sortList(sh.dataset.kind,sh.dataset.sort); return; }
  const eb=e.target.closest(".endbtn");
  if(eb){ const row=eb.closest(".erow"), it=listOf(row.dataset.kind).find(x=>x.id===row.dataset.id); if(!it) return;
    eb.parentNode.outerHTML=endCell(it,true);
    const inp=document.querySelector(`.erow[data-id="${it.id}"] input.en`);
    if(inp){ inp.focus(); try{ inp.showPicker(); }catch(err){} }
    return; }
  const ex=e.target.closest(".endx");
  if(ex){ const row=ex.closest(".erow"), it=listOf(row.dataset.kind).find(x=>x.id===row.dataset.id); if(!it) return;
    it.end=""; renderBudget(); save(); flag("End date removed",1400); return; }
  const kill=e.target.closest(".kill");
  if(kill){
    const row=kill.closest(".erow"); if(!row) return;
    if(row.dataset.debt){
      const i=doc.debts.findIndex(x=>x.id===row.dataset.debt); if(i<0) return;
      const [gone]=doc.debts.splice(i,1); planCache.key=""; renderDebt(); save();
      undoToast(`Removed ${nameOf(gone,"debt")}`,()=>{ doc.debts.splice(Math.min(i,doc.debts.length),0,gone); planCache.key=""; render(); });
      return; }
    const sc=state, key=row.dataset.kind==="in"?"inflow":"outflow";
    const i=sc[key].findIndex(x=>x.id===row.dataset.id); if(i<0) return;
    const [gone]=sc[key].splice(i,1);
    renderBudget(); save();
    undoToast(`Deleted ${nameOf(gone,row.dataset.kind==="in"?"income":"bill")}`,()=>{ sc[key].splice(Math.min(i,sc[key].length),0,gone); render(); });
    return;
  }
  const add=e.target.dataset?e.target.dataset.add:null;
  if(add==="debt"){
    doc.debts.push({id:id(),name:"",balance:0,apr:0,minimum:0});
    renderDebt(); save();
    const last=$("debtList").querySelector(".erow:last-of-type .dn"); if(last) last.focus();
    return;
  }
  if(add==="in"||add==="out"){
    const nid=id(); openRow=nid;
    (add==="in"?state.inflow:state.outflow).push({id:nid,name:"",amount:0,freq:"monthly",
      start:state.start,end:"",cat:add==="in"?"":"need"});
    renderBudget(); save();
    const last=$(add==="in"?"inList":"outList").querySelector(".erow:last-of-type .nm"); if(last) last.focus();
    return;
  }
  const tab=e.target.closest("[data-scen]");
  if(tab){ setActive(tab.dataset.scen); ledgerRows=40; calMonth=null; fillSeed(); renderWhatIf(); save(); return; }
  if(e.target.id==="addScen"){
    const copy=JSON.parse(JSON.stringify(state));
    copy.id=id();
    copy.name=state.name.replace(/ \(what-if\b.*\)$/,"")+" (what-if"+(doc.scenarios.length>1?" "+doc.scenarios.length:"")+")";
    copy.inflow.forEach(x=>x.id=id()); copy.outflow.forEach(x=>x.id=id());
    (copy.oneoffs||[]).forEach(x=>x.id=id());
    doc.scenarios.push(copy);
    if(!doc.compare){ doc.compare=true; doc.baseId=state.id; }
    setActive(copy.id); ledgerRows=40; calMonth=null; fillSeed(); renderWhatIf(); save(); return;
  }
  if(e.target.id==="renameScen"){
    const n=prompt("Name this scenario",state.name);
    if(n&&n.trim()){ state.name=n.trim().slice(0,40); renderWhatIf(); save(); }
    return;
  }
  if(e.target.id==="dropScen"){
    if(doc.scenarios.length<2) return;
    const gone=state.id;
    ask(`Delete “${state.name}”?`,"This scenario and everything in it will be deleted. It can't be undone.","Delete",true).then(y=>{
      if(!y||!doc.scenarios.some(x=>x.id===gone)) return;
      doc.scenarios=doc.scenarios.filter(x=>x.id!==gone);
      if(doc.baseId===gone) doc.baseId=doc.scenarios[0].id;
      if(doc.scenarios.length<2) doc.compare=false;
      setActive(doc.scenarios[0].id); ledgerRows=40; calMonth=null; fillSeed(); renderWhatIf(); save();
    });
    return;
  }
  const vb=e.target.closest("[data-view]");
  if(vb){ ledgerView=vb.dataset.view; renderForecast(); return; }
  if(e.target.id==="calPrev"||e.target.closest("#calPrev")){
    calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()-1,1); renderForecast(); return; }
  if(e.target.id==="calNext"||e.target.closest("#calNext")){
    calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()+1,1); renderForecast(); return; }
  if(e.target.id==="moreBtn"){ ledgerRows+=40; ledger(project()); return; }
  if(e.target.closest("#resetBtn")){ wipeEverything(); return; }
  if(e.target.id==="useSuggest"){ withExamples(()=>{ const sg=suggestMonths();
    if(sg){ doc.payoffMonths=sg.months; renderDebtFigures(); } }); save(); return; }
  if(e.target.id==="useFloor"){ withExamples(()=>{ const f=debtFacts(), r=runPayoff(f.list,f.mins,600);
    if(r){ doc.payoffMonths=Math.min(72,r.months); renderDebtFigures(); } }); save(); return; }
  if(e.target.id==="exHide"){ exHidden=true; try{ localStorage.setItem(EXKEY,"1"); }catch(err){} renderDebt(); flag("Examples hidden",1600); return; }
  const pre=e.target.dataset?e.target.dataset.preset:null;
  if(pre){ const[a,b,c]=pre.split(",").map(Number);
    doc.split={need:a,want:b,save:c}; renderBudget(); save(); return; }

  if(e.target.id==="offCancel"){ closeOneoff(); return; }
  if(e.target.id==="offSave"){ commitOneoff(); return; }
  if(e.target.id==="demoReplay"){ drawDemo(true); return; }
  if(e.target.id==="demoStart"||e.target.id==="demoStart2"||e.target.id==="previewSample"){
    if(worthKeeping(realDoc())) previewSample(); else startWith(seedDoc());
    return; }
  if(e.target.id==="blankStart"||e.target.id==="bkFresh"){
    if(worthKeeping(realDoc())) freshPlan(); else startWith(emptyDoc());
    return; }
  if(e.target.id==="exitSample"){ exitSample(); return; }
  if(e.target.closest("#openBackups")){ openBackups(); return; }
  if(e.target.id==="bkClose"||e.target.id==="bkVeil"){ closeBackups(); return; }
  if(e.target.id==="bkNow"){
    const b=backup("Saved by you",{auto:false});
    bkMsg(b?"Backup saved on this device.":"Nothing to back up yet — your plan is empty.",!b); renderBackups(); return; }
  if(e.target.id==="bkDownload"){
    if(!worthKeeping(realDoc())){ bkMsg("Nothing to download yet — your plan is empty.",true); return; }
    downloadPlan(realDoc()); bkMsg("Backup file downloaded. Keep it somewhere safe."); return; }
  if(e.target.id==="bkUpload"){ $("bkFile").value=""; $("bkFile").click(); return; }
  const br=e.target.closest("[data-bkrestore]");
  if(br){ const b=loadBackups().find(x=>x.id===br.dataset.bkrestore); if(!b) return;
    ask(`Restore the backup from ${stamp(b.at)}?`,"It replaces your current plan, which is backed up first.","Restore")
      .then(y=>{ if(y) restorePlan(b.plan,`the backup from ${stamp(b.at)}`); });
    return; }
  const bd=e.target.closest("[data-bkdl]");
  if(bd){ const b=loadBackups().find(x=>x.id===bd.dataset.bkdl); if(b) downloadPlan(b.plan,b.at); return; }
  const bx=e.target.closest("[data-bkdel]");
  if(bx){ const id=bx.dataset.bkdel;
    ask("Delete this backup?","","Delete",true).then(y=>{ if(y){ storeBackups(loadBackups().filter(x=>x.id!==id)); renderBackups(); } });
    return; }
});
function startWith(d){
  if(sandbox) exitSample(true);
  if(doc&&worthKeeping(doc)) backup("Before replacing the plan");
  const theme=doc?doc.theme:"system";
  doc=d; doc.seen=true; doc.theme=theme;
  setActive(doc.activeId); applyTheme(); fillSeed();
  calMonth=null; ledgerRows=40;
  if(location.hash==="#/overview") go(); else location.hash="#/overview";
}

let editingOff=null;
/* The editor normally sits above the calendar; opened from a day it moves into that day's panel. */
const offHome={parent:$("addOff").parentNode,next:$("addOff").nextSibling};
function homeOneoff(){ const b=$("addOff"); if(b.parentNode!==offHome.parent) offHome.parent.insertBefore(b,offHome.next); }
function hostOneoff(host){ if(host) host.appendChild($("addOff")); else homeOneoff(); }
function openOneoff(prefill,dir,host){
  if(route!=="forecast") return;
  hostOneoff(host);
  $("addOff").hidden=false;
  $("offDate").value=prefill||state.start||iso(new Date());
  $("offName").value=""; $("offAmt").value="";
  $("offDir").value=dir||"out"; $("offCat").value=""; $("offCat").dataset.c="";
  $("offName").placeholder=dir==="in"?"Refund, bonus, gift…":"Car repair, tax refund, tuition…";
  editingOff=null; $("offSave").textContent=dir==="in"?"Add income":dir==="out"?"Add expense":"Add";
  $("offName").focus();
}
function editOneoff(oid,host){
  const o=(state.oneoffs||[]).find(x=>x.id===oid); if(!o) return;
  hostOneoff(host);
  $("addOff").hidden=false;
  $("offDate").value=o.date; $("offName").value=o.name||"";
  $("offAmt").value=Math.abs(+o.amount||0); $("offDir").value=o.dir||"out";
  $("offCat").value=o.cat||""; $("offCat").dataset.c=o.cat||"";
  editingOff=oid; $("offSave").textContent="Save";
  $("offName").focus();
  try{ $("addOff").scrollIntoView({block:"nearest",behavior:"smooth"}); }catch(e){}
}
function closeOneoff(){ $("addOff").hidden=true; editingOff=null; homeOneoff(); }
function commitOneoff(){
  const date=$("offDate").value, name=$("offName").value.trim(),
        amt=Math.abs(+$("offAmt").value||0), dir=$("offDir").value, cat=$("offCat").value;
  if(!date||!amt){ $("offAmt").focus(); flag("A one-off needs a date and an amount",2600); return; }
  if(!Array.isArray(state.oneoffs)) state.oneoffs=[];
  const wasEdit=!!editingOff;
  if(editingOff){
    const o=state.oneoffs.find(x=>x.id===editingOff);
    if(o) Object.assign(o,{date,name:name||"One-off",amount:amt,dir,cat});
  } else state.oneoffs.push({id:id(),date,name:name||"One-off",amount:amt,dir,cat});
  closeOneoff(); renderForecast(); save();
  flag(wasEdit?"One-off updated":"One-off added",1900);
}
$("addOff").addEventListener("keydown",e=>{
  if(e.key==="Enter"){ e.preventDefault(); commitOneoff(); }
  if(e.key==="Escape") closeOneoff();
});

/* read-only hook for automated tests */
window.__waterline={get doc(){return doc}, project:(o)=>project(state,o), debtPlan, debtFacts, runPayoff, iso, parseD,
  engine:{occurrences,monthly,amortize:L=>amortizeRaw(L),loanLeft,loanDate,payoffSim,requiredMonthly,allowance,spendPeriod,budgetTotals,afterDebt,investRun,wProject,planMonth,projectTo,get state(){return state},setHorizon},
  showDay:k=>{ selDay=k; const d=parseD(k); calMonth=new Date(d.getFullYear(),d.getMonth(),1); renderForecast(); }};

/* ============================================================
   17. BOOT
   ============================================================ */
function fillSeed(){ $("seedBal").value=state.balance; $("seedDate").value=state.start; safely(renderAcctBox); paintSeed(); }
/* ---- accounts: edited in the Starting point card, all as of the same date ---- */
function renderAcctBox(){
  const list=accts();
  $("acctBox").innerHTML=(list.length
    ? `<div class="acmain"><label class="tiny" for="mainName">The balance above is for</label>
        <input id="mainName" value="${esc(state.mainName)}" placeholder="Main account" aria-label="Main account name"></div>
       <div class="achead"><span>Other accounts</span><span>Type</span><span>Balance or owed</span><span>Limit</span><span></span></div>`+
      list.map(a=>{ const card=a.type==="card"; return `<div class="acrow" data-acct="${a.id}">
        <input maxlength="80" class="an" data-af="name" value="${esc(a.name)}" placeholder="${card?"Visa":"Savings"}" aria-label="Account name">
        <label class="fld"><span class="mlabel">Type</span><select data-af="type" aria-label="Account type"><option value="bank"${card?"":" selected"}>Bank account</option><option value="card"${card?" selected":""}>Credit card</option></select></label>
        <label class="fld"><span class="mlabel">${card?"Owed":"Balance"}</span><input class="amt" type="number" step="0.01" data-af="balance" value="${esc(a.balance)}" aria-label="${card?"Amount owed":"Balance"}"></label>
        <label class="fld">${card?`<span class="mlabel">Limit</span><input inputmode="decimal" class="amt" type="number" step="100" data-af="limit" value="${esc(a.limit)}" aria-label="Credit limit">`:""}</label>
        <button class="kill" title="Remove" aria-label="Remove account"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>`; }).join("")
    : `<p class="acnote">One account is enough for most plans. Add savings or a credit card to see each balance on its own and move money between them.</p>`)+
    `<button class="addrow" id="addAcct">Add an account</button>`;
}
$("acctBox").addEventListener("input",e=>{
  const t=e.target;
  if(t.id==="mainName"){ state.mainName=t.value; save(); return; }
  const row=t.closest("[data-acct]"), f=t.dataset.af; if(!row||!f||f==="type") return;
  const a=accts().find(x=>x.id===row.dataset.acct); if(a){ a[f]=t.value; save(); }
});
$("acctBox").addEventListener("change",e=>{
  const t=e.target, row=t.closest("[data-acct]");
  if(t.dataset.af==="type"&&row){ const a=accts().find(x=>x.id===row.dataset.acct); if(a){ a.type=t.value; renderAcctBox(); save(); } return; }
  if(t.id==="mainName"||t.dataset.af==="name") safely(renderBudget);     // names show in each row's account picker
});
$("acctBox").addEventListener("click",e=>{
  if(e.target.closest("#addAcct")){
    if(!state.accounts) state.accounts=[];
    state.accounts.push({id:id(),name:"",type:"bank",balance:"",limit:""});
    renderAcctBox(); safely(renderBudget); save();
    const n=$("acctBox").querySelectorAll(".acrow .an"); if(n.length) n[n.length-1].focus();
    return; }
  const kill=e.target.closest(".kill"), row=kill&&kill.closest("[data-acct]"); if(!row) return;
  e.stopPropagation();
  const list=state.accounts, i=list.findIndex(x=>x.id===row.dataset.acct); if(i<0) return;
  const [gone]=list.splice(i,1), moved=[];
  [...state.inflow,...state.outflow,...(state.oneoffs||[])].forEach(it=>{
    if(it.acct===gone.id||it.to===gone.id){ moved.push([it,it.acct,it.to]); if(it.acct===gone.id) it.acct=""; if(it.to===gone.id) it.to=""; } });
  renderAcctBox(); safely(renderBudget); save();
  undoToast(`Removed ${nameOf(gone,"account")}${moved.length?` · ${moved.length} item${moved.length===1?"":"s"} moved to ${acctName(MAIN)}`:""}`,
    ()=>{ list.splice(Math.min(i,list.length),0,gone); moved.forEach(([it,a,t])=>{ it.acct=a; it.to=t; }); fillSeed(); render(); });
});
$("acctEdit").addEventListener("click",()=>{ seedOpen=true; location.hash="#/overview"; setTimeout(openSeed,60); });
function renderAccounts(){
  const list=accts(); $("acctCard").hidden=!list.length; if(!list.length) return;
  $("acctRows").innerHTML=[MAIN,...list.map(a=>a.id)].map(a=>{
    const x=list.find(y=>y.id===a), card=!!x&&x.type==="card", p=project(state,{account:a}), end=p.series[p.series.length-1].bal;
    let low, status, bad;
    if(card){ const lim=+x.limit||0, over=lim>0?p.series.find(v=>-v.bal>lim):null;
      bad=!!over; low=`Most owed ${money2(Math.max(0,-p.low.bal))} · ${dLabel(p.low.date)}`;
      status=over?`Over the ${money(lim)} limit on ${dLabel(over.date)}`:lim?`Stays under the ${money(lim)} limit`:"No limit set"; }
    else{ bad=p.low.bal<0; low=`Lowest ${money2(p.low.bal)} · ${dLabel(p.low.date)}`;
      status=bad?`Goes under on ${dLabel(p.firstUnder||p.low.date)}`:"Stays above zero"; }
    return `<div class="acline${bad?" bad":""}"><span class="acn"><b>${esc(acctName(a))}</b><small>${a===MAIN?(state.mainName?"Main account":"Where most bills come from"):card?"Credit card":"Bank account"}</small></span>
      <span class="acl">${low}<small>${card?`Owed at the end: ${money2(Math.max(0,-end))}`:`At the end: ${money2(end)}`}</small></span>
      <span class="acs">${status}</span></div>`; }).join("")+
    `<p class="acfoot">The chart, calendar and lowest point above are for ${esc(acctName(MAIN))}. A transfer counts as money out of one account and into the other.</p>`;
}
/* The card shows on a fresh plan; after that it folds into a pill under the page title. */
let seedOpen=false;
/* The balance is as of its date. Once that's a week old, the forecast starts in the past,
   so the pill says so and the card offers the balance the plan expects today. */
function seedAge(){ if(!doc.seedSet||!state.start) return 0;
  const t=new Date(); t.setHours(0,0,0,0); return Math.round((t-parseD(state.start))/864e5); }
function expectedToday(a){
  const t=new Date(); t.setHours(0,0,0,0); let p=null; try{ p=project(state,{account:a||MAIN}); }catch(e){}
  if(!p||t>p.to) return null;
  let bal=p.series[0].bal; for(const s of p.series){ if(s.date>t) break; bal=s.bal; } return bal;
}
function paintSeed(){
  const open=!doc.seedSet||seedOpen;
  $("seedCard").hidden=!open;
  const bal=+state.balance||0, when=state.start?parseD(state.start).toLocaleDateString("en-CA",{month:"short",day:"numeric"}):"";
  const age=seedAge(), stale=age>=7;
  ["seedPill","fcSeedPill"].forEach(pid=>{ const p=$(pid); if(!p) return;
    p.hidden = pid==="seedPill" ? open : false;
    p.classList.toggle("stale",stale);
    const b=p.querySelector(".pb"); b.textContent=money2(bal); b.classList.toggle("neg",bal<0);
    p.querySelector(".pd").textContent=when?`· ${stale?`${plural(age,"day")} old`:`from ${when}`}`:"";
    p.querySelector(".ed").textContent=stale?"Update":"Edit"; });
  const exp=stale?expectedToday():null;
  $("seedRoll").hidden=!stale;
  if(stale){
    $("seedRollTxt").textContent=`This balance is from ${when}, ${plural(age,"day")} ago, so the forecast starts there. `+
      (exp===null?"Enter today's balance and date to bring it up to date.":`Going by your plan, today it should be about ${money2(exp)}.`);
    $("seedRollBtn").hidden=exp===null;
    if(exp!==null){ $("seedRollBtn").textContent=`Use ${money2(exp)} from today`; $("seedRollBtn").dataset.v=Math.round(exp*100)/100; }
  }
}
$("seedRollBtn").addEventListener("click",e=>{
  accts().forEach(a=>{ const v=expectedToday(a.id); if(v!==null) a.balance=Math.round((a.type==="card"?-v:v)*100)/100; });
  state.balance=+e.currentTarget.dataset.v; state.start=iso(new Date()); calMonth=null;
  fillSeed(); render(); save(); flag("Starting balance moved to today");
});
function openSeed(){
  seedOpen=true; paintSeed();
  const c=$("seedCard"); c.classList.remove("reveal"); void c.offsetWidth; c.classList.add("reveal");
  try{ c.scrollIntoView({block:"start",behavior:"smooth"}); }catch(e){}
  setTimeout(()=>{ $("seedBal").focus(); $("seedBal").select(); },250);
}
if("serviceWorker" in navigator && location.protocol==="https:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
}
if("ResizeObserver" in window){
  const seen=new WeakMap();
  const ro=new ResizeObserver(entries=>{ entries.forEach(en=>{
    const w=Math.round(en.contentRect.width), id=en.target.id;
    if(!w||seen.get(en.target)===w) return; seen.set(en.target,w);
    if(id==="chart"&&route==="forecast") safely(()=>drawChart("chart",project(),forecastGhost()));
    if(id==="chart2"&&route==="whatif")  safely(()=>drawChart("chart2",project(),baseline()));
  }); });
  ["chart","chart2"].forEach(i=>{ const el=$(i); if(el) ro.observe(el); });
  const cwro=new ResizeObserver(()=>{ if(CW.open) cwDraw(); }); cwro.observe($("cwChart"));
}
let rsz=null;
window.addEventListener("resize",()=>{ clearTimeout(rsz);
  rsz=setTimeout(()=>{
    if(route==="forecast") safely(()=>drawChart("chart",project(),forecastGhost()));
    if(route==="whatif")   safely(()=>drawChart("chart2",project(),baseline()));
  },180); });

doc=normalise(loadLocal());
if(!doc){ doc=emptyDoc(); doc.seen=false; }
setActive(doc.activeId);
applyTheme(); fillSeed(); paintAccount(); paintAuth();
safely(()=>{ paintBackupCount(); dailyBackup(); });
if(!doc.seen&&!location.hash) location.hash="#/welcome";
window.addEventListener("hashchange",go);
go();

if(sb){
  // Registered before the first await, or the password-reset event would be missed. The work runs after the
  // event returns, because calling Supabase from inside its own callback can deadlock.
  sb.auth.onAuthStateChange((evt,sess)=>{ setTimeout(async()=>{
    if((evt==="SIGNED_IN"||evt==="PASSWORD_RECOVERY")&&sess){
      const fresh=!user||user.id!==sess.user.id;
      user=sess.user; paintAccount();
      if(evt==="PASSWORD_RECOVERY"){ authMode="recover"; paintAuth(); openAuth(); $("authPass").focus(); }
      else if(fresh&&authMode!=="recover") closeAuth();
      if(fresh) await onSignedIn();
    }
    if(evt==="SIGNED_OUT"&&user&&!loadLocal()){ savePaused=true; location.reload(); return; }   // signed out in another tab: drop this tab's copy too
    if(evt==="SIGNED_OUT"){ user=null; reconciledFor=null; paintAccount(); }
  },0); });
  const{data:{session}}=await sb.auth.getSession();
  if(fromLink){ cleanAddress(); if(!session) flag(LINK_HELP,7000); }
  if(session){ user=session.user; paintAccount(); await onSignedIn(); }
}
