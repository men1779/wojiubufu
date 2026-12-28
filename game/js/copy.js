// Display-only wording. Keep simulation data, event types and probabilities intact.
const REPLACEMENTS = [
  ['飞天泡沫', '泡沫工坊'],
  ['监管来了，', '窗口指导，'],
  ['股价异常波动，收到交易所关注函', '热度回落，短线买盘减少'],
  ['收到问询函，要求说明股价大涨原因', '连续上涨后，市场进入观望期'],
  ['因股价异常波动被列为重点监控', '短期涨幅较大，部分持仓选择落袋'],
  ['发布股票交易风险提示公告', '盘面热度下降，交易节奏放缓'],
  ['收到交易所年报问询函', '年报说明待补充，市场暂时观望'],
  ['行业主管部门加强价格监管', '行业价格竞争加剧，利润空间收窄'],
];

export function displayText(value) {
  let result = String(value);
  for (const [from, to] of REPLACEMENTS) result = result.split(from).join(to);
  return result;
}

// Result stickers are playful comments; rank requirements stay in the rank guide.
export function resultComment(rank) {
  if (rank.name === '韭菜王') return '庄家：到底谁割谁？';
  if (rank.name === '游资大佬') return '庄家也想认识你';
  return rank.desc;
}
