'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {io:connect}=require('socket.io-client');
const {httpServer,io,games}=require('../server');

async function until(predicate,description){
  const deadline=Date.now()+6000;
  while(Date.now()<deadline){
    const result=predicate();
    if(result)return result;
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  throw new Error('等待逾時：'+description);
}
test('Socket.IO 實際師生連線：權限、觀戰保密、獎勵、離線換人與重連', {timeout:25000}, async t=>{
  const sockets=[];
  t.after(async()=>{
    for(const c of sockets)c.socket.disconnect();
    await new Promise(resolve=>io.close(resolve));
  });
  httpServer.listen(0,'127.0.0.1');
  await once(httpServer,'listening');
  const url='http://127.0.0.1:'+httpServer.address().port;
  async function client(){
    const socket=connect(url,{autoConnect:false,forceNew:true,reconnection:false,transports:['websocket']});
    const c={socket,state:null,send:(event,payload={})=>socket.timeout(3000).emitWithAck(event,payload)};
    sockets.push(c);
    socket.on('state',state=>{c.state=state;});
    const connected=once(socket,'connect');socket.connect();await connected;
    return c;
  }
  const [teacher,student,observer]=await Promise.all([client(),client(),client()]);
  const created=await teacher.send('create',{name:'測試教師',animal:'capybara'});
  assert.equal(created.ok,true);
  const {code,id:hostId}=created;
  const a=await student.send('join',{code,name:'測試學生甲',animal:'🐈'});
  const b=await observer.send('join',{code,name:'測試學生乙',animal:'🐕'});
  assert.equal(a.ok,true);assert.equal(b.ok,true);
  assert.equal((await student.send('start')).ok,false);
  assert.equal((await student.send('updateSettings',{money:600})).ok,false);
  assert.equal((await teacher.send('updateSettings',{money:900,questionSeconds:120})).ok,true);
  assert.equal((await teacher.send('start')).ok,true);
  await until(()=>observer.state?.phase==='rolling','三端開始');
  assert.equal(observer.state.players.length,3);
  assert.equal((await student.send('roll')).ok,false);
  const savedRandom=Math.random;
  try{Math.random=()=>0.2;assert.equal((await teacher.send('roll')).die,2);}
  finally{Math.random=savedRandom;}
  const room=games.get(code);
  await until(()=>student.state?.phase==='answering'&&observer.state?.phase==='answering','三端同題');
  const correct=room.pending.question.correctIndex;
  assert.equal(student.state.pending.question.id,observer.state.pending.question.id);
  for(const c of [teacher,student,observer]){
    assert.equal(Object.hasOwn(c.state.pending.question,'correctIndex'),false);
    assert.equal(Object.hasOwn(c.state.pending.question,'correctText'),false);
  }
  assert.equal((await student.send('answer',{index:correct})).ok,false);
  assert.equal((await teacher.send('answer',{index:correct})).ok,true);
  await until(()=>observer.state?.pending?.actorSubmitted,'共同作答等待');
  assert.equal(observer.state.lastResult,null);
  assert.equal((await student.send('spectatorGuess',{index:correct})).ok,true);
  assert.equal((await student.send('spectatorGuess',{index:correct})).ok,false);
  await until(()=>student.state?.spectatorPoll?.myChoice===correct,'本人選項');
  assert.equal(observer.state.spectatorPoll.myChoice,null);
  assert.equal((await observer.send('spectatorGuess',{index:(correct+1)%room.pending.question.options.length})).ok,true);
  await until(()=>student.state?.phase==='between'&&observer.state?.phase==='between','共同揭曉');
  assert.equal(student.state.players.find(p=>p.id===a.id).cash,910);
  assert.equal(student.state.players.find(p=>p.id===a.id).attempted,0);
  assert.equal(observer.state.players.find(p=>p.id===b.id).cash,900);
  assert.equal(student.state.lastPoll.myCorrect,true);
  assert.equal(observer.state.lastPoll.myCorrect,false);
  assert.deepEqual(teacher.state.economyEvents,student.state.economyEvents);
  assert.deepEqual(student.state.economyEvents,observer.state.economyEvents);
  assert.ok(observer.state.economyEvents.some(e=>e.playerId===a.id&&e.delta===10&&e.kind==='gain'));
  assert.ok(observer.state.economyEvents.some(e=>e.playerId===hostId&&e.delta===50));
  assert.equal((await teacher.send('next')).ok,true);
  await until(()=>observer.state.currentPlayerId===a.id,'輪到甲');
  student.socket.disconnect();
  await until(()=>observer.state?.offlineRollExpiresAt,'離線倒數');
  const resumed=await client();
  const resumeAck=await resumed.send('resume',{code,token:a.token});
  assert.equal(resumeAck.ok,true);assert.equal(resumeAck.id,a.id);
  await until(()=>room.offlineRoll===null,'重連取消倒數');
  assert.equal(room.currentPlayerId,a.id);
  resumed.socket.disconnect();
  await until(()=>room.offlineRoll?.playerId===a.id,'再次離線倒數');
  // 縮短測試時間；20秒邊界另由核心回歸測試驗證。
  room.offlineRoll.expiresAt=Date.now()-1;
  await until(()=>observer.state?.currentPlayerId===b.id,'伺服器逾時廣播換人');
  assert.equal(room.players.find(p=>p.id===a.id).cash,910);
  assert.equal((await observer.send('skip')).ok,false);
  assert.equal((await teacher.send('finish')).ok,true);
  await until(()=>observer.state?.status==='finished','全員結算');
  assert.equal((await teacher.send('skip')).ok,false);
  assert.equal((await observer.send('saveReflection',{text:'測試回饋'})).ok,true);
  await until(()=>teacher.state?.status==='finished','教師端結算');
  assert.equal((await fetch(url+'/health').then(r=>r.json())).questions,400);
  assert.equal((await fetch(url+'/api/client-version').then(r=>r.json())).version,'3.1.0');
});
