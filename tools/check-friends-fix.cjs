const fs=require('fs'),vm=require('vm'),assert=require('assert');
const raw=fs.readFileSync('game/openDataContext/ranking.js','utf8').replace(/export /g,'');
const Board=new Function(raw+';return {rankRows,draw};')();
const domain=fs.readFileSync('game/openDataContext/index.js','utf8').replace(/^\uFEFF/,'').replace(/^import .*$/m,''),main=fs.readFileSync('game/js/main.js','utf8');
function harness(){
 let receive,friend,user;const calls=[],images=[];
 const ctx=new Proxy({ellipse:undefined,createRadialGradient:()=>({addColorStop(){}}),measureText:s=>({width:s.length*7})},{get:(t,k)=>k in t?t[k]:(...args)=>calls.push({op:k,args,color:t.fillStyle})});
 const canvas={get width(){return 960},set width(v){throw Error('read-only canvas')},get height(){return 900},set height(v){throw Error('read-only canvas')},getContext:()=>ctx};
 vm.runInNewContext(domain,{Board,console:{warn(){}},wx:{getSharedCanvas:()=>canvas,onMessage:f=>receive=f,getUserInfo:o=>user=o,getFriendCloudStorage:o=>friend=o,createImage:()=>{const image={};images.push(image);return image;}}});
 return {calls,images,receive,friend:()=>friend,user:()=>user,text:()=>calls.filter(c=>c.op==='fillText').map(c=>c.args[0]),show:()=>receive({type:'show',width:320,height:300,period:'week',week:'w',month:'m'})};
}
const row=(nickname,cash,week,avatarUrl)=>({nickname,avatarUrl,KVDataList:[{key:'jcw_assets',value:String(cash)},{key:'jcw_week',value:week}]});
// Device context without ellipse: reaching bronze must not abort the cloud
// callback before any avatar requests are started (the reported phone symptom).
let bronze=harness();bronze.show();bronze.receive({type:'period',period:'month'});
const podium=['one','two','three'].map((name,i)=>{const r=row(name,3000000-i*100000,'w',name);r.KVDataList.push({key:'jcw_month',value:'m'});return r;});
assert.doesNotThrow(()=>bronze.friend().success({data:podium}));
assert.equal(bronze.images.length,3);assert(bronze.text().includes('three'));assert(bronze.text().includes('3 位好友'));
bronze.images.forEach(im=>im.onload());assert.equal(bronze.calls.filter(c=>c.op==='save').length,bronze.calls.filter(c=>c.op==='restore').length);
for(const period of ['week','month']){bronze.calls.length=0;bronze.receive({type:'period',period});assert.equal(bronze.calls.filter(c=>c.op==='drawImage').length,3);}
bronze.receive({type:'hide'});const closedCount=bronze.calls.length;bronze.images[0].onload();assert.equal(bronze.calls.length,closedCount);
let h=harness();h.show();assert.deepEqual(h.calls.find(c=>c.op==='setTransform').args,[3,0,0,3,0,0]);assert(h.text().includes('正在读取好友排行…'));h.friend().fail({errMsg:'test'});assert(h.text().includes('好友排行读取失败'));
h=harness();h.show();h.friend().success({data:[]});assert(h.text().includes('暂无好友排行'));
h=harness();h.show();h.user().success({data:[{avatarUrl:'self',nickName:'本人'}]});h.calls.length=0;
h.friend().success({data:[row('本人',1018600,'w','self'),row('好友甲',1200000,'w','a'),row('旧周',9999999,'old','b')]});
assert.deepEqual(h.text().filter(s=>/万$/.test(s)),['120.00万','101.86万','100.00万']);assert(h.calls.some(c=>c.color==='#E7F5DF'));
h=harness();h.show();const stale=h.friend();h.receive({type:'hide'});const count=h.calls.length;stale.success({data:[]});assert.equal(h.calls.length,count);h.show();stale.fail({errMsg:'stale'});assert(!h.text().includes('好友排行读取失败'));
// A tab switch while the request is in flight keeps the selected period.
h.receive({type:'period',period:'month'});h.friend().success({data:[row('旧版',999999,'w','')]});assert(h.text().includes('本月暂无成绩'));
const saveSrc=main.slice(main.indexOf('function saveWallet('),main.indexOf('\nsaveWallet();'));
const showSrc=main.slice(main.indexOf('function showFriends('),main.indexOf('\nlet gameClubOpening'));
const layoutSrc=main.slice(main.indexOf('function friendsLayout('),main.indexOf('function switchFriends('));
const upload=[],messages=[],dims=[];const canvas={set width(v){dims.push(['width',v])},set height(v){dims.push(['height',v])}};
const sandbox={W:390,H:844,TOP:89,wallet:{week:'w',month:'m'},modal:null,scr:{canvas:{width:1170}},P:{platformName:'wechat',saveData:()=>{}},Wal:{normalize:w=>w,rankData:()=>[]},wx:{setUserCloudStorage:o=>upload.push(o),getOpenDataContext:()=>({canvas,postMessage:m=>messages.push(m)})},console:{warn(){}}};
vm.createContext(sandbox);vm.runInContext(saveSrc+'\n'+showSrc+'\n'+layoutSrc,sandbox);sandbox.showFriends();assert.equal(messages.length,0);assert(sandbox.modal.loading);upload.pop().success();assert.deepEqual(dims,[['width',978],['height',1098]]);assert.equal(messages[0].period,'month');
sandbox.showFriends();sandbox.modal=null;upload.pop().success();assert.equal(messages.length,1);
sandbox.showFriends();upload.pop().fail({errMsg:'test'});assert.equal(messages.length,2);assert(!sandbox.modal.loading);
console.log('PASS: read-only shared canvas, DPR, loading/error/empty, sorting, self highlight, stale callbacks, tab race, upload sequencing and close-before-upload.');
