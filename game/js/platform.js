// 平台适配层：微信小游戏（wx）、抖音小游戏（tt）和浏览器预览共用一套游戏代码。

/* global wx, tt */
const api = typeof tt !== 'undefined' ? tt : typeof wx !== 'undefined' ? wx : null;
export const isMini = !!api;
export const platformName = typeof tt !== 'undefined' ? 'douyin' : typeof wx !== 'undefined' ? 'wechat' : 'web';

// 开通流量主后，把广告位 ID 填到这里。留空时自动使用“模拟广告”方便开发调试。
export const AD_UNITS = {
  wechat: { rewarded: '', interstitial: '' },
  douyin: { rewarded: '', interstitial: '' },
};

export function createScreen() {
  if (isMini) {
    const info = api.getSystemInfoSync();
    const canvas = api.createCanvas();
    const dpr = info.pixelRatio || 2;
    const width = info.windowWidth;
    const height = info.windowHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    let top = (info.safeArea && info.safeArea.top) || info.statusBarHeight || 20;
    try {
      const menu = api.getMenuButtonBoundingClientRect && api.getMenuButtonBoundingClientRect();
      if (menu && menu.bottom) top = menu.bottom + 4;
    } catch (e) {
      // 部分平台没有胶囊按钮信息
    }
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return { canvas, ctx, width, height, top };
  }
  const canvas = document.getElementById('game');
  const dpr = window.devicePixelRatio || 1;
  // Browser preview uses one phone layout; resizing only changes its displayed scale.
  const width = 375, height = 667;
  const fit = () => {
    const cs = window.getComputedStyle(document.documentElement);
    const horizontal = (parseFloat(cs.paddingLeft)||0)+(parseFloat(cs.paddingRight)||0);
    const vertical = (parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
    const scale = Math.max(.01,Math.min(1,(window.innerWidth-horizontal)/width,(window.innerHeight-vertical)/height));
    canvas.style.width = width*scale+'px';
    canvas.style.height = height*scale+'px';
  };
  fit();
  window.addEventListener('resize',fit);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  return { canvas, ctx, width, height, top: 12 };
}

// 触摸：start / move / end 三个回调，坐标都是逻辑像素
export function onTouch(screen, handlers) {
  const h = handlers;
  if (isMini) {
    const first = (e) => (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
    api.onTouchStart((e) => {
      const t = first(e);
      if (t && h.start) h.start(t.clientX, t.clientY);
    });
    api.onTouchMove((e) => {
      const t = first(e);
      if (t && h.move) h.move(t.clientX, t.clientY);
    });
    const end = (e) => {
      const t = first(e);
      if (h.end) h.end(t ? t.clientX : 0, t ? t.clientY : 0);
    };
    api.onTouchEnd(end);
    api.onTouchCancel(end);
    return;
  }
  const c = screen.canvas;
  let down = false;
  const pos = (e) => {
    const r = c.getBoundingClientRect();
    return [(e.clientX-r.left)*screen.width/r.width, (e.clientY-r.top)*screen.height/r.height];
  };
  c.addEventListener('pointerdown', (e) => {
    down = true;
    try {
      c.setPointerCapture(e.pointerId);
    } catch (err) {
      // ignore
    }
    if (h.start) h.start(...pos(e));
  });
  c.addEventListener('pointermove', (e) => {
    if (down && h.move) h.move(...pos(e));
  });
  const up = (e) => {
    if (!down) return;
    down = false;
    if (h.end) h.end(...pos(e));
  };
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', up);
}

export function raf(cb) {
  if (typeof requestAnimationFrame !== 'undefined') return requestAnimationFrame(cb);
  return setTimeout(() => cb(Date.now()), 16);
}

export function loadData(key, fallback) {
  try {
    const raw = isMini ? api.getStorageSync(key) : window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

export function saveData(key, value) {
  try {
    const raw = JSON.stringify(value);
    if (isMini) api.setStorageSync(key, raw);
    else window.localStorage.setItem(key, raw);
  } catch (e) {
    // 存储失败不影响游戏
  }
}

export function vibrate() {
  try {
    if (isMini && api.vibrateShort) api.vibrateShort({ type: 'light' });
  } catch (e) {
    // ignore
  }
}

// ---- 广告 ----
let simulator = null; // 由游戏注册：显示“模拟广告”遮罩，返回 Promise<boolean>
export function setAdSimulator(fn) {
  simulator = fn;
}

function units() {
  return AD_UNITS[platformName] || { rewarded: '', interstitial: '' };
}

let rewardedAd = null;
// 激励视频：返回 Promise<boolean>，true 表示看完了，应发放奖励
export function showRewarded() {
  const id = units().rewarded;
  if (!isMini || !id || !api.createRewardedVideoAd) {
    return simulator ? simulator('rewarded') : Promise.resolve(true);
  }
  return new Promise((resolve) => {
    if (!rewardedAd) rewardedAd = api.createRewardedVideoAd({ adUnitId: id });
    const onClose = (res) => {
      rewardedAd.offClose(onClose);
      resolve(!res || res.isEnded);
    };
    rewardedAd.onClose(onClose);
    rewardedAd
      .show()
      .catch(() => rewardedAd.load().then(() => rewardedAd.show()))
      .catch(() => {
        rewardedAd.offClose(onClose);
        if (api.showToast) api.showToast({ title: '广告暂时没准备好', icon: 'none' });
        resolve(false);
      });
  });
}

let interstitialAd = null;
export function showInterstitial() {
  const id = units().interstitial;
  if (!isMini || !id || !api.createInterstitialAd) {
    return simulator ? simulator('interstitial') : Promise.resolve();
  }
  try {
    if (!interstitialAd) interstitialAd = api.createInterstitialAd({ adUnitId: id });
    return interstitialAd.show().catch(() => {});
  } catch (e) {
    return Promise.resolve();
  }
}

// ---- 微信游戏圈 ----
// 微信后台「基础设置 → 游戏内打开」生成的 OPENLINK，原样传入。
const GAME_CLUB_OPENLINK = '-SSEykJvFV3pORt5kTNpSw3ZbPc52WKaMkO6IYg5lbqscXU5Qnr7kw0ED53-XIMrxYXc5cZvWR1WSSEU0K5pm1keFJi5QKddAQgdJ49lqT7NufPEeSkvkUw5mfDbt7NXl5n1TMElRSxkESQFxUyrHdMc-o5Jn0ogmjBWe9dbhaKmPoAVGIOwBGXQGsPdpzZRkuPmCQRrC3Y37q2vFokUK1l-NOplvl8BOR_Hc6whBIQB_va69JEr9k56BXD99lmCQWMILVz3mSWCXfbZfNVPxln4-k72gbEQKDnHRpakssw3UOT6Rhmd3uquNdYBPymmbF_gZXaYuFCEXjLIKa8b1A';
let gameClubPage = null;
export function openGameClub() {
  return Promise.resolve().then(() => {
    if (platformName !== 'wechat' || typeof api.createPageManager !== 'function') {
      throw new Error('请更新微信后打开游戏圈');
    }
    if (!gameClubPage) gameClubPage = api.createPageManager();
    return gameClubPage.load({ openlink: GAME_CLUB_OPENLINK }).then(() => gameClubPage.show());
  });
}

// ---- 分享 ----
let shareTitle = '我韭不服：一买就跌，一卖就涨，你能逃出魔咒吗？';
export function setupShare() {
  if (!isMini) return;
  try {
    if (api.showShareMenu) api.showShareMenu({ withShareTicket: false, menus: ['shareAppMessage', 'shareTimeline'] });
    if (api.onShareAppMessage) api.onShareAppMessage(() => ({ title: shareTitle }));
  } catch (e) {
    // ignore
  }
}

export function share(title) {
  shareTitle = title;
  if (isMini && api.shareAppMessage) {
    api.shareAppMessage({ title });
    return true;
  }
  return false;
}
