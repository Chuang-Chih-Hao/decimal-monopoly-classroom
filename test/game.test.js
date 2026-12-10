'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {GameManager,GameError}=require('../game');
const {BANK,TOTAL}=require('../questions');
const {BOARD,ANIMALS}=require('../board');

function setup() {
  const game=new GameManager();
  const {room,player:host}=game.newRoom('房主','capybara');
  const {player:student}=game.join(room.code,'學生','🐈');
  game.start(room,host.id,{rounds:4,money:900});
  return {game,room,host,student};
}
function forceDie(game,room,playerId,die) {
  const old=Math.random;
  Math.random=()=> (die-1)/6+0.00001;
  try {return game.roll(room,playerId);} finally {Math.random=old;}
}
// Existing rule tests exercise the post-reveal state; newer tests below exercise the real shared deadline.
function answerAndReveal(game,room,playerId,index){
  game.answer(room,playerId,index);
  if(room.pending?.submitted)game.settleSubmitted(room);
}
function chooseCorrect(room) {return room.pending.question.correctIndex;}
function chooseWrong(room) {return (room.pending.question.correctIndex+1)%room.pending.question.options.length;}

test('題庫各類別存在，觀念四選一與是非二選一均有不同選項',()=>{
  assert.equal(TOTAL,400,`題庫數量有誤：${TOTAL}`);
  for(const type of ['purchase','calc','discount','compare','scam','chest','chance','fate','boss','rescue']){
    assert.ok(BANK[type]?.length>=33,`${type} 題數不足`);
    for(const q of BANK[type]) assert.equal(new Set([q.answer,...q.distractors]).size,q.distractors.length+1,q.id);
  }
});

test('房主＋五人最多六位，動物與暱稱不可重複',()=>{
  const game=new GameManager();
  const {room}=game.newRoom('老師',ANIMALS[0]);
  assert.throws(()=>game.join(room.code,'學生一',ANIMALS[0]),GameError);
  for(let i=1;i<=5;i++)game.join(room.code,`學生${i}`,ANIMALS[i]);
  assert.equal(room.players.length,6);
  assert.throws(()=>game.join(room.code,'第六位學生',ANIMALS[6]),GameError);
});

test('學生不能擅自開始，至少兩人且可自訂輪數與資金',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師',ANIMALS[0]);
  assert.throws(()=>game.start(room,host.id),GameError);
  const {player:guest}=game.join(room.code,'小宇',ANIMALS[1]);
  assert.throws(()=>game.start(room,guest.id),GameError);
  game.start(room,host.id,{rounds:6,money:1200});
  assert.equal(room.roundLimit,6);assert.equal(guest.cash,1200);
});

test('答對購地，付購地金額並取得所有權，前端看不到正解',()=>{
  const {game,room,host}=setup();
  forceDie(game,room,host.id,1);
  assert.equal(room.phase,'answering');
  assert.equal(room.pending.type,'purchase');
  const snapshot=game.publicState(room);
  assert.equal(snapshot.pending.question.correctIndex,undefined);
  assert.equal(snapshot.pending.question.correctText,undefined);
  assert.equal(JSON.stringify(snapshot).includes('correctIndex'),false);
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(room.phase,'buying');
  game.decideBuy(room,host.id,true);
  assert.equal(host.cash,760);assert.equal(room.properties[1],host.id);
  assert.deepEqual(host.properties,[1]);
});

test('答錯購地不可買房；不能重複作答',()=>{
  const {game,room,host}=setup();
  forceDie(game,room,host.id,1);
  answerAndReveal(game,room,host.id,chooseWrong(room));
  assert.equal(room.phase,'between');
  assert.equal(room.properties[1],undefined);
  assert.throws(()=>answerAndReveal(game,room,host.id,0),GameError);
});

test('正常過路費從租客轉給屋主',()=>{
  const {game,room,host,student}=setup();
  room.properties[1]=host.id;host.properties.push(1);
  game.nextTurn(room,host.id,true);
  forceDie(game,room,student.id,1);
  assert.equal(student.cash,865);assert.equal(host.cash,935);
  assert.equal(room.phase,'duel');
  assert.equal(room.duel.renterId,student.id);
  assert.equal(room.duel.ownerId,host.id);
});

test('租金不足先作救援題，答對有補助，答錯暫停下一輪',()=>{
  for(const correct of [true,false]){
    const {game,room,host,student}=setup();
    room.properties[1]=host.id;host.properties.push(1);
    student.cash=10;
    game.nextTurn(room,host.id,true);
    forceDie(game,room,student.id,1);
    assert.equal(room.phase,'answering');assert.equal(room.pending.type,'rescue');
    answerAndReveal(game,room,student.id,correct?chooseCorrect(room):chooseWrong(room));
    assert.equal(student.cash,correct?10:0);
    assert.equal(host.cash,correct?935:910);
    assert.equal(student.missedTurns,correct?0:1);
    assert.equal(room.status,correct?'playing':'finished');
    assert.equal(room.finishReason,correct?null:'bankrupt');
    assert.equal(room.bankruptPlayerId,correct?null:student.id);
    assert.equal(room.duel,null);
  }
});

test('Boss 有 2 道題，兩題對加 $140、只有一題對加 $45',()=>{
  const {game,room,host}=setup();
  host.position=20;
  forceDie(game,room,host.id,1);
  assert.equal(room.pending.type,'boss');assert.equal(room.pending.total,2);
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(room.pending.stage,2);
  answerAndReveal(game,room,host.id,chooseWrong(room));
  assert.equal(host.cash,945);assert.equal(room.phase,'between');
  assert.equal(host.attempted,2);assert.equal(host.correct,1);
});

test('經過起點領薪水，回合結束排序以資產計算',()=>{
  const {game,room,host,student}=setup();
  host.position=BOARD.length-1;
  forceDie(game,room,host.id,1);
  assert.equal(host.position,0);assert.equal(host.cash,1100);
  assert.equal(room.phase,'between');
  game.finishByHost(room,host.id);
  assert.equal(room.status,'finished');
  assert.equal(room.rankings[0].id,host.id);
  assert.throws(()=>game.roll(room,host.id),GameError);
  game.reset(room,host.id);
  assert.equal(room.status,'lobby');assert.equal(room.players.length,2);
});

test('問答逾時視為答錯、題目會在同類型用完前不重複',()=>{
  const {game,room,host}=setup();
  const ids=new Set();
  for(let i=0;i<BANK.purchase.length;i++){
    const question=game.takeQuestion(room,'purchase');
    assert.ok(!ids.has(question.id));ids.add(question.id);
  }
  game.ask(room,'calc');
  room.pending.expiresAt=Date.now()-1;
  game.tick(()=>{});
  assert.equal(room.phase,'between');
  assert.equal(host.attempted,1);
});


test('每次擲骰附有唯一事件 ID、起點與終點，供全房間重播動畫',()=>{
  const {game,room,host,student}=setup();
  host.position=BOARD.length-1;
  forceDie(game,room,host.id,3);
  const first=game.publicState(room).lastRoll;
  assert.match(first.id,/^[0-9a-f-]{36}$/);
  assert.equal(first.from,BOARD.length-1);
  assert.equal(first.position,2);
  assert.equal(first.die,3);
  game.nextTurn(room,host.id,true);
  forceDie(game,room,student.id,2);
  const second=game.publicState(room).lastRoll;
  assert.notEqual(first.id,second.id);
  assert.equal(second.from,0);
  assert.equal(second.position,2);
});

test('U8 和不變、差不變、積不變、商不變的原創數量關係題',()=>{
  assert.equal(BANK.purchase[0].answer,'17');
  assert.match(BANK.purchase[0].explanation,/12 − 2/);
  assert.equal(BANK.purchase[0].skill,'sum');
  assert.ok(BANK.calc.every(q=>q.skill==='pattern'));
  assert.equal(BANK.discount[0].answer,'21');
  assert.deepEqual(new Set(BANK.discount.map(q=>q.skill)),new Set(['sum','difference','product','quotient']));
});
test('棋盤 32 格、索引連續且房產價格／租金合法',()=>{
  assert.equal(BOARD.length,32);
  for(let i=0;i<BOARD.length;i++){
    assert.equal(BOARD[i].id,i);
    if(BOARD[i].type==='property'){
      assert.ok(BOARD[i].price>0);assert.ok(BOARD[i].rent>0);
      assert.ok(BOARD[i].rent<BOARD[i].price);
    }
  }
});

test('每題預設 120 秒、房主可調整至 180 秒，30 分鐘結算上限',()=>{
  const {game,room,host}=setup();
  const now=Date.now();
  game.ask(room,'calc');
  assert.ok(room.pending.expiresAt-now<=121000);
  assert.ok(room.pending.expiresAt-now>=119000);
  assert.equal(room.questionSeconds,120);
  const publicRoom=game.publicState(room);
  assert.equal(publicRoom.questionSeconds,120);
  assert.equal(publicRoom.durationMinutes,30);
  const newGame=new GameManager();
  const {room:other,player:teacher}=newGame.newRoom('老師','capybara');
  newGame.join(other.code,'同學','🐈');
  newGame.start(other,teacher.id,{rounds:12,money:900,questionSeconds:180,durationMinutes:30});
  newGame.ask(other,'calc');
  assert.equal(other.questionSeconds,180);
  assert.ok(other.pending.expiresAt-Date.now()>=179000);
});

test('400 道數量關係題具備題幹、示意圖與完整解析',()=>{
  for(const qs of Object.values(BANK))for(const q of qs){
    assert.ok(q.question.length>=20,`${q.id} 題目太短`);
    assert.ok(q.explanation.includes('解題步驟'),`${q.id} 缺解析`);
    assert.ok(q.explanation.includes('解題提醒'),`${q.id} 缺提醒`);
    assert.doesNotMatch(q.question,/圓周長|圓面積|圓周率/);
    assert.ok(q.diagram?.shape,q.id);
    assert.ok(q.answer,q.id);
    assert.equal(new Set([q.answer,...q.distractors]).size,q.distractors.length+1,q.id);
  }
  assert.ok(BANK.discount.every(q=>['sum','difference','product','quotient'].includes(q.skill)));
  assert.ok(BANK.scam.some(q=>q.distractors.length===1));
  assert.ok(BANK.boss.some(q=>q.diagram.shape==='pattern'));
});

test('租金先扣，再雙人猜拳，伺服器不外洩雙方未公開的手勢',()=>{
  const {game,room,host,student}=setup();
  room.properties[1]=host.id;host.properties.push(1);
  game.nextTurn(room,host.id,true);forceDie(game,room,student.id,1);
  assert.equal(student.cash,865);assert.equal(host.cash,935);
  assert.equal(room.phase,'duel');
  room.duel.mode='rps';
  const snap=game.publicState(room);
  assert.deepEqual(snap.duel.ready,{renter:false,owner:false});
  assert.equal(JSON.stringify(snap.duel).includes('choices'),false);
  assert.throws(()=>game.duelChoice(room,'路人',0),GameError);
  game.duelChoice(room,student.id,0); // 石頭
  assert.deepEqual(game.publicState(room).duel.ready,{renter:true,owner:false});
  assert.equal(JSON.stringify(game.publicState(room).duel).includes('choices'),false);
  assert.throws(()=>game.duelChoice(room,student.id,0),GameError);
  game.duelChoice(room,host.id,2); // 剪刀
  assert.equal(room.phase,'between');
  assert.equal(room.lastDuel.winnerId,student.id);
  assert.equal(room.lastDuel.paid,40);
  assert.equal(student.cash,905);assert.equal(host.cash,895);
});

test('剪刀石頭布平手後重賽，三種手勢正確分出勝負',()=>{
  const {game,room,host,student}=setup();
  game.beginDuel(room,student,host,BOARD[1]);
  assert.equal(room.duel.mode,'rps');
  assert.equal(room.duel.maxRounds,3);
  assert.equal(room.duel.attackerId,undefined);
  assert.throws(()=>game.duelChoice(room,host.id,3),GameError);
  game.duelChoice(room,host.id,1);
  game.duelChoice(room,student.id,1);
  assert.equal(room.duel.round,2);
  assert.equal(room.phase,'duel');
  game.duelChoice(room,host.id,2); // 剪刀
  game.duelChoice(room,student.id,0); // 石頭勝剪刀
  assert.equal(room.phase,'between');
  assert.equal(room.lastDuel.mode,'rps');
  assert.equal(room.lastDuel.winnerId,student.id);
  assert.equal(student.cash,940);
  assert.equal(host.cash,860);
});

test('猜拳三回合都平手後免付額外補貼，所有對戰只提供三種手勢',()=>{
  const {game,room,host,student}=setup();
  game.beginDuel(room,student,host,BOARD[1]);
  for(let round=1;round<=3;round++){
    game.duelChoice(room,host.id,0);
    game.duelChoice(room,student.id,0);
    if(round<3)assert.equal(room.duel.round,round+1);
  }
  assert.equal(room.phase,'between');
  assert.equal(room.lastDuel.winnerId,null);
  assert.equal(room.lastDuel.round,3);
  assert.equal(room.lastDuel.mode,'rps');
  assert.equal(host.cash,900);
  assert.equal(student.cash,900);
});

test('小遊戲逾時：已出招者獲勝；兩人皆未出招則免付補貼',()=>{
  const {game,room,host,student}=setup();
  game.beginDuel(room,student,host,BOARD[1]);
  room.duel.mode='rps';game.duelChoice(room,host.id,0);
  room.duel.expiresAt=Date.now()-1;game.tick(()=>{});
  assert.equal(room.phase,'between');assert.equal(room.lastDuel.winnerId,host.id);
  game.beginDuel(room,student,host,BOARD[1]);
  room.duel.expiresAt=Date.now()-1;game.tick(()=>{});
  assert.equal(room.lastDuel.winnerId,null);
});

test('救援耗盡現金後直接破產結算，不再進入雙人對戰',()=>{
  const {game,room,host,student}=setup();
  room.properties[1]=host.id;host.properties.push(1);
  game.nextTurn(room,host.id,true);
  student.cash=10;forceDie(game,room,student.id,1);
  assert.equal(room.pending.type,'rescue');
  answerAndReveal(game,room,student.id,chooseWrong(room));
  assert.equal(student.cash,0);
  assert.equal(room.status,'finished');
  assert.equal(room.duel,null);
  assert.equal(room.finishReason,'bankrupt');
  assert.equal(room.bankruptPlayerId,student.id);
});

test('剪刀石頭布輸家僅支付剩餘現金，歸零時立即結算',()=>{
  const {game,room,host,student}=setup();
  game.beginDuel(room,student,host,BOARD[1]);
  student.cash=2;
  game.duelChoice(room,host.id,0);game.duelChoice(room,student.id,2);
  assert.equal(room.lastDuel.paid,2);
  assert.equal(student.cash,0);
  assert.equal(room.status,'finished');
  assert.equal(room.finishReason,'bankrupt');
});

test('30 分鐘到期後由伺服器自動結算；進行中的答題不會被半途截斷',()=>{
  const {game,room,host}=setup();
  game.ask(room,'calc');room.endsAt=Date.now()-1;
  game.tick(()=>{});
  assert.equal(room.status,'playing');
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  game.tick(()=>{});
  assert.equal(room.status,'finished');
});

test('後段加碼會更新獎勵，答對數學題額外獲得 $30',()=>{
  const {game,room,host}=setup();
  room.endsAt=Date.now()+9*60*1000; // 從 30 分鐘原始期限倒推，已遊玩 21 分鐘
  game.tick(()=>{});
  assert.equal(room.bonusStage,2);
  game.ask(room,'calc');answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(host.cash,900+45+30);
});

test('小遊戲由房主略過時不進行額外轉帳',()=>{
  const {game,room,host,student}=setup();
  room.properties[1]=host.id;host.properties.push(1);
  game.nextTurn(room,host.id,true);forceDie(game,room,student.id,1);
  assert.equal(room.phase,'duel');
  const before=[host.cash,student.cash];
  game.nextTurn(room,host.id,true);
  assert.deepEqual([host.cash,student.cash],before);
  assert.equal(room.duel,null);
  assert.equal(room.currentPlayerId,host.id);
});

// v1.4：無限輪與學習回饋
const {SKILLS}=require('../questions');
const {summarizePlayer,summarizeClass}=require('../feedback');

test('開房提供無限輪設定；合法值不會被轉成 NaN，非法值會拒絕',()=>{
  const g=new GameManager();const {room,player:host}=g.newRoom('教師','capybara');
  g.join(room.code,'小安','🐈');
  assert.throws(()=>g.start(room,host.id,{rounds:'forever'}),GameError);
  g.start(room,host.id,{rounds:'unlimited',durationMinutes:30});
  assert.equal(room.roundLimit,null);
  assert.equal(g.publicState(room).roundLimit,null);
  assert.ok(room.endsAt-Date.now()>29*60*1000);
});

test('無限輪跑超過 12 輪不會提前結算；30 分鐘時仍會自動結束',()=>{
  const g=new GameManager();const {room,player:host}=g.newRoom('教師','capybara');
  g.join(room.code,'小安','🐈');
  g.start(room,host.id,{rounds:'unlimited',durationMinutes:30});
  for(let i=0;i<30;i++)g.nextTurn(room,host.id,true);
  assert.equal(room.round,16);
  assert.equal(room.status,'playing');
  room.endsAt=Date.now()-1;
  g.tick(()=>{});
  assert.equal(room.status,'finished');
  assert.equal(room.rankings.length,2);
});

test('有限輪仍依正常規則結算；房主在無限輪可主動提前結算',()=>{
  const {game,room,host}=setup();
  room.roundLimit=2;
  for(let i=0;i<4;i++)game.nextTurn(room,host.id,true);
  assert.equal(room.status,'finished');
  const g=new GameManager();const created=g.newRoom('教師','capybara');
  g.join(created.room.code,'學生','🐈');g.start(created.room,created.player.id,{rounds:'unlimited'});
  g.finishByHost(created.room,created.player.id);
  assert.equal(created.room.status,'finished');
});

test('400 題每題都有數量關係學習能力分類，包括機會、命運、Boss',()=>{
  for(const qs of Object.values(BANK))for(const q of qs){
    assert.ok(SKILLS[q.skill],`${q.id} 沒有正確技能標籤`);
  }
  assert.equal(BANK.chance[0].skill,'sum');
  assert.equal(BANK.chance[1].skill,'difference');
  assert.equal(BANK.boss[2].skill,'mixed');
  assert.ok(BANK.scam[4].skill in SKILLS);
});

test('依實際數學能力分類錯題；錯誤數與正確率、解析都正確',()=>{
  const {game,room,host,student}=setup();
  room.questionQueues.chance=[BANK.chance[0].id];
  game.ask(room,'chance');
  assert.equal(room.pending.question.id,'chance-1');
  answerAndReveal(game,room,host.id,chooseWrong(room));
  room.questionQueues.chance=[BANK.chance[1].id];
  game.ask(room,'chance');answerAndReveal(game,room,host.id,chooseCorrect(room));
  game.finishByHost(room,host.id);
  const feedback=game.publicState(room,host.id).personalFeedback;
  assert.equal(feedback.attempted,2);
  assert.equal(feedback.correct,1);
  assert.equal(feedback.accuracy,50);
  assert.equal(feedback.weakSkills[0].name,'和不變');
  assert.equal(feedback.weakSkills[0].wrong,1);
  assert.equal(feedback.examples[0].questionId,'chance-1');
  assert.match(feedback.examples[0].explanation,/解題步驟/);
  assert.equal(game.publicState(room,student.id).personalFeedback.attempted,0);
  assert.equal(game.publicState(room).personalFeedback,null);
  assert.equal(game.publicState(room,student.id).classFeedback.attempted,2);
  assert.equal(game.publicState(room,student.id).classFeedback.bySkill.find(s=>s.key==='sum').wrong,1);
  assert.equal(JSON.stringify(game.publicState(room,student.id)).includes(BANK.chance[0].question),false);
});

test('逾時與選錯分開標註，超時按答案亦視為逾時',()=>{
  const {game,room,host}=setup();
  game.ask(room,'calc');room.pending.expiresAt=Date.now()-10;
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  game.finishByHost(room,host.id);
  const feedback=game.publicState(room,host.id).personalFeedback;
  assert.equal(feedback.attempted,1);
  assert.equal(feedback.timedOut,1);
  assert.equal(feedback.weakSkills[0].timedOut,1);
  assert.equal(feedback.examples[0].timedOut,true);
});

test('教師跳過題目不列入學習弱項，重新開局清除舊資料',()=>{
  const {game,room,host}=setup();
  game.ask(room,'calc');
  game.nextTurn(room,host.id,true);
  assert.equal(host.attempted,0);
  assert.equal(host.answerHistory.length,0);
  game.nextTurn(room,host.id,true); // 重新輪到教師角色
  game.ask(room,'discount');
  answerAndReveal(game,room,host.id,chooseWrong(room));
  game.finishByHost(room,host.id);
  assert.equal(game.publicState(room,host.id).personalFeedback.wrong,1);
  game.reset(room,host.id);
  assert.equal(host.answerHistory.length,0);
  assert.equal(game.publicState(room,host.id).personalFeedback,null);
  game.start(room,host.id,{rounds:'unlimited'});
  assert.equal(game.publicState(room,host.id).personalFeedback,null);
});

test('未答題者有空白學習報告，不以空樣本判定弱項',()=>{
  const blank=summarizePlayer([]);
  assert.equal(blank.attempted,0);
  assert.equal(blank.accuracy,null);
  assert.deepEqual(blank.weakSkills,[]);
  assert.deepEqual(blank.examples,[]);
  assert.equal(summarizeClass([{answerHistory:[]}]).attempted,0);
});


test('等待室四項設定有預設值、房主改選單後所有玩家看到同一版本',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('主持人','capybara');
  const {player:guest}=game.join(room.code,'玩家','🐈');
  const initial=game.publicState(room,guest.id).settings;
  assert.deepEqual(initial,{rounds:'unlimited',money:900,questionSeconds:120,durationMinutes:30});
  assert.throws(()=>game.updateSettings(room,guest.id,{money:1200}),GameError);
  game.updateSettings(room,host.id,{rounds:8,money:600,questionSeconds:180,durationMinutes:40});
  assert.deepEqual(game.publicState(room,host.id).settings,game.publicState(room,guest.id).settings);
  assert.deepEqual(game.publicState(room,guest.id).settings,{rounds:8,money:600,questionSeconds:180,durationMinutes:40});
  assert.throws(()=>game.updateSettings(room,host.id,{money:999}),GameError);
  assert.throws(()=>game.updateSettings(room,host.id,{admin:true}),GameError);
  assert.equal(game.publicState(room,guest.id).settings.money,600);
  game.start(room,host.id);
  assert.equal(room.roundLimit,8);
  assert.equal(guest.cash,600);
  assert.equal(room.questionSeconds,180);
  assert.equal(room.durationMinutes,40);
  assert.throws(()=>game.updateSettings(room,host.id,{money:1200}),GameError);
});

test('同局結束後學生可提交並修改文字回饋，房主可查看，其他學生不可看',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const {player:first}=game.join(room.code,'小安','🐈');
  const {player:second}=game.join(room.code,'小琪','🐕');
  assert.throws(()=>game.saveReflection(room,first.id,'還沒開局'),GameError);
  game.start(room,host.id);
  assert.throws(()=>game.saveReflection(room,first.id,'遊戲進行中'),GameError);
  game.finishByHost(room,host.id);
  const firstText='我學到速率是距離除以時間。';
  game.saveReflection(room,first.id,firstText);
  assert.equal(game.publicState(room,first.id).myReflection.text,firstText);
  assert.equal(game.publicState(room,first.id).hostReflections,null);
  assert.equal(game.publicState(room,second.id).myReflection,null);
  assert.equal(game.publicState(room,second.id).hostReflections,null);
  assert.ok(!JSON.stringify(game.publicState(room,second.id)).includes(firstText));
  const all=game.publicState(room,host.id).hostReflections;
  assert.equal(all.length,3);
  assert.equal(all.find(p=>p.id===first.id).reflection.text,firstText);
  assert.equal(all.find(p=>p.id===second.id).reflection,null);
  game.saveReflection(room,first.id,'我下次會先估算答案。');
  assert.equal(game.publicState(room,host.id).hostReflections.find(p=>p.id===first.id).reflection.text,'我下次會先估算答案。');
  assert.throws(()=>game.saveReflection(room,first.id,'  '),GameError);
  assert.throws(()=>game.saveReflection(room,first.id,'字'.repeat(601)),GameError);
  assert.throws(()=>game.saveReflection(room,first.id,'危險\u0000字'),GameError);
  assert.throws(()=>game.saveReflection(room,'fake-id','內容'),GameError);
  assert.equal(game.publicState(room,first.id).myReflection.text,'我下次會先估算答案。');
  game.reset(room,host.id);
  assert.equal(first.reflection,null);
  assert.equal(game.publicState(room,first.id).myReflection,null);
  assert.deepEqual(game.publicState(room,second.id).settings,{rounds:'unlimited',money:900,questionSeconds:120,durationMinutes:30});
});

test('調整金錢平衡：普通題、寶箱與 Boss 頒發較少獎金，基礎購地規則不變',()=>{
  const {game,room,host}=setup();
  game.ask(room,'calc');answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(host.cash,945); // 普通數學題從 85 降到 45
  game.ask(room,'compare');answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(host.cash,1010); // 比價題從 130 降到 65
  game.ask(room,'chest');answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(host.cash,1100); // 寶箱從 180 降到 90
  room.bonusStage=1;game.ask(room,'discount');answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(host.cash,1165); // 折扣題 50 + 中場 15
  room.bonusStage=2;game.ask(room,'discount');answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(host.cash,1245); // 折扣題 50 + 最後 30
});


// v1.7.0：觀戰猜題由伺服器儲存，玩家之間不可偷看答案。
test('全員觀戰猜題：非當回合玩家可投一票，答案揭曉前不洩漏正解與他人選項',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'discount');
  const index=chooseCorrect(room);
  assert.throws(()=>game.spectatorGuess(room,host.id,index),GameError);
  assert.throws(()=>game.spectatorGuess(room,student.id,4),GameError);
  game.spectatorGuess(room,student.id,index);
  assert.throws(()=>game.spectatorGuess(room,student.id,0),GameError);
  assert.equal(game.publicState(room,host.id).spectatorPoll.myChoice,null);
  assert.equal(game.publicState(room,student.id).spectatorPoll.myChoice,index);
  assert.equal(game.publicState(room,host.id).spectatorPoll.submitted,1);
  assert.equal(JSON.stringify(game.publicState(room,host.id)).includes('correctIndex'),false);
  assert.equal(student.attempted,0);
  answerAndReveal(game,room,host.id,index);
  assert.equal(game.publicState(room,host.id).lastPoll.correctCount,1);
  assert.equal(game.publicState(room,student.id).lastPoll.myCorrect,true);
  assert.equal(game.publicState(room,host.id).lastPoll.myCorrect,null);
  assert.equal(student.cash,room.startMoney+10);
  assert.equal(student.attempted,0);
  assert.equal(student.answerHistory.length,0);
});

test('觀戰猜題：答錯不扣現金、正式答題統計不變，跳過題目不計觀戰成績',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'calc');game.spectatorGuess(room,student.id,chooseWrong(room));
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(student.spectatorAttempted,1);
  assert.equal(student.spectatorCorrect,0);
  assert.equal(student.attempted,0);
  assert.equal(student.cash,900);
  game.ask(room,'calc');game.spectatorGuess(room,student.id,chooseCorrect(room));
  game.nextTurn(room,host.id,true);
  assert.equal(student.spectatorAttempted,1);
  assert.equal(room.lastPoll,null);
  assert.throws(()=>game.spectatorGuess(room,student.id,0),GameError);
});

test('觀戰連續猜對三題可解鎖觀戰成就，稱號可裝備但不能冒領未解鎖稱號',()=>{
  const {game,room,host,student}=setup();
  assert.throws(()=>game.equipTitle(room,student.id,'spectator_star'),GameError);
  for(let n=0;n<3;n++){
    game.ask(room,'discount');
    game.spectatorGuess(room,student.id,chooseCorrect(room));
    answerAndReveal(game,room,host.id,chooseWrong(room));
  }
  assert.equal(student.spectatorCorrect,3);
  assert.equal(student.attempted,0);
  assert.ok(student.achievements.includes('spectator_star'));
  game.equipTitle(room,student.id,'spectator_star');
  assert.equal(game.publicState(room,host.id).players.find(p=>p.id===student.id).titleId,'spectator_star');
  assert.throws(()=>game.equipTitle(room,student.id,'unknown'),GameError);
});

test('機會與命運以抽牌觸發隨機事件，未抽牌前不能透露內容',()=>{
  const {game,room,host,student}=setup();
  game.land(room,host,BOARD[4]);
  assert.equal(room.phase,'card-draw');
  assert.equal(room.pending.kind,'chance');
  const pub=game.publicState(room,student.id);
  assert.equal(pub.pending.type,'card-draw');
  assert.equal(pub.lastCard,null);
  assert.equal(pub.pending.question,undefined);
  assert.throws(()=>game.drawCard(room,student.id),GameError);
  const old=Math.random;Math.random=()=>0;
  try{
    const card=game.drawCard(room,host.id);
    assert.equal(card.title,'撿到寶箱');
    assert.equal(card.amount,90);
    assert.equal(host.cash,990);
    assert.equal(room.phase,'between');
    assert.equal(game.publicState(room,student.id).lastCard.title,'撿到寶箱');
  }finally{Math.random=old;}
  assert.throws(()=>game.drawCard(room,host.id),GameError,'已抽過不能重抽');
});

test('機會卡可偷取別人零用錢，命運卡可被偷；金錢守恆且有破產判定',()=>{
  const {game,room,host,student}=setup();
  const original=room.players.reduce((sum,p)=>sum+p.cash,0);
  const old=Math.random;
  try{
    // 12 張卡第 2 張：攔截金幣，偷對手最多 $60
    Math.random=()=>.1;
    game.land(room,host,BOARD[4]);
    game.drawCard(room,host.id);
    assert.equal(host.cash,960);assert.equal(student.cash,840);
    assert.equal(room.players.reduce((sum,p)=>sum+p.cash,0),original);
    game.nextTurn(room,host.id);
    Math.random=()=>0; // 命運第一張：小偷來襲
    game.land(room,student,BOARD[8]);
    game.drawCard(room,student.id);
    assert.equal(student.cash,790);assert.equal(host.cash,1010);
    assert.equal(room.players.reduce((sum,p)=>sum+p.cash,0),original);
  }finally{Math.random=old;}
});

test('抽到答題卡才開啟速率題；超時自動抽牌；房主可略過',()=>{
  const {game,room,host}=setup();const old=Math.random;
  try{
    Math.random=()=>.17; // 12 張機會卡的第 3 張: quiz
    game.land(room,host,BOARD[4]);
    const picked=game.drawCard(room,host.id);
    assert.equal(picked.effect,'quiz');
    assert.equal(room.phase,'answering');
    assert.equal(room.pending.type,'chance');
    assert.equal(room.pending.context.card.success,85);
    answerAndReveal(game,room,host.id,chooseCorrect(room));
    assert.equal(host.cash,985);
    game.nextTurn(room,host.id,true);
    room.currentPlayerId=host.id;
    game.land(room,host,BOARD[23]);
    assert.equal(room.phase,'card-draw');
    room.pending.expiresAt=Date.now()-1;Math.random=()=>0;
    game.tick(()=>{});
    assert.equal(room.phase,'between');
    game.nextTurn(room,host.id,true);
    room.currentPlayerId=host.id;
    game.land(room,host,BOARD[8]);
    assert.equal(room.phase,'card-draw');
    game.nextTurn(room,host.id,true);
    assert.equal(room.phase,'rolling');assert.equal(room.pending,null);
  }finally{Math.random=old;}
});

test('成就與稱號：正式答題、購地達標自動解鎖，結算後保留、重開局清空',()=>{
  const {game,room,host}=setup();
  game.ask(room,'calc');
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.ok(host.achievements.includes('first_answer'));
  const achievementQuestions=BANK.calc.filter(q=>q.skill==='pattern').slice(0,2);
  assert.equal(achievementQuestions.length,2);
  for(const q of achievementQuestions){
    room.questionQueues.calc=[q.id];
    game.ask(room,'calc');answerAndReveal(game,room,host.id,chooseCorrect(room));
  }
  assert.ok(host.achievements.includes('three_correct'));
  assert.ok(host.achievements.includes('speed_master'));
  game.ask(room,'purchase',{tileId:1});
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  game.decideBuy(room,host.id,true);
  assert.ok(host.achievements.includes('first_property'));
  game.equipTitle(room,host.id,'speed_master');
  game.finishByHost(room,host.id);
  assert.equal(game.publicState(room,host.id).rankings.find(p=>p.id===host.id).titleId,'speed_master');
  assert.equal(game.publicState(room,host.id).players.find(p=>p.id===host.id).titleId,'speed_master');
  game.reset(room,host.id);
  assert.equal(host.titleId,null);
  assert.deepEqual(host.achievements,[]);
  assert.equal(host.spectatorCorrect,0);
  assert.equal(room.lastAchievement,null);
});


// v1.8.0：房主等待室機器人與伺服器自主回合流程。
function advanceBot(game,room) {
  // 第一次 tick 只排程，第二次把排程到期後才執行；不必在測試中真的等待。
  assert.equal(game.botStep(room),false);
  assert.ok(room.botAction?.readyAt>Date.now());
  assert.equal(game.botStep(room,room.botAction.readyAt+1),true);
  if(room.pending?.submitted)game.settleSubmitted(room);
}

test('v1.8.0 房主可新增機器人、不重複動物或暱稱、六人上限包含機器人',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const first=game.addBot(room,host.id);
  assert.equal(first.isBot,true);
  assert.equal(first.host,false);
  assert.equal(first.connected,true);
  assert.equal(first.token,null);
  assert.equal(first.socketId,null);
  assert.equal(first.animal,ANIMALS[1]);
  assert.equal(first.name,'數量機器人1');
  assert.equal(game.publicState(room,host.id).players[1].isBot,true);
  assert.ok(!JSON.stringify(game.publicState(room,host.id)).includes('"token"'));
  assert.throws(()=>game.findSession(room.code,null),GameError);
  assert.throws(()=>game.addBot(room,first.id),GameError);
  for(let i=2;i<=5;i++)game.addBot(room,host.id);
  assert.equal(room.players.length,6);
  assert.equal(new Set(room.players.map(p=>p.animal)).size,6);
  assert.equal(new Set(room.players.map(p=>p.name)).size,6);
  assert.throws(()=>game.addBot(room,host.id),GameError);
  assert.throws(()=>game.join(room.code,'真人','🐕'),GameError);
});

test('v1.8.0 機器人與真人混合入房；只有房主能在等待室移除機器人',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const {player:student}=game.join(room.code,'學生','🐈');
  const bot=game.addBot(room,host.id);
  assert.notEqual(bot.animal,student.animal);
  assert.throws(()=>game.removeBot(room,student.id,bot.id),GameError);
  assert.throws(()=>game.removeBot(room,host.id,student.id),GameError);
  game.removeBot(room,host.id,bot.id);
  assert.equal(room.players.length,2);
  assert.equal(room.players[1].id,student.id);
  const next=game.addBot(room,host.id);
  assert.equal(next.name,'數量機器人1');
  game.start(room,host.id);
  assert.throws(()=>game.addBot(room,host.id),GameError);
  assert.throws(()=>game.removeBot(room,host.id,next.id),GameError);
});

test('v1.8.0 房主加一台機器人即可開始，機器人會擲骰、解購地題、購地、完成回合',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const bot=game.addBot(room,host.id);
  game.start(room,host.id,{rounds:3,money:900});
  assert.equal(room.players.length,2);
  game.nextTurn(room,host.id,true);
  assert.equal(room.currentPlayerId,bot.id);
  const previous=Math.random;
  Math.random=()=>0; // 擲出 1 點，答對且決定購買。
  try {
    advanceBot(game,room);
    assert.equal(room.phase,'answering');
    assert.equal(bot.position,1);
    assert.equal(room.pending.type,'purchase');
    advanceBot(game,room);
    assert.equal(room.phase,'buying');
    assert.equal(bot.correct,1);
    advanceBot(game,room);
    assert.equal(room.phase,'between');
    assert.equal(room.properties[1],bot.id);
    assert.equal(bot.cash,760);
    advanceBot(game,room);
    assert.equal(room.currentPlayerId,host.id);
    assert.equal(room.phase,'rolling');
  } finally {Math.random=previous;}
});

test('機器人遇到機會或命運格會自動抽牌，避免全班等待',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const bot=game.addBot(room,host.id);
  game.start(room,host.id);game.nextTurn(room,host.id,true);
  game.land(room,bot,BOARD[8]);assert.equal(room.phase,'card-draw');
  const prev=Math.random;Math.random=()=>0;
  try{
    advanceBot(game,room);
    assert.equal(room.phase,'between');
    assert.equal(room.lastCard.title,'小偷來襲');
    assert.ok(bot.achievements.includes('story_brave'));
    assert.ok(room.log.some(l=>l.text.includes('抽到')));
  }finally{Math.random=prev;}
});

test('v1.8.0 機器人當屋主時也會自動出招；真人回合正常完成雙人對戰',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const bot=game.addBot(room,host.id);
  game.start(room,host.id);
  room.properties[1]=bot.id;bot.properties.push(1);
  const previous=Math.random;Math.random=()=>0;
  try{
    game.land(room,host,BOARD[1]);
    assert.equal(room.phase,'duel');
    assert.equal(room.duel.mode,'rps');
    advanceBot(game,room);
    assert.equal(room.duel.choices[bot.id],0);
    game.duelChoice(room,host.id,1);
    assert.equal(room.phase,'between');
    assert.equal(room.duel,null);
    assert.equal(room.lastDuel.winnerId,host.id);
  } finally {Math.random=previous;}
});

test('v1.8.0 機器人能觀戰真人題目，但正式題目與班級學習統計不受影響',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const bot=game.addBot(room,host.id);
  game.start(room,host.id);
  game.ask(room,'discount');
  const previous=Math.random;Math.random=()=>0;
  try{
    advanceBot(game,room);
    assert.equal(room.poll.choices[bot.id],room.pending.question.correctIndex);
    assert.equal(bot.attempted,0);
    assert.equal(bot.spectatorAttempted,0); // 題目尚未公布
    const publicState=game.publicState(room,host.id);
    assert.equal(publicState.spectatorPoll.myChoice,null);
    assert.equal(JSON.stringify(publicState).includes('correctIndex'),false);
    answerAndReveal(game,room,host.id,chooseCorrect(room));
    assert.equal(bot.spectatorCorrect,1);
    assert.equal(bot.attempted,0);
    game.finishByHost(room,host.id);
    assert.equal(game.publicState(room,host.id).classFeedback.attempted,1);
    assert.equal(game.publicState(room,host.id).rankings.length,2);
    assert.equal(game.publicState(room,host.id).rankings.find(p=>p.id===bot.id).isBot,true);
    assert.equal(game.publicState(room,host.id).hostReflections.length,1);
  } finally {Math.random=previous;}
});

test('v1.8.0 機器人答題正確率不是 100%，房主重新開局後機器人仍保留席位',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const bot=game.addBot(room,host.id);
  game.start(room,host.id);
  game.nextTurn(room,host.id,true);
  game.ask(room,'calc');
  const previous=Math.random;Math.random=()=>.999;
  try{
    advanceBot(game,room);
    assert.equal(bot.attempted,1);
    assert.equal(bot.correct,0);
    assert.equal(room.phase,'between');
  }finally{Math.random=previous;}
  game.finishByHost(room,host.id);
  game.reset(room,host.id);
  assert.equal(room.status,'lobby');
  assert.equal(room.players.find(p=>p.id===bot.id).isBot,true);
  assert.equal(bot.attempted,0);
  assert.equal(room.botAction,null);
  game.removeBot(room,host.id,bot.id);
  assert.equal(room.players.length,1);
});

test('v1.8.0 由伺服器 tick 自動推進機器人回合，無機器人時不會自動擲骰',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const bot=game.addBot(room,host.id);
  game.start(room,host.id);
  let sent=0;
  game.tick(()=>sent++);
  assert.equal(room.phase,'rolling');
  assert.equal(room.botAction,null);
  game.nextTurn(room,host.id,true);
  game.tick(()=>sent++);
  assert.equal(room.phase,'rolling');
  assert.ok(room.botAction?.key.startsWith('roll:'));
  room.botAction.readyAt=Date.now()-1;
  game.tick(()=>sent++);
  assert.equal(sent,2); // 在線倒數初始化、機器人擲骰各一次廣播。
  assert.equal(room.lastRoll.playerId,bot.id);
});


// v1.8.2：詳解原題、純剪刀石頭布、完成回合 60 秒自動換人。
test('v1.8.2 題目作答後，詳解資料包含原題、四個選項和原本選擇',()=>{
  const {game,room,host}=setup();
  game.ask(room,'discount');
  const q={...room.pending.question,options:[...room.pending.question.options]};
  assert.equal(game.publicState(room,host.id).pending.question.text,q.text);
  assert.equal(JSON.stringify(game.publicState(room,host.id)).includes('correctIndex'),false);
  const wrong=chooseWrong(room);
  answerAndReveal(game,room,host.id,wrong);
  const result=game.publicState(room,host.id).lastResult;
  assert.equal(result.questionText,q.text);
  assert.deepEqual(result.questionOptions,q.options);
  assert.equal(result.correctIndex,q.correctIndex);
  assert.equal(result.selectedIndex,wrong);
  assert.equal(result.correctAnswer,q.correctText);
  assert.equal(result.explanation,q.explanation);
  assert.equal(result.correct,false);
});

test('v1.8.2 答對、逾時與房主略過題目，詳解一樣有原題但不會假裝學生選過答案',()=>{
  const {game,room,host}=setup();
  game.ask(room,'calc');
  const q=room.pending.question;
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(room.lastResult.selectedIndex,q.correctIndex);
  assert.equal(room.lastResult.questionText,q.text);
  game.ask(room,'discount');
  const overdue=room.pending.question.text;
  room.pending.expiresAt=Date.now()-1;
  game.tick(()=>{});
  assert.equal(room.lastResult.questionText,overdue);
  assert.equal(room.lastResult.selectedIndex,null);
  assert.equal(room.lastResult.correct,false);
  game.ask(room,'scam');
  const skipped=room.pending.question.text;
  game.nextTurn(room,host.id,true);
  assert.equal(room.lastResult,null,'下個回合會清理前一題的解析內容');
  assert.ok(room.log.some(l=>l.text.includes('房主略過')));
});

test('v1.8.2 進入回合完成狀態後才開始 60 秒倒數，並同步公開截止時間',()=>{
  const {game,room,host}=setup();
  const before=Date.now();
  game.ask(room,'calc');
  assert.equal(room.phase,'answering');
  assert.equal(room.betweenExpiresAt,null);
  assert.equal(game.publicState(room,host.id).betweenExpiresAt,null);
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(room.phase,'between');
  assert.ok(room.betweenExpiresAt>=before+59_000);
  assert.ok(room.betweenExpiresAt<=Date.now()+60_000);
  assert.equal(game.publicState(room,host.id).betweenExpiresAt,room.betweenExpiresAt);
  assert.equal(game.publicState(room,host.id).currentPlayerId,host.id);
});

test('v1.8.2 完成回合倒數到期自動換人，真人不按換人也不會卡住',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'calc');
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  const original=room.betweenExpiresAt;
  let broadcasts=0;
  game.tick(()=>broadcasts++);
  assert.equal(broadcasts,0);
  assert.equal(room.currentPlayerId,host.id);
  assert.equal(room.betweenExpiresAt,original);
  room.betweenExpiresAt=Date.now()-1;
  game.tick(()=>broadcasts++);
  assert.equal(broadcasts,1);
  assert.equal(room.currentPlayerId,student.id);
  assert.equal(room.phase,'rolling');
  assert.equal(room.betweenExpiresAt,null);
  assert.ok(room.log.some(l=>l.text.includes('60 秒內未按換人')));
  game.tick(()=>broadcasts++);
  assert.equal(broadcasts,1,'不可重複自動換人');
});

test('v1.8.2 在 60 秒內手動換人會取消倒數，後續不會再跳過一位',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'calc');
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  game.nextTurn(room,host.id);
  assert.equal(room.currentPlayerId,student.id);
  assert.equal(room.betweenExpiresAt,null);
  game.tick(()=>{});
  assert.equal(room.currentPlayerId,student.id);
});

test('v1.8.2 未完成作答、購地或雙人對戰時，不應用 60 秒回合倒數強制換人',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'calc');
  room.betweenExpiresAt=Date.now()-1;
  game.tick(()=>{});
  assert.equal(room.phase,'answering');
  assert.equal(room.currentPlayerId,host.id);
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  game.ask(room,'purchase',{tileId:1});
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(room.phase,'buying');
  room.betweenExpiresAt=Date.now()-1;
  game.tick(()=>{});
  assert.equal(room.phase,'buying');
  assert.equal(room.currentPlayerId,host.id);
  game.decideBuy(room,host.id,false);
  game.beginDuel(room,student,host,BOARD[1]);
  assert.equal(room.phase,'duel');
  room.betweenExpiresAt=Date.now()-1;
  game.tick(()=>{});
  assert.equal(room.phase,'duel');
});

test('v1.8.2 機器人仍可自動結束回合，倒數逾時不影響機器人的速度',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('老師','capybara');
  const bot=game.addBot(room,host.id);
  game.start(room,host.id);
  game.nextTurn(room,host.id,true);
  game.ask(room,'calc');
  answerAndReveal(game,room,bot.id,chooseCorrect(room));
  assert.equal(room.phase,'between');
  assert.ok(room.betweenExpiresAt>Date.now()+50_000);
  advanceBot(game,room);
  assert.equal(room.currentPlayerId,host.id);
  assert.equal(room.betweenExpiresAt,null);
});


test('v1.9.0 監獄：踩到格子不立刻扣款，下一次輪到時要選服刑或保釋',()=>{
  const {game,room,host,student}=setup();
  game.land(room,host,BOARD[30]);
  assert.equal(room.phase,'between');
  assert.equal(host.jailed,true);
  assert.equal(host.cash,900);
  game.nextTurn(room,host.id);
  assert.equal(room.currentPlayerId,student.id);
  game.nextTurn(room,host.id,true);
  assert.equal(room.currentPlayerId,host.id);
  assert.equal(room.phase,'jail-choice');
  assert.ok(room.jailChoiceExpiresAt>Date.now());
  assert.equal(game.publicState(room,host.id).jailBail,80);
  game.decideJail(room,host.id,false);
  assert.equal(room.phase,'between');
  assert.equal(host.jailed,false);
  assert.equal(host.bailPurchaseBan,false);
  assert.equal(host.position,0,'服刑不移動');
});

test('v1.9.0 保釋：扣除 80 元，當回合不能買房；下回合限制解除',()=>{
  const {game,room,host,student}=setup();
  game.land(room,host,BOARD[30]);
  game.nextTurn(room,host.id);
  game.nextTurn(room,host.id,true);
  game.decideJail(room,host.id,true);
  assert.equal(room.phase,'rolling');
  assert.equal(host.cash,820);
  assert.equal(host.bailPurchaseBan,true);
  game.land(room,host,BOARD[1]);
  assert.equal(room.phase,'between');
  assert.equal(room.properties[1],undefined);
  assert.ok(room.log.some(x=>x.text.includes('前科限制')));
  game.nextTurn(room,host.id);
  assert.equal(host.bailPurchaseBan,false);
  game.nextTurn(room,host.id,true);
  game.land(room,host,BOARD[1]);
  assert.equal(room.phase,'answering');
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(room.phase,'buying');
});

test('v1.9.0 監獄保釋金不足時不得支付；逾時會自動選服刑',()=>{
  const {game,room,host}=setup();
  host.cash=60;
  game.land(room,host,BOARD[30]);
  game.nextTurn(room,host.id);
  game.nextTurn(room,host.id,true);
  assert.throws(()=>game.decideJail(room,host.id,true),GameError);
  room.jailChoiceExpiresAt=Date.now()-1;
  game.tick(()=>{});
  assert.equal(room.phase,'between');
  assert.equal(host.cash,60);
  assert.equal(host.jailed,false);
});

test('v1.9.0 均付：除踩到的人以外，其他玩家均分 120 元且總金錢守恆',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('房主','capybara');
  const {player:student}=game.join(room.code,'學生','🐈');
  const {player:third}=game.join(room.code,'第三位','🐕');
  game.start(room,host.id);
  const sumBefore=room.players.reduce((n,p)=>n+p.cash,0);
  game.land(room,host,BOARD[31]);
  assert.equal(room.phase,'between');
  assert.equal(host.cash,780);
  assert.equal(student.cash,960);
  assert.equal(third.cash,960);
  assert.equal(room.players.reduce((n,p)=>n+p.cash,0),sumBefore);
});

test('v1.9.0 均付不足會分配實際現金，付款者破產立即結算',()=>{
  const {game,room,host,student}=setup();
  host.cash=50;
  game.land(room,host,BOARD[31]);
  assert.equal(host.cash,0);
  assert.equal(student.cash,950);
  assert.equal(room.status,'finished');
  assert.equal(room.finishReason,'bankrupt');
  assert.equal(room.bankruptPlayerId,host.id);
  assert.equal(room.rankings.length,2);
});

test('v1.9.0 稅金、租金與保釋使任何玩家現金歸零時，立刻結算而非等待回合結束',()=>{
  const {game,room,host}=setup();
  host.cash=60;
  game.land(room,host,{type:'tax'});
  assert.equal(room.pending.type,'rescue');
  answerAndReveal(game,room,host.id,chooseWrong(room));
  assert.equal(room.status,'finished');
  assert.equal(room.phase,'finished');
  assert.equal(room.finishReason,'bankrupt');
  assert.ok(room.rankings.length>=2);
  assert.ok(room.log.some(x=>x.text.includes('宣告破產')));
  assert.throws(()=>game.nextTurn(room,host.id),GameError);
});

test('v1.9.0 題庫循環後第一題不能等於上一輪最後一題',()=>{
  const {game,room}=setup();
  const firstCycle=[];
  for(let i=0;i<BANK.purchase.length;i++)firstCycle.push(game.takeQuestion(room,'purchase').id);
  assert.equal(new Set(firstCycle).size,BANK.purchase.length);
  const next=game.takeQuestion(room,'purchase');
  assert.notEqual(next.id,firstCycle.at(-1));
  assert.equal(TOTAL,400);
  for(const [kind,items] of Object.entries(BANK)){
    assert.ok(items.length>=33,kind);
    assert.equal(new Set(items.map(x=>x.id)).size,items.length);
    for(const q of items)assert.equal(new Set([q.answer,...q.distractors]).size,q.distractors.length+1,q.id);
  }
});

test('v1.9.0 機器人監獄選擇可以自動進行，不會卡住真人回合',()=>{
  const game=new GameManager();
  const {room,player:host}=game.newRoom('房主','capybara');
  const bot=game.addBot(room,host.id);
  game.start(room,host.id);
  game.nextTurn(room,host.id,true);
  game.land(room,bot,BOARD[30]);
  assert.equal(bot.jailed,true);
  game.nextTurn(room,bot.id);
  game.nextTurn(room,host.id,true);
  assert.equal(room.currentPlayerId,bot.id);
  assert.equal(room.phase,'jail-choice');
  const previous=Math.random;Math.random=()=>0;
  try{advanceBot(game,room);}finally{Math.random=previous;}
  assert.equal(room.phase,'rolling');
  assert.equal(bot.cash,820);
  assert.equal(bot.bailPurchaseBan,true);
});

test('v2.2.0 兩組抽牌各 12 張，當局只有房內當回合玩家能抽',()=>{
  const {game,room,host,student}=setup();
  game.land(room,host,BOARD[4]);
  assert.equal(room.phase,'card-draw');
  assert.throws(()=>game.drawCard(room,student.id),GameError);
  const before=room.pending;
  const old=Math.random;Math.random=()=>0.999999;
  try{
    const card=game.drawCard(room,host.id);
    assert.equal(card.title,'彩虹寶藏');
    assert.equal(host.cash,1040);
    assert.equal(card.effect,'gain');
  }finally{Math.random=old;}
  assert.notEqual(room.pending,before);
  assert.equal(game.publicState(room,student.id).lastCard.title,'彩虹寶藏');
  assert.equal(room.status,'playing');
});
test('v2.2.0 全員轉帳卡不憑空創造金錢，低現金時仍會破產結算',()=>{
  const {game,room,host,student}=setup();
  const random=Math.random;const original=host.cash+student.cash;
  try{
    Math.random=()=>7/12+.001; // 機會卡：園遊會人氣王
    game.land(room,host,BOARD[4]);const gain=game.drawCard(room,host.id);
    assert.equal(gain.effect,'collect-all');
    assert.equal(host.cash,915);assert.equal(student.cash,885);
    assert.equal(host.cash+student.cash,original);
    game.nextTurn(room,host.id,true);
    room.currentPlayerId=host.id;
    Math.random=()=>9/12+.001; // 機會卡：溫暖分享日
    game.land(room,host,BOARD[4]);const give=game.drawCard(room,host.id);
    assert.equal(give.effect,'give-all');
    assert.equal(host.cash,905);assert.equal(student.cash,895);
    assert.equal(host.cash+student.cash,original);
    game.nextTurn(room,host.id,true);
    room.currentPlayerId=host.id;host.cash=10;host.bankrupt=false;
    game.land(room,host,BOARD[8]);
    Math.random=()=>8/12+.001; // 命運卡：公益捐款
    const donation=game.drawCard(room,host.id);
    assert.equal(donation.effect,'give-all');
    assert.equal(donation.amount,10);
    assert.equal(host.cash,0);
    assert.equal(room.finishReason,'bankrupt');
    assert.equal(room.status,'finished');
  }finally{Math.random=random;}
});
test('v2.2.0 租金保護券僅免收一次過路費，不觸發剪刀石頭布',()=>{
  const {game,room,host,student}=setup();
  const original=Math.random;Math.random=()=>8/12+.001; // chance 租金保護券
  try{
    game.land(room,host,BOARD[4]);
    const card=game.drawCard(room,host.id);
    assert.equal(card.effect,'rent-shield');
    assert.equal(host.rentShield,1);
    assert.equal(game.publicState(room,host.id).players.find(p=>p.id===host.id).rentShield,1);
    game.nextTurn(room,host.id,true);room.currentPlayerId=host.id;
    room.properties[1]=student.id;student.properties.push(1);
    const cash=host.cash;
    game.land(room,host,BOARD[1]);
    assert.equal(room.phase,'between');
    assert.equal(room.duel,null);
    assert.equal(host.cash,cash);
    assert.equal(host.rentShield,0);
    game.nextTurn(room,host.id,true);room.currentPlayerId=host.id;
    game.land(room,host,BOARD[1]);
    assert.ok(host.cash<cash,'再次踩到同一房產應正常收租');
  }finally{Math.random=original;}
});
test('v2.2.0 特殊命運牌可能讓玩家下一回合暫停，且重開局狀態歸零',()=>{
  const {game,room,host}=setup();
  const old=Math.random;Math.random=()=>9/12+.001; // fate 錯過冒險列車
  try{
    game.land(room,host,BOARD[8]);
    const card=game.drawCard(room,host.id);
    assert.equal(card.effect,'skip-turn');
    assert.equal(host.missedTurns,1);
    game.finishByHost(room,host.id);
    game.reset(room,host.id);
    assert.equal(host.missedTurns,0);
    assert.equal(host.rentShield,0);
    assert.equal(room.lastCard,null);
  }finally{Math.random=old;}
});

test('速率答題卡即使從救援或 Boss 題庫抽題，也只套用卡片本身的獎懲',()=>{
  for(const [random,kind,reward] of [[5/12+.001,'rescue',65],[10/12+.001,'boss',105]]){
    const {game,room,host}=setup();
    const old=Math.random;
    try{
      Math.random=()=>random;game.land(room,host,BOARD[8]);game.drawCard(room,host.id);
      assert.equal(room.pending.type,kind);
      answerAndReveal(game,room,host.id,chooseCorrect(room));
      assert.equal(host.cash,900+reward);
      assert.equal(room.phase,'between');
    }finally{Math.random=old;}
  }
});


// v3.0.1: real shared submissions, no artificial immediate reveal.
test('購地 20 秒逾時自動放棄，課堂時間到可正常結算',()=>{
  const {game,room,host}=setup();
  game.land(room,host,BOARD[1]);answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(room.phase,'buying');
  assert.ok(room.pending.expiresAt>Date.now()+19000);
  assert.equal(game.publicState(room,host.id).pending.expiresAt,room.pending.expiresAt);
  room.pending.expiresAt=Date.now()-1;room.endsAt=Date.now()-1;
  assert.throws(()=>game.decideBuy(room,host.id,true),GameError);
  game.tick(()=>{});
  assert.equal(room.status,'finished');assert.equal(host.cash,900);
  assert.equal(room.properties[1],undefined);
});
test('購地最低周轉金由伺服器強制執行，剛好剩 50 元允許買地',()=>{
  const {game,room,host}=setup();
  host.cash=140;game.land(room,host,BOARD[1]);
  assert.equal(room.phase,'between');assert.equal(host.cash,140);
  host.cash=190;game.land(room,host,BOARD[1]);answerAndReveal(game,room,host.id,chooseCorrect(room));
  assert.equal(room.phase,'buying');host.cash=189;
  assert.throws(()=>game.decideBuy(room,host.id,true),GameError);
  host.cash=190;game.decideBuy(room,host.id,true);
  assert.equal(host.cash,50);assert.equal(room.properties[1],host.id);assert.equal(room.status,'playing');
});
test('救援答對保留現金、房主取得完整租金且免猜拳；剛好夠付也能救援',()=>{
  for(const cash of [10,35]){
    const {game,room,host,student}=setup();
    room.properties[1]=host.id;host.properties.push(1);student.cash=cash;
    game.nextTurn(room,host.id,true);game.land(room,student,BOARD[1]);
    assert.equal(room.pending.type,'rescue');answerAndReveal(game,room,student.id,chooseCorrect(room));
    assert.equal(student.cash,cash);assert.equal(host.cash,935);
    assert.equal(room.status,'playing');assert.equal(room.phase,'between');assert.equal(room.duel,null);
  }
  const {game,room,host}=setup();host.cash=60;game.land(room,host,BOARD[18]);
  answerAndReveal(game,room,host.id,chooseCorrect(room));assert.equal(host.cash,50);assert.equal(room.status,'playing');
});
test('教師略過公式陷阱、救援、Boss 和抽牌題均不扣款、不發獎、不計分',()=>{
  for(const [kind,context] of [['scam',{}],['rescue',{cause:'tax',rent:60}],['boss',{}],['fate',{card:{title:'測試',success:80,fail:-80}}]]){
    const {game,room,host,student}=setup();
    game.ask(room,kind,context,{total:kind==='boss'?2:1});
    game.spectatorGuess(room,student.id,chooseCorrect(room));
    game.nextTurn(room,host.id,true);
    assert.equal(host.cash,900);assert.equal(student.cash,900);assert.equal(host.attempted,0);
    assert.equal(student.spectatorAttempted,0);assert.equal(host.missedTurns,0);
    assert.equal(room.phase,'rolling');assert.equal(room.currentPlayerId,student.id);
  }
});
test('共同作答：正式玩家先交卷，答案保密，觀戰者可晚交並取得一次獎勵',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'calc');const correct=chooseCorrect(room);const original=room.pending.expiresAt;
  game.answer(room,host.id,correct);
  assert.equal(room.phase,'answering');assert.equal(host.cash,900);
  assert.ok(room.pending.expiresAt<=original);assert.ok(room.pending.expiresAt<=Date.now()+20000);
  const state=game.publicState(room,student.id);
  assert.equal(state.pending.actorSubmitted,true);assert.equal(state.pending.question.correctIndex,undefined);
  assert.equal(state.pending.submitted,undefined);assert.equal(state.lastResult,null);
  assert.throws(()=>game.answer(room,host.id,correct),GameError);
  game.spectatorGuess(room,student.id,correct);
  assert.equal(room.phase,'between');assert.equal(host.cash,945);assert.equal(student.cash,910);
  assert.equal(student.spectatorCorrect,1);assert.equal(student.attempted,0);
  assert.throws(()=>game.spectatorGuess(room,student.id,correct),GameError);assert.equal(student.cash,910);
});
test('共同作答逾時仍保留正式玩家已提交答案；離線者不拖延，機器人不領獎金',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'calc');game.answer(room,host.id,chooseCorrect(room));
  room.pending.expiresAt=Date.now()-1;game.tick(()=>{});
  assert.equal(host.correct,1);assert.equal(host.cash,945);assert.equal(student.cash,900);assert.equal(room.phase,'between');
  game.ask(room,'calc');student.connected=false;game.answer(room,host.id,chooseCorrect(room));
  assert.equal(room.phase,'between');
  const g=new GameManager(),{room:rr,player:h}=g.newRoom('老師','capybara'),bot=g.addBot(rr,h.id);
  g.start(rr,h.id);g.ask(rr,'calc');g.spectatorGuess(rr,bot.id,chooseCorrect(rr));g.answer(rr,h.id,chooseCorrect(rr));
  assert.equal(rr.phase,'between');assert.equal(bot.cash,900);assert.equal(bot.spectatorCorrect,1);
});
test('共同作答不得延長原本截止時間，教師略過等待中題目亦免罰',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'scam');room.pending.expiresAt=Date.now()+5000;const original=room.pending.expiresAt;
  game.answer(room,host.id,chooseWrong(room));assert.equal(room.pending.expiresAt,original);
  game.nextTurn(room,host.id,true);assert.equal(host.cash,900);assert.equal(host.attempted,0);assert.equal(room.currentPlayerId,student.id);
});

test('v3.0.2 離線真人擲骰20秒後無罰換人，保留重連座位',()=>{
  const {game,room,host,student}=setup();
  game.nextTurn(room,host.id,true);
  student.connected=false;
  const cash=student.cash,attempted=student.attempted,position=student.position;
  game.tick(()=>{});
  assert.equal(room.currentPlayerId,student.id);
  assert.ok(game.publicState(room,host.id).offlineRollExpiresAt>Date.now());
  room.offlineRoll.expiresAt=Date.now()-1;
  game.tick(()=>{});
  assert.equal(room.currentPlayerId,host.id);
  assert.equal(room.phase,'rolling');
  assert.equal(student.cash,cash);
  assert.equal(student.attempted,attempted);
  assert.equal(student.position,position);
  assert.equal(game.findSession(room.code,student.token).player.id,student.id);
  assert.equal(game.publicState(room,host.id).offlineRollExpiresAt,null);
});
test('v3.0.2 擲骰離線者重連取消倒數，第二次離線重新計時',()=>{
  const {game,room,host,student}=setup();
  game.nextTurn(room,host.id,true);
  student.connected=false;game.tick(()=>{});
  room.offlineRoll.expiresAt=Date.now()-1;
  student.connected=true;game.tick(()=>{});
  assert.equal(room.currentPlayerId,student.id);
  assert.equal(room.offlineRoll,null);
  student.connected=false;game.tick(()=>{});
  assert.ok(room.offlineRoll.expiresAt>Date.now());
  assert.equal(room.currentPlayerId,student.id);
});
test('v3.0.2 教師離線擲骰亦可自動換人，結算後禁止略過',()=>{
  const {game,room,host,student}=setup();
  host.connected=false;game.tick(()=>{});
  room.offlineRoll.expiresAt=Date.now()-1;game.tick(()=>{});
  assert.equal(room.currentPlayerId,student.id);
  assert.equal(host.cash,900);
  game.finishByHost(room,host.id);
  assert.throws(()=>game.nextTurn(room,host.id,true),GameError);
});
test('v3.0.2 共同作答等待期間觀戰者離線即結算，未作答不扣款',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'calc');
  game.answer(room,host.id,chooseCorrect(room));
  assert.equal(room.phase,'answering');
  student.connected=false;game.tick(()=>{});
  assert.equal(room.phase,'between');
  assert.equal(host.correct,1);
  assert.equal(student.cash,900);
  assert.equal(student.spectatorAttempted,0);
});

test('v3.0.3 金流廣播由伺服器記錄實際收支與房產，房主及學生收到相同事件',()=>{
  const {game,room,host,student}=setup();
  assert.equal(game.publicState(room,host.id).economyEvents.length,0);
  forceDie(game,room,host.id,1);
  answerAndReveal(game,room,host.id,chooseCorrect(room));
  game.decideBuy(room,host.id,true);
  const event=room.economyEvents.at(-1);
  assert.equal(event.kind,'purchase');assert.equal(event.delta,-BOARD[1].price);
  assert.equal(event.property.name,BOARD[1].name);assert.equal(event.property.rent,BOARD[1].rent);
  assert.equal(event.balance,host.cash);
  assert.deepEqual(game.publicState(room,host.id).economyEvents,game.publicState(room,student.id).economyEvents);
  game.nextTurn(room,host.id);
  forceDie(game,room,student.id,1);
  const changes=room.economyEvents.slice(-2);
  assert.deepEqual(changes.map(e=>e.delta),[-BOARD[1].rent,BOARD[1].rent]);
  assert.deepEqual(changes.map(e=>e.kind),['loss','gain']);
  assert.notEqual(changes[0].id,changes[1].id);
});
test('v3.0.3 觀戰金流、起點及落點同次變動不可互相抵銷或漏掉',()=>{
  const {game,room,host,student}=setup();
  host.position=31;forceDie(game,room,host.id,3);
  game.spectatorGuess(room,student.id,chooseCorrect(room));
  game.answer(room,host.id,chooseCorrect(room));
  const events=room.economyEvents;
  assert.ok(events.some(e=>e.playerId===host.id&&e.delta===200&&e.reason==='經過起點'));
  assert.ok(events.some(e=>e.playerId===student.id&&e.delta===10));
  assert.ok(events.some(e=>e.playerId===host.id&&e.delta===50));
  assert.equal(new Set(events.map(e=>e.id)).size,events.length);
  game.finishByHost(room,host.id);
  assert.equal(game.publicState(room,student.id).economyEvents.length,events.length);
  game.reset(room,host.id);assert.equal(room.economyEvents.length,0);
});

test('v3.1.0 兩站共同修橋、選路後估時、進度保留、捷徑每人一次',()=>{
  const {game,room,host,student}=setup();
  host.position=6;game.land(room,host,BOARD[6]);
  assert.equal(room.pending.type,'bridge');assert.equal(room.bridge.goal,3);
  assert.throws(()=>game.spectatorGuess(room,student.id,0),GameError);
  const choice=room.pending.question.correctIndex;game.answer(room,host.id,choice);
  assert.ok(room.pending.estimate);assert.equal(room.bridge.progress,0);
  const guest=game.publicState(room,student.id);assert.equal(guest.pending.bridge.estimateReady,true);
  assert.equal(guest.pending.question.correctIndex,undefined);assert.equal(guest.pending.question.options.length,4);
  game.spectatorGuess(room,student.id,room.pending.estimate.correctIndex);
  assert.equal(room.bridge.progress,2);assert.equal(student.cash,910);assert.equal(room.phase,'between');
  game.nextTurn(room,host.id);student.position=25;game.land(room,student,BOARD[25]);
  game.answer(room,student.id,room.pending.question.correctIndex);
  game.spectatorGuess(room,host.id,(room.pending.estimate.correctIndex+1)%4);
  assert.equal(room.bridge.progress,3);assert.equal(room.bridge.last.unlocked,true);
  game.nextTurn(room,student.id);const cash=host.cash;
  game.useBridge(room,host.id);assert.equal(host.position,25);assert.equal(host.cash,cash);
  assert.equal(room.phase,'between');assert.equal(room.pending,null);assert.equal(room.bridge.used.length,1);
  game.nextTurn(room,host.id);game.useBridge(room,student.id);assert.equal(student.position,6);
  game.nextTurn(room,student.id);assert.throws(()=>game.useBridge(room,host.id),GameError);
  game.finishByHost(room,host.id);game.reset(room,host.id);assert.equal(room.bridge.progress,0);assert.equal(room.bridge.used.length,0);
});
test('v3.1.0 略過、逾時、觀戰答錯不虛增橋面，機器人不貢獻',()=>{
  const {game,room,host,student}=setup();
  game.ask(room,'bridge');game.answer(room,host.id,room.pending.question.correctIndex);
  game.nextTurn(room,host.id,true);assert.equal(room.bridge.progress,0);
  game.ask(room,'bridge');room.pending.expiresAt=Date.now()-1;game.tick(()=>{});
  assert.equal(room.bridge.progress,0);
  const g=new GameManager(),{room:r,player:h}=g.newRoom('教師','capybara'),bot=g.addBot(r,h.id);
  g.start(r,h.id);g.nextTurn(r,h.id,true);g.ask(r,'bridge');
  g.answer(r,bot.id,r.pending.question.correctIndex);g.spectatorGuess(r,h.id,(r.pending.estimate.correctIndex+1)%4);
  assert.equal(r.bridge.progress,0);
});
test('v3.1.0 24組路線計算及估時選項正確、無平手、無重複選項',()=>{
  const {CASES,estimate}=require('../bridge');assert.equal(CASES.length,24);
  assert.equal(CASES.filter(q=>q.answer==='甲方案').length,12);assert.equal(CASES.filter(q=>q.answer==='乙方案').length,12);assert.equal(new Set(CASES.map(q=>q.text)).size,24);
  for(const q of CASES){assert.notEqual(q.routes[0].count,q.routes[1].count);for(const [i,r] of q.routes.entries()){assert.equal(r.count,r.operation==='multiply'?r.first*r.second:r.first+r.second);const e=estimate(q,i);assert.equal(new Set(e.options).size,4);assert.equal(e.options[e.correctIndex],r.count+' 種');}}
});

test('v3.1.2 在線真人未擲骰30秒無罰換人，重連不誤跳',()=>{
  const {game,room,host,student}=setup();game.tick(()=>{});
  assert.ok(game.publicState(room,host.id).idleRollExpiresAt>=Date.now()+29000);
  room.idleRoll.expiresAt=Date.now()-1;game.tick(()=>{});
  assert.equal(room.currentPlayerId,student.id);assert.equal(host.cash,900);assert.equal(host.attempted,0);
  student.connected=false;game.tick(()=>{});assert.equal(room.idleRoll,null);
  assert.ok(room.offlineRoll.expiresAt>Date.now());
  student.connected=true;game.tick(()=>{});assert.equal(room.offlineRoll,null);
  assert.ok(room.idleRoll.expiresAt>Date.now());assert.equal(room.currentPlayerId,student.id);
});
test('v3.1.2 觀戰選項僅本人可見，揭曉後選項及正解屬於自己的題目',()=>{
  const {game,room,host,student}=setup();game.ask(room,'bridge');
  const q=room.pending.question;game.answer(room,host.id,q.correctIndex);
  const e=room.pending.estimate;const choice=(e.correctIndex+1)%4;
  game.spectatorGuess(room,student.id,choice);
  const actor=game.publicState(room,host.id),viewer=game.publicState(room,student.id);
  assert.equal(actor.lastResult.playerId,host.id);assert.equal(actor.lastPoll.myChoice,null);
  assert.equal(viewer.lastPoll.myChoice,choice);assert.equal(viewer.lastPoll.myCorrect,false);
  assert.equal(viewer.lastPoll.estimate.correctIndex,e.correctIndex);
  assert.equal(viewer.lastPoll.choices,undefined);assert.equal(viewer.lastPoll.byViewer,undefined);
  game.nextTurn(room,host.id);assert.equal(room.lastPoll,null);
});
test('v3.1.2 機器人抽牌及換人保留動畫閱讀時間',()=>{
  const game=new GameManager();const {room,player:h}=game.newRoom('老師','capybara');const bot=game.addBot(room,h.id);
  game.start(room,h.id);game.nextTurn(room,h.id,true);
  game.land(room,bot,BOARD[4]);assert.ok(game.botIntent(room).delayMs>=4000);
  room.pending=null;game.beginBetween(room);assert.ok(game.botIntent(room).delayMs>=5000);
});

test('U8 題庫400題無重複題幹、8種能力分類、沒有舊速率題',()=>{
 const all=Object.values(BANK).flat();assert.equal(new Set(all.map(q=>q.question)).size,400);assert.deepEqual(new Set(all.map(q=>q.skill)),new Set(Object.keys(SKILLS)));for(const q of all){assert.doesNotMatch(q.question,/速率|公里\/時|公尺\/分|候車/);assert.equal(q.distractors.length,q.type==='scam'?1:3);assert.ok(q.type==='scam'||/^\d+$/.test(q.answer));}
});
