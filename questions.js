'use strict';
// 六年級速率：距離、時間、速率、單位換算與生活應用。
const SKILLS=Object.freeze({
 speed:{name:'速率計算',tip:'速率＝距離 ÷ 時間，先確認距離與時間的單位。'},
 distance:{name:'距離計算',tip:'距離＝速率 × 時間，時間單位須與速率相同。'},
 time:{name:'時間計算',tip:'時間＝距離 ÷ 速率，注意答案的時間單位。'},
 conversion:{name:'速率與時間單位換算',tip:'1 公里＝1000 公尺；1 小時＝60 分鐘＝3600 秒。'},
 compare:{name:'速率比較',tip:'先將速率換成同一單位，再比較數值。'},
 average:{name:'平均速率與多段行程',tip:'平均速率＝總距離 ÷ 總時間；若題目包含休息，總時間也包含休息。'}
});
const KINDS=['purchase','calc','discount','compare','scam','chest','chance','fate','boss','rescue'];
const BANK=Object.fromEntries(KINDS.map(k=>[k,[]]));
const modes={
 purchase:['distance','time','speed','distance','time'],
 calc:['speed','speed','time','speed','distance'],
 discount:['kmh','mmin','seconds','kmh','mmin'],
 compare:['compare','compareUnits','equalDistance','compare','compareUnits'],
 scam:['tf','concept','tf','concept','tf'],
 chest:['distance','time','kmh','concept','speed'],
 chance:['speed','distance','concept','time','tf'],
 fate:['time','wait','mmin','tf','compare'],
 boss:['average','wait','return','arrival','average'],
 rescue:['time','distance','arrival','speed','seconds']
};
const actors=['小貓','水豚','小狗','兔子','狐狸','貓熊','青蛙','企鵝','獅子','烏龜','倉鼠','貓頭鷹','小明','小華','小安','小美'];
const locations=['文具店','便利商店','森林書店','海洋樂園','咖啡館','水果市集','公園','學校','火車站','補給站','電影院','甜點店'];
const round=n=>Math.round((n+Number.EPSILON)*10)/10;
const fmt=n=>String(round(n));
const route=(icon,rows)=>({shape:'route',icon,rows});
const compare=(rows)=>({shape:'compare',icon:'🚲',rows});
const journey=(rows)=>({shape:'journey',icon:'🚌',rows});
const conversion=(rows)=>({shape:'conversion',icon:'⏱️',rows});
const fact=(rows)=>({shape:'concept',icon:'💡',rows});
function add(kind,text,answer,wrong,steps,skill,diagram){
 const options=[answer,...wrong];
 if(new Set(options).size!==options.length)throw Error('重複選項 '+kind+': '+text);
 BANK[kind].push({id:kind+'-'+(BANK[kind].length+1),type:kind,question:text,answer,distractors:wrong,explanation:'解題步驟：'+steps+'。解題提醒：'+SKILLS[skill].tip,skill,diagram});
}
function numeric(kind,text,value,unit,steps,skill,diagram){
 const correct=fmt(value);
 const candidates=[value*2,value/2,value+1,value+2,value+5,value-1,value+10,value/10].filter(n=>n>=0&&Number.isFinite(n)).map(fmt).filter(n=>n!==correct);
 const wrong=[...new Set(candidates)].slice(0,3);
 add(kind,text,correct+' '+unit,wrong.map(x=>x+' '+unit),steps,skill,diagram);
}
function create(kind,i){
 const c=KINDS.indexOf(kind),m=modes[kind][i%5],j=Math.floor(i/5);
 const who=actors[(i+c*3)%actors.length],place=locations[(j+c+i)%locations.length];
 const prefix=kind==='boss'?'終極速率挑戰：':kind==='rescue'?'緊急救援：':kind==='chest'?'寶箱密碼：':'';
 const label=prefix+who+'前往'+place+'，';
 const v=[4,5,6,8,10,12,15,20][(j+c)%8],t=[2,3,4,5][(i+c)%4],d=v*t;
 const h=[1,1.5,2,2.5,3,4,0.5,3.5][(j+c)%8],car=[20,24,30,36,40,48,50,60][(j+c)%8];
 const move=(a,b,c)=>route('🚲',[a,b,c]);
 if(['speed','distance','time'].includes(m)){
   const unitMode=(j+c)%3;
   const speed=unitMode===0?[12,15,16,18,20,24,30,36][(j+i+c)%8]:unitMode===1?[60,80,90,100,120,150,180,200][(j+i+c)%8]:[2,3,4,5,6,7,8,9][(j+i+c)%8];
   const duration=unitMode===0?[0.5,1,1.5,2][(i+c)%4]:unitMode===1?[2,3,4,5][(i+c)%4]:[5,6,8,10][(i+c)%4];
   const distance=round(speed*duration);
   const distUnit=unitMode===0?'公里':'公尺',timeUnit=['小時','分鐘','秒'][unitMode],speedUnit=distUnit+'/'+['時','分','秒'][unitMode];
   const action=unitMode===0?'騎車':unitMode===1?'沿路步行或慢跑':'跑步';
   const pict=unitMode===0?'🚲':'🏃';
   const desc=prefix+who+'前往'+place+'，'+action;
   const knownD='距離：'+distance+' '+distUnit,knownT='時間：'+duration+' '+timeUnit,knownV='速率：'+speed+' '+speedUnit;
   if(m==='speed')numeric(kind,desc+' '+distance+' '+distUnit+'，花了 '+duration+' '+timeUnit+'。平均速率是多少'+speedUnit+'？',speed,speedUnit,distance+' ÷ '+duration+' = '+speed+'（'+speedUnit+'）','speed',route(pict,[knownD,knownT,'速率：？']));
   if(m==='distance')numeric(kind,desc+'的速率是 '+speed+' '+speedUnit+'，持續 '+duration+' '+timeUnit+'。共行進多少'+distUnit+'？',distance,distUnit,speed+' × '+duration+' = '+distance+'（'+distUnit+'）','distance',route(pict,[knownV,knownT,'距離：？']));
   if(m==='time')numeric(kind,desc+' '+distance+' '+distUnit+'，速率為 '+speed+' '+speedUnit+'。需要多少'+timeUnit+'？',duration,timeUnit,distance+' ÷ '+speed+' = '+duration+'（'+timeUnit+'）','time',route(pict,[knownD,knownV,'時間：？']));
 }else if(m==='kmh'){
   const s=[3,6,9,12,15,18,24,30][j];const n=s*60;
   numeric(kind,label+'觀察車輛速率為 '+n+' 公尺/分。換算成公里/時是多少？',s*3.6,'公里/時',n+' × 60 ÷ 1000 = '+fmt(s*3.6)+'（公里/時）','conversion',conversion(['已知：'+n+' 公尺/分','1 小時＝60 分鐘','1 公里＝1000 公尺','公里/時：？']));
 }else if(m==='mmin'){
   const s=[6,9,12,18,24,30,36,48][j];
   numeric(kind,label+'自行車速率為 '+s+' 公里/時。換算為公尺/分是多少？',s*1000/60,'公尺/分',s+' × 1000 ÷ 60 = '+fmt(s*1000/60)+'（公尺/分）','conversion',conversion(['已知：'+s+' 公里/時','1 公里＝1000 公尺','1 小時＝60 分鐘','公尺/分：？']));
 }else if(m==='seconds'){
   const s=[2,3,4,5,6,8,10,12][j];
   if(j%2===0)numeric(kind,label+'跑步速率為 '+s+' 公尺/秒。換算成公尺/分是多少？',s*60,'公尺/分',s+' × 60 = '+s*60+'（公尺/分）','conversion',conversion(['已知：'+s+' 公尺/秒','1 分鐘＝60 秒','公尺/分：？']));
   else numeric(kind,label+'觀察交通工具的速率為 '+s+' 公尺/秒。換算成公里/時是多少？',s*3.6,'公里/時',s+' × 3600 ÷ 1000 = '+fmt(s*3.6)+'（公里/時）','conversion',conversion(['已知：'+s+' 公尺/秒','1 小時＝3600 秒','1 公里＝1000 公尺','公里/時：？']));
 }else if(m==='compare'||m==='compareUnits'||m==='equalDistance'){
   const a=6+j*2,b=a+2+(j%3)*2;const reverse=(i+c)%2===0;
   let rows,detail,steps,winner;
   if(m==='compare'){
     const x=reverse?b:a,y=reverse?a:b;
     rows=['甲：'+x+' 公里/時','乙：'+y+' 公里/時'];
     detail='甲車速率為 '+x+' 公里/時，乙車為 '+y+' 公里/時。哪一輛車較快？';
     winner=x>y?'甲車':'乙車';steps='同單位直接比較 '+x+' 和 '+y+'，'+winner+'較快';
   }else if(m==='compareUnits'){
     const x=[6,9,12,15,18,21,24,27][j],y=x*1000/60+(reverse?50:-50);
     rows=['甲：'+x+' 公里/時','乙：'+y+' 公尺/分'];
     detail='甲車速率 '+x+' 公里/時，乙車速率 '+y+' 公尺/分。哪一輛車較快？';
     winner=x*1000/60>y?'甲車':'乙車';steps='甲車 '+x+' × 1000 ÷ 60 = '+x*1000/60+' 公尺/分，與 '+y+' 比較，'+winner+'較快';
   }else{
     const x=reverse?2:3,y=reverse?3:2,n=12+j*6;
     rows=['甲：'+n+' 公里，'+x+' 小時','乙：'+n+' 公里，'+y+' 小時'];
     detail='甲乙兩車都行駛 '+n+' 公里，甲花 '+x+' 小時，乙花 '+y+' 小時。哪一輛車較快？';
     winner=x<y?'甲車':'乙車';steps='距離相同，所花時間越少，速率越快，所以'+winner+'較快';
   }
   add(kind,label+detail,winner,[winner==='甲車'?'乙車':'甲車','兩車一樣快','資料不足，無法比較'],steps,'compare',compare(rows));
 }else if(m==='tf'){
   const cases=[
    ['速率＝距離 ÷ 時間。',true,'speed','速率表示每單位時間行進的距離'],
    ['距離＝速率 ÷ 時間。',false,'distance','距離應是速率乘以時間'],
    ['時間＝距離 ÷ 速率。',true,'time','距離除以速率得到時間'],
    ['1 公里等於 100 公尺。',false,'conversion','1 公里＝1000 公尺'],
    ['1 小時等於 60 分鐘。',true,'conversion','1 小時＝60 分鐘'],
    ['距離相同時，所花時間較多的人速率較快。',false,'compare','距離相同，時間越少速率越快'],
    ['包含休息的平均速率須把休息時間計入總時間。',true,'average','平均速率用總距離除以全部經過時間'],
    ['不同速率單位可以不換算，直接比較數字。',false,'compare','必須先換成同一單位']
   ];
   const [statement,truth,skill,steps]=cases[(j+Math.floor((i%5)/2)+c)%cases.length];
   // 加入不同數字的應用判斷，避免同類是非題只有文字重複。
   const numerical=j%2===1;
   const claim=v+(truth?0:2);
   const txt=numerical?who+'騎車 '+d+' 公里，花 '+t+' 小時，平均速率是 '+claim+' 公里/時。':statement;
   const correct=numerical?claim===v:truth;
   add(kind,'是非題：'+label+'請判斷下列敘述是否正確。'+txt,correct?'正確':'錯誤',[correct?'錯誤':'正確'],numerical?d+' ÷ '+t+' = '+v+' 公里/時，敘述'+(correct?'正確':'錯誤'):steps,numerical?'speed':skill,numerical?move('距離：'+d+' 公里','時間：'+t+' 小時','判斷速率是否正確'):fact(['判斷敘述是否正確']));
 }else if(m==='concept'){
   const data=[
    ['已知路程和所花時間，應使用哪個算式求速率？','距離 ÷ 時間',['距離 × 時間','時間 ÷ 距離','距離 + 時間'],'speed'],
    ['知道速率與時間，要算行駛距離，應使用哪個算式？','速率 × 時間',['速率 ÷ 時間','時間 ÷ 速率','速率 + 時間'],'distance'],
    ['知道距離與速率，要求行駛時間，應使用哪個算式？','距離 ÷ 速率',['速率 ÷ 距離','距離 × 速率','距離 + 速率'],'time'],
    ['將公里換成公尺，應該如何計算？','乘以 1000',['除以 1000','乘以 60','除以 60'],'conversion'],
    ['兩車速率的單位不同，怎樣比較才正確？','先換成相同單位',['直接比較數字','只看距離','只看車輛大小'],'compare'],
    ['往返行程的平均速率應如何計算？','總距離 ÷ 總時間',['兩段速率直接相加','總時間 ÷ 總距離','只看去程速率'],'average'],
    ['將小時換成分鐘，應如何計算？','乘以 60',['除以 60','乘以 1000','除以 1000'],'conversion'],
    ['同一段路，走得越快代表什麼？','需要的時間越少',['需要的時間越多','距離變長','距離變短'],'compare']
   ];
   const [prompt,answer,wrong,skill]=data[(j+c+i)%data.length];
   add(kind,'觀念題：'+label+prompt,answer,wrong,SKILLS[skill].tip,skill,fact(['依題意選擇正確的關係或換算方法']));
 }else if(m==='average'||m==='wait'||m==='return'){
   const a=car,b=car+12;
   const t1=1,t2=1;
   let text,dist,total,rows;
   if(m==='average'){
     dist=a+b;total=t1+t2;
     text='先搭車行駛 '+a+' 公里，用 1 小時；再行駛 '+b+' 公里，用 1 小時。全程平均速率是多少公里/時？';
     rows=['第一段：'+a+' 公里／1 小時','第二段：'+b+' 公里／1 小時','平均速率：？'];
   }else if(m==='wait'){
     dist=car*2;total=2+0.5;
     text='搭車行駛 '+dist+' 公里，實際行車 2 小時，中途休息 0.5 小時。包含休息的平均速率是多少公里/時？';
     rows=['行車：'+dist+' 公里／2 小時','休息：0.5 小時','平均速率：？'];
   }else{
     const one=car;
     dist=one*2;total=3;
     text='去程 '+one+' 公里，花 1 小時；沿原路返回，花 2 小時。來回平均速率是多少公里/時？';
     rows=['去程：'+one+' 公里／1 小時','回程：'+one+' 公里／2 小時','來回平均速率：？'];
   }
   numeric(kind,label+text+' 答案四捨五入到小數點後一位。',dist/total,'公里/時','總距離＝'+dist+' 公里，總時間＝'+total+' 小時；'+dist+' ÷ '+total+' ≈ '+fmt(dist/total)+'（公里/時）','average',journey(rows));
 }else if(m==='arrival'){
   const dist=car*h,mins=h*60,extra=15+j*5;
   numeric(kind,label+'車程 '+dist+' 公里，速率 '+car+' 公里/時，另外等車 '+extra+' 分鐘。從開始等車到抵達，共需幾分鐘？',mins+extra,'分鐘',dist+' ÷ '+car+' = '+h+' 小時；'+h+' × 60 + '+extra+' = '+(mins+extra)+'（分鐘）','time',journey(['等車：'+extra+' 分鐘','行車距離：'+dist+' 公里','行車速率：'+car+' 公里/時','總時間：？']));
 }
}
for(const kind of KINDS)for(let i=0;i<40;i++)create(kind,i);
const TOTAL=Object.values(BANK).reduce((n,q)=>n+q.length,0);
if(TOTAL!==400)throw Error('題庫數量不符');
module.exports={BANK,TOTAL,SKILLS};
