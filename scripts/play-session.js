'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {chromium}=require('playwright');
const live=process.env.PLAYTEST_URL;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,ms=25000){const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await delay(80);}throw Error('Timed out: '+label);}
async function run(){
  let server,browser;
  try{
    if(!live){server=require('../server');server.httpServer.listen(0,'127.0.0.1');await once(server.httpServer,'listening');}
    const url=live||'http://127.0.0.1:'+server.httpServer.address().port;
    browser=await chromium.launch({headless:true,args:['--no-sandbox']});
    const errors=[],clients=[];
    for(let i=0;i<3;i++){
      const context=await browser.newContext({viewport:i===0?{width:1440,height:900}:i===1?{width:390,height:844}:{width:1024,height:768},reducedMotion:'reduce'});
      const page=await context.newPage();const c={page,state:null,id:null};clients.push(c);
      page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
      page.on('websocket',ws=>ws.on('framereceived',({payload})=>{if(typeof payload!=='string'||!payload.startsWith('42'))return;try{const [event,state]=JSON.parse(payload.slice(2));if(event==='state')c.state=state;}catch{}}));
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
      await page.locator('#connection.online').waitFor({timeout:90000});
      await page.locator('#player-name').fill('QA體驗'+i);
      if(i===0){await page.locator('#create-btn').click();await page.locator('#lobby-screen').waitFor({timeout:60000});}
      else{await page.locator('#animal-picker .animal-option').nth(i).click();await page.locator('#room-code').fill(await clients[0].page.locator('#room-code-label').textContent());await page.locator('#join-btn').click();await page.locator('#lobby-screen').waitFor();}
      c.id=await page.evaluate(()=>JSON.parse(localStorage.getItem('decimal-monopoly-session')).id);
    }
    const host=clients[0];await host.page.locator('#round-select').selectOption('2');
    await until(()=>host.state?.settings?.rounds===2,'lobby settings sync');
    await host.page.locator('#start-btn').click();await until(()=>host.state?.status==='playing','start');
    const counts={};let actions=0;const seenRolls=new Set();let lastQuestion=null;
    async function click(c,selector){const loc=c.page.locator(selector).first();await loc.waitFor({state:'visible'});await loc.click({timeout:10000});}
    while(host.state?.status==='playing'&&actions++<180){
      const s=host.state,a=clients.find(c=>c.id===s.currentPlayerId);assert.ok(a,'current actor exists');
      const phase=s.phase;counts[phase]=(counts[phase]||0)+1;
      console.log('PLAY',actions,phase,'round',s.round,'actor',clients.indexOf(a),'question',s.pending?.question?.id||'-');
      if(s.lastRoll?.id)seenRolls.add(s.lastRoll.id);
      if(phase==='rolling')await click(a,'#roll-btn');
      else if(phase==='answering'){
        const q=s.pending,bridge=q.type==='bridge',pollId=s.spectatorPoll.id;
        const still=()=>host.state?.phase==='answering'&&host.state.spectatorPoll?.id===pollId;
        const actorReady=a.page.locator('#question-panel:not([hidden]) [data-choice]:not([disabled])');
        if(bridge&&!s.pending.actorSubmitted){
          await click(a,'#question-panel:not([hidden]) [data-choice]:not([disabled])');
          await until(()=>!still()||host.state.pending?.bridge?.estimateReady,'bridge route');
        }
        for(const c of clients.filter(c=>c!==a)){
          if(!still())break;
          const loc=c.page.locator('#question-panel:not([hidden]) [data-spectator-choice]:not([disabled])');
          await until(async()=>!still()||(c.state?.spectatorPoll?.id===pollId&&c.state.spectatorPoll.myChoice!=null)||await loc.count()>0,'spectator prompt');
          if(still()&&await loc.count())await loc.nth((actions+clients.indexOf(c))%await loc.count()).click();
          await until(()=>!still()||(c.state?.spectatorPoll?.id===pollId&&c.state.spectatorPoll.myChoice!=null),'spectator submission');
        }
        if(!bridge&&still()&&!host.state.pending.actorSubmitted){
          await actorReady.first().click({timeout:10000});
        }
        await until(()=>!still(),'question fully settled');
      }else if(phase==='buying')await click(a,'#buy-yes:not([disabled])');
      else if(phase==='card-draw')await click(a,'#draw-card-btn');
      else if(phase==='story')await click(a,'[data-story-choice]');
      else if(phase==='jail-choice')await click(a,'#jail-serve');
      else if(phase==='duel'){
        const d=s.duel;
        for(const [id,side,choice] of [[d.renterId,'renter',0],[d.ownerId,'owner',1]]){
          if(d.ready[side])continue;const c=clients.find(x=>x.id===id);await click(c,'[data-duel-choice="'+choice+'"]');
        }
      }else if(phase==='between')await click(a,'#next-btn');
      else throw Error('Unknown phase '+phase);
      const key=x=>JSON.stringify([x.status,x.phase,x.currentPlayerId,x.round,x.pending?.question?.id,x.pending?.actorSubmitted,x.spectatorPoll?.submitted,x.duel?.round,x.duel?.ready,x.lastResult?.at,x.lastRoll?.id]);
      if(phase==='duel')await until(()=>host.state?.phase!=='duel'||host.state.duel?.round!==s.duel.round,'duel fully settled');
      else if(phase!=='answering')await until(()=>key(host.state)!==key(s),'state transition '+phase);
    }
    assert.equal(host.state.status,'finished');assert.ok(seenRolls.size>=4||host.state.finishReason==='bankrupt','at least four genuine dice rolls unless valid bankruptcy');assert.ok(counts.answering,'at least one genuine question');
    await Promise.all(clients.map(c=>c.page.locator('#end-screen').waitFor({state:'visible'})));
    const rankings=host.state.rankings;assert.equal(rankings.length,3);assert.ok(rankings.every(r=>r.cash>=0&&r.score===r.cash+r.landValue));
    for(const c of clients)assert.equal(await c.page.locator('.end-row').count(),3);
    assert.deepEqual(errors,[]);
    console.log('PASS genuine full room session',JSON.stringify({target:live?'production':'local',rolls:seenRolls.size,rounds:host.state.round,counts,actions,rankings:rankings.map(r=>({score:r.score,attempted:r.attempted}))}));
    await click(host,'#restart-btn');await host.page.locator('#lobby-screen').waitFor();await click(host,'#leave-btn');await host.page.locator('#entry-screen').waitFor();
    console.log('PASS rematch and room cleanup');
  }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.io.close(r));}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
