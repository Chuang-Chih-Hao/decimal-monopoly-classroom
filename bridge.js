'use strict';
// 8-2 搭配問題：先選可提供更多組合的施工方案，其他玩家計算該方案組合數。
const STATIONS=Object.freeze([6,25]);
const CASES=[];
for(let i=0;i<24;i++){
 const a=2+i%4,b=3+Math.floor(i/4)%3,c=2+Math.floor(i/12),d=a*b+(i%2===0?-1:1)-c;
 const routes=[{name:'甲方案',icon:'🧱',first:a,second:b,operation:'multiply',count:a*b,description:a+' 種橋板，每種都能配 '+b+' 種護欄（各選一種）'},{name:'乙方案',icon:'🪵',first:c,second:d,operation:'add',count:c+d,description:c+' 種木橋套件或 '+d+' 種石橋套件（任選一種套件）'}];
 const correctIndex=routes[0].count>routes[1].count?0:1;
 const rows=routes.map(r=>r.name+'：'+r.description);
 const text='修橋工坊可採用兩種材料方案。'+rows.join('；')+'。哪一種方案提供較多不同的選法？';
 const explanation='甲方案：'+a+' × '+b+' ＝ '+a*b+' 種；乙方案：'+c+' ＋ '+d+' ＝ '+(c+d)+' 種。'+routes[correctIndex].name+'選法較多。';
 CASES.push({id:'bridge-'+(i+1),kind:'bridge',skill:'mixed',text,question:text,options:routes.map(r=>r.name),correctIndex,answer:routes[correctIndex].name,correctText:routes[correctIndex].name,explanation,diagram:{shape:'choices',rows},routes});
}
function estimate(q,index){
 const r=q.routes[index],n=r.count,values=[n,n+1,n+2,n-1];
 const offset=(Number(q.id.split('-').at(-1))+index)%4;
 const ordered=values.slice(offset).concat(values.slice(0,offset));
 return {id:q.id+'-estimate-'+index,text:'當回合玩家選擇'+r.name+'：'+r.description+'。一共有幾種選法？',options:ordered.map(v=>v+' 種'),correctIndex:ordered.indexOf(n),correctText:n+' 種',explanation:r.first+(r.operation==='multiply'?' × ':' ＋ ')+r.second+' ＝ '+n+' 種',diagram:{shape:'choices',rows:[r.description,'選法：？']}};
}
function newBridge(players=[]){return {progress:0,goal:Math.max(3,Math.min(6,players.filter(p=>!p.isBot).length+1)),used:[],last:null};}
module.exports={STATIONS,CASES,estimate,newBridge};
