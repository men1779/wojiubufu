// Shared Canvas renderer: real WeChat friend rows in the open-data context;
// a single local-player row in the Web preview. No mock users in shipped code.
export const LIMIT = 20;
const ROW_HEIGHT = 60;
const CHAMPION_EXTRA = 36;
const FOOTER = 22;
export function scrollLimit(height,count,period) {
  return Math.max(0, Math.min(LIMIT,count)*ROW_HEIGHT+(period==='month'&&count?CHAMPION_EXTRA:0)-(height-FOOTER));
}

export function rankRows(data, period, week, month) {
  return data.map((r, order) => {
    const kv = Object.fromEntries((r.KVDataList || []).map(k => [k.key, k.value]));
    const monthly = period === 'month';
    const value = kv.jcw_assets;
    const valid = value !== undefined && value !== '' && Number.isFinite(Number(value));
    const eligible = !monthly || (kv.jcw_month === month && valid);
    const score = monthly ? Math.max(0, Number(value)) : kv.jcw_week === week && valid ? Math.max(0, Number(value)) : 1000000;
    return { ...r, score, eligible, order };
  }).filter(r => r.eligible).sort((a,b) => b.score - a.score || a.order - b.order).slice(0, LIMIT);
}

function rounded(ctx,x,y,w,h,r,fill,stroke) {
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}
}
function star(ctx,x,y,r,fill) {
  ctx.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4-Math.PI/2,rr=i%2?r*.3:r;const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);}ctx.closePath();ctx.fillStyle=fill;ctx.fill();
}
function halo(ctx,x,y,rank,r,time) {
  const colors=[['#FFD34B','#B67B12'],['#D6EFFF','#6C9ABC'],['#EDBE94','#AF754A']][rank];
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle=colors[0];ctx.strokeStyle=colors[1];ctx.lineWidth=2;
  if(rank===0){
    const pulse=.5+.5*Math.sin(time/650);
    const glow=ctx.createRadialGradient(0,0,r-3,0,0,r+19);
    glow.addColorStop(0,'rgba(255,222,68,.95)');
    glow.addColorStop(.55,'rgba(255,192,18,'+(.45+pulse*.25)+')');
    glow.addColorStop(1,'rgba(255,192,18,0)');
    ctx.fillStyle=glow;ctx.fillRect(-r-20,-r-20,2*r+40,2*r+40);
    // Slow golden rays, a brilliant outer ring and orbiting white-gold stars.
    ctx.save();ctx.rotate(time/6500);ctx.fillStyle='#FFD653';
    ctx.beginPath();for(let i=0;i<32;i++){const a=i*Math.PI/16,rr=i%2?r+5:r+11+pulse*2;const px=Math.cos(a)*rr,py=Math.sin(a)*rr;if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);}ctx.closePath();ctx.fill();ctx.restore();
    ctx.shadowColor='#FFB000';ctx.shadowBlur=12+pulse*7;
    ctx.beginPath();ctx.arc(0,0,r+5,0,Math.PI*2);ctx.lineWidth=4;ctx.strokeStyle='#FFF9B2';ctx.stroke();
    ctx.shadowBlur=0;ctx.beginPath();ctx.arc(0,0,r+1,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle='#C48A0D';ctx.stroke();
    for(let i=0;i<3;i++){const a=time/1600+i*Math.PI*2/3;star(ctx,Math.cos(a)*(r+9),Math.sin(a)*(r+9),i===0?6:4,'#FFFFFF');}
    ctx.fillStyle='#FFD34B';ctx.strokeStyle='#AE700B';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(-12,-r+1);ctx.lineTo(-15,-r-10);ctx.lineTo(-5,-r-6);ctx.lineTo(0,-r-17);ctx.lineTo(5,-r-6);ctx.lineTo(15,-r-10);ctx.lineTo(12,-r+1);ctx.closePath();ctx.fill();ctx.stroke();
    star(ctx,0,-r-8,4,'#FFFFFF');
  } else {
    ctx.beginPath();ctx.arc(0,0,r+4,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(rank===1){star(ctx,-r-3,-r+3,5,'#7BAED4');star(ctx,r+2,-r+1,6,'#7BAED4');}
    else {
      // Use basic path curves: ellipse is absent in some WeChat contexts.
      // Throwing here also prevents the subsequent avatar requests from starting.
      for(const side of [-1,1])for(let i=0;i<3;i++){
        ctx.save();ctx.translate(side*(r+1),7-i*7);ctx.rotate(side*(.5+i*.15));
        ctx.beginPath();ctx.moveTo(0,-5);
        ctx.bezierCurveTo(4,-5,4,5,0,5);ctx.bezierCurveTo(-4,5,-4,-5,0,-5);
        ctx.closePath();ctx.fillStyle='#AF754A';ctx.fill();ctx.restore();
      }
    }
  }
  ctx.restore();
}
export function draw(ctx,w,h,rows,period,scroll=0,status='ready',time=Date.now()) {
  rows=rows.slice(0,LIMIT);
  const viewport=h-FOOTER,maxScroll=scrollLimit(h,rows.length,period);
  scroll=Math.max(0,Math.min(maxScroll,Number.isFinite(scroll)?scroll:0));
  ctx.save();ctx.clearRect(0,0,w,h);ctx.fillStyle='#FFF8DD';ctx.fillRect(0,0,w,h);
  ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='14px sans-serif';ctx.fillStyle='#6B5F3E';
  if(!rows.length){
    ctx.fillText(status==='loading'?'正在读取好友排行…':status==='error'?'好友排行读取失败':period==='month'?'本月暂无成绩':'暂无好友排行',w/2,h/2-18);
    ctx.font='12px sans-serif';ctx.fillText(status==='error'?'请关闭后重试':status==='loading'?'稍等片刻':period==='month'?'好友更新游戏并进入后显示':'好友进入游戏后，可再来查看',w/2,h/2+10);
  }
  ctx.save();ctx.beginPath();ctx.rect(0,0,w,viewport);ctx.clip();
  rows.forEach((r,rank)=>{
    const champion=period==='month'&&rank===0;
    const rowH=ROW_HEIGHT+(champion?CHAMPION_EXTRA:0);
    const y=rank*ROW_HEIGHT+(period==='month'&&rank>0?CHAMPION_EXTRA:0)-scroll,cy=y+rowH/2;
    if(y+rowH<0||y>viewport)return;
    const podium=period==='month'&&rank<3;
    rounded(ctx,2,y+3,w-4,rowH-6,9,r.own?'#E7F5DF':podium?['#FFF0B5','#EFF6FF','#FFF0E4'][rank]:'#FFFFFF',podium?['#D8AF35','#AEC5D9','#DBB292'][rank]:'#E9E0C8');
    ctx.textAlign='center';ctx.fillStyle=rank<3?['#AD7900','#697681','#A56538'][rank]:'#7E7255';ctx.font='bold 14px sans-serif';ctx.fillText(String(rank+1).padStart(2,'0'),17,cy);
    const ax=59,ar=champion?23:17;
    if(podium)halo(ctx,ax,cy+2,rank,ar,time);
    ctx.save();ctx.beginPath();ctx.arc(ax,cy+2,ar,0,Math.PI*2);ctx.clip();
    ctx.fillStyle=['#F9DA7F','#C9E3E4','#DAD2EB'][rank%3];ctx.fillRect(ax-ar,cy+2-ar,ar*2,ar*2);
    if(r.image)ctx.drawImage(r.image,ax-ar,cy+2-ar,ar*2,ar*2);
    else{ctx.fillStyle='#605744';ctx.font='bold 14px sans-serif';ctx.fillText(Array.from(r.nickname||'友')[0],ax,cy+2);}
    ctx.restore();
    ctx.font='13px sans-serif';ctx.fillStyle='#1F1A17';ctx.textAlign='left';
    const nameX=champion?99:88,available=Math.max(28,w-nameX-98);let name=r.nickname||'微信用户';const original=name;
    while(name.length&&ctx.measureText(name+(name===original?'':'…')).width>available)name=name.slice(0,-1);
    ctx.fillText(name+(name===original?'':'…'),nameX,cy-(podium?6:0));
    if(podium){ctx.font='10px sans-serif';ctx.fillStyle='#88734C';ctx.fillText(['金冠榜首','银辉榜眼','铜穗探花'][rank],nameX,cy+11);}
    ctx.textAlign='right';ctx.font='bold 13px sans-serif';ctx.fillStyle=period==='month'?'#B66313':'#1F1A17';
    let score=(r.score/10000).toFixed(2)+'万';
    if(ctx.measureText(score).width>87)ctx.font='bold 10px sans-serif';ctx.fillText(score,w-10,cy);
  });
  ctx.restore();
  if(maxScroll>0){
    const thumb=Math.max(24,viewport*viewport/(viewport+maxScroll));
    rounded(ctx,w-4,(viewport-thumb)*scroll/maxScroll,3,thumb,1.5,'#C49B38');
  }
  ctx.textAlign='center';ctx.fillStyle='#817451';ctx.font='11px sans-serif';
  if(rows.length)ctx.fillText(rows.length+' 位好友'+(maxScroll>0?(scroll>=maxScroll?' · 已到底部':' · 上下滑动查看'):''),w/2,h-10);
  ctx.restore();return scroll;
}
