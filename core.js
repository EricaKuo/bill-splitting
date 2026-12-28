// 計算核心：不碰畫面和儲存，可以單獨測試（node test/core.test.js）
const CUR={TWD:['NT$','新台幣',0],JPY:['¥','日圓',0],KRW:['₩','韓元',0],USD:['US$','美元',2],EUR:['€','歐元',2],CNY:['CN¥','人民幣',2],HKD:['HK$','港幣',2],THB:['฿','泰銖',2],VND:['₫','越南盾',0],SGD:['S$','新加坡幣',2],MYR:['RM','馬來西亞令吉',2],GBP:['£','英鎊',2],AUD:['A$','澳幣',2]};
const dec=c=>10**(CUR[c]?.[2]??2);
const minor=(x,c)=>Math.round(x*dec(c)+1e-7);           // 金額 → 整數的最小單位
const money=(m,c)=>(m<0?'−':'')+(CUR[c]?.[0]??'')+(Math.abs(m)/dec(c)).toLocaleString('en-US',{minimumFractionDigits:m%dec(c)?CUR[c][2]:0,maximumFractionDigits:2});
const signed=(m,c)=>(m>0?'+':'')+money(m,c);
const parse=s=>{s=String(s).normalize('NFKC').replace(/[,\s]/g,'');return /^(\d+\.?\d*|\.\d+)$/.test(s)?+s:NaN};
const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);

function floors(total,w){
  const ids=Object.keys(w).filter(i=>w[i]>0),all=ids.reduce((a,i)=>a+w[i],0),out={},rest={};
  let left=total;
  for(const i of ids){const r=total*w[i]/all;out[i]=Math.floor(r+1e-7);rest[i]=r-out[i];left-=out[i]}
  return{ids,out,rest,left};
}
// 零頭給小數最大的人（逐人填金額、多人付款換算時用，不發皇冠）；同分時依 seed 決定
function split(total,w,seed=''){
  const{ids,out,rest,left}=floors(total,w);ids.sort();
  let h=0;for(const c of seed)h=(h*31+c.charCodeAt(0))>>>0;
  const k={};ids.forEach((i,n)=>k[i]=(n+h)%ids.length);
  const l=[...ids].sort((a,b)=>Math.abs(rest[b]-rest[a])>1e-7?rest[b]-rest[a]:k[a]-k[b]);
  for(let i=0;i<left;i++)out[l[i%l.length]]++;
  return out;
}
// 零頭給隨機順序 order 最前面的人，各得一頂皇冠
function lottery(total,w,order){
  const{ids,out,left}=floors(total,w),l=order.filter(i=>ids.includes(i)).concat(ids.filter(i=>!order.includes(i)));
  const crowns=l.slice(0,left);for(const i of crowns)out[i]++;
  return{shares:out,crowns};
}
function shuffle(a,rnd=Math.random){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const divide=(total,mode,parts,order)=>mode==='exact'?{shares:split(total,parts),crowns:[]}:lottery(total,parts,order);

const rateOf=(t,e)=>e.cur===t.cur?1:e.rate||t.rates?.[e.cur]||0;
const baseOf=(t,e)=>minor((e.settles||e.amount)*rateOf(t,e),t.cur);
const payersOf=e=>e.payers&&Object.keys(e.payers).length?e.payers:{[e.payer]:e.amount};
// 存檔時已決定好的分攤結果；v0.1 的舊資料沒有存，就照當時的算法還原，金額不會變
function resultOf(t,e){
  const b=baseOf(t,e);
  if(e.shares&&sum(e.shares)===b)return{shares:e.shares,crowns:e.crowns||[]};
  const shares=split(b,e.parts,e.id||'');
  if(e.kind==='transfer'||e.mode==='exact')return{shares,crowns:[]};
  const f=floors(b,e.parts).out;
  return{shares,crowns:Object.keys(shares).filter(i=>shares[i]>f[i])};
}
function tally(t,exps){
  const s={};for(const m of t.members)s[m.id]={paid:0,owe:0,net:0,crowns:0};
  let total=0;
  for(const e of exps){
    const b=baseOf(t,e),tr=e.kind==='transfer',pay=split(b,payersOf(e)),{shares,crowns}=resultOf(t,e);
    for(const i in pay)if(s[i]){s[i].net+=pay[i];if(!tr)s[i].paid+=pay[i]}
    for(const i in shares)if(s[i]){s[i].net-=shares[i];if(!tr)s[i].owe+=shares[i]}
    for(const i of crowns)if(s[i])s[i].crowns++;
    if(!tr)total+=b;
  }
  return{s,total};
}
// 最少轉帳筆數：先把人拆成最多個「內部剛好打平」的小組，每組 n 人只需 n-1 筆
function settle(net,order=Object.keys(net)){
  const p=order.filter(i=>net[i]).map(i=>[i,net[i]]),n=p.length;
  if(!n)return[];
  const groups=[];
  if(n<=15){
    const N=1<<n,tot=new Float64Array(N),dp=new Int8Array(N);
    for(let m=1;m<N;m++){
      const l=31-Math.clz32(m&-m);tot[m]=tot[m&(m-1)]+p[l][1];
      let b=0;for(let i=0;i<n;i++)if(m>>i&1)b=Math.max(b,dp[m^1<<i]);
      dp[m]=b+(tot[m]===0?1:0);
    }
    let m=N-1,g;
    while(m){
      if(tot[m]===0)groups.push(g=[]);
      const need=dp[m]-(tot[m]===0?1:0);
      for(let i=0;i<n;i++)if(m>>i&1&&dp[m^1<<i]===need){g.push([...p[i]]);m^=1<<i;break}
    }
  }else groups.push(p.map(x=>[...x]));
  const out=[];
  for(const g of groups)for(;;){
    g.sort((a,b)=>a[1]-b[1]);const a=g[0],b=g[g.length-1];
    if(!a||a[1]>=0||b[1]<=0)break;
    const x=Math.min(-a[1],b[1]);out.push({from:a[0],to:b[0],amt:x});a[1]+=x;b[1]-=x;
  }
  return out.sort((a,b)=>b.amt-a.amt);
}
// 只有這裡四捨五入到整數：amt 是精確值（標記已付時用它沖銷），show 是實際要轉的金額
const payments=(net,c,order)=>settle(net,order).map(p=>({...p,show:Math.round(p.amt/dec(c))*dec(c)})).filter(p=>p.show>0);

if(typeof module!=='undefined')module.exports={CUR,dec,minor,money,signed,parse,sum,split,lottery,shuffle,divide,baseOf,payersOf,resultOf,tally,settle,payments};
