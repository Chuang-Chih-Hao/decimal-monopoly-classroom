'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {BANK,TOTAL,SKILLS}=require('../questions');
const {GameManager}=require('../game');
const all=Object.values(BANK).flat();
function answerAndReveal(game,room,id,index){game.answer(room,id,index);if(room.pending?.submitted)game.settleSubmitted(room);}
const round=n=>Math.round((n+Number.EPSILON)*10)/10;
const val=row=>Number(row.match(/[-+]?\d+(?:\.\d+)?/)?.[0]);
const field=(rows,key)=>rows.find(row=>row.startsWith(key+'：'));
const speedInMMin=(row)=>{
 const n=val(row);
 return row.includes('公里/時')?n*1000/60:row.includes('公尺/秒')?n*60:n;
};
function numericExpected(q){
 const rows=q.diagram.rows;
 if(q.diagram.shape==='route'){
   const d=val(field(rows,'距離')||''),t=val(field(rows,'時間')||''),v=val(field(rows,'速率')||'');
   if(q.skill==='speed')return d/t;
   if(q.skill==='distance')return v*t;
   if(q.skill==='time')return d/v;
 }
 if(q.diagram.shape==='conversion'){
   const source=rows[0],target=rows.at(-1),n=val(source);
   if(source.includes('公里/時')&&target.startsWith('公尺/分'))return n*1000/60;
   if(source.includes('公尺/分')&&target.startsWith('公里/時'))return n*60/1000;
   if(source.includes('公尺/秒')&&target.startsWith('公尺/分'))return n*60;
   if(source.includes('公尺/秒')&&target.startsWith('公里/時'))return n*3600/1000;
 }
 if(q.diagram.shape==='journey'){
   if(q.skill==='time')return val(rows[0])+val(rows[1])/val(rows[2])*60;
   if(q.skill==='average'){
     if(rows[0].startsWith('行車：'))return val(rows[0])/(Number(rows[0].match(/／(\d+(?:\.\d+)?) 小時/)[1])+val(rows[1]));
     const t1=Number(rows[0].match(/／(\d+(?:\.\d+)?) 小時/)[1]),t2=Number(rows[1].match(/／(\d+(?:\.\d+)?) 小時/)[1]);
     return (val(rows[0])+val(rows[1]))/(t1+t2);
   }
 }
 return NaN;
}
test('六年級速率題庫 400 題，10 類各 40，所有題幹與選項無重複',()=>{
 assert.equal(TOTAL,400);
 assert.equal(Object.keys(BANK).length,10);
 assert.equal(new Set(all.map(q=>q.question)).size,400);
 for(const [kind,qs] of Object.entries(BANK)){
   assert.equal(qs.length,40,kind);
   assert.equal(new Set(qs.map(q=>q.id)).size,40);
   for(const q of qs){
     assert.ok(SKILLS[q.skill],q.id);
     assert.ok([1,3].includes(q.distractors.length),q.id);
     assert.equal(new Set([q.answer,...q.distractors]).size,q.distractors.length+1,q.id);
     assert.match(q.explanation,/解題步驟/);
     assert.match(q.explanation,/解題提醒/);
     assert.doesNotMatch(q.question,/圓周長|圓面積|圓周率/);
     assert.ok(q.diagram.rows.every(row=>typeof row==='string'),q.id);
   }
 }
});
test('全部數值計算題依附圖已知資料獨立驗算，單位與小數位數正確',()=>{
 const numeric=all.filter(q=>/^\d+(?:\.\d+)?\s/.test(q.answer));
 assert.ok(numeric.length>=260,numeric.length);
 for(const q of numeric){
   const expected=numericExpected(q);
   assert.ok(Number.isFinite(expected),q.id+' 無法獨立驗算');
   assert.equal(parseFloat(q.answer),round(expected),q.id+' '+q.question);
   assert.match(q.answer,/^\d+(?:\.\d)? (公里\/時|公尺\/分|公尺\/秒|公里|公尺|小時|分鐘|秒)$/);
   for(const opt of q.distractors)assert.equal(opt.split(' ')[1],q.answer.split(' ')[1],q.id);
 }
});
test('每道快慢比較題使用同一單位或相同路程所花時間判斷',()=>{
 const qs=all.filter(q=>q.diagram.shape==='compare');
 assert.ok(qs.length>=40);
 for(const q of qs){
   const [a,b]=q.diagram.rows;
   const equalDistance=a.includes('，');
   const x=equalDistance?Number(a.match(/，(\d+) 小時/)[1]):speedInMMin(a);
   const y=equalDistance?Number(b.match(/，(\d+) 小時/)[1]):speedInMMin(b);
   const winner=(equalDistance?x<y:x>y)?'甲車':'乙車';
   assert.equal(q.answer,winner,q.id);
 }
 assert.ok(qs.some(q=>q.answer==='甲車'));
 assert.ok(qs.some(q=>q.answer==='乙車'));
});
test('是非與觀念題及各格的教學方向正確，數值判斷可獨立驗算',()=>{
 const tf=all.filter(q=>q.distractors.length===1);
 assert.equal(tf.length,40);
 assert.ok(tf.some(q=>q.answer==='正確'));
 assert.ok(tf.some(q=>q.answer==='錯誤'));
 for(const q of tf){
   assert.deepEqual(new Set([q.answer,...q.distractors]),new Set(['正確','錯誤']));
   if(q.diagram.shape==='route'){
     const claim=Number(q.question.match(/平均速率是 (\d+) 公里\/時/)[1]);
     const actual=val(q.diagram.rows[0])/val(q.diagram.rows[1]);
     assert.equal(q.answer,claim===actual?'正確':'錯誤',q.id);
   }
 }
 assert.ok(BANK.discount.every(q=>q.skill==='conversion'));
 assert.ok(BANK.compare.every(q=>q.skill==='compare'));
 assert.ok(BANK.calc.every(q=>['speed','distance','time'].includes(q.skill)));
 assert.ok(BANK.scam.every(q=>q.distractors.length===1||q.diagram.shape==='concept'));
 assert.ok(BANK.boss.every(q=>q.diagram.shape==='journey'));
 assert.ok(all.some(q=>q.answer.endsWith('公尺/秒')));
 assert.ok(all.some(q=>q.answer.endsWith('公尺/分')));
 assert.ok(all.some(q=>q.answer.endsWith('公里/時')));
});
test('答題前伺服器只傳已知條件及選項，不透露正解；解答後附圖和題目保留',()=>{
 const game=new GameManager();
 const {room,player:host}=game.newRoom('老師','capybara');
 game.join(room.code,'同學','🐈');game.start(room,host.id);
 const q=BANK.calc.find(q=>q.skill==='time');
 room.questionQueues.calc=[q.id];game.ask(room,'calc');
 const pending=game.publicState(room,host.id).pending.question;
 assert.equal(pending.id,q.id);assert.deepEqual(pending.diagram,q.diagram);
 assert.equal(pending.correctIndex,undefined);assert.equal(pending.correctText,undefined);
 assert.ok(pending.diagram.rows.includes('時間：？'));
 answerAndReveal(game,room,host.id,room.pending.question.correctIndex);
 const result=game.publicState(room,host.id).lastResult;
 assert.deepEqual(result.questionDiagram,q.diagram);
 assert.equal(result.questionText,q.question);assert.equal(result.correctAnswer,q.answer);
});
test('速率高手、換算達人成就依新技能分類解鎖',()=>{
 const game=new GameManager();
 const {room,player:host}=game.newRoom('老師','capybara');
 game.join(room.code,'同學','🐈');game.start(room,host.id);
 for(const [kind,skill,title] of [['calc','speed','speed_master'],['discount','conversion','conversion_master']]){
   for(const q of BANK[kind].filter(q=>q.skill===skill).slice(0,2)){
     room.questionQueues[kind]=[q.id];game.ask(room,kind);answerAndReveal(game,room,host.id,room.pending.question.correctIndex);
   }
   assert.ok(host.achievements.includes(title),title);
 }
 assert.ok(!host.achievements.includes('area_master'));
});
