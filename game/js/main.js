// 《我韭不服》30 个交易日版：界面绘制与游戏流程（Canvas 2D，无引擎）
import * as Wal from './wallet.js';
import * as G from './trade30.js';
import * as P from './platform.js';
import * as M from './media.js';
import * as Copy from './copy.js';
import * as Board from './ranking.js';

const scr = P.createScreen();
const ctx = scr.ctx;
const W = scr.width;
const H = scr.height;
const TOP = scr.top;
const COMPACT = H < 640;

// Use the space to the left of WeChat's capsule without entering the notch area.
const HEADER = (() => {
  if (P.platformName !== 'wechat') return null;
  try {
    const menu = wx.getMenuButtonBoundingClientRect();
    const info = wx.getSystemInfoSync();
    const safeTop = (info.safeArea && info.safeArea.top) || info.statusBarHeight || 0;
    const right = menu.left - 12;
    const top = Math.max(12, safeTop, menu.top + (menu.height - 44) / 2);
    if (Number.isFinite(top) && right >= 250 && right < W && top < TOP) return { top, right };
  } catch (_) {}
  return null;
})();

const C = {
  bg:'#FFF3C4', card:'#FFFFFF', up:'#F0483E', down:'#1E9E57',
  main:'#3DBE6B', mainDark:'#1F1A17', text:'#1F1A17', sub:'#6B5F3E',
  line:'#EFE6C8', gold:'#FFD84D', gray:'#8A7E5C', sky:'#4AA8FF',
  mask:'rgba(31,26,23,0.55)'
};
const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
const RISK_TIP = '本游戏仅为娱乐模拟，不构成任何投资建议，股市有风险';

let save = P.loadData('jcw_30d', { best: null, games: 0, sinceAd: 0 });

let wallet = Wal.normalize(P.loadData('jcw_wallet', null));
let settled = false, walletRoll = null, rankBasis = wallet.cash;
function saveWallet(onCloudComplete) {
  P.saveData('jcw_wallet', wallet);
  const done=()=>{if(onCloudComplete)onCloudComplete();};
  if (P.platformName === 'wechat') {
    try { wx.setUserCloudStorage({ KVDataList: Wal.rankData(wallet), success:done, fail(err) {
      console.warn('[排行] 资产上传失败',err&&err.errMsg);done();
    } }); } catch (err) { console.warn('[排行] 资产上传失败',err.message);done(); }
  } else done();
}
saveWallet();
function settleGame() {
  if (!game || settled) return;
  Wal.settle(wallet, G.assets(game), new Date(), rankBasis); settled = true; saveWallet();
}
function goHome() {
  settleGame(); wallet = Wal.normalize(wallet); saveWallet(); scene = 'home'; modal = null;
}
function refillWallet() {
  if (!Wal.canRefill(wallet)) return;
  watchAd(() => {
    const from = wallet.cash;
    if (Wal.refill(wallet)) { walletRoll = { from, t0: Date.now() }; saveWallet(); }
  });
}
function showFriends() {
  wallet = Wal.normalize(wallet);
  const view=modal = { type: 'friends', period: 'month', lastFrame: 0, domain: null, loading: P.platformName === 'wechat' };
  saveWallet(() => {
    if (P.platformName !== 'wechat' || modal !== view) return;
    try {
      const layout=friendsLayout(),domain=wx.getOpenDataContext(),width=layout.w-32,height=layout.listH;
      const pixelRatio=Math.max(1,Math.min(3,scr.canvas.width/W));
      // sharedCanvas dimensions are writable only in the main context.
      domain.canvas.width=Math.round(width*pixelRatio);
      domain.canvas.height=Math.round(height*pixelRatio);
      domain.postMessage({ type: 'show', period: view.period, month: wallet.month, week: wallet.week, width, height, pixelRatio });
      view.domain=domain;
    } catch (err) { console.warn('[排行] 开放数据域启动失败',err.message); }
    view.loading=false;
  });
}
let gameClubOpening = false;
function showGameClub() {
  if (gameClubOpening) return;
  if (typeof wx === 'undefined' || typeof wx.createPageManager !== 'function') {
    showToast('请更新微信后打开游戏圈');
    return;
  }
  gameClubOpening = true;
  P.openGameClub().catch(err => {
    console.warn('[游戏圈] 打开失败', err && (err.errMsg || err.message || err.errCode));
    showToast('游戏圈暂时打不开，请稍后重试');
  }).then(() => { gameClubOpening = false; });
}
let scene = 'home';
let game = null;
let modal = null;
let toast = null;
let buttons = [];
let layer = 0;
let grow = null; // 新 K 线生长动画 { t0 }
let flash = null; // 大事件闪屏 { t0, color, shake }
let revengeRound = false, radarPopAt = 0;
let taunt = null; // 判定反馈 { title, pct, detail, color, t0 }
let resultAt = 0;
const NEWS_DELAY = 900; // 先出盘后消息，0.9 秒后再长出第二天的 K 线

let titleFont = FONT;
M.loadTitleFont(name => { titleFont = '"'+name+'",'+FONT; });
const leeks = { happy:M.image('images/leek-happy.png'), sad:M.image('images/leek-cry.png'), cheer:M.image('images/leek-cheer.png') };
let soundOn = P.loadData('jcw_sound', true);
M.setSound(soundOn);
let pressed = null;
let wealth = null;
let chartRect = null;
function background() {
  ctx.fillStyle=C.bg; ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#F2DC8A'; ctx.beginPath();
  for(let x=9;x<W;x+=18) for(let y=9;y<H;y+=18) { ctx.moveTo(x+1.6,y); ctx.arc(x,y,1.6,0,Math.PI*2); }
  ctx.fill();
}
function title(s,x,y,size,color,align='center',outline=0) {
  ctx.font=size+'px '+titleFont; ctx.textAlign=align; ctx.textBaseline='middle';
  if(outline) {ctx.strokeStyle=C.text;ctx.lineWidth=outline;ctx.lineJoin='round';ctx.strokeText(s,x,y);}
  ctx.fillStyle=color; ctx.fillText(s,x,y);
}
function burst(x,y,r) {
  ctx.save(); ctx.translate(x,y); ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=C.gold;ctx.fill();ctx.save();ctx.clip();
  ctx.fillStyle='#FFE98C';
  for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-r*.16,-r);ctx.lineTo(r*.16,-r);ctx.closePath();ctx.fill();}
  ctx.restore();ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.strokeStyle=C.text;ctx.lineWidth=3;ctx.stroke();ctx.restore();
}
function tag(label,x,y,w,h,fill=C.card,color=C.text,angle=0,size=14) {
  ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(angle);box(-w/2,-h/2,w,h,Math.min(12,h/2),fill);text(label,0,0,size,color,'center',true);ctx.restore();
}
function coin(x,y,r=9) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='#FFC21A';ctx.fill();ctx.strokeStyle=C.text;ctx.lineWidth=2;ctx.stroke();
}
function moneyEffects() {
  if(!wealth) return;
  const t=(Date.now()-wealth.t0)/850;
  if(t<0) return;
  if(!wealth.sounded) {M.play(wealth.limit?'limit':wealth.delta>0?'gain':wealth.delta<0?'loss':'tap');wealth.sounded=true;}
  if(t>=1) return;
  const n=wealth.limit?12:wealth.delta>0?5:wealth.delta<0?2:0;
  for(let i=0;i<n;i++) {
    const q=Math.max(0,Math.min(1,(t-i*.025)/.7));
    ctx.save();ctx.globalAlpha=Math.min(1,(1-t)*5);
    if(wealth.delta<0){const x=W*.58+(i?1:-1)*q*W*.3,y=TOP+95-q*85;ctx.translate(x,y);ctx.rotate((i?1:-1)*q*.8);box(-17,-10,34,20,4,'#BFE8B0');text('¥',0,0,12,C.text,'center',true);}
    else if(wealth.limit){coin(25+(i*53)%(W-50),TOP+30+q*(H*.55),7);}
    else {const x=(1-q)*(W-75)+q*95+Math.sin(q*Math.PI)*(i-2)*14;const y=(1-q)*(chartRect?chartRect.y+chartRect.h*.4:H*.5)+q*(TOP+92)-Math.sin(q*Math.PI)*60;coin(x,y,7);}
    ctx.restore();
  }
  if(wealth.delta<0) text('嗖～',W*.76,TOP+54,14,C.down,'center',true);
}

// ---------- 绘制工具 ----------
function setFont(size, bold) {
  ctx.font = (bold ? 'bold ' : '') + size + 'px ' + FONT;
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  if (w <= 0 || h <= 0) return;
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
function box(x,y,w,h,r,fill,stroke) {
  r=Math.min(r,w/2,h/2);
  roundRect(x+4,y+4,w,h,r);ctx.fillStyle=C.text;ctx.fill();
  roundRect(x,y,w,h,r);ctx.fillStyle=fill||C.card;ctx.fill();
  ctx.strokeStyle=C.text;ctx.lineWidth=h<35?2.5:3;ctx.stroke();
}
function text(s, x, y, size, color, align, bold) {
  setFont(size, bold);
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrapLines(s, maxW, size, bold) {
  setFont(size, bold);
  const lines = [];
  let line = '';
  for (const ch of s) {
    if (ctx.measureText(line + ch).width > maxW && line) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}
function button(x,y,w,h,label,onPress,opt={}) {
  const disabled=!!opt.disabled, down=pressed&&pressed.x===x&&pressed.y===y;
  const dy=down?6:0,r=opt.radius||Math.min(20,h*.3);
  ctx.save();if(disabled)ctx.globalAlpha=.52;
  roundRect(x,y+6,w,h,r);ctx.fillStyle=C.text;ctx.fill();
  roundRect(x,y+dy,w,h,r);ctx.fillStyle=opt.bg||C.main;ctx.fill();ctx.strokeStyle=C.text;ctx.lineWidth=3;ctx.stroke();
  let fs=opt.size||20;ctx.font=fs+'px '+titleFont;
  while(fs>11&&ctx.measureText(label).width>w-14){fs--;ctx.font=fs+'px '+titleFont;}
  if(opt.icon) {
    ctx.save();ctx.translate(x+w/2,y+dy+h/2);ctx.strokeStyle=C.text;ctx.lineWidth=2.6;ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
    if(opt.icon==='home'){ctx.moveTo(-10,-1);ctx.lineTo(0,-9);ctx.lineTo(10,-1);ctx.moveTo(-8,-2);ctx.lineTo(-8,9);ctx.lineTo(8,9);ctx.lineTo(8,-2);ctx.moveTo(-2,9);ctx.lineTo(-2,3);ctx.lineTo(3,3);ctx.lineTo(3,9);}
    else {ctx.moveTo(-10,-3);ctx.lineTo(-5,-3);ctx.lineTo(1,-8);ctx.lineTo(1,8);ctx.lineTo(-5,3);ctx.lineTo(-10,3);ctx.closePath();if(soundOn){ctx.moveTo(5,-5);ctx.quadraticCurveTo(11,0,5,5);ctx.moveTo(8,-9);ctx.quadraticCurveTo(18,0,8,9);}else{ctx.moveTo(6,-4);ctx.lineTo(12,4);ctx.moveTo(12,-4);ctx.lineTo(6,4);}}
    ctx.stroke();ctx.restore();
  } else if(opt.toolTag==='今日已用完') {
    text(opt.tool,x+w/2,y+dy+14,14,C.text,'center',true);
    text('今日已用完',x+w/2,y+dy+32,10,C.sub,'center',true);
  } else if(opt.tool) {
    const tw=w*.36, tx=x+w-tw-5, nameW=w-tw-13;
    setFont(14,true);const nameSize=Math.min(14,14*nameW/ctx.measureText(opt.tool).width);
    text(opt.tool,x+5+nameW/2,y+dy+h/2,nameSize,C.text,'center',true);
    roundRect(tx,y+dy+h/2-10,tw,20,6);ctx.fillStyle=opt.bg===C.gold?C.card:'#EDE6FF';ctx.fill();text(opt.toolTag||'看视频',tx+tw/2,y+dy+h/2,Math.min(11,tw/4.2),opt.bg===C.gold?'#B7271F':'#5B3FC4','center',true);
  } else title(label,x+w/2,y+dy+h/2,fs,opt.color||C.card);
  ctx.restore();
  if(!disabled&&layer===(modal?1:0))buttons.push({x,y,w,h,onPress,label});
}
function pct(x, d) {
  return (x >= 0 ? '+' : '') + (x * 100).toFixed(d === undefined ? 2 : d) + '%';
}
function money(v) {
  return (v / 10000).toFixed(2) + '万';
}
function signColor(x) {
  if (x > 1e-9) return C.up;
  if (x < -1e-9) return C.down;
  return C.sub;
}
function showToast(s) {
  toast = { text: s, until: Date.now() + 1800 };
}
function drawRiskTip() {
  text(RISK_TIP, W / 2, H - 14, Math.min(11,(W-20)/RISK_TIP.length), C.sub, 'center',true);
}

function drawLeek(x,y,s,mood) {
  const im=leeks[mood]||leeks.happy;
  if(im.width)ctx.drawImage(im,x-100*s,y-120*s,200*s,240*s);
}

// ---------- 广告 ----------
P.setAdSimulator(
  (kind) =>
    new Promise((resolve) => {
      modal = { type: 'ad', kind, start: Date.now(), resolve, prev: modal };
    })
);
function watchAd(reward) {
  P.showRewarded().then((ok) => {
    if (ok) reward();
    else showToast('需要看完广告才能获得奖励');
  });
}

// ---------- 流程 ----------
function startGame() {
  settleGame();
  wallet = Wal.normalize(wallet); saveWallet();
  game = G.newGame(Math.random, Wal.stake(wallet)); settled = false;
  rankBasis = G.assets(game);
  revengeRound = false;radarPopAt=0;
  modal = null;
  grow = null;
  taunt = null;
  resultAt = 0;
  scene = 'play';
  wealth=null;
}

function doAction(action) {
  if (!game || game.over || grow) return;
  const beforeAssets = G.assets(game);
  const res = G.act(game, action);
  if (!res) return;
  grow = { t0: Date.now() + NEWS_DELAY, news: Date.now() };
  wealth={from:beforeAssets,to:G.assets(game),delta:res.pnl,t0:grow.t0,limit:res.dir==='limitUp'||res.dir==='boost'};
  // 判定反馈显示在 K 线卡内，右侧最新蜡烛保持可见。
  const ch = res.change;
  const title = Copy.displayText(res.taunt || (ch >= 0 ? '涨了' : '跌了'));
  const m = Math.abs(res.pnl)<1 ? '' : (res.pnl >= 0 ? '赚 ' : '亏 ') + money(Math.abs(res.pnl));
  taunt = { title, pct: '第' + res.day + '天 ' + pct(ch, 1), money: m, color: signColor(ch), t0: grow.t0 + 200 };
  // 涨停 / 跌停 / 连板 / 监管：闪屏 + 震动
  if (res.major) flash = { t0: grow.t0, color: res.dir === 'limitDown' || res.dir === 'reg' ? (res.dir === 'reg' ? '139,108,240' : '30,158,87') : '240,72,62', shake: res.dir === 'limitDown' || res.dir === 'reg' };
  if (res.against || res.pnl < 0) P.vibrate();
}

function finishAndLeave(next) {
  settleGame();
  const r = G.returnRate(game);
  if (save.best === null || r > save.best) save.best = r;
  save.games += 1;
  save.sinceAd += 1;
  P.saveData('jcw_30d', save);
  const go = () => {
    revengeRound=false;
    if(next==='rematch'){
      wallet = Wal.normalize(wallet); saveWallet();
      game=G.rematch(game, Math.random, Wal.stake(wallet));settled=false;revengeRound=true;
      rankBasis=G.assets(game);
      grow=null;taunt=null;flash=null;wealth=null;toast=null;modal=null;pressed=null;resultAt=0;radarPopAt=0;scene='play';
    } else if (next === 'again') startGame();
    else {
      goHome();
    }
  };
  if (next !== 'rematch' && save.games >= 2 && save.sinceAd >= 3) {
    save.sinceAd = 0;
    P.saveData('jcw_30d', save);
    P.showInterstitial().then(go);
  } else {
    go();
  }
}

// ---------- 首页 ----------
function drawHome() {
  background();
  const homeTop=HEADER?HEADER.top:TOP, soundX=HEADER?HEADER.right-44:W-68;
  const walletW=HEADER?soundX-36:222;
  const bw=Math.max(1,W-48),bx=24, bottom=H-66, sh=COMPACT?44:52, bh=COMPACT?56:70;
  const sy=bottom-sh, by=sy-18-bh;
  const hasClub=P.platformName==='wechat', auxGap=hasClub?10:12, auxW=(bw-auxGap*(hasClub?2:1))/(hasClub?3:2);
  const roll=walletRoll?Math.min(1,(Date.now()-walletRoll.t0)/650):1;
  const shown=walletRoll?walletRoll.from+(wallet.cash-walletRoll.from)*roll:wallet.cash;
  const walletText='我的资产 '+money(shown);setFont(15,true);
  const walletSize=Math.min(15,15*(walletW-28)/ctx.measureText(walletText).width);
  box(24,homeTop+6,walletW,32,16,C.card);text(walletText,38,homeTop+22,walletSize,C.text,'left',true);
  text('本周排名用 · 每周一重置',28,homeTop+53,11,C.sub,'left',true);
  button(soundX,homeTop,44,44,soundOn?'♪':'×',()=>{soundOn=!soundOn;M.setSound(soundOn);P.saveData('jcw_sound',soundOn);if(soundOn)M.play('tap');},{bg:C.card,color:C.text,size:26,radius:22,icon:'sound'});
  const logoY=homeTop+(COMPACT?78:132), logoSize=Math.min((W-55)/4.2,COMPACT?61:92*W/390);
  title('我韭不服',W/2+6,logoY+6,logoSize,C.main);
  title('我韭不服',W/2,logoY,logoSize,C.card,'center',4);
  const top=logoY+logoSize*.52+10, area=by-top-18-(Wal.canRefill(wallet)?58:0), scale=Math.max(0,Math.min((W-48)/342,area/380));
  ctx.save();ctx.translate(W/2-171*scale,top+Math.max(0,area-380*scale)*.4);ctx.scale(scale,scale);
  burst(171,200,150);drawLeek(171,222,1.05,'happy');
  ctx.save();ctx.translate(79,60);ctx.rotate(-.122);box(-67,-36,134,76,18,C.card);title('一买就跌',0,-12,22,C.text);title('一卖就涨？',0,16,22,C.text);ctx.restore();ctx.beginPath();ctx.moveTo(94,96);ctx.lineTo(125,100);ctx.lineTo(104,122);ctx.closePath();ctx.fillStyle=C.card;ctx.fill();ctx.strokeStyle=C.text;ctx.lineWidth=3;ctx.stroke();
  tag('涨停 +10%',232,118,108,36,C.up,C.card,.157,16);
  tag('跌停 -10%',216,262,110,36,C.down,C.card,-.14,16);
  tag('B',18,286,40,40,C.up,C.card,-.2,20);tag('S',50,236,34,34,C.down,C.card,.17,17);
  ctx.restore();
  if(Wal.canRefill(wallet))button(bx,by-58,bw,44,'看视频补回 100 万',refillWallet,{bg:C.gold,color:C.text,size:20});
  button(bx,by,bw,bh,'开始游戏',startGame,{size:32});
  button(bx,sy,auxW,sh,'段位说明',()=>modal={type:'ranks'},{bg:C.card,color:C.text,size:hasClub?17:19});
  button(bx+auxW+auxGap,sy,auxW,sh,'好友排行',showFriends,{bg:C.card,color:C.text,size:hasClub?17:19});
  if(hasClub)button(bx+2*(auxW+auxGap),sy,auxW,sh,'游戏圈',showGameClub,{bg:C.card,color:C.text,size:17,disabled:gameClubOpening});
  text('所有公司和股票均为虚构，资金仅为模拟数字',W/2,H-36,Math.min(11,(W-20)/24),C.sub,'center',true);
  drawRiskTip();
}

// ---------- K 线 ----------
function drawChart(x, y, w, h) {
  box(x, y, w, h, 20, C.card);
  const g = game;
  const n = Math.min(g.candles.length, 46);
  const start = g.candles.length - n;
  const growing = grow ? Math.min(1, (Date.now() - grow.t0) / 450) : 1;
  const hideNew = grow && growing <= 0; // 消息阶段：第二天的 K 线还没出来
  const list = g.candles.slice(start, hideNew ? g.candles.length - 1 : g.candles.length);
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of list) {
    lo = Math.min(lo, c.l);
    hi = Math.max(hi, c.h);
  }
  const padT = 26;
  const padB = 14;
  const plotH = h - padT - padB;
  const plotW = w - 58;
  const span = hi - lo || 1;
  const py = (v) => y + padT + plotH - ((v - lo) / span) * plotH;
  const step = plotW / n;
  const bodyW = Math.max(2, step * 0.62);

  // 网格和价格刻度
  ctx.strokeStyle = C.line;
  ctx.setLineDash([3,3]);
  ctx.lineWidth = 1;
  for (let k = 0; k <= 3; k++) {
    const v = lo + (span * k) / 3;
    const yy = py(v);
    ctx.beginPath();
    ctx.moveTo(x + 8, yy);
    ctx.lineTo(x + 8 + plotW, yy);
    ctx.stroke();
    text(v.toFixed(2), x + w - 8, yy, 10, C.gray, 'right');
  }
  ctx.setLineDash([]);
  // 开局分界线
  const startIdx = g.historyLen - start;
  if (startIdx > 0 && startIdx < n) {
    const sx = x + 8 + step * startIdx;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#b8c9bd';
    ctx.beginPath();
    ctx.moveTo(sx, y + padT - 6);
    ctx.lineTo(sx, y + h - padB);
    ctx.stroke();
    ctx.setLineDash([]);
    const newX = x + 8 + step * (n - 1);
    if (!(g.last && g.day > 0 && newX - sx < 70)) text('你入场', sx + 4, y + padT - 8, 10, C.gray, 'left');
  }
  // 标出“消息日”和“结果日”
  if (g.last && g.day > 0) {
    const newIdx = n - 1;
    const nx = x + 8 + step * newIdx;
    if (!hideNew) {
      ctx.fillStyle = 'rgba(242,169,0,0.16)';
      ctx.fillRect(nx, y + padT - 4, step, plotH + 8);
      text('第' + g.day + '天', Math.min(nx + step / 2, x + 8 + plotW - 18), y + padT - 12, 10, '#c47a00', 'center', true);
    }

  }
  list.forEach((c, i) => {
    const isNew = i === list.length - 1 && grow && !hideNew;
    const cx = x + 8 + step * i + step / 2;
    const col = c.c > c.o || (c.c === c.o && i > 0 && c.c >= list[i - 1].c) ? C.up : C.down;
    let o = c.o;
    let cl = c.c;
    let hh = c.h;
    let ll = c.l;
    if (isNew) {
      cl = o + (c.c - o) * growing;
      hh = Math.max(o, cl) + (c.h - Math.max(c.o, c.c)) * growing;
      ll = Math.min(o, cl) - (Math.min(c.o, c.c) - c.l) * growing;
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, py(hh));
    ctx.lineTo(cx, py(ll));
    ctx.stroke();
    const top = py(Math.max(o, cl));
    const bh = Math.max(c.o === c.c && c.h === c.l ? 3 : 1.5, py(Math.min(o, cl)) - top);
    ctx.fillStyle = col;
    ctx.fillRect(cx - bodyW / 2, top, bodyW, bh);
  });
  // 买卖点
  for (const m of g.marks) {
    const i = m.i - start;
    if (i < 0 || i >= list.length) continue;
    const c = list[i];
    const cx = x + 8 + step * i + step / 2;
    const isB = m.t === 'B';
    const yy = isB ? py(c.l) + 12 : py(c.h) - 12;
    ctx.fillStyle = isB ? C.up : C.down;
    ctx.beginPath();
    ctx.arc(cx, yy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle=C.text;ctx.lineWidth=2;ctx.stroke();
    text(m.t, cx, yy + 0.5, 10, '#ffffff', 'center', true);
  }
  // 成本线
  if (G.holding(g) && g.cost >= lo && g.cost <= hi) {
    const yy = py(g.cost);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = C.gold;
    ctx.beginPath();
    ctx.moveTo(x + 8, yy);
    ctx.lineTo(x + 8 + plotW, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    text('成本', x + 10, yy - 7, 10, '#c47a00', 'left', true);
  }
  // 最新价
  const last = list[list.length - 1];
  const prev = list[list.length - 2] || last;
  text(last.c.toFixed(2), x + 12, y + 14, 14, signColor(last.c - prev.c), 'left', true);
  text(pct(last.c / prev.c - 1), x + 70, y + 14, 12, signColor(last.c - prev.c), 'left', true);
}

// ---------- 对局 ----------
function drawPlay() {
  background();
  const header=revengeRound?null:HEADER, headerTop=header?header.top:TOP;
  const pad=16,cw=W-32,g=game,small=H-TOP<700;
  const playTop=Math.max(12,Math.min(headerTop,Math.max(12,H-420))),radarH=g.radar?50:0;
  const inset=14,ah=small?70:82,nh=small?64:80,bh=44;
  const newsOverhang=small?10:8, gapCount=g.radar?6:5;
  // Count visible edges (date tab and hard shadows) in the shared spacing budget.
  const fixedH=50+ah+4+newsOverhang+nh+4+4+50+bh+6+(g.radar?radarH+4:0);
  const room=H-22-playTop-fixedH;
  const preferredChartH=Math.max(170,Math.min(260,H*.34));
  const chartH=Math.max(60,Math.min(Math.max(preferredChartH,room-16*gapCount),room-8*gapCount));
  const gap=Math.max(0,(room-chartH)/gapCount);
  let y=playTop;
  const stockName=Copy.displayText(g.stock);
  const stockSize=Math.min(28,(header?header.right-pad-160:W-(revengeRound?238:184))/stockName.length);
  title(stockName,pad,y+22,stockSize,C.text,'left');
  tag('第 '+Math.min(g.day+(g.over?0:1),G.DAYS)+' / 30 天',pad+stockName.length*stockSize+8,y+8,revengeRound?94:100,28,C.text,C.gold,0,12);
  if(revengeRound)tag('复仇局',W-116,y+13,50,20,C.up,C.card,-.035,10);
  button(header?header.right-44:W-60,y,44,44,'⌂',goHome,{bg:C.card,color:C.text,size:30,radius:14,icon:'home'});
  y+=50+gap;
  box(pad,y,cw,ah,20,C.card);
  text('模拟资产',pad+inset,y+inset+(small?5:6),small?10:12,C.sub,'left',true);
  let assets=G.assets(g),roll=0;
  if(wealth){roll=Math.max(0,Math.min(1,(Date.now()-wealth.t0)/850));assets=wealth.from+(wealth.to-wealth.from)*(1-Math.pow(1-roll,3));}
  const numberSize=Math.min(small?26:34,(cw-120)/5.5)*(1+Math.sin(roll*Math.PI)*.06);
  title(money(assets),pad+inset,y+ah-inset-(small?13:17),numberSize,C.text,'left');
  const amountTarget={x:pad+inset+ctx.measureText(money(assets)).width/2,y:y+ah-inset-(small?13:17)};
  tag(G.holding(g)?'持仓中':'空仓',W-pad-inset-70,y+inset,70,small?18:22,C.gold,C.text,0,small?11:13);
  const rate=Math.abs(assets/g.start-1)<.00005?0:assets/g.start-1;
  text(pct(Number.isFinite(rate)?rate:G.returnRate(g)),W-pad-inset,y+ah-inset-(small?8:10),small?16:20,signColor(rate),'right',true);
  y+=ah+4+gap+newsOverhang;
  const last=g.last;
  box(pad,y,cw,nh,20,C.card);
  tag(last?'第 '+(last.day-1)+' 天盘后':'入场日盘后',pad+18,y-newsOverhang,100,small?14:18,C.sky,C.card,0,small?9:11);
  const msg=last?Copy.displayText(last.news):'盘后消息会出现在这里';
  let fs=small?12:15;setFont(fs,true);while(fs>10&&ctx.measureText(msg).width>cw-inset*2){fs--;setFont(fs,true);}
  text(msg,pad+inset,y+(small?17:28),fs,C.text,'left',true);
  const hy=y+nh-20, heat=last?(last.heat==null?50:last.heat):50;
  const mood=heat>=88?'散户抢筹':heat>=62?'散户想上车':heat>38?'散户观望':heat>12?'散户想跑':'散户割肉';
  text('😱',pad+inset,hy,16,C.down,'left',true);
  const hx=pad+49,hw=cw-195;
  const grad=ctx.createLinearGradient(hx,0,hx+hw,0);grad.addColorStop(0,C.down);grad.addColorStop(.5,C.gold);grad.addColorStop(1,C.up);
  roundRect(hx,hy-6,hw,12,6);ctx.fillStyle=grad;ctx.fill();ctx.strokeStyle=C.text;ctx.lineWidth=2;ctx.stroke();
  ctx.beginPath();ctx.arc(hx+hw*heat/100,hy,small?6:8,0,Math.PI*2);ctx.fillStyle=C.card;ctx.fill();ctx.lineWidth=3;ctx.stroke();
  text('🤑',hx+hw+8,hy,16,C.up,'left',true);roundRect(W-pad-inset-84,hy-11,84,22,8);ctx.fillStyle='#FFF3C4';ctx.fill();
  text(mood,W-pad-inset-42,hy,11,C.text,'center',true);
  y+=nh+4+gap;
  const ty=y+chartH+4+gap,radarY=ty+50+gap,by=radarY+(g.radar?radarH+4+gap:0);
  chartRect={x:pad,y,w:cw,h:chartH};
  drawChart(pad,y,cw,chartH);

  const t=taunt?(Date.now()-taunt.t0)/1000:-1;
  const popTime=.22,fadeAt=popTime+1.5,fadeTime=.3;
  if(taunt&&t>=fadeAt+fadeTime)taunt=null;
  if(taunt&&t>=0){
    const p=Math.min(1,t/popTime);
    const scale=1+.06*Math.sin(Math.PI*p);
    const angle=-Math.PI/60;
    const textX=pad+22,textY=y+chartH/2-12.5;
    // Reserve the rightmost six candle slots, including the white text outline.
    const candleCount=Math.min(g.candles.length,46),step=(cw-58)/candleCount;
    const safeRight=pad+8+step*(candleCount-6)-4;
    const textW=Math.max(1,(safeRight-textX)/1.06-5);
    const detail=taunt.pct+(taunt.money?'　'+taunt.money:'');
    setFont(22,true);
    const fs=Math.min(22,22*textW/Math.max(1,ctx.measureText(taunt.title).width));
    setFont(13,true);
    const ds=Math.min(13,13*textW/Math.max(1,ctx.measureText(detail).width));
    ctx.save();
    ctx.globalAlpha=t<=fadeAt?1:Math.max(0,1-(t-fadeAt)/fadeTime);
    ctx.translate(textX,textY);ctx.rotate(angle);ctx.scale(scale,scale);
    ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.lineJoin='round';
    ctx.fillStyle=taunt.color;
    const stickerText=(s,yy,size)=>{
      setFont(size,true);
      ctx.strokeStyle=C.text;ctx.lineWidth=6;ctx.strokeText(s,0,yy);
      ctx.strokeStyle='#ffffff';ctx.lineWidth=3;ctx.strokeText(s,0,yy);
      ctx.fillText(s,0,yy);
    };
    stickerText(taunt.title,0,fs);
    stickerText(detail,25,ds);
    const moneyLocalX=ctx.measureText(detail).width-ctx.measureText(taunt.money).width/2;
    ctx.restore();
    if(t<.6&&taunt.money){
      const q=Math.max(0,Math.min(1,t/.6)),ease=1-Math.pow(1-q,3);
      const fromX=textX+(moneyLocalX*Math.cos(angle)-25*Math.sin(angle))*scale;
      const fromY=textY+(moneyLocalX*Math.sin(angle)+25*Math.cos(angle))*scale;
      const flyX=fromX+(amountTarget.x-fromX)*ease;
      const flyY=fromY+(amountTarget.y-fromY)*ease-12*Math.sin(Math.PI*q);
      ctx.save();ctx.globalAlpha=Math.min(1,(1-q)*5);
      text(taunt.money,flyX,flyY,12,taunt.color,'center',true);
      ctx.restore();
    }
  }
  const half=(cw-12)/2,busy=g.over||!!grow;
  const canRegret=!!(g.snapshot&&!g.regretUsed&&g.last&&g.last.action!=='wait'&&!g.over&&!grow);
  const canBoost=G.canBoost(g)&&Wal.canBoostToday(wallet)&&!grow;
  const toolW=(cw-16)/3;
  button(pad,ty,toolW,44,'后悔药  看视频',()=>watchAd(()=>{G.regret(game);taunt=null;wealth=null;showToast('时光倒流！回到了操作之前');}),{bg:C.card,color:C.text,size:16,disabled:!canRegret,radius:14,tool:'后悔药'});
  button(pad+toolW+8,ty,toolW,44,'连板符  看视频',()=>watchAd(()=>{if(!Wal.canBoostToday(wallet)||!G.useBoost(game))return;Wal.noteBoost(wallet);saveWallet();showToast('连板符生效！接下来 '+G.BOOST_DAYS+' 天一字涨停');}),{bg:C.gold,color:C.text,size:16,disabled:!canBoost,radius:14,tool:'连板符',toolTag:Wal.canBoostToday(wallet)?'看视频':'今日已用完'});
  button(pad+2*(toolW+8),ty,toolW,44,'庄家雷达',()=>watchAd(()=>{
    if(G.useRadar(game))radarPopAt=Date.now();
  }),{bg:C.card,color:C.text,tool:'庄家雷达('+g.radarLeft+')',toolTag:'看视频',disabled:!G.canRadar(g)||!!grow,radius:14});
  if(g.boostDays>0)tag('连板符还剩 '+g.boostDays+' 天',W-pad-126,ty-6,126,14,C.gold,C.text,0,9);
  if(g.radar){
    const advice=g.radar.watching?'📡 庄家盯着你！今天别动，动了大概率反着走':G.holding(g)?'📡 庄家打盹了！今天卖出，大概率不会卖飞':'📡 庄家打盹了！今天买入，大概率顺着你涨';
    const q=Math.min(1,Math.max(0,(Date.now()-radarPopAt)/220)),s=1+.025*Math.sin(q*Math.PI);
    ctx.save();ctx.translate(W/2,radarY+radarH/2);ctx.scale(s,s);
    box(-cw/2,-radarH/2,cw,radarH,10,g.radar.watching?'#EEE4FF':'#DCEFFF');
    const [heading,action]=advice.split('！'),ink=g.radar.watching?'#452477':'#173E65';
    text(heading+'！',0,-10,15,ink,'center',true);
    setFont(13,true);const adviceSize=Math.min(13,13*(cw-20)/ctx.measureText(action).width);
    text(action,0,11,adviceSize,ink,'center',true);ctx.restore();
  }
  button(pad,by,half,bh,G.holding(g)?'卖出（全仓）':'买入（全仓）',()=>doAction(G.holding(g)?'sell':'buy'),{bg:G.holding(g)?C.down:C.up,size:24,disabled:busy});
  button(pad+half+12,by,half,bh,G.holding(g)?'继续持有':'观望一天',()=>doAction('wait'),{bg:C.sky,size:24,disabled:busy});
  moneyEffects();drawRiskTip();
  if(grow&&Date.now()-grow.t0>450)grow=null;
  if(g.over&&!grow){revengeRound=false;if(!resultAt)resultAt=Date.now()+1400;if(Date.now()>=resultAt){scene='result';resultAt=0;}}
}

// ---------- 结算 ----------
function drawResult() {
  settleGame();
  background();
  const g=game,rate=G.returnRate(g),rank=G.rankOf(rate),st=g.stats;
  const bx=20,bw=W-40,revive=g.reason==='out'&&!g.revived,revenge=rate<0||g.reason==='out',refill=Wal.canRefill(wallet);
  const tight=COMPACT&&refill&&revive;
  const sh=COMPACT?44:52,bh=tight?46:COMPACT?54:70;
  const sy=H-34-sh,by=sy-(tight?12:18)-bh,refillY=by-(refill?(tight?52:58):0),revengeY=refillY-(revenge?(tight?52:58):0),ry=revengeY-(revive?(tight?52:58):0);
  const k=Math.min((W-70)/224,(ry-TOP-142)/472);
  let y=TOP+(tight?10:20);
  title(g.reason==='out'?'被迫离场啦':'30 天收盘啦',W/2,y,Math.max(22,30*k),C.text);
  y+=24*k;
  const r=112*k;burst(W/2,y+r,r);
  drawLeek(W/2,y+r,.85*k,rate<0?'sad':'cheer');
  for(const [dx,dy,rr] of [[-102,-60,11],[102,-40,9],[-110,60,8],[106,70,12]])coin(W/2+dx*k,y+r+dy*k,rr*k);
  for(let i=0;i<4;i++){ctx.save();ctx.translate(W/2+(i%2?90:-90)*k,y+r+(i<2?-90:15)*k);ctx.rotate(i*.6);ctx.fillStyle=[C.up,C.sky,C.main,'#8B6CF0'][i];ctx.fillRect(-6,-3,12,6);ctx.strokeStyle=C.text;ctx.lineWidth=2;ctx.strokeRect(-6,-3,12,6);ctx.restore();}
  y+=r*2;
  ctx.save();ctx.translate(W/2,y);ctx.rotate(-.052);const rw=Math.min(bw-30,rank.name.length*36*k+50);box(-rw/2,-24*k,rw,48*k,16,C.up);title(rank.name,0,0,36*k,C.card);ctx.restore();
  y+=Math.max(24,44*k);
  text(Copy.displayText(g.stock)+' · '+(g.reason==='out'?g.day+' 天收益':'30 天收益'),W/2,y,Math.max(11,13*k),C.sub,'center',true);
  const rateSize=Math.max(32,66*k);
  y+=Math.max(11,13*k)/2+8+rateSize/2;title(pct(rate,1),W/2,y,rateSize,signColor(rate),'center',2);
  y+=rateSize/2+16;text('带走 '+money(G.assets(g))+'，钱包已更新',W/2,y,12,C.text,'center',true);
  const descH=Math.max(22,26*k),descW=Math.max(160,210*k);
  y+=12+descH/2;tag(Copy.resultComment(rank),W/2-descW/2,y-descH/2,descW,descH,C.card,C.text,-.026,Math.max(11,12*k));
  y+=descH/2+12;
  const sw=(bw-20)/3,statH=Math.max(36,60*k);
  for(const [i,num,label,col] of [[0,st.trades,'买卖',C.text],[1,st.against,'被反着走',C.down],[2,st.limitUp,'遇到涨停',C.up]]){
    const x=bx+i*(sw+10);box(x,y,sw,statH,16,C.card);title(num+' 次',x+sw/2,y+statH*.34,Math.max(16,26*k),col);text(label,x+sw/2,y+statH*.77,11,C.sub,'center',true);
  }
  // Preserve the remaining original statistics and their exact meaning.
  text('反向 '+(st.trades?Math.round(st.against/st.trades*100):0)+'% · 跌停 '+st.limitDown+' 次 · 窗口指导 '+st.reg+' 次',W/2,y+statH+16,11,C.sub,'center',true);
  if(revive)button(bx,ry,bw,46,'看广告复活：资产补到 80 万继续',()=>watchAd(()=>{G.revive(game);rankBasis=G.assets(game);settled=false;wealth=null;scene=game.over?'result':'play';}),{bg:C.gold,color:C.text,size:15});
  if(revenge){button(bx,revengeY,bw,44,'复仇局：同一只股票再打一次',()=>watchAd(()=>finishAndLeave('rematch')),{bg:C.gold,color:C.text,size:Math.min(19,(bw-18)/14)});tag('看视频',W-78,revengeY-10,50,18,C.card,C.text,.06,10);}
  if(refill)button(bx,refillY,bw,44,'看视频补回 100 万',refillWallet,{bg:C.gold,color:C.text,size:20});
  button(bx,by,bw,bh,'再来一局',()=>finishAndLeave('again'),{size:30});
  tag('免费',W-74,by-13,43,22,C.gold,C.text,.1,12);
  const half=(bw-12)/2;
  button(bx,sy,half,sh,'晒战绩',()=>{const msg='我炒'+Copy.displayText(g.stock)+' 30 天收益'+pct(rate,1)+'，交易'+st.trades+'次被反着走'+st.against+'次，段位【'+rank.name+'】';if(!P.share(msg))showToast('预览模式下无法分享');},{bg:C.gold,color:C.text,size:19});
  button(bx+half+12,sy,half,sh,'回首页',()=>finishAndLeave('home'),{bg:C.card,color:C.text,size:19});
  drawRiskTip();
}

// ---------- 弹窗 ----------
function panel(h) {
  ctx.fillStyle = C.mask;
  ctx.fillRect(0, 0, W, H);
  const w = Math.min(W - 40, 340);
  const x = (W - w) / 2;
  const y = Math.max(TOP, (H - h) / 2);
  box(x, y, w, h, 18, '#ffffff');
  return { x, y, w };
}

function drawRanksModal() {
  const h = 124 + G.RANKS.length * 50;
  const { x, y, w } = panel(h);
  text('段位说明', x + w / 2, y + 30, 19, C.text, 'center', true);
  let ty = y + 58;
  for (const r of G.RANKS) {
    box(x + 16, ty, w - 32, 42, 10, r.name === '韭菜王' ? '#fff7dd' : '#f2f4f3');
    text(r.name, x + 28, ty + 21, 15, C.text, 'left', true);
    text(r.desc, x + w - 28, ty + 21, 12, C.sub, 'right');
    ty += 50;
  }
  button(x + 20, y + h - 56, w - 40, 44, '知道了', () => (modal = null), { size: 14 });
}

function friendsLayout() {
  const h=Math.min(540,H-TOP-12),w=Math.min(W-32,400);
  return {h,w,x:(W-w)/2,y:Math.max(TOP,(H-h)/2),listH:h-174};
}
function switchFriends(period) {
  modal.period=period;friendsDrag=null;
  if(modal.domain)modal.domain.postMessage({type:'period',period});
}
function drawFriendsModal() {
  const {h,x,y,w,listH}=friendsLayout();
  ctx.fillStyle=C.mask;ctx.fillRect(0,0,W,H);box(x,y,w,h,18,C.bg);
  text('好友荣誉榜',x+20,y+29,22,C.text,'left',true);
  button(x+w-58,y+10,44,36,'×',()=>{
    if(modal.domain)try{modal.domain.postMessage({type:'hide'});}catch(_){}
    modal=null;
  },{bg:C.card,color:C.text,size:23});
  const tabW=(w-42)/2;
  button(x+16,y+58,tabW,40,'龙虎榜',()=>switchFriends('month'),{bg:modal.period==='month'?C.gold:C.card,color:C.text,size:20});
  button(x+26+tabW,y+58,tabW,40,'周排行',()=>switchFriends('week'),{bg:modal.period==='week'?C.gold:C.card,color:C.text,size:20});
  const monthly=modal.period==='month';
  text(monthly?'每月1日重置 · 总资产排名':'每周一重置 · 总资产排名',W/2,y+119,12,C.sub,'center');
  const periodLabel=monthly?wallet.month.replace('-','年')+'月 · 前20名':wallet.week+' 起 · 前20名';
  text(periodLabel+(P.platformName==='web'?' · 本机预览':''),x+18,y+143,11,C.sub,'left');
  if(modal.domain){
    const now=Date.now();
    if(monthly&&now-modal.lastFrame>=33){modal.lastFrame=now;modal.domain.postMessage({type:'frame',time:now});}
    ctx.drawImage(modal.domain.canvas,x+16,y+156,w-32,listH);
  }
  else if(P.platformName==='wechat') {
    text(modal.loading?'正在同步排行…':'排行暂时无法打开',W/2,y+170,16,C.sub,'center',true);
    if(!modal.loading)text('请关闭后重试',W/2,y+200,13,C.sub,'center');
  }
  else {
    ctx.save();ctx.translate(x+16,y+156);
    Board.draw(ctx,w-32,listH,[{nickname:'我（本机）',own:true,score:wallet.cash}],modal.period);
    ctx.restore();
  }

}
function drawAdModal() {
  panel(170);
  const left = Math.max(0, 1.5 - (Date.now() - modal.start) / 1000);
  text('【模拟广告】', W / 2, H / 2 - 30, 22, C.text, 'center', true);
  text(modal.kind === 'rewarded' ? '正式版此处播放激励视频' : '正式版此处展示插屏广告', W / 2, H / 2 + 6, 14, C.sub, 'center');
  text(left.toFixed(1) + ' 秒后关闭', W / 2, H / 2 + 34, 13, C.sub, 'center');
  if (left <= 0) {
    const m = modal;
    modal = m.prev && m.prev.type !== 'ad' ? m.prev : null;
    m.resolve(true);
  }
}

// ---------- 主循环 ----------
function render() {
  buttons = [];
  layer = 0;
  if (scene === 'home') drawHome();
  else if (scene === 'play') {
    let sx = 0;
    const ft = flash ? Date.now() - flash.t0 : -1;
    if (flash && ft > 400) flash = null;
    if (flash && ft >= 0 && flash.shake && ft < 300) sx = Math.sin(ft / 22) * 6 * (1 - ft / 300);
    ctx.save();
    ctx.translate(sx, 0);
    drawPlay();
    ctx.restore();
    if (flash && ft >= 0) {
      ctx.fillStyle = 'rgba(' + flash.color + ',' + (0.28 * (1 - ft / 400)) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }
  else if (scene === 'result') drawResult();
  layer = 1;
  if (modal) {
    if (modal.type === 'friends') drawFriendsModal();
    else if (modal.type === 'ranks') drawRanksModal();
    else if (modal.type === 'ad') drawAdModal();
  }
  if (toast) {
    if (Date.now() > toast.until) toast = null;
    else {
      setFont(14, true);
      const tw = ctx.measureText(toast.text).width + 32;
      box((W - tw) / 2, H * 0.3, tw, 38, 19, C.card);
      text(toast.text, W / 2, H * 0.3 + 19, 14, C.text, 'center', true);
    }
  }
  P.raf(render);
}

let friendsDrag=null;
P.onTouch(scr, {
  start(x,y) {
    if(modal&&modal.type==='ad')return;
    pressed=null;friendsDrag=null;
    if(modal&&modal.type==='friends'){
      const l=friendsLayout();
      if(x>=l.x+16&&x<=l.x+l.w-16&&y>=l.y+156&&y<=l.y+156+l.listH){
        friendsDrag={view:modal,y};return;
      }
    }
    for(let i=buttons.length-1;i>=0;i--){const b=buttons[i];if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h){pressed=b;return;}}
  },
  move(x,y){
    if(friendsDrag){
      if(modal===friendsDrag.view&&modal.domain)modal.domain.postMessage({type:'scroll',delta:friendsDrag.y-y});
      friendsDrag.y=y;return;
    }
    if(pressed&&(x<pressed.x||x>pressed.x+pressed.w||y<pressed.y||y>pressed.y+pressed.h))pressed=null;},
  end(x,y){if(friendsDrag){friendsDrag=null;pressed=null;return;}const b=pressed;pressed=null;if(!b)return;if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h){M.play('tap');b.onPress();}}
});

P.setupShare();
render();

// 浏览器预览时暴露给自动化测试
if (!P.isMini && typeof window !== 'undefined') {
  window.__jcw = {
    get game() {
      return game;
    },
    get scene() {
      return scene;
    },
    get buttons() {
      return buttons;
    },
  };
}
