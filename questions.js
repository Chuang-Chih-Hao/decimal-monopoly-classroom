'use strict';
// 南一 115 學年六上 U8 數量關係。原創情境，未複製教科書試題。
const SKILLS=Object.freeze({
 sum:{name:'和不變',tip:'一個加數增加多少，另一個加數減少同樣數量，和不變。'},
 difference:{name:'差不變',tip:'被減數與減數同加或同減相同的數，差不變。'},
 product:{name:'積不變',tip:'一個因數乘以某數，另一個因數除以同一非零數，積不變。'},
 quotient:{name:'商不變',tip:'被除數和除數同乘或同除以同一非零數，商不變。'},
 addition:{name:'加法原理',tip:'互斥的類別任選其中一個，各類選法數相加。'},
 multiplication:{name:'乘法原理',tip:'依序各選一項，各步選法數相乘；注意零不可放在最高位。'},
 mixed:{name:'加法與乘法混合',tip:'先算各種互斥方案內的搭配，再把方案數相加。'},
 pattern:{name:'數字與圖形規律',tip:'先觀察相鄰項或圖形增加多少，再找出第幾項與數量的關係。'}
});
const KINDS=['purchase','calc','discount','compare','scam','chest','chance','fate','boss','rescue'];
const BANK=Object.fromEntries(KINDS.map(k=>[k,[]]));
const modes={
 purchase:['sum','difference','product','quotient','addition','multiplication','mixed','digits','square','sequence'],
 calc:['sequence','square','triangle','growth'],
 discount:['sum','difference','product','quotient'],
 compare:['addition','multiplication','mixed','digits'],
 scam:['sum','difference','product','quotient','addition','multiplication','square','triangle'],
 chest:['square','triangle','sequence','growth','mixed'],
 chance:['sum','difference','product','quotient','addition','multiplication','mixed','digits','square','triangle'],
 fate:['addition','multiplication','mixed','digits','sum','difference','product','quotient','sequence','growth'],
 boss:['triangle','square','mixed','digits','product','quotient','growth','sequence','difference','multiplication'],
 rescue:['sum','difference','product','quotient','mixed','addition','multiplication','square','triangle','sequence']
};
const places=['文具店','園遊會','材料工坊','服飾店','鑑定所','寶箱密室','機會市集','命運商行','魔王城堡','救援中心'];
const names=['小貓','水豚','小狗','兔子','狐狸','貓熊','青蛙','企鵝','獅子','烏龜'];
const positive=(n)=>Number.isInteger(n)&&n>=0;
function make(mode,j,c){
 const a=12+j*2+c,b=5+j+c%4,d=2+j%3,f=2+j%2;
 const diagram=(shape,rows,extra={})=>({shape,rows,...extra});
 const out=(skill,text,value,steps,rows,shape,extra={},wrong=[])=>({skill,text,value,steps,diagram:diagram(shape,rows,extra),wrong});
 switch(mode){
 case 'sum':return out('sum','甲箱有 '+a+' 顆金幣，乙箱有 '+b+' 顆。甲箱拿出 '+d+' 顆全部放入乙箱，兩箱共有幾顆？',a+b,'('+a+' − '+d+') ＋ ('+b+' ＋ '+d+') ＝ '+(a+b),['甲箱：'+a+' 顆 → 減 '+d,'乙箱：'+b+' 顆 → 加 '+d,'總數：？'],'invariant',{},[a+b+d,a+b-d,a+b+2*d]);
 case 'difference':return out('difference','甲店有 '+a+' 份商品，乙店有 '+b+' 份，兩店都再進貨 '+d+' 份。甲店比乙店多幾份？',a-b,'('+a+' ＋ '+d+') − ('+b+' ＋ '+d+') ＝ '+(a-b),['甲店：'+a+' ＋ '+d,'乙店：'+b+' ＋ '+d,'相差：？'],'invariant',{},[a-b+d,a+b,a-b+2*d]);
 case 'product':{const n=3+j+c%3,m=(4+j%5)*f;return out('product','原有 '+n+' 箱材料，每箱 '+m+' 個。把箱數改成原本的 '+f+' 倍，每箱個數改成原本的 '+f+' 分之一，全部共有幾個？',n*m,n+' × '+m+' ＝ '+(n*f)+' × '+(m/f)+' ＝ '+(n*m),['箱數：'+n+' × '+f,'每箱：'+m+' ÷ '+f,'總個數：？'],'invariant',{},[n*m*f,n*m/f,n+m]);}
 case 'quotient':{const n=3+j+c%4,m=4+j%5,total=n*m;return out('quotient','原有 '+total+' 個零件，平均分給 '+n+' 位工人。零件和工人數都變成原本的 '+f+' 倍，每位工人能分到幾個？',m,'('+total+' × '+f+') ÷ ('+n+' × '+f+') ＝ '+total+' ÷ '+n+' ＝ '+m,['零件：'+total+' × '+f,'工人：'+n+' × '+f,'每人：？'],'invariant',{},[m*f,m+f,m-1]);}
 case 'addition':{const n=2+j+c%3,m=3+j%5;return out('addition','有 '+n+' 種果汁與 '+m+' 種茶，每人只能從兩類飲料中任選一種，共有幾種選法？',n+m,n+' ＋ '+m+' ＝ '+(n+m),['果汁：'+n+' 種','茶：'+m+' 種','任選其中一類'],'choices',{},[n*m,n+m+1,n+m-1]);}
 case 'multiplication':{const n=2+j+c%3,m=3+j%4;return out('multiplication','有 '+n+' 款上衣與 '+m+' 款褲子，各選一款，每種上衣都能配每種褲子，共有幾種搭配？',n*m,n+' × '+m+' ＝ '+(n*m),['上衣：'+n+' 款','褲子：'+m+' 款','各選一款'],'choices',{},[n+m,n*m+n,n*m-m]);}
 case 'mixed':{const n=2+j%5+c%2,m=3+j%4,k=2+j+c%3;return out('mixed','商店可選甲方案（'+n+' 種主餐搭 '+m+' 種飲料，各選一種），或乙方案（'+k+' 種單品任選一種）。只能選一種方案，共有幾種選法？',n*m+k,n+' × '+m+' ＋ '+k+' ＝ '+(n*m+k),['甲：'+n+' × '+m+' 種搭配','乙：'+k+' 種單品','甲或乙，不能同時選'],'choices',{},[n+m+k,n*m*k,n*m]);}
 case 'digits':{const n=3+j%4;const digits=Array.from({length:n},(_,i)=>i===0?0:((i+j+c-1)%9)+1);const odd=digits.filter(x=>x%2===1).length;const nonzero=n-1;const value=nonzero*(n-1);return out('multiplication','用數字 '+digits.join('、')+' 組成兩位數，每個數字不能重複使用。共有幾個不同的兩位數？',value,'十位不能選 0，有 '+nonzero+' 種；個位不可重複，有 '+(n-1)+' 種；'+nonzero+' × '+(n-1)+' ＝ '+value,['可用數字：'+digits.join('、'),'十位：不能是 0','個位：不得與十位相同'],'choices',{},[n*(n-1),nonzero+nonzero,n*n]);}
 case 'square':{const n=5+j+c%3;return out('pattern','空心正方形花片每邊排 '+n+' 片（含兩端角落），四個角各只算一次，需要幾片花片？',4*n-4,'四邊共 '+n+' × 4，四個角各重複一次，減 4，得到 '+(4*n-4),['每邊：'+n+' 片','四個角不可重複','總花片：？'],'pattern',{figure:'square',side:n},[4*n,4*n-8,n*n]);}
 case 'triangle':{const n=5+j+c%3;return out('pattern','空心三角形花片每邊排 '+n+' 片（含兩端角落），三個角各只算一次，需要幾片花片？',3*n-3,'三邊共 '+n+' × 3，三個角各重複一次，減 3，得到 '+(3*n-3),['每邊：'+n+' 片','三個角不可重複','總花片：？'],'pattern',{figure:'triangle',side:n},[3*n,3*n-6,n*n]);}
 case 'sequence':{const n=6+j%6,first=3+c+j,step=2+(j+c)%5,value=first+(n-1)*step;return out('pattern','店面裝飾數量依序為 '+[0,1,2,3].map(i=>first+i*step).join('、')+'，每次增加相同數量。第 '+n+' 次有幾個裝飾？',value,'每次增加 '+step+'，第 '+n+' 次＝'+first+' ＋ ('+n+' − 1) × '+step+' ＝ '+value,['前四次：'+[0,1,2,3].map(i=>first+i*step).join('、'),'第 '+n+' 次：？'],'pattern',{},[first+n*step,value-step,n*step]);}
 case 'growth':{const n=5+j%7+c%2;const start=4+j%4+Math.floor(j/7)*2,step=3+c%3;return out('pattern','第 1 個圖形用 '+start+' 根木棒，之後每個圖形都比前一個多 '+step+' 根。第 '+n+' 個圖形用幾根木棒？',start+(n-1)*step,start+' ＋ ('+n+' − 1) × '+step+' ＝ '+(start+(n-1)*step),['第1組：'+start+' 根','每多一組：增加 '+step+' 根','第'+n+'組：？'],'pattern',{},[start+n*step,n*step,start+(n-2)*step]);}
 default:throw Error(mode);
 }
}
const seenPrompts=new Set();
for(const [c,kind] of KINDS.entries())for(let i=0;i<40;i++){
 const list=modes[kind],mode=list[i%list.length],j=Math.floor(i/list.length);
 let index=j,q=make(mode,index,c);
 while(seenPrompts.has(q.text)){if(++index>j+160)throw Error('題型情境不足 '+mode);q=make(mode,index,c);}
 seenPrompts.add(q.text);
 const prefix=places[c]+'｜'+names[(i+c)%names.length]+'：';
 const tf=kind==='scam';
 const claim=q.value+((j+c)%2===0?0:1);
 const wrong=[...new Set([...q.wrong,q.value+1,q.value+2,q.value+3,q.value-1].filter(n=>positive(n)&&n!==q.value))].slice(0,3);
 const answer=tf?(claim===q.value?'正確':'錯誤'):String(q.value);
 BANK[kind].push({id:kind+'-'+(i+1),type:kind,question:prefix+q.text+(tf?' 有人回答 '+claim+'，這個答案正確嗎？':''),answer,distractors:tf?[answer==='正確'?'錯誤':'正確']:wrong.map(String),explanation:'解題步驟：'+q.steps+'。'+(tf?'因此敘述'+answer+'。':'')+'解題提醒：'+SKILLS[q.skill].tip,skill:q.skill,diagram:q.diagram});
}
const TOTAL=Object.values(BANK).reduce((n,q)=>n+q.length,0);
if(TOTAL!==400)throw Error('題庫數量不符');
module.exports={BANK,TOTAL,SKILLS};
