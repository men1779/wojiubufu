import * as Board from './ranking.js';
const canvas=wx.getSharedCanvas(),ctx=canvas.getContext('2d');
let generation=0,view=null;
function draw(){
  if(!view)return;
  ctx.setTransform(canvas.width/view.width,0,0,canvas.height/view.height,0,0);
  // Cache the two sorted lists so the champion animation only redraws Canvas.
  if(!view.rows)view.rows={};
  const rows=view.rows[view.period]||(view.rows[view.period]=Board.rankRows(view.data,view.period,view.week,view.month));
  view.scroll=Board.draw(ctx,view.width,view.height,rows,view.period,view.scroll,view.status,view.time);
}
wx.onMessage(message=>{
  if(message.type==='hide'){generation++;view=null;return;}
  if(message.type==='period'&&view){view.period=message.period==='week'?'week':'month';view.scroll=0;draw();return;}
  if(message.type==='scroll'&&view){
    if(Number.isFinite(message.delta)){view.scroll+=message.delta;draw();}return;
  }
  if(message.type==='frame'&&view){
    // Only animate a visible monthly champion; never fetch cloud data per frame.
    if(view.period==='month'&&view.scroll<96&&view.status==='ready'){
      view.time=Number.isFinite(message.time)?message.time:Date.now();draw();
    }return;
  }
  if(message.type!=='show')return;
  const token=++generation;
  view={...message,period:message.period==='week'?'week':'month',data:[],scroll:0,time:Date.now(),status:'loading'};
  let selfAvatar='',selfName='';
  const identify=()=>{if(!view||token!==generation)return;view.data.forEach(r=>{r.own=!!selfAvatar&&!!selfName&&r.avatarUrl===selfAvatar&&r.nickname===selfName;});view.rows=null;draw();};
  draw();
  try{wx.getUserInfo({openIdList:['self'],success(res){if(token!==generation)return;const u=res.data&&res.data[0];if(u){selfAvatar=u.avatarUrl;selfName=u.nickName||u.nickname;identify();}},fail(){}});}catch(_){}
  const fail=err=>{if(token!==generation)return;view.status='error';console.warn('[排行] 好友数据读取失败',err&&err.errMsg||err&&err.message);draw();};
  try{wx.getFriendCloudStorage({keyList:['jcw_week','jcw_assets','jcw_month'],success(res){
    if(token!==generation)return;
    view.data=res.data||[];view.status='ready';identify();
    const wanted=new Set([...Board.rankRows(view.data,'week',view.week,view.month),...Board.rankRows(view.data,'month',view.week,view.month)].map(r=>r.avatarUrl));
    view.data.forEach(r=>{if(!r.avatarUrl||!wanted.has(r.avatarUrl))return;const im=wx.createImage();im.onload=()=>{if(token!==generation)return;r.image=im;view.rows=null;draw();};im.onerror=()=>{};im.src=r.avatarUrl;});
  },fail});}catch(err){fail(err);}
});
