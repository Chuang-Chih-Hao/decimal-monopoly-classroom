'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {chromium}=require('playwright');
const {httpServer,io,games}=require('../server');
async function run(){
  let browser;
  try{
    httpServer.listen(0,'127.0.0.1');await once(httpServer,'listening');
    const url='http://127.0.0.1:'+httpServer.address().port;
    browser=await chromium.launch({headless:true,args:['--no-sandbox']});
    const desktop=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
    const mobile=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const teacher=await desktop.newPage(),student=await mobile.newPage();
    const errors=[];
    for(const page of [teacher,student])page.on('pageerror',error=>errors.push(error.message));
    await Promise.all([teacher.goto(url),student.goto(url)]);
    await teacher.locator('#player-name').fill('驗收教師');
    await teacher.locator('#create-btn').click();
    await teacher.locator('#lobby-screen').waitFor({state:'visible'});
    const code=(await teacher.locator('#room-code-label').textContent()).trim();
    await student.locator('#player-name').fill('驗收學生');
    await student.locator('#animal-picker .animal-option').nth(1).click();
    await student.locator('#room-code').fill(code);
    await student.locator('#join-btn').click();
    await student.locator('#lobby-screen').waitFor({state:'visible'});
    await teacher.locator('#start-btn').click();
    await Promise.all([teacher.locator('#playing-screen').waitFor(),student.locator('#playing-screen').waitFor()]);
    async function verifyBoard(page,width,height){
      await page.setViewportSize({width,height});
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.waitForFunction(()=>{
        const board=document.getElementById('board'),wrap=document.getElementById('board-wrapper');
        const b=board.getBoundingClientRect(),w=wrap.getBoundingClientRect();
        return board.querySelectorAll('[data-tile-id]').length===32&&b.width>0&&
          b.width<=w.width+1&&b.height<=w.height+1&&b.left>=w.left-1&&b.right<=w.right+1&&
          b.top>=w.top-1&&b.bottom<=w.bottom+1&&Math.abs(b.width/b.height-1298/826)<.03;
      },null,{timeout:8000});
      const measured=await page.evaluate(()=>{
        const board=document.getElementById('board'),wrap=document.getElementById('board-wrapper');
        const b=board.getBoundingClientRect();
        const tiles=[...board.querySelectorAll('[data-tile-id]')];
        return {width:b.width,height:b.height,overflow:getComputedStyle(wrap).overflow,
          horizontal:document.documentElement.scrollWidth-document.documentElement.clientWidth,
          scrollX:wrap.scrollLeft,scrollY:wrap.scrollTop,
          contained:tiles.every(el=>{const r=el.getBoundingClientRect();return r.left>=b.left-2&&r.top>=b.top-2&&r.right<=b.right+2&&r.bottom<=b.bottom+2;})};
      });
      assert.equal(measured.overflow,'hidden');
      assert.ok(measured.horizontal<=2,JSON.stringify(measured));
      assert.equal(measured.scrollX,0);assert.equal(measured.scrollY,0);assert.ok(measured.contained,JSON.stringify(measured));
      console.log('PASS full 32-tile board',width+'×'+height,JSON.stringify(measured));
    }
    await verifyBoard(teacher,1440,900);await verifyBoard(teacher,1024,768);
    await verifyBoard(student,390,844);await verifyBoard(student,768,1024);
    await verifyBoard(student,844,390);await verifyBoard(student,320,568);
    await verifyBoard(teacher,1440,900);await verifyBoard(student,390,844);
    const room=games.get(code);
    const originalRandom=Math.random;
    // 一次與棋盤無關的伺服器廣播不得重建格子 DOM。
    await teacher.evaluate(()=>{window.__stableTile=document.querySelector('[data-tile-id="0"]');});
    for(const peer of io.sockets.sockets.values())peer.emit('state',games.publicState(room,peer.data.playerId));
    await teacher.waitForTimeout(200);
    assert.equal(await teacher.evaluate(()=>window.__stableTile===document.querySelector('[data-tile-id="0"]')),true);
    console.log('PASS board DOM stable across unchanged state broadcast');
    async function verifyRollBridge(open){
      await Promise.all([teacher,student].map(async page=>{
        const bridge=page.locator('.bridge-map-link');
        await page.waitForFunction(expected=>{const el=document.querySelector('.bridge-map-link');return el&&el.isConnected&&getComputedStyle(el).visibility==='visible'&&getComputedStyle(el).zIndex==='0'&&el.classList.contains('bridge-open')===expected;},open);
      }));
      // Capture even very short reduced-motion phases at the DOM mutation boundary.
      await Promise.all([teacher,student].map(page=>page.evaluate(()=>{
        window.__bridgeAudit?.observer.disconnect();
        const board=document.getElementById('board'),samples={dice:[],move:[],idle:[]};
        function capture(){
          const line=board.querySelector('.bridge-map-link');
          if(!line)return;
          const phase=board.querySelector('.dice-stage')?'dice':board.querySelector('.moving-pawn')?'move':!board.classList.contains('roll-animation-active')?'idle':null;
          if(phase)samples[phase].push({visibility:getComputedStyle(line).visibility,open:line.classList.contains('bridge-open')});
        }
        const observer=new MutationObserver(capture);
        observer.observe(board,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
        window.__bridgeAudit={observer,samples};capture();
      })));
      await teacher.locator('#roll-btn').click();
      await Promise.all([teacher,student].map(async page=>{
        await page.waitForFunction(()=>{
          const s=window.__bridgeAudit.samples;
          return s.dice.length&&s.move.length&&s.idle.length>1&&!document.getElementById('board').classList.contains('roll-animation-active');
        },null,{timeout:10000});
        const samples=await page.evaluate(()=>{const {observer,samples}=window.__bridgeAudit;observer.disconnect();return samples;});
        assert.ok(samples.dice.every(s=>s.visibility==='hidden'),'dice stage must hide bridge');
        assert.ok(samples.move.every(s=>s.visibility==='hidden'),'moving pawn must hide bridge');
        assert.equal(samples.idle.at(-1).visibility,'visible');
        assert.equal(samples.idle.at(-1).open,open);
      }));
      console.log('PASS '+(open?'open solid':'locked dashed')+' bridge hidden through dice and pawn movement, restored on both clients');
    }
    try{Math.random=()=>0;await verifyRollBridge(false);await teacher.locator('[data-choice]').first().waitFor();}
    finally{Math.random=originalRandom;}
    assert.equal(room.pending.type,'purchase');
    const correct=room.pending.question.correctIndex;
    await student.locator('[data-spectator-choice="'+correct+'"]').click();
    await teacher.locator('[data-choice="'+correct+'"]').click();
    await teacher.locator('#buy-yes').waitFor();
    const gainA=teacher.locator('#economy-overlay.effect-gain'),gainB=student.locator('#economy-overlay.effect-gain');
    await Promise.all([gainA.waitFor(),gainB.waitFor()]);
    for(const el of [gainA,gainB]){const content=await el.textContent();assert.ok(content.includes('驗收學生')&&content.includes('+$10'),content);}
    await teacher.locator('#buy-yes').click();
    for(const page of [teacher,student]){
      const overlay=page.locator('#economy-overlay.effect-purchase');
      await overlay.waitFor({timeout:10000});
      const content=await overlay.textContent();
      assert.ok(content.includes('驗收教師')&&content.includes('文具補給站')&&content.includes('−$140'),content);
      const cover=await overlay.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,w:innerWidth,h:innerHeight,pointer:getComputedStyle(el).pointerEvents};});
      assert.ok(Math.abs(cover.width-cover.w)<2&&Math.abs(cover.height-cover.h)<2);
      assert.equal(cover.pointer,'none');
    }
    console.log('PASS all clients see full-screen gain and property purchase');
    await teacher.locator('#next-btn').click();
    try{Math.random=()=>0;await student.locator('#roll-btn').click();await student.locator('#duel-panel').waitFor();}
    finally{Math.random=originalRandom;}
    for(const page of [teacher,student]){
      const overlay=page.locator('#economy-overlay.effect-mixed');await overlay.waitFor({timeout:10000});
      const content=await overlay.textContent();assert.ok(content.includes('驗收教師')&&content.includes('驗收學生')&&content.includes('+$35')&&content.includes('−$35'),content);
    }
    console.log('PASS synchronized rent transfer (both sides)');
    // 將測試房間切至轉乘站，真實瀏覽器提交選路、估時及接駁。
    room.duel=null;room.pending=null;room.poll=null;room.phase='rolling';room.currentPlayerId=room.players[0].id;room.turnIndex=0;room.players[0].position=5;
    for(const peer of io.sockets.sockets.values())peer.emit('state',games.publicState(room,peer.data.playerId));
    try{Math.random=()=>0;await teacher.locator('#roll-btn').click();await teacher.locator('[data-choice]').first().waitFor();}finally{Math.random=originalRandom;}
    assert.equal(room.pending.type,'bridge');
    await teacher.locator('[data-choice="'+room.pending.question.correctIndex+'"]').click();
    await Promise.all([teacher.locator('.bridge-journey').waitFor(),student.locator('.bridge-journey').waitFor()]);
    await student.locator('[data-spectator-choice]').first().waitFor();
    await student.locator('[data-spectator-choice="'+room.pending.estimate.correctIndex+'"]').click();
    await teacher.waitForFunction(()=>document.querySelector('#bridge-panel').textContent.includes('2 / 3'));
    await student.waitForFunction(()=>document.querySelector('#bridge-panel').textContent.includes('2 / 3'));
    room.bridge.progress=room.bridge.goal;room.phase='rolling';room.players[0].position=6;
    for(const peer of io.sockets.sockets.values())peer.emit('state',games.publicState(room,peer.data.playerId));
    await teacher.locator('#bridge-use-btn').click();
    await teacher.waitForFunction(()=>document.querySelector('#bridge-panel').textContent.includes('你已使用'));
    assert.equal(room.players[0].position,25);assert.equal(room.bridge.used.length,1);
    console.log('PASS browser cooperative bridge selection, estimate, shared progress and transfer');
    // 已開通實線也必須遵循相同圖層規則。
    room.phase='rolling';room.players[0].position=0;
    for(const peer of io.sockets.sockets.values())peer.emit('state',games.publicState(room,peer.data.playerId));
    await teacher.locator('#roll-btn').waitFor({state:'visible'});
    try{Math.random=()=>0;await verifyRollBridge(true);}finally{Math.random=originalRandom;}
    assert.deepEqual(errors,[]);
    console.log('PASS no browser JavaScript errors');
  }finally{
    if(browser)await browser.close();
    await new Promise(resolve=>io.close(resolve));
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
