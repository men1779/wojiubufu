// 《韭菜王》30 个交易日版：开局随机一只股票和一段历史 K 线，玩家每天选择买入 / 卖出（全仓）或不操作。
// 操作当天的走势：70% 和玩家反着来，20% 顺着玩家，5% 涨停，5% 跌停。消息在操作后弹出，用来“解释”第二天的走势。
// 所有公司、消息均为虚构，资金仅为模拟数字，无任何现金价值。

export const START = 1000000;
export const DAYS = 30;
export const HISTORY_DAYS = 40;
export const OUT_LINE = 500000; // 跌破 50 万出局
export const REVIVE_TO = 800000;
export const LIMIT = 0.1;

export const TUNING = {
  onTrade: { against: 0.7, with: 0.2, limitUp: 0.05, limitDown: 0.05 }, // 总体平均（下面两种庄家心情按比例加起来正好是这个）
  // 庄家心情：每天开盘前定好。盯着你时更容易反着走，打盹时反而容易顺着你。总体仍是 70% 反着走
  dealerWatchRate: 2 / 3,
  onTradeWatching: { against: 0.85, with: 0.05, limitUp: 0.05, limitDown: 0.05 },
  onTradeNapping: { against: 0.4, with: 0.5, limitUp: 0.05, limitDown: 0.05 },
  radarAccuracy: 1, // 庄家雷达（看广告）说对的概率
  radarUses: 3, // 每局最多用几次雷达
  onWait: { up: 0.45, down: 0.45, limitUp: 0.05, limitDown: 0.05 },
  move: [0.004, 0.05], // 普通涨跌幅范围：大多数日子是小涨小跌，偶尔大一点（和历史 K 线同一套分布）
  regBase: 0.025, // 不定期监管：每天基础概率
  regAfterStreak: 0.5, // 连续 2 个以上涨停后，被监管盯上的概率
  regAfterRally: 0.2, // 近 5 天涨超 25% 时，额外概率
  regDrop: [0.04, 0.08], // 监管当天的跌幅
  twist: 0.3, // 普通涨跌日里，消息和走势反着来（利好出尽 / 利空出尽）的概率
};

export const BOOST_DAYS = 2; // 连板符：接下来 2 天一字涨停

export const STOCKS = [
  '绿源科技', '飞天泡沫', '冲高集团', '摸鱼实业', '过山车股份',
  '韭香食品', '月球矿业', '加班科技', '奶茶控股', '摆渡物流',
];

// 消息库：用上市公司公告、新闻的真实口吻。数字只对重磅 / 突发 / 监管 / 连板消息有用：它们的散户热度固定在极端区间。
const NEWS = {
  reg: [
    ['{n}股价异常波动，收到交易所关注函', 18],
    ['{n}收到问询函，要求说明股价大涨原因', 20],
    ['{n}因股价异常波动被列为重点监控', 14],
    ['{n}发布股票交易风险提示公告', 24],
  ],
  boost: [
    ['{n}连续涨停，买单封单超十万手', 97],
    ['{n}封单巨大，开盘即涨停', 95],
    ['{n}获游资席位大额买入，登上龙虎榜', 98],
  ],
  up: [
    ['{n}签订日常经营重大合同', 0],
    ['{n}三季度净利润同比增长18%', 0],
    ['{n}控股股东计划增持公司股份', 0],
    ['{n}拟使用自有资金回购股份', 0],
    ['{n}获得一项发明专利授权', 0],
    ['{n}新产品通过客户认证，进入量产', 0],
    ['{n}获多家机构调研，关注新业务进展', 0],
    ['{n}收到政府补助，将计入当期损益', 0],
    ['{n}拟投资建设新产能项目', 0],
    ['{n}中标某省重点项目', 0],
    ['{n}发布股权激励计划', 0],
    ['{n}上半年营收同比增长两成', 0],
  ],
  down: [
    ['{n}持股5%以上股东拟减持不超过2%', 0],
    ['{n}三季度净利润同比下降12%', 0],
    ['{n}部分限售股即将解禁上市流通', 0],
    ['{n}主要原材料价格上涨，毛利率承压', 0],
    ['{n}董事会秘书辞职', 0],
    ['{n}收到交易所年报问询函', 0],
    ['{n}募投项目延期', 0],
    ['{n}子公司涉及合同纠纷诉讼', 0],
    ['{n}大股东部分股份被质押', 0],
    ['{n}行业主管部门加强价格监管', 0],
    ['{n}一季度营收不及预期', 0],
    ['{n}终止筹划重大资产重组', 0],
  ],
  limitUp: [
    ['重磅！{n}中标重大项目，合同金额超去年全年营收', 95],
    ['重磅！{n}筹划重大资产重组，明日复牌', 97],
    ['重磅！{n}核心新品获得重大技术突破', 92],
    ['重磅！{n}业绩预告：前三季度净利润同比增长超300%', 94],
  ],
  limitDown: [
    ['突发！{n}核心产品被曝质量问题，启动召回', 5],
    ['突发！{n}最大客户宣布终止全部合作', 6],
    ['突发！{n}主要生产基地发生安全事故，停产整顿', 4],
    ['突发！{n}业绩预告：前三季度由盈转亏', 8],
  ],
};

// 反馈吐槽：按“你做了什么 × 第二天怎么走 × 消息和走势是否反着”来挑
// 场景：buy 刚买 / sell 刚卖 / hold 拿着没动 / empty 空仓观望
const TAUNT = {
  buy: {
    up: ['买完就涨，吃肉！', '抄到底了！'],
    down: ['一买就跌！', '接盘侠就是你', '追高被套'],
    upTwist: ['利空出尽，抄到底了！'],
    downTwist: ['利好出尽，接盘了', '听消息买，被套了'],
    limitUp: ['一买就涨停，吃大肉！'],
    limitDown: ['一买就跌停，关灯吃面'],
  },
  sell: {
    up: ['一卖就涨！', '卖飞了！', '刚割肉就涨'],
    down: ['卖完就跌，跑得快！', '逃顶成功'],
    upTwist: ['利空出尽，割在地板上'],
    downTwist: ['利好出尽，跑得快！'],
    limitUp: ['卖飞一个涨停！'],
    limitDown: ['躲过跌停，跑得快！'],
  },
  hold: {
    up: ['老乡别走！', '拿住了，吃肉！'],
    down: ['站岗中…', '被套了', '回本就走'],
    upTwist: ['利空出尽，拿住了！'],
    downTwist: ['利好出尽，被套了'],
    limitUp: ['涨停！吃大肉！', '老乡别走，涨停了！'],
    limitDown: ['跌停！核按钮', '关灯吃面'],
  },
  empty: {
    up: ['踏空了！', '没上车，它涨了'],
    down: ['空仓躺平，舒服', '管住手了'],
    upTwist: ['利空还涨，踏空了'],
    downTwist: ['利好出尽，还好没追'],
    limitUp: ['踏空一个涨停！'],
    limitDown: ['空仓看跌停，舒服'],
  },
};

export const RANKS = [
  { min: 0.3, name: '韭菜王', desc: '30 天收益 ≥ 30%' },
  { min: 0.15, name: '游资大佬', desc: '30 天收益 ≥ 15%' },
  { min: 0, name: '幸存散户', desc: '没亏就是赚' },
  { min: -0.2, name: '韭菜苗', desc: '小亏一把' },
  { min: -Infinity, name: '普通韭菜', desc: '又被套了' },
];

function u(a, b, rng) {
  return a + (b - a) * rng();
}
function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}
// 普通涨跌幅：偏向小波动（均值约 2%），偶尔接近 5%
function moveSize(rng) {
  const [a, b] = TUNING.move;
  return a + (b - a) * Math.pow(rng(), 1.8);
}
function round2(x) {
  return Math.round(x * 100) / 100;
}

// 由前一天收盘价和当天涨跌幅生成一根蜡烛
function makeCandle(prevClose, change, rng, oneWord) {
  const close = round2(prevClose * (1 + change));
  if (oneWord) return { o: close, c: close, h: close, l: close }; // 一字板
  const gap = change * u(0, 0.5, rng) + (rng() - 0.5) * 0.01;
  let open = round2(prevClose * (1 + Math.max(-LIMIT, Math.min(LIMIT, gap))));
  const top = Math.max(open, close);
  const bot = Math.min(open, close);
  const cap = prevClose * (1 + LIMIT);
  const floor = prevClose * (1 - LIMIT);
  const h = round2(Math.min(cap, top * (1 + u(0, 0.02, rng))));
  const l = round2(Math.max(floor, bot * (1 - u(0, 0.02, rng))));
  return { o: open, c: close, h, l };
}

// startCash：本局带进来的资金（钱包里的钱），不传就是 100 万
export function newGame(rng = Math.random, startCash = START) {
  const stock = pick(STOCKS, rng);
  let price = round2(u(8, 40, rng));
  const candles = [];
  // 历史走势：给一点趋势，让每局的 K 线形态不一样
  // 分成几段趋势（涨一段、横一段、跌一段），偶尔一个涨跌停，和后面 30 天的波动保持一致
  let trend = 0;
  for (let i = 0; i < HISTORY_DAYS; i++) {
    if (i % 8 === 0) trend = (rng() - 0.5) * 0.5; // 每段上涨概率 25%~75%
    const r = rng();
    let ch;
    if (r < 0.03) ch = LIMIT;
    else if (r < 0.05) ch = -LIMIT;
    else ch = (rng() < 0.5 + trend ? 1 : -1) * moveSize(rng);
    const c = makeCandle(price, ch, rng, Math.abs(ch) >= LIMIT && rng() < 0.3);
    candles.push(c);
    price = c.c;
  }
  return fresh(stock, candles, rng, startCash);
}

function fresh(stock, candles, rng, startCash) {
  return {
    start: startCash, // 本局开局资金，收益率、出局线、复活都按它算
    stock,
    candles,
    historyLen: HISTORY_DAYS,
    dealerWatching: rng() < TUNING.dealerWatchRate, // 今天庄家在不在盯你（玩家看不到，可用雷达查看）
    radar: null, // 今天雷达的提示 { watching, day }
    radarLeft: TUNING.radarUses,
    day: 0, // 已经过去的交易日
    cash: startCash,
    shares: 0,
    cost: 0,
    over: false,
    reason: null, // 'time' | 'out'
    revived: false,
    regretUsed: false,
    boostUsed: false,
    boostDays: 0,
    limitStreak: 0, // 连续涨停天数
    snapshot: null,
    marks: [], // 买卖点 { i: K 线下标, t: 'B' | 'S' }
    last: null,
    stats: { trades: 0, against: 0, limitUp: 0, limitDown: 0, reg: 0, best: startCash },
  };
}

export function price(g) {
  return g.candles[g.candles.length - 1].c;
}

export function holding(g) {
  return g.shares > 0;
}

export function assets(g) {
  return g.cash + g.shares * price(g);
}

export function returnRate(g) {
  return assets(g) / g.start - 1;
}

export function rankOf(rate) {
  for (const r of RANKS) if (rate >= r.min) return r;
  return RANKS[RANKS.length - 1];
}

function roll(weights, rng) {
  let r = rng();
  for (const k in weights) {
    r -= weights[k];
    if (r <= 0) return k;
  }
  return Object.keys(weights)[0];
}

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

// action: 'buy' | 'sell' | 'wait'
export function act(g, action, rng = Math.random) {
  if (g.over) return null;
  if (action === 'buy' && holding(g)) action = 'wait';
  if (action === 'sell' && !holding(g)) action = 'wait';

  const snap = clone(g);
  snap.snapshot = null;
  g.snapshot = snap;

  const p = price(g);
  const before = assets(g);
  if (action === 'buy') {
    g.shares = g.cash / p; // 全仓买入（简化为可买零股）
    g.cost = p;
    g.cash = 0;
    g.stats.trades += 1;
    g.marks.push({ i: g.candles.length - 1, t: 'B' });
  } else if (action === 'sell') {
    g.cash = g.shares * p;
    g.shares = 0;
    g.cost = 0;
    g.stats.trades += 1;
    g.marks.push({ i: g.candles.length - 1, t: 'S' });
  }

  // 决定第二天怎么走
  let dir; // 'up' | 'down' | 'limitUp' | 'limitDown' | 'boost' | 'reg'
  let against = false;
  const c5 = g.candles[Math.max(0, g.candles.length - 6)].c;
  let pReg = TUNING.regBase;
  if (g.limitStreak >= 2) pReg += TUNING.regAfterStreak;
  if (p / c5 - 1 >= 0.25) pReg += TUNING.regAfterRally;
  if (g.boostDays > 0) {
    dir = 'boost'; // 连板符生效：无论怎么操作都一字涨停
    g.boostDays -= 1;
  } else if (rng() < pReg) {
    dir = 'reg';
  } else if (action === 'wait') {
    dir = roll(TUNING.onWait, rng);
  } else {
    const k = roll(g.dealerWatching ? TUNING.onTradeWatching : TUNING.onTradeNapping, rng);
    if (k === 'against') {
      dir = action === 'buy' ? 'down' : 'up';
      against = true;
    } else if (k === 'with') {
      dir = action === 'buy' ? 'up' : 'down';
    } else {
      dir = k;
    }
  }
  // 普通涨跌日有一定概率“消息和走势反着来”：利好出尽 / 利空出尽
  const twist = (dir === 'up' || dir === 'down') && rng() < TUNING.twist;
  const newsKey = twist ? (dir === 'up' ? 'down' : 'up') : dir;
  const tone = newsKey === 'reg' ? 'reg' : newsKey === 'up' || newsKey === 'limitUp' || newsKey === 'boost' ? 'good' : 'bad';
  const item = pick(NEWS[newsKey], rng);
  const news = item[0].replace('{n}', g.stock);
  // 散户热度：只有极端区间（≥88 / ≤12）一定对应涨停 / 跌停这类大事件；
  // 普通消息（比如增持、减持）散户看法可高可低，热度落在中间一大段，和第二天涨跌幅没有固定关系
  let heat;
  if (newsKey === 'up') heat = u(42, 82, rng);
  else if (newsKey === 'down') heat = u(18, 58, rng);
  else heat = item[1] + (rng() - 0.5) * 6;
  heat = Math.round(Math.max(1, Math.min(99, heat)));

  let change;
  if (dir === 'limitUp' || dir === 'boost') change = LIMIT;
  else if (dir === 'limitDown') change = -LIMIT;
  else if (dir === 'reg') change = -u(TUNING.regDrop[0], TUNING.regDrop[1], rng);
  else change = (dir === 'up' ? 1 : -1) * moveSize(rng);

  const isLimit = dir === 'limitUp' || dir === 'limitDown' || dir === 'boost';
  const candle = makeCandle(p, change, rng, dir === 'boost' || (isLimit && rng() < 0.4));
  g.candles.push(candle);
  g.day += 1;
  g.limitStreak = dir === 'limitUp' || dir === 'boost' ? g.limitStreak + 1 : 0;
  if (dir === 'limitUp' || dir === 'boost') g.stats.limitUp += 1;
  if (dir === 'reg') g.stats.reg += 1;
  if (dir === 'limitDown') g.stats.limitDown += 1;
  if (against) g.stats.against += 1;

  const after = assets(g);
  if (after > g.stats.best) g.stats.best = after;

  const scene = action === 'buy' ? 'buy' : action === 'sell' ? 'sell' : holding(g) ? 'hold' : 'empty';
  let taunt;
  if (dir === 'boost') taunt = holding(g) ? '一字涨停，吃大肉！' : '一字涨停，卖飞了！';
  else if (dir === 'reg') taunt = holding(g) ? '监管来了，被套了' : '监管来了，还好空仓';
  else taunt = pick(TAUNT[scene][twist ? dir + 'Twist' : dir], rng);

  g.last = {
    action,
    dir,
    against,
    change: candle.c / p - 1,
    pnl: after - before,
    news,
    major: isLimit || dir === 'reg',
    twist,
    tone,
    heat,
    taunt,
    day: g.day,
  };

  if (after <= g.start * (OUT_LINE / START)) { // 亏掉一半出局
    g.over = true;
    g.reason = 'out';
  }
  // 新的一天：重新决定庄家心情，昨天的雷达提示作废
  g.dealerWatching = rng() < TUNING.dealerWatchRate;
  g.radar = null;
  if (!g.over && g.day >= DAYS) {
    g.over = true;
    g.reason = 'time';
  }
  return g.last;
}

// 后悔药：撤回上一个交易日（每局 1 次）
export function regret(g) {
  if (!g.snapshot || g.regretUsed) return false;
  const snap = g.snapshot;
  for (const k in snap) g[k] = snap[k];
  g.snapshot = null;
  g.regretUsed = true;
  g.last = null;
  return true;
}

// 复活：资产补到 80 万继续（每局 1 次）
export function revive(g) {
  if (g.revived || g.reason !== 'out') return false;
  const p = price(g);
  const total = assets(g);
  const add = g.start * (REVIVE_TO / START) - total; // 补到开局资金的八成
  if (holding(g)) g.shares += add / p;
  else g.cash += add;
  g.revived = true;
  g.over = g.day >= DAYS;
  g.reason = g.over ? 'time' : null;
  return true;
}

// 连板符（看广告）：持仓时使用，接下来 2 个交易日一字涨停（每局 1 次）
export function canBoost(g) {
  return !g.over && holding(g) && !g.boostUsed && g.boostDays === 0;
}
export function useBoost(g) {
  if (!canBoost(g)) return false;
  g.boostUsed = true;
  g.boostDays = BOOST_DAYS;
  return true;
}

// 庄家雷达（看广告）：提示今天庄家在不在盯你，100% 准确显示状态，涨跌仍按原规则决定。买不买还是玩家自己定
export function canRadar(g) {
  return !g.over && g.radarLeft > 0 && !g.radar;
}
export function useRadar(g, rng = Math.random) {
  if (!canRadar(g)) return null;
  const right = rng() < TUNING.radarAccuracy;
  g.radar = { watching: right ? g.dealerWatching : !g.dealerWatching, day: g.day };
  g.radarLeft -= 1;
  return g.radar;
}

// 复仇局（看广告）：同一只股票、同一段 40 天历史 K 线，从第 1 天重新打
// startCash：复仇局带进来的资金（一般是钱包里现在的钱）
export function rematch(g, rng = Math.random, startCash = g.start) {
  const history = g.candles.slice(0, g.historyLen).map((c) => ({ ...c }));
  return fresh(g.stock, history, rng, startCash);
}
