'use strict';
{
const VERSION='0.2.0',MAX=10;
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>'i'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>ymd(new Date()),md=s=>String(s).slice(5).replace('-','/');
const svg=(d,s=24)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I={back:svg('<path d="M15 5l-7 7 7 7"/>'),next:svg('<path d="M9 5l7 7-7 7"/>',20),set:svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),plus:svg('<path d="M12 5v14M5 12h14"/>',22),arrow:svg('<path d="M4 12h15M14 7l5 5-5 5"/>',18),crown:'<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 19V7l5 5 4-8 4 8 5-5v12z"/></svg>'};
const crown=n=>n?`<span class="crown" role="img" aria-label="${n} 頂皇冠">${I.crown}${n>1?n:''}</span>`:'';

/* ---------- 儲存：沿用 v0.1 的 split-v1，舊帳直接能用 ---------- */
const ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}},del(k){try{localStorage.removeItem(k)}catch{}}};
let D,user=ls.get('split-user'),showTwd=ls.get('split-twd')!==false;
if(!user?.key||!user.nick)user=null;
const load=()=>{const d=ls.get('split-v1');D=d&&d.trips&&d.expenses?d:{trips:{},expenses:{}}};
load();
// 每次寫入前重讀，避免另一個分頁剛存的資料被蓋掉
function commit(fn){load();fn(D);if(ls.set('split-v1',D))return true;load();toast('沒有存成功，瀏覽器的空間可能滿了');return false}
let tid=null;
const T=()=>D.trips[tid],E=(id=tid)=>Object.entries(D.expenses).filter(x=>x[1].trip===id).map(([id,e])=>({...e,id}));
const nm=id=>T().members.find(m=>m.id===id)?.name??'（已移除）';
const meIn=t=>t.members.find(m=>m.key===user?.key)?.id||'',me=()=>meIn(T());
const freeName=(n,l)=>{let x=n,i=2;while(l.some(m=>m.name===x))x=n.slice(0,17)+' '+i++;return x};
// 名單上只存 email 的雜湊值
const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('split:'+s)))].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('');

/* ---------- 匯率：Frankfurter，每日匯率，可查指定日期 ---------- */
const RATE_URL='https://api.frankfurter.dev/v2/rates',waiting={},failed={};
let book=ls.get('split-rates')||{}; // {日期:{per:{幣別:1 新台幣換多少},date:資料日期,got:抓取時間}}
const rateDay=d=>!d||d>today()?today():d;
const fresh=d=>{const b=book[d];return b&&(d<today()&&b.got>new Date(d+'T00:00').getTime()+2*864e5||Date.now()-b.got<6*36e5)};
function loadRates(d){
  d=rateDay(d);
  if(fresh(d))return Promise.resolve(book[d]);
  if(waiting[d])return waiting[d];
  if(Date.now()-(failed[d]||0)<3e4)return Promise.resolve(book[d]||null);
  return waiting[d]=(async()=>{
    const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),12000);
    try{
      const res=await fetch(`${RATE_URL}?base=TWD&quotes=${Object.keys(CUR).filter(c=>c!=='TWD').join(',')}&date=${d}`,{signal:stop.signal});
      if(!res.ok)throw Error(res.status);
      const per={};let date=d;
      for(const x of await res.json())if(CUR[x.quote]&&+x.rate>0){per[x.quote]=+x.rate;date=String(x.date)}
      if(!Object.keys(per).length)throw Error('empty');
      book[d]={per,date,got:Date.now()};
      book=Object.fromEntries(Object.entries(book).sort((a,b)=>b[1].got-a[1].got).slice(0,200));
      ls.set('split-rates',book);delete failed[d];
    }catch{failed[d]=Date.now()}
    finally{clearTimeout(timer);delete waiting[d]}
    return book[d]||null;
  })();
}
const latest=()=>book[today()]||Object.entries(book).sort((a,b)=>b[0].localeCompare(a[0]))[0]?.[1]||null;
const liveRate=(c,to,src)=>{const f=x=>x==='TWD'?1:src?.per[x];return f(c)>0&&f(to)>0?f(to)/f(c):0};
const twd=t=>t.cur==='TWD'?1:t.rates?.TWD?1/t.rates.TWD:liveRate(t.cur,'TWD',latest());
// 約等於多少新台幣；x 是 1 單位 c 等於多少結算幣別
const approx=(t,m,c=t.cur,x=1)=>{if(c==='TWD'||!showTwd)return'';const v=m/dec(c)*x*twd(t);return v?'約 '+money(Math.round(v),'TWD'):''};
// 匯率一律寫成「1 外幣 = 多少」，結算幣別不是台幣時，台幣那格反過來寫
const rateShow=(c,x)=>!x?'':+(c==='TWD'?1/x:x).toPrecision(5),rateSave=(c,v)=>c==='TWD'?1/v:v;
const rateWords=(t,c)=>c==='TWD'?[`1 ${CUR[t.cur][1]} =`,'新台幣']:[`1 ${CUR[c][1]} =`,CUR[t.cur][1]];
const rateTxt=(t,c,x)=>c==='TWD'?`1 ${t.cur} = ${rateShow(c,x)} TWD`:`1 ${c} = ${rateShow(c,x)} ${t.cur}`;

/* ---------- 導覽 ---------- */
let F=null;
const here=()=>location.hash.slice(1),trail=[here()]; // 走過的頁，返回時才不會堆出重複的歷史紀錄
const swap=h=>{history.replaceState(null,'','#'+h);trail[trail.length-1]=h};
const go=h=>{location.hash=h};
const up=h=>{if(trail.length>1&&trail.at(-2)===h)history.back();else{swap(h);render()}};
function render(){
  const[,p,id,x]=here().split('/'),r=p||'';
  if(!user)return pageLogin();
  if(['b','add','edit','x','settle','set'].includes(r)){tid=id;if(!T())return up('')}else tid=null;
  if(tid){ls.set('split-last',tid);if(!me()&&r!=='set')return pageClaim()}
  if((r==='edit'||r==='x')&&D.expenses[x]?.trip!==tid)return up('/b/'+tid);
  if(r!=='add'&&r!=='edit')F=null;
  ({b:pageBook,add:()=>pageForm(),edit:()=>pageForm(x),x:()=>pageItem(x),settle:pageSettle,set:pageSet,new:pageNew}[r]||pageList)();
}
const page=(title,main,{back,right='<i></i>',hero='',foot='',wide=''}={})=>{
  $('app').className=wide;
  $('app').innerHTML=`<header><div class="bar">${back!=null?`<button data-go="${esc(back)}" aria-label="返回">${I.back}</button>`:'<i></i>'}<h1>${esc(title)}</h1>${right}</div>${hero}</header><main>${main}</main>${foot?`<footer>${foot}</footer>`:''}`;
  document.title=title==='分帳計算機'?title:title+' · 分帳計算機';
};
addEventListener('hashchange',()=>{const h=here();if(trail.at(-2)===h)trail.pop();else if(trail.at(-1)!==h)trail.push(h);render();scrollTo(0,0)});
addEventListener('storage',e=>{if(e.key==='split-v1'){load();if(!F)render()}});

/* ---------- 畫面 ---------- */
function pageLogin(){page('分帳計算機',`<form id="login" novalidate>
<label class="f">Email<input id="lEmail" type="email" autocomplete="email" maxlength="120"></label>
<label class="f">暱稱<input id="lNick" autocomplete="nickname" maxlength="20"></label>
<p id="err" class="err" role="alert"></p><button class="go">開始使用</button><p class="mute">Email 只存在這台裝置。</p></form>`)}

function balance(t,id){const l=E(id),{s,total}=tally(t,l),order=t.members.map(m=>m.id),net=Object.fromEntries(order.map(i=>[i,s[i].net]));return{l,s,total,net,pay:payments(net,t.cur,order)}}

function pageList(){
  const ids=Object.keys(D.trips).sort((a,b)=>(D.trips[b].created||0)-(D.trips[a].created||0));
  const right=`<button class="who" data-a="account">${esc(user.nick)}</button>`;
  const rows=ids.map(i=>{const t=D.trips[i],m=meIn(t),n=m?balance(t,i).s[m].net:0;return`<li><button class="item" data-go="/b/${esc(i)}"><span><b>${esc(t.name)}</b><small>${t.members.length} 人</small></span><span class="num" style="color:var(--${n<0?'out':n>0?'in':'mute'})">${n?signed(n,t.cur):'—'}</span></button></li>`}).join('');
  page('分帳計算機',(ids.length?`<ul class="card list">${rows}</ul>`:'<p class="done">還沒有帳本</p>')+
    `<div class="chips"><button data-a="import">匯入備份</button>${ids.length?'':'<button data-a="sample">看範例</button>'}</div><p class="mute">資料只存在這台裝置 · v${VERSION}</p>`,{right,foot:`<button class="go" data-go="/new">${I.plus}新增帳本</button>`});
}
function pageNew(){page('新增帳本',`<form id="new" novalidate>
<label class="f">名稱<input id="nName" maxlength="40" placeholder="花蓮三天兩夜"></label>
<label class="f">朋友的名字，用空格分開<textarea id="nWho" rows="2" placeholder="阿哲 小宇"></textarea></label>
<label class="f">結算幣別<select id="nCur">${curOpts('TWD')}</select></label>
<p id="err" class="err" role="alert"></p><button class="go">建立</button></form>`,{back:''})}
const curOpts=c=>Object.keys(CUR).map(k=>`<option value="${k}"${k===c?' selected':''}>${CUR[k][1]}</option>`).join('');

function pageClaim(){
  const t=T();page(t.name,`<h2>你是哪一位？</h2><div class="chips">${t.members.filter(m=>!m.key).map(m=>`<button data-a="claim" data-i="${esc(m.id)}"${m.name===user.nick?' aria-pressed="true"':''}>${esc(m.name)}</button>`).join('')}</div>${t.members.length<MAX?`<button class="sec" data-a="join">都不是，加入「${esc(user.nick)}」</button>`:''}`,{back:''});
}
function pageBook(){
  const t=T(),{l,s,net,pay}=balance(t,tid),m=me(),mine=net[m],max=Math.max(1,...Object.values(net).map(Math.abs));
  const bars=[...t.members].sort((a,b)=>(b.id===m)-(a.id===m)).map(p=>{const n=net[p.id];return`<li class="${p.id===m?'mine':''}"><span class="name"><span>${esc(p.name)}</span>${crown(s[p.id].crowns)}</span><span class="track"><i class="${n<0?'neg':''}" style="width:${Math.abs(n)/max*50}%"></i><span class="num">${signed(n,t.cur).replace(CUR[t.cur][0],'')}</span></span></li>`}).join('');
  l.sort((a,b)=>String(b.date).localeCompare(String(a.date))||(b.created||0)-(a.created||0));
  let d='';const rows=l.map(e=>(e.date!==d?`<li class="day">${esc(md(d=e.date))}</li>`:'')+row(t,e)).join('');
  const add=`<button class="go" data-go="/add/${esc(tid)}">${I.plus}記一筆</button>`;
  page(t.name,`<div class="col side"><ul class="card bars">${bars}</ul>${pay.length?`<div class="card"><button class="link" data-go="/settle/${esc(tid)}"><span>結清</span><span class="name">${pay.length} 筆${I.next}</span></button></div>`:''}<div class="desk">${add}</div></div>
<div class="col">${l.length?`${l.length>12?'<input id="q" type="search" placeholder="搜尋" aria-label="搜尋花費">':''}<ul class="card list" id="list">${rows}</ul>`:''}</div>`,
  {back:'',right:`<button data-go="/set/${esc(tid)}" aria-label="帳本設定">${I.set}</button>`,hero:`<div class="hero"><b class="num">${mine?signed(mine,t.cur):money(0,t.cur)}</b><span>${approx(t,Math.abs(mine))}</span></div>`,foot:add,wide:'two-col book'});
}
const names=o=>Object.keys(o).map(nm).join('、');
function row(t,e){
  const tr=e.kind==='transfer',a=approx(t,minor(e.amount,e.cur),e.cur,rateOf(t,e));
  return`<li data-t="${esc(String(e.title).toLowerCase())}"><button class="item" data-go="/x/${esc(tid)}/${esc(e.id)}"><span><b>${tr?`${esc(nm(e.payer))} → ${esc(names(e.parts))}`:esc(e.title)}</b><small>${tr?'還款':esc(names(payersOf(e)))+' 付'}</small></span><span class="num">${money(minor(e.amount,e.cur),e.cur)}<small>${a}</small></span></button></li>`;
}
// 明細可能從首頁或結清頁打開，返回和刪除後都回到原本那頁
const from=()=>trail.at(-2)==='/settle/'+tid?trail.at(-2):'/b/'+tid;
function pageItem(id){
  const t=T(),e={...D.expenses[id],id},tr=e.kind==='transfer',b=baseOf(t,e),pay=split(b,payersOf(e)),{shares,crowns}=resultOf(t,e);
  const li=(i,v,c)=>`<li class="set"><span class="name"><span>${esc(nm(i))}</span>${c?crown(1):''}</span><span class="num">${money(v,t.cur)}</span></li>`;
  const f=e.cur!==t.cur,a=approx(t,minor(e.amount,e.cur),e.cur,rateOf(t,e));
  page(tr?'還款':e.title,`<p class="mute">${esc(e.date.replaceAll('-','/'))}${f?` · ${esc(rateTxt(t,e.cur,rateOf(t,e)))}`:''}${e.by&&!(e.by in payersOf(e))?` · ${esc(nm(e.by))} 記`:''}</p>
<h2>${tr?'付款':'先付'}</h2><ul class="card">${Object.keys(pay).map(i=>li(i,pay[i])).join('')}</ul>
<h2>${tr?'收款':'分攤'}</h2><ul class="card">${Object.keys(shares).map(i=>li(i,shares[i],crowns.includes(i))).join('')}</ul>
<button class="bad" data-a="del" data-i="${esc(id)}">${tr?'取消這筆還款':'刪除'}</button>`,
  {back:from(),hero:`<div class="hero"><b class="num">${money(minor(e.amount,e.cur),e.cur)}</b><span>${a||(f?'約 '+money(b,t.cur):'')}</span></div>`,foot:tr?'':`<button class="go" data-go="/edit/${esc(tid)}/${esc(id)}">修改</button>`});
}
function pageSettle(){
  const t=T(),{pay,l}=balance(t,tid),m=me(),back=l.filter(e=>e.kind==='transfer').sort((a,b)=>b.created-a.created);
  pay.sort((a,b)=>(b.from===m||b.to===m)-(a.from===m||a.to===m));
  page('結清',(pay.length?`<ul class="card pay">${pay.map(p=>`<li class="${p.from===m||p.to===m?'':'oth'}"><p>${esc(nm(p.from))}${I.arrow}${esc(nm(p.to))}</p><span class="num">${money(p.show,t.cur)}<small>${approx(t,p.show)}</small></span><button class="tick" data-a="paid" data-f="${esc(p.from)}" data-t="${esc(p.to)}" data-x="${p.amt}" data-s="${p.show}" aria-label="標記 ${esc(nm(p.from))} 付給 ${esc(nm(p.to))} 的錢已付款">已付款</button></li>`).join('')}</ul>`:`<div class="done">${svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',44)}已結清</div>`)+(back.length?`<h2>已付</h2><ul class="card list">${back.map(e=>row(t,e)).join('')}</ul>`:''),
  {back:'/b/'+tid,foot:`<button class="go" data-a="copy">複製到 LINE</button><button class="txt" data-a="copyAll">複製含明細</button>`});
}
const foreign=t=>{const k=new Set(t.cur==='TWD'?[]:['TWD']);for(const e of E())k.add(e.cur);for(const c in t.rates)if(t.rates[c]&&CUR[c])k.add(c);k.delete(t.cur);return[...k]};
function pageSet(){
  const t=T(),used=new Set(E().flatMap(e=>[...Object.keys(payersOf(e)),...Object.keys(e.parts),e.payer])),fc=foreign(t),src=latest();
  page('帳本設定',`<label class="f">名稱<input id="tName" maxlength="40" value="${esc(t.name)}"></label>
<h2>成員</h2><div class="card">${t.members.map(p=>`<div class="set"><input data-n="${esc(p.id)}" value="${esc(p.name)}" maxlength="20" aria-label="成員名字">${p.key===user.key?'<span class="mute">我</span>':used.has(p.id)||t.members.length<2?'':`<button class="bad" data-a="delP" data-i="${esc(p.id)}" aria-label="移除 ${esc(p.name)}">移除</button>`}</div>`).join('')}
${t.members.length<MAX?`<form id="addP" class="set" style="display:flex"><input id="pName" maxlength="20" placeholder="新成員" aria-label="新成員名字"><button class="sec">加入</button></form>`:''}</div>
${fc.length?`<h2>匯率</h2><div class="card"><label class="set"><span>換算成新台幣</span><input type="checkbox" id="showTwd" ${showTwd?'checked':''}></label>${fc.map(c=>{const w=rateWords(t,c);return`<label class="set"><span>${w[0]}</span><input data-r="${c}" inputmode="decimal" style="flex:0 1 120px;text-align:right" value="${rateShow(c,t.rates?.[c])}" placeholder="${rateShow(c,liveRate(c,t.cur,src))||'自動'}"><span class="mute">${w[1]}</span></label>`}).join('')}</div>
<p class="mute">空白就用花費當天的匯率。填了會重算同幣別的花費。</p>${E().some(e=>e.cur!==t.cur)?'<button class="sec" data-a="daily">全部改用當天匯率</button>':''}`:''}
<div class="chips"><button data-a="backup">備份</button>${me()?'<button data-a="unclaim">重新選我是誰</button>':''}</div>
<button class="bad" data-a="delTrip">刪除帳本</button>`,{back:'/b/'+tid});
}

/* ---------- 記一筆 ---------- */
function pageForm(id){
  const t=T(),ids=t.members.map(m=>m.id);
  if(!F||F.id!==(id||null)||F.trip!==tid){
    const e=id&&D.expenses[id];
    F={id:id||null,trip:tid,title:'',amt:'',cur:t.cur,date:'',rate:'',auto:true,many:false,payer:me(),pays:{},mode:'equal',on:Object.fromEntries(ids.map(i=>[i,true])),val:{},order:shuffle(ids)};
    if(e){
      const p=payersOf(e),k=Object.keys(p);
      Object.assign(F,{title:e.title,amt:String(e.amount),cur:e.cur,date:e.date,rate:String(e.cur===t.cur?'':rateShow(e.cur,rateOf(t,e))),auto:false,many:k.length>1,payer:k[0],pays:k.length>1?Object.fromEntries(k.map(i=>[i,String(p[i])])):{},mode:e.mode,base:JSON.stringify(e),old:resultOf(t,{...e,id})});
      for(const i of ids){F.on[i]=e.parts[i]>0;if(e.mode!=='equal'&&F.on[i])F.val[i]=String(e.parts[i])}
      F.sig=sigOf(baseOf(t,e),e.mode,e.parts);
    }else{const d=draft();if(d)F={...F,...d}}
  }
  page(id?'修改':'記一筆',`<form id="form" novalidate autocomplete="off"><div class="col panel">
<div><div class="amt"><input id="fAmt" inputmode="decimal" placeholder="0" aria-label="金額"><select id="fCur" aria-label="幣別">${curOpts(F.cur)}</select></div></div>
<div class="rate" id="fRateBox"><span id="fR1"></span><input id="fRate" inputmode="decimal" aria-label="匯率"><span id="fR2"></span><span class="mute" id="fRn"></span><button type="button" class="txt" data-a="useRate" id="fRb"></button></div>
<div class="two"><input id="fName" maxlength="60" placeholder="項目" aria-label="項目"><input id="fDate" type="date" aria-label="日期"></div>
<div><div class="head"><h2>先付</h2><button type="button" class="txt" data-a="many" id="fMany"></button></div><div id="fPay"></div></div></div>
<div class="col panel"><div><div class="head"><h2>分攤</h2><button type="button" class="txt" data-a="allOn" id="fAll"></button></div>
<div class="seg" role="group" aria-label="分攤方式">${[['equal','平均'],['share','份數'],['exact','金額']].map(([m,s])=>`<button type="button" data-m="${m}">${s}</button>`).join('')}</div><ul class="ppl" id="fWho"></ul></div></div>
</form>`,{back:id?`/x/${tid}/${id}`:'/b/'+tid,foot:`<p id="err" class="err" role="alert"></p><button class="go" form="form">${id?'儲存':'加入'}</button>`,wide:'two-col form'});
  for(const[k,i]of[['amt','fAmt'],['title','fName'],['rate','fRate']])$(i).value=F[k];
  $('fDate').value=F.date||today();$('fDate').max=today();
  drawPay();drawWho();refresh();if(!id&&!F.amt)$('fAmt').focus();
}
const sigOf=(b,m,p)=>JSON.stringify([b,m,Object.entries(p).sort()]);
const draftKey='split-draft';
const saveDraft=()=>{if(F&&!F.id)try{sessionStorage.setItem(draftKey,JSON.stringify(F))}catch{}};
const dropDraft=()=>{try{sessionStorage.removeItem(draftKey)}catch{}};
// 手機切去別的 App 再回來，頁面可能被重新載入，打到一半的內容要還在
function draft(){try{const d=JSON.parse(sessionStorage.getItem(draftKey));if(d?.trip===tid&&!d.id&&T().members.every(m=>m.id in d.on)&&Object.keys(d.on).length===T().members.length)return d}catch{}return null}

function drawPay(){
  const t=T();$('fMany').textContent=F.many?'改成一人':'多人';
  $('fPay').className=F.many?'ppl':'chips';
  $('fPay').innerHTML=F.many?t.members.map(m=>`<label style="grid-template-columns:22px minmax(0,1fr) auto"><input type="checkbox" data-po="${esc(m.id)}" ${m.id in F.pays?'checked':''}><span>${esc(m.name)}</span><input data-p="${esc(m.id)}" inputmode="decimal" aria-label="${esc(m.name)}先付的金額" value="${esc(F.pays[m.id]??'')}"></label>`).join('')
    :t.members.map(m=>`<button type="button" data-a="payer" data-i="${esc(m.id)}" aria-pressed="${m.id===F.payer}">${esc(m.name)}</button>`).join('');
}
function drawWho(){
  const t=T();document.querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===F.mode));
  $('fWho').innerHTML=t.members.map(m=>`<li><label><input type="checkbox" data-on="${esc(m.id)}" ${F.on[m.id]?'checked':''}><span class="name"><span>${esc(m.name)}</span><span data-c="${esc(m.id)}"></span></span>${F.mode==='equal'?'<i></i>':`<input data-v="${esc(m.id)}" inputmode="decimal" aria-label="${esc(m.name)}的${F.mode==='share'?'份數':'金額'}" placeholder="${F.mode==='share'?'1':'自動'}" value="${esc(F.val[m.id]??'')}">`}<output data-o="${esc(m.id)}"></output></label></li>`).join('');
}
// 把總額分到指定的人：填了的照填，空白的平均分剩下的
function fill(total,vals,c,what){
  let left=total;const out={},blank={};
  for(const i in vals){const s=String(vals[i]??'').trim();if(!s){blank[i]=1;continue}
    const x=parse(s);if(Number.isNaN(x))return{err:`${nm(i)}的${what}看不懂`};const m=minor(x,c);left-=m;if(m)out[i]=m/dec(c)}
  if(left<0)return{err:`${what}多了 ${money(-left,c)}`};
  if(left&&!Object.keys(blank).length)return{err:`${what}還差 ${money(left,c)}`};
  const b=split(left,blank);for(const i in b)if(b[i])out[i]=b[i]/dec(c);
  return{out};
}
function calc(){
  const t=T(),c=F.cur,a=minor(parse(F.amt),c),f=c!==t.cur;
  if(!(a>0))return{err:'請輸入金額'};
  const rv=f?parse(F.rate):1;if(!(rv>0))return{err:'請輸入匯率',a};
  const rate=f?rateSave(c,rv):1,b=minor(a/dec(c)*rate,t.cur);
  if(!b)return{err:'金額太小',a,rate};
  let payers={[F.payer]:a/dec(c)};
  if(F.many){if(!Object.keys(F.pays).length)return{err:'請選先付的人',a,rate};const r=fill(a,F.pays,c,'先付金額');if(r.err)return{err:r.err,a,rate};payers=r.out}
  const on=T().members.map(m=>m.id).filter(i=>F.on[i]);if(!on.length)return{err:'請選分攤的人',a,rate,payers};
  let parts={};
  if(F.mode==='equal')for(const i of on)parts[i]=1;
  else if(F.mode==='share'){for(const i of on){const s=String(F.val[i]??'').trim(),x=s?parse(s):1;if(Number.isNaN(x))return{err:`${nm(i)}的份數看不懂`,a,rate,payers};if(x>0)parts[i]=x}if(!Object.keys(parts).length)return{err:'份數要大於 0',a,rate,payers}}
  else{const r=fill(a,Object.fromEntries(on.map(i=>[i,F.val[i]])),c,'分攤金額');if(r.err)return{err:r.err,a,rate,payers};parts=r.out}
  // 會影響金額的欄位沒變，就沿用原本抽到的結果
  const res=F.old&&F.sig===sigOf(b,F.mode,parts)?F.old:divide(b,F.mode,parts,F.order);
  return{a,b,rate,payers,parts,...res};
}
function refresh(){
  const t=T(),c=F.cur,f=c!==t.cur,d=rateDay(F.date),src=book[d]||null;
  $('fRateBox').hidden=!f;
  if(f){
    if(!fresh(d)&&!waiting[d]&&Date.now()-(failed[d]||0)>3e4)loadRates(d).then(()=>{if(F&&$('fRate'))refresh()});
    const ref=rateShow(c,liveRate(c,t.cur,src)),w=rateWords(t,c);
    if(F.auto){F.rate=String(rateShow(c,t.rates?.[c])||ref);if(document.activeElement!==$('fRate')||!$('fRate').value)$('fRate').value=F.rate}
    $('fR1').textContent=w[0];$('fR2').textContent=w[1];
    const same=parse(F.rate)===ref;$('fRb').hidden=!ref||same;$('fRb').textContent=`改用 ${md(d)} 的 ${ref}`;
    $('fRn').textContent=ref?same&&src.date!==d?`${md(src.date)} 的匯率`:'':waiting[d]?'查詢中…':'查不到匯率，請自己填';
  }
  const r=calc();
  $('fAll').textContent=T().members.every(m=>F.on[m.id])?'全不選':'全選';
  document.querySelectorAll('[data-o]').forEach(o=>{const v=r.shares?.[o.dataset.o];o.textContent=v?money(v,t.cur):''});
  document.querySelectorAll('[data-c]').forEach(o=>{o.innerHTML=r.crowns?.includes(o.dataset.c)?crown(1):''});
  document.querySelectorAll('[data-p]').forEach(o=>{const v=F.many&&o.dataset.p in F.pays?r.payers?.[o.dataset.p]:null;o.placeholder=v?String(v):''});
  saveDraft();
}
function submit(){
  const t=T(),r=calc(),fail=s=>{$('err').textContent=s;return false};
  if(r.err)return fail(r.err);
  const id=F.id||uid(),old=F.id&&D.expenses[F.id],c=F.cur,f=c!==t.cur;
  load();
  if(F.id&&!D.expenses[id])return fail('這筆已經被刪除了');
  if(F.id&&JSON.stringify(D.expenses[id])!==F.base){F.base=JSON.stringify(D.expenses[id]);return fail('這筆剛在別的分頁改過，再按一次會蓋過去')}
  const k=Object.keys(r.payers),main=k.reduce((a,b)=>r.payers[b]>r.payers[a]?b:a);
  const e={trip:tid,title:F.title.trim()||'花費',amount:r.a/dec(c),cur:c,payer:main,...(k.length>1?{payers:r.payers}:{}),mode:F.mode,parts:r.parts,shares:r.shares,crowns:r.crowns,date:F.date||today(),created:old?.created||Date.now(),kind:'expense',by:old?old.by||'':me(),...(f?{rate:r.rate}:{})};
  // 自己改過的匯率，下一筆同幣別會沿用；改回參考匯率就恢復自動
  const ref=f&&rateShow(c,liveRate(c,t.cur,book[rateDay(F.date)])),had=t.rates?.[c],rv=parse(F.rate);
  const keep=!f||F.id?undefined:rv===ref?(had?null:undefined):rateShow(c,had)!==rv?r.rate:undefined;
  if(!commit(d=>{if(keep!==undefined){pin(d,c);d.trips[tid].rates={...d.trips[tid].rates,[c]:keep}}d.expenses[id]=e}))return;
  dropDraft();F=null;up(old?`/x/${tid}/${id}`:'/b/'+tid);scrollTo(0,0);
  toast(old?'已儲存':'已加入',d=>{if(old)d.expenses[id]=old;else delete d.expenses[id]});
}
// v0.1 的花費可能沒有存自己的匯率，改活動匯率前先寫進去，金額才不會變
const pin=(d,c)=>{const x=d.trips[tid].rates?.[c];if(x)for(const e of Object.values(d.expenses))if(e.trip===tid&&e.cur===c&&!e.rate)e.rate=x};
function reprice(rate,rates){
  const t=T(),before=structuredClone(D),l=E().filter(e=>rate(e));
  if(commit(d=>{for(const e of l){const x={...d.expenses[e.id],rate:rate(e)},r=divide(baseOf(t,x),x.mode,x.parts,shuffle(t.members.map(m=>m.id)));Object.assign(x,r);d.expenses[e.id]=x}d.trips[tid].rates={...d.trips[tid].rates,...rates}})){
    render();toast(`已重算 ${l.length} 筆`,d=>{for(const e of l)d.expenses[e.id]=before.expenses[e.id];d.trips[tid]=before.trips[tid]})}
}

/* ---------- 提示與對話框 ---------- */
let undo=null,tt;
function toast(s,fn){const at=tid;undo=fn?()=>{const k=tid;tid=at;commit(fn);tid=k;render()}:null;$('toast').firstElementChild.textContent=s;$('toast').lastElementChild.hidden=!fn;$('toast').style.bottom=(document.querySelector('footer')?.offsetHeight||16)+4+'px';$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,fn?8000:3500)}
function dialog(html){$('dlg').innerHTML=html+'<button data-a="close">關閉</button>';$('dlg').showModal()}
async function copy(s){try{await navigator.clipboard.writeText(s);toast('已複製')}catch{dialog(`<h2 id="dT">請手動複製</h2><textarea rows="10" readonly>${esc(s)}</textarea>`);$('dlg').querySelector('textarea').select()}}
function report(full){
  const t=T(),{l,s,total,pay}=balance(t,tid),q=(m,c,x)=>{const a=approx(t,m,c,x);return money(m,c||t.cur)+(a&&`（${a}）`)};
  let r=`【${t.name}】共 ${q(total)}\n\n`+(pay.length?pay.map(p=>`${nm(p.from)} → ${nm(p.to)} ${q(p.show)}`).join('\n'):'已結清');
  if(full){
    const cr=t.members.filter(m=>s[m.id].crowns).sort((a,b)=>s[b.id].crowns-s[a.id].crowns);
    r+='\n\n每個人花了\n'+t.members.map(m=>`${m.name} ${q(s[m.id].owe)}`).join('\n')+(cr.length?'\n\n👑 '+cr.map(m=>`${m.name} ${s[m.id].crowns}`).join('、'):'')+'\n\n明細\n'+
    l.sort((a,b)=>String(a.date).localeCompare(String(b.date))||a.created-b.created).map(e=>`${md(e.date)} ${e.title} ${q(minor(e.amount,e.cur),e.cur,rateOf(t,e))} ${names(payersOf(e))}${e.kind==='transfer'?' 還給 '+names(e.parts):' 付'}`).join('\n');
  }
  return r;
}

/* ---------- 建立與匯入 ---------- */
function create(t,list){const id=uid();if(commit(d=>{d.trips[id]=t;for(const e of list)d.expenses[uid()]={...e,trip:id}})){go('/b/'+id);return true}}
function readBackup(s){
  let o;try{o=JSON.parse(s)}catch{throw'這不是有效的備份內容'}
  const m=o?.trip?.members;if(!Array.isArray(m)||!m.length||!CUR[o.trip.cur]||!Array.isArray(o.expenses))throw'備份內容不完整';
  const ok=new Set(m.map(x=>String(x.id))),pos=x=>{const p={};for(const i in x||{})if(ok.has(i)&&+x[i]>0)p[i]=+x[i];return p},rates={};
  for(const c in o.trip.rates||{})if(CUR[c]&&+o.trip.rates[c]>0)rates[c]=+o.trip.rates[c];
  const t={name:String(o.trip.name||'匯入的帳本').slice(0,40),cur:o.trip.cur,members:m.slice(0,30).map(x=>({id:String(x.id),name:String(x.name).slice(0,20)})),rates,created:Date.now()};
  const l=o.expenses.map(e=>{
    const parts=pos(e.parts),payers=pos(e.payers),shares=pos(e.shares),many=Object.keys(payers).length>1;
    if(!(+e.amount>0)||!CUR[e.cur]||!ok.has(e.payer)||!Object.keys(parts).length||(e.cur!==t.cur&&!rates[e.cur]&&!(+e.rate>0))||(many&&minor(sum(payers),e.cur)!==minor(+e.amount,e.cur)))throw'備份裡有一筆花費資料不正確';
    const tr=e.kind==='transfer';
    return{title:String(e.title).slice(0,60),amount:+e.amount,cur:e.cur,payer:e.payer,...(many?{payers}:{}),mode:['equal','share','exact'].includes(e.mode)?e.mode:'exact',parts,...(Object.keys(shares).length?{shares,crowns:Array.isArray(e.crowns)?[...new Set(e.crowns)].filter(i=>i in shares):[]}:{}),date:/^\d{4}-\d\d-\d\d$/.test(e.date)?e.date:today(),created:+e.created||Date.now(),kind:tr?'transfer':'expense',...(ok.has(e.by)?{by:e.by}:{}),...(+e.rate>0?{rate:+e.rate}:{}),...(tr&&+e.settles>0?{settles:+e.settles}:{})}});
  return[t,l];
}
const setMembers=f=>commit(d=>{d.trips[tid].members=f(d.trips[tid].members)});
const ACT={
  undo(){$('toast').hidden=true;undo?.();undo=null},close(){$('dlg').close()},
  account(){dialog(`<h2 id="dT">我的帳號</h2><p class="mute" style="overflow-wrap:anywhere">${esc(user.email)}</p><form id="acc"><label class="f">暱稱<input id="aNick" maxlength="20" value="${esc(user.nick)}"></label><button class="go">儲存</button></form><button class="bad" data-a="logout">登出</button>`)},
  logout(){$('dlg').close();user=null;ls.del('split-user');dropDraft();F=null;up('')},
  claim(b){if(setMembers(l=>l.map(m=>m.id===b.dataset.i?{...m,key:user.key}:m)))render()},
  join(){if(setMembers(l=>[...l,{id:uid(),name:freeName(user.nick,l),key:user.key}]))render()},
  unclaim(){if(setMembers(l=>l.map(m=>{const{key,...o}=m;return key===user.key?o:m})))up('/b/'+tid)},
  payer(b){F.payer=b.dataset.i;drawPay();refresh()},
  many(){F.many=!F.many;if(F.many)F.pays={[F.payer]:''};else F.payer=Object.keys(F.pays)[0]||F.payer;drawPay();refresh()},
  allOn(){const v=!T().members.every(m=>F.on[m.id]);for(const m of T().members)F.on[m.id]=v;drawWho();refresh()},
  useRate(){F.auto=false;F.rate=String(rateShow(F.cur,liveRate(F.cur,T().cur,book[rateDay(F.date)])));$('fRate').value=F.rate;refresh()},
  del(b){const id=b.dataset.i,e=D.expenses[id];if(commit(d=>{delete d.expenses[id]})){up(from());toast(e.kind==='transfer'?'已取消還款':'已刪除',d=>{d.expenses[id]=e})}},
  paid(b){const t=T(),x=b.dataset,id=uid();if(commit(d=>{d.expenses[id]={trip:tid,title:'還款',amount:x.s/dec(t.cur),settles:x.x/dec(t.cur),cur:t.cur,payer:x.f,mode:'exact',parts:{[x.t]:1},date:today(),created:Date.now(),kind:'transfer',by:me()}})){render();toast('已付',d=>{delete d.expenses[id]})}},
  copy(){copy(report())},copyAll(){copy(report(true))},
  delP(b){const old=T().members;if(setMembers(l=>l.filter(m=>m.id!==b.dataset.i))){render();toast('已移除',d=>{d.trips[tid].members=old})}},
  async daily(b){
    const t=T(),k=tid,l=E().filter(e=>e.cur!==t.cur);b.disabled=true;
    for(const d of new Set(l.map(e=>rateDay(e.date))))await loadRates(d);
    if(tid!==k)return;b.disabled=false;
    const x=e=>e.cur===t.cur?0:rateSave(e.cur,rateShow(e.cur,liveRate(e.cur,t.cur,book[rateDay(e.date)]||null))),miss=l.filter(e=>!(x(e)>0&&isFinite(x(e)))).length;
    if(miss)return toast(`有 ${miss} 筆查不到匯率，沒有更動`);
    reprice(x,Object.fromEntries([...new Set(l.map(e=>e.cur))].map(c=>[c,null])));
  },
  backup(){const t=T(),{key,...x}=t,s=JSON.stringify({trip:{...x,members:t.members.map(({id,name})=>({id,name}))},expenses:E().map(({id,trip,...e})=>({...e,...resultOf(t,{...e,id})}))});copy(s)},
  import(){dialog(`<h2 id="dT">匯入備份</h2><form id="imp"><textarea id="iX" rows="6" placeholder="貼上備份內容" aria-label="備份內容"></textarea><p id="iE" class="err" role="alert"></p><button class="go">匯入</button></form>`)},
  delTrip(){dialog(`<h2 id="dT">刪除「${esc(T().name)}」？</h2><button class="go" style="background:var(--out)" data-a="delTrip2">刪除</button>`)},
  delTrip2(){$('dlg').close();const id=tid,t=T(),l=E();if(commit(d=>{delete d.trips[id];for(const e of l)delete d.expenses[e.id]})){up('');toast('已刪除',d=>{d.trips[id]=t;for(const{id:i,...e}of l)d.expenses[i]=e})}},
  sample(){
    const x=liveRate('JPY','TWD',latest()),jp=rateShow('JPY',x)||.21,M=['a','b','c','d'],mem=[user.nick,'阿哲','Mia','小宇'].map((n,i)=>({id:M[i],name:i&&n===user.nick?'小安':n,...(i?{}:{key:user.key})})),t={name:'範例：沖繩週末',cur:'TWD',members:mem,rates:{},created:Date.now()};
    const e=(title,amount,cur,pay,mode,parts,n)=>{const o={title,amount,cur,payer:Object.keys(pay)[0],...(Object.keys(pay).length>1?{payers:pay}:{}),mode,parts,date:today(),created:n,kind:'expense',by:'a',...(cur==='JPY'?{rate:jp}:{})};return{...o,...divide(baseOf(t,o),mode,parts,shuffle(M))}},all={a:1,b:1,c:1,d:1};
    create(t,[e('民宿',9601,'TWD',{a:5000,b:4601},'equal',all,1),e('租車',12800,'JPY',{b:12800},'equal',all,2),e('燒肉',18400,'JPY',{c:18400},'share',{a:1,b:2,c:1,d:1},3),e('水族館',4360,'JPY',{d:4360},'equal',{c:1,d:1},4)]);
  }
};

/* ---------- 事件 ---------- */
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.go!=null){$('toast').hidden=true;if(F&&!F.id)dropDraft();const back=b.closest('.bar')&&b.getAttribute('aria-label')==='返回';F=null;back?up(d.go):go(d.go)}
  else if(d.m){F.mode=d.m;F.val={};drawWho();refresh()}
  else if(d.a)ACT[d.a](b);
});
document.addEventListener('input',e=>{
  const x=e.target,d=x.dataset;
  if(x.id==='q'){const q=x.value.trim().toLowerCase();document.querySelectorAll('#list li').forEach(l=>l.hidden=q?!l.dataset.t?.includes(q):false);return}
  if(!F||!x.closest('#form'))return;
  $('err').textContent='';
  if(x.id==='fAmt')F.amt=x.value;if(x.id==='fName')F.title=x.value;if(x.id==='fDate')F.date=x.value;
  if(x.id==='fCur'){F.cur=x.value;F.auto=true;F.rate=''}
  if(x.id==='fRate'){F.rate=x.value;F.auto=false}
  if(d.on)F.on[d.on]=x.checked;
  if(d.v){F.val[d.v]=x.value;if(x.value&&!F.on[d.v]){F.on[d.v]=true;document.querySelector(`[data-on="${CSS.escape(d.v)}"]`).checked=true}}
  if(d.po){if(x.checked)F.pays[d.po]='';else{delete F.pays[d.po];document.querySelector(`[data-p="${CSS.escape(d.po)}"]`).value=''}}
  if(d.p){F.pays[d.p]=x.value;document.querySelector(`[data-po="${CSS.escape(d.p)}"]`).checked=true}
  refresh();
});
document.addEventListener('change',e=>{
  const x=e.target,d=x.dataset;
  if(x.id==='showTwd'){showTwd=x.checked;ls.set('split-twd',showTwd)}
  if(x.id==='tName'){const n=x.value.trim();if(n)commit(D=>{D.trips[tid].name=n});else x.value=T().name}
  if(d.n){const n=x.value.trim(),l=T().members;if(!n||l.some(m=>m.id!==d.n&&m.name===n)){x.value=nm(d.n);return toast(n?'已經有同名的成員':'名字不能空白')}setMembers(l=>l.map(m=>m.id===d.n?{...m,name:n}:m))}
  if(d.r){const c=d.r,s=x.value.trim(),v=parse(s);
    if(!s){commit(D=>{pin(D,c);D.trips[tid].rates={...D.trips[tid].rates,[c]:null}});return}
    if(!(v>0)){x.value=rateShow(c,T().rates?.[c]);return toast('匯率要大於 0')}
    const r=rateSave(c,v);reprice(e=>e.cur===c?r:0,{[c]:r})}
});
document.addEventListener('submit',async e=>{
  e.preventDefault();const id=e.target.id,fail=(s,i)=>{$('err').textContent=s;$(i)?.focus()};
  if(id==='form')submit();
  if(id==='login'){
    const m=$('lEmail').value.trim().toLowerCase(),n=$('lNick').value.trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(m))return fail('請輸入正確的 email','lEmail');
    if(!n)return fail('請輸入暱稱','lNick');
    user={email:m,nick:n,key:await hash(m)};if(!ls.set('split-user',user))toast('這個瀏覽器記不住登入');render();
  }
  if(id==='new'){
    const name=$('nName').value.trim(),n=[...new Set($('nWho').value.split(/[\s,，、;；]+/).filter(Boolean).map(x=>x.slice(0,20)))].filter(x=>x!==user.nick);
    if(!name)return fail('請輸入名稱','nName');if(!n.length)return fail('請輸入至少一位朋友','nWho');if(n.length>=MAX)return fail(`含自己最多 ${MAX} 人`,'nWho');
    const c=$('nCur').value;swap('');create({name,cur:c,members:[{id:uid(),name:user.nick,key:user.key},...n.map(x=>({id:uid(),name:x}))],rates:{},created:Date.now()},[]);
  }
  if(id==='addP'){const n=$('pName').value.trim();if(!n)return;if(T().members.some(m=>m.name===n))return toast('已經有同名的成員');if(setMembers(l=>[...l,{id:uid(),name:n}]))render()}
  if(id==='acc'){const n=$('aNick').value.trim();if(!n)return;user={...user,nick:n};ls.set('split-user',user);commit(d=>{for(const t of Object.values(d.trips))t.members=t.members.map(m=>m.key===user.key&&m.name!==n?{...m,name:freeName(n,t.members.filter(x=>x!==m))}:m)});$('dlg').close();render()}
  if(id==='imp'){try{const[t,l]=readBackup($('iX').value);$('dlg').close();if(create(t,l))toast('已匯入')}catch(x){$('iE').textContent=typeof x==='string'?x:'備份內容不正確'}}
});

// 只有一份帳本時，打開就直接進去
if(!location.hash&&user){const k=ls.get('split-last');if(D.trips[k]){history.pushState(null,'','#/b/'+k);trail.push('/b/'+k)}}
render();loadRates().then(b=>{if(b&&!F&&!document.activeElement?.matches('input,textarea'))render()});
}
