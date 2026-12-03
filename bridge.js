'use strict';
// 速率＝距離÷時間；腳踏車 12 km/h，公車 24 km/h，含候車時間。
const STATIONS=Object.freeze([6,25]);
const CASES=[];
for(let i=0;i<24;i++){
  const bikeKm=6+i%5,busKm=4+2*(Math.floor(i/5)%3),bikeMinutes=bikeKm*5,rideMinutes=busKm*2.5;
  // 12 組單車先到、12 組公車先到；所有題目均不平手且候車時間為正。
  const gap=5+5*(Math.floor(i/10)%2);
  const wait=bikeMinutes-rideMinutes+(i%2===0?gap:-Math.min(gap,bikeMinutes-rideMinutes-5));
  const routes=[{name:'單車',icon:'🚲',distance:bikeKm,speed:12,wait:0,minutes:bikeMinutes},{name:'公車',icon:'🚌',distance:busKm,speed:24,wait,minutes:rideMinutes+wait}];
  const correctIndex=routes[0].minutes<routes[1].minutes?0:1;
  const rows=routes.map(r=>r.name+'：'+r.distance+' 公里／'+r.speed+' 公里/時，等待 '+r.wait+' 分鐘');
  const text='兩條路線都通往修橋工地。'+rows.join('；')+'。哪一種交通工具先抵達（包含候車時間）？';
  const explanation=routes.map(r=>r.name+'：'+r.distance+' ÷ '+r.speed+' × 60 + '+r.wait+' = '+r.minutes+' 分鐘').join('；')+'。'+routes[correctIndex].name+'先抵達。';
  CASES.push({id:'bridge-'+(i+1),kind:'bridge',skill:'compare',text,question:text,options:routes.map(r=>r.name),correctIndex,answer:routes[correctIndex].name,correctText:routes[correctIndex].name,explanation,diagram:{shape:'compare',rows},routes});
}
function estimate(q,index){
  const r=q.routes[index],n=r.minutes;
  const values=[n,n+5,n+10,Math.max(1,n-5)];
  // 以題號及選路輪替正解位置，避免固定答案。
  const offset=(Number(q.id.split('-').at(-1))+index)%4;
  const ordered=values.slice(offset).concat(values.slice(0,offset));
  return {id:q.id+'-estimate-'+index,text:'當回合玩家選擇'+r.name+'。請算出從出發到抵達的總時間（含候車）是多少分鐘？',options:ordered.map(v=>v+' 分鐘'),correctIndex:ordered.indexOf(n),correctText:n+' 分鐘',explanation:r.distance+' ÷ '+r.speed+' × 60 + '+r.wait+' = '+n+' 分鐘',diagram:q.diagram};
}
function newBridge(players=[]){return {progress:0,goal:Math.max(3,Math.min(6,players.filter(p=>!p.isBot).length+1)),used:[],last:null};}
module.exports={STATIONS,CASES,estimate,newBridge};
