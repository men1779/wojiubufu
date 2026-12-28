// 《韭菜王》钱包：模拟资产跨局保留，每周一重置，用于好友排行榜。
// 纯逻辑，不碰存储和界面：main.js 负责 loadData / saveData 和显示。
// 所有金额都是模拟数字，不能充值、不能提现、没有任何现金价值。

export const WALLET_START = 1000000; // 新玩家和每周一重置后的资产
export const REFILL_BELOW = 500000; // 低于 50 万可以看广告补回 100 万
export const BOOST_PER_DAY = 3; // 连板符每天最多用 3 次（跨局累计）

function pad2(n) {
  return (n < 10 ? '0' : '') + n;
}
function dayKey(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
// 本周一的日期（本地时间），例如 '2026-11-02'，用来判断是否进入新的一周
export function weekKey(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const back = (d.getDay() + 6) % 7; // 周一 = 0
  d.setDate(d.getDate() - back);
  return dayKey(d);
}
export function monthKey(now = new Date()) {
  return now.getFullYear() + '-' + pad2(now.getMonth() + 1);
}

// 读档后先调用：没有存档就新建；进入新的一周就把本周资产重置为 100 万
export function normalize(w, now = new Date()) {
  const week = weekKey(now);
  if (!w || typeof w.cash !== 'number') {
    w = { cash: WALLET_START, week, weekBest: WALLET_START, best: WALLET_START, refills: 0, boostDay: '', boostCount: 0 };
  }
  // The month marks eligibility for this month's board; scores use wallet assets.
  w.month = monthKey(now);
  delete w.monthProfit; // retire the old P&L-only draft ledger
  if (w.week !== week) {
    w.week = week;
    w.cash = WALLET_START;
    w.weekBest = WALLET_START;
    w.refills = 0;
  }
  if (typeof w.best !== 'number') w.best = Math.max(WALLET_START, w.cash);
  if (typeof w.weekBest !== 'number') w.weekBest = w.cash;
  return w;
}

// 开新局时带进去的钱
export function stake(w) {
  return w.cash;
}

// 一局结束（或中途离开）时把本局最终资产写回钱包
export function settle(w, finalAssets, now = new Date(), basis = w.cash) {
  const final = Math.max(0, Math.round(finalAssets));
  const profit = final - Math.round(basis);
  const sameWeek = w.week === weekKey(now);
  normalize(w, now);
  w.cash = sameWeek ? final : Math.max(0, WALLET_START + profit);
  if (w.cash > w.weekBest) w.weekBest = w.cash;
  if (w.cash > w.best) w.best = w.cash;
  return w;
}

// 看广告补钱：资产低于 50 万时可用，补回 100 万
export function canRefill(w) {
  return w.cash < REFILL_BELOW;
}
export function refill(w) {
  if (!canRefill(w)) return false;
  w.cash = WALLET_START;
  w.refills += 1;
  return true;
}

// 连板符每日次数（和 trade30.js 里“每局 1 次”的限制同时生效）
export function canBoostToday(w, now = new Date()) {
  return w.boostDay !== dayKey(now) || w.boostCount < BOOST_PER_DAY;
}
export function noteBoost(w, now = new Date()) {
  const today = dayKey(now);
  if (w.boostDay !== today) {
    w.boostDay = today;
    w.boostCount = 0;
  }
  w.boostCount += 1;
}

// 上传到微信好友排行榜的数据（wx.setUserCloudStorage 的 KVDataList）
// 开放数据域里按 week 过滤：只比较同一周的数据，不是本周的当作 100 万
export function rankData(w) {
  return [
    { key: 'jcw_week', value: w.week },
    { key: 'jcw_assets', value: String(w.cash) },
    { key: 'jcw_best', value: String(w.best) },
    { key: 'jcw_month', value: w.month },
  ];
}
