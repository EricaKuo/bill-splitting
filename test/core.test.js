const a=require('node:assert'),c=require('../core.js');
const R=n=>Math.floor(Math.random()*n),ids=n=>Array.from({length:n},(_,i)=>'m'+i);
// 隨機分攤：總和不變、零頭最多 1、皇冠就是多付的人
for(let k=0;k<5000;k++){
  const n=1+R(10),w={},t=R(99999)+1;for(const i of ids(n))w[i]=1+R(4)/2;
  const{shares,crowns}=c.lottery(t,w,c.shuffle(ids(n))),all=c.sum(w);
  a.equal(c.sum(shares),t);a.ok(crowns.length<n);
  for(const i in shares)a.equal(shares[i],Math.floor(t*w[i]/all+1e-7)+(crowns.includes(i)?1:0));
  a.equal(c.sum(c.split(t,w,'x'+k)),t);
}
// 500 / 3：兩人各多付 1 元，每人機會相同
const hit={m0:0,m1:0,m2:0};
for(let k=0;k<30000;k++){const r=c.lottery(500,{m0:1,m1:1,m2:1},c.shuffle(ids(3)));a.equal(r.crowns.length,2);for(const i of r.crowns)hit[i]++}
for(const i in hit)a.ok(Math.abs(hit[i]-20000)<600,JSON.stringify(hit));
// 最少轉帳筆數：和暴力解比對，順序固定
const best=l=>{if(!l.length)return 0;let b=-1;for(let m=0;m<1<<(l.length-1);m++){const g=[l[0]],r=[];l.slice(1).forEach((x,i)=>(m>>i&1?g:r).push(x));if(g.reduce((x,y)=>x+y)===0)b=Math.max(b,1+best(r))}return b};
for(let k=0;k<1500;k++){
  const n=2+R(6),net={};let s=0;for(const i of ids(n-1)){net[i]=R(9)-4;s+=net[i]}net.z=-s;
  const p=c.settle(net),x={...net},nz=Object.values(net).filter(v=>v);
  for(const q of p){a.ok(q.amt>0);x[q.from]+=q.amt;x[q.to]-=q.amt}
  a.ok(Object.values(x).every(v=>v===0));a.equal(p.length,nz.length-best(nz));
  const o=[...ids(n-1),'z'];a.deepEqual(c.settle(Object.fromEntries(Object.entries(net).reverse()),o),c.settle(net,o));
}
const mem=l=>l.map(id=>({id,name:id})),T={cur:'TWD',rates:{},members:mem(['a','b','c'])};
// 多人付款＋外幣：付款與分攤換算後都等於總額
let e={id:'1',amount:1000,cur:'JPY',rate:.2043,payer:'a',payers:{a:333,b:667},mode:'exact',parts:{a:334,b:333,c:333}};
let r=c.tally(T,[e]);a.equal(r.total,204);a.equal(r.s.a.paid+r.s.b.paid,204);a.equal(r.s.a.owe+r.s.b.owe+r.s.c.owe,204);a.equal(r.s.a.net+r.s.b.net+r.s.c.net,0);a.equal(r.s.a.crowns+r.s.b.crowns+r.s.c.crowns,0);
// 存好的結果優先；和總額對不上時改用重算
e={id:'2',amount:500,cur:'TWD',payer:'a',mode:'equal',parts:{a:1,b:1,c:1},shares:{a:166,b:167,c:167},crowns:['b','c']};
r=c.tally(T,[e]);a.deepEqual([r.s.a.net,r.s.b.net,r.s.c.net,r.s.b.crowns],[334,-167,-167,1]);
r=c.tally(T,[{...e,amount:600}]);a.equal(r.s.b.owe,200);
// 只有最後轉帳取整數，沖銷後剛好歸零
const U={cur:'USD',rates:{},members:mem(['a','b'])},x={id:'3',amount:112.34,cur:'USD',payer:'b',mode:'equal',parts:{a:1,b:1}};
r=c.tally(U,[x]);a.equal(r.s.a.net,-5617);
const[p]=c.payments({a:-5617,b:5617},'USD');a.equal(p.show,5600);
r=c.tally(U,[x,{id:'4',kind:'transfer',amount:56,settles:56.17,cur:'USD',payer:'a',mode:'exact',parts:{b:1}}]);a.equal(r.s.a.net,0);a.equal(r.s.b.net,0);
console.log('core ok');
