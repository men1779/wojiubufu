// 30 天版难度模拟
const G = await import(new URL('../js/trade30.js', import.meta.url));
function run(name, bot, n = 3000) {
  const rs = []; let out = 0;
  for (let i = 0; i < n; i++) {
    const g = G.newGame(); const m = { i: 0 };
    while (!g.over) { G.act(g, bot(g, m)); m.i++; }
    rs.push(G.returnRate(g)); if (g.reason === 'out') out++;
  }
  rs.sort((a, b) => a - b);
  const q = p => (rs[Math.floor(p * (n - 1))] * 100).toFixed(0) + '%';
  const sh = t => (rs.filter(x => x >= t).length / n * 100).toFixed(1) + '%';
  console.log(name.padEnd(10), 'p10', q(.1).padStart(5), '中位数', q(.5).padStart(5), 'p90', q(.9).padStart(5), '| ≥0', sh(0).padStart(6), '≥15%', sh(.15).padStart(6), '≥30%', sh(.3).padStart(6), '| 出局', (out / n * 100).toFixed(1) + '%');
}
run('不操作', () => 'wait');
run('买入躺平', () => 'buy');
run('每天来回', g => (G.holding(g) ? 'sell' : 'buy'));
run('随手操作', () => (Math.random() < 0.3 ? (Math.random() < 0.5 ? 'buy' : 'sell') : 'wait'));
run('涨了就卖', g => { const l = g.last; if (!G.holding(g)) return Math.random() < 0.2 ? 'buy' : 'wait'; return l && l.change > 0.03 ? 'sell' : 'wait'; });
run('躺平+连板符', g => { if (!G.holding(g)) return 'buy'; if (G.canBoost(g)) G.useBoost(g); return 'wait'; });
