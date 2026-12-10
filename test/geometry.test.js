'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {BANK,TOTAL,SKILLS}=require('../questions');
const {CASES,estimate}=require('../bridge');
const {GameManager}=require('../game');
const all=Object.values(BANK).flat();
const nums=s=>[...s.matchAll(/\d+/g)].map(m=>Number(m[0]));
function expected(q){
 const rows=q.diagram.rows;const [a,b]=rows.map(nums);
 switch(q.skill){
 case 'sum':return (a[0]-a[1])+(b[0]+b[1]);
 case 'difference':return (a[0]+a[1])-(b[0]+b[1]);
 case 'product':return a[0]*a[1]*(b[0]/b[1]);
 case 'quotient':return (a[0]*a[1])/(b[0]*b[1]);
 case 'addition':return a[0]+b[0];
 case 'multiplication':{
   if(rows[0].startsWith('可用數字')){
     const possibilities=new Set();for(const x of a)for(const y of a)if(x!==0&&x!==y)possibilities.add(x*10+y);
     return possibilities.size;
   }
   const possibilities=[];for(let i=0;i<a[0];i++)for(let j=0;j<b[0];j++)possibilities.push([i,j]);return possibilities.length;
 }
 case 'mixed':return a[0]*a[1]+b[0];
 case 'pattern':{
   if(q.diagram.figure==='square'){
     const n=a[0];let total=0;for(let x=0;x<n;x++)for(let y=0;y<n;y++)if(x===0||y===0||x===n-1||y===n-1)total++;return total;
   }
   if(q.diagram.figure==='triangle'){
     const n=a[0];let total=0;for(let row=0;row<n;row++)for(let col=0;col<=row;col++)if(col===0||col===row||row===n-1)total++;return total;
   }
   if(rows[0].startsWith('前四次')){
     const n=b[0],step=a[1]-a[0];let value=a.at(-1);for(let i=4;i<n;i++)value+=step;return value;
   }
   const n=nums(rows[2])[0],initial=a[1],step=b[0];let value=initial;for(let i=1;i<n;i++)value+=step;return value;
 }
 default:throw Error('unknown skill '+q.skill);
 }
}
test('六年級數量關係題庫400題，10類各40，跨題池不重複數學題幹',()=>{
 assert.equal(TOTAL,400);assert.equal(Object.keys(BANK).length,10);
 const canonical=q=>q.question.split('：').slice(1).join('：').replace(/ 有人回答 \d+，這個答案正確嗎？$/,'');
 assert.equal(new Set(all.map(canonical)).size,400);
 for(const [kind,qs] of Object.entries(BANK)){
   assert.equal(qs.length,40,kind);assert.equal(new Set(qs.map(q=>q.id)).size,40);
   for(const q of qs){assert.ok(SKILLS[q.skill],q.id);assert.equal(new Set([q.answer,...q.distractors]).size,q.distractors.length+1,q.id);assert.match(q.explanation,/解題步驟/);assert.match(q.explanation,/解題提醒/);assert.doesNotMatch(q.question,/速率|公里\/時|候車/);assert.ok(q.diagram.rows.every(row=>typeof row==='string'),q.id);}
 }
});
test('360 道數值題依已知條件獨立驗算正解',()=>{
 const numeric=all.filter(q=>/^\d+$/.test(q.answer));assert.equal(numeric.length,360);
 for(const q of numeric){assert.equal(Number(q.answer),expected(q),q.id+' '+q.question);assert.equal(q.distractors.length,3);assert.ok(q.distractors.every(x=>/^\d+$/.test(x)),q.id);}
});
test('24 組合作搭配題的選法數與兩方案正解獨立驗算',()=>{
 assert.equal(CASES.length,24);assert.equal(new Set(CASES.map(q=>q.text)).size,24);assert.equal(CASES.filter(q=>q.correctIndex===0).length,12);
 for(const q of CASES){
   const a=nums(q.diagram.rows[0]),b=nums(q.diagram.rows[1]);const counts=[a[0]*a[1],b[0]+b[1]];
   assert.notEqual(counts[0],counts[1]);assert.equal(q.correctIndex,counts[0]>counts[1]?0:1,q.id);
   for(const i of [0,1]){const e=estimate(q,i);assert.equal(e.options[e.correctIndex],counts[i]+' 種');assert.equal(new Set(e.options).size,4);}
 }
});
test('40 道是非題與各事件教學方向可獨立驗算',()=>{
 const tf=all.filter(q=>q.distractors.length===1);assert.equal(tf.length,40);assert.ok(tf.some(q=>q.answer==='正確'));assert.ok(tf.some(q=>q.answer==='錯誤'));
 for(const q of tf){const claim=Number(q.question.match(/有人回答 (\d+)/)[1]);assert.equal(q.answer,claim===expected(q)?'正確':'錯誤',q.id);}
 assert.deepEqual(new Set(BANK.discount.map(q=>q.skill)),new Set(['sum','difference','product','quotient']));
 assert.ok(BANK.compare.every(q=>['addition','multiplication','mixed'].includes(q.skill)));assert.ok(BANK.calc.every(q=>q.skill==='pattern'));assert.ok(BANK.boss.some(q=>q.skill==='pattern')&&BANK.boss.some(q=>q.skill==='mixed'));
});
function answerAndReveal(game,room,id,index){game.answer(room,id,index);if(room.pending?.submitted)game.settleSubmitted(room);}
test('答題前只傳已知條件與選項，解答後保留原題和附圖',()=>{
 const game=new GameManager();const {room,player:host}=game.newRoom('老師','capybara');game.join(room.code,'同學','🐈');game.start(room,host.id);
 const q=BANK.calc[0];room.questionQueues.calc=[q.id];game.ask(room,'calc');
 const pending=game.publicState(room,host.id).pending.question;assert.equal(pending.id,q.id);assert.deepEqual(pending.diagram,q.diagram);assert.equal(pending.correctIndex,undefined);assert.equal(pending.correctText,undefined);assert.ok(pending.diagram.rows.some(s=>s.includes('？')));
 answerAndReveal(game,room,host.id,room.pending.question.correctIndex);
 const result=game.publicState(room,host.id).lastResult;assert.deepEqual(result.questionDiagram,q.diagram);assert.equal(result.questionText,q.question);assert.equal(result.correctAnswer,q.answer);
});
test('規律高手及不變量達人成就依新技能分類解鎖',()=>{
 const game=new GameManager();const {room,player:host}=game.newRoom('老師','capybara');game.join(room.code,'同學','🐈');game.start(room,host.id);
 for(const [kind,skill,title] of [['calc','pattern','speed_master'],['discount','sum','conversion_master']]){
   for(const q of BANK[kind].filter(q=>q.skill===skill).slice(0,2)){room.questionQueues[kind]=[q.id];game.ask(room,kind);answerAndReveal(game,room,host.id,room.pending.question.correctIndex);}
   assert.ok(host.achievements.includes(title),title);
 }
 assert.ok(!host.achievements.includes('area_master'));
});
