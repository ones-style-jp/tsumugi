// 2026-12-23 trial803 利用量の集計(api/_usage_ai.js): 写真・PDF の数え方 / AI の 月 → 店舗 → 使いみち(ブラウザなし)
//   実行(リポジトリの中で): node scripts/chk_1223usage.mjs
import { aiUsageKey, aiUsageParseKey, aiUsageSummarize, awsGroupOf, aiUseClean, aiVerOf, aiRateFor } from '../api/_usage_ai.js';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
R(awsGroupOf('storage/pf/12/a.jpg') === 'photos' && awsGroupOf('storage/misc/cal/x.pdf') === 'photos', '写真・PDF は storage/ で数える(前は pf/ だけ = いつも 0)');
R(awsGroupOf('app_state/store_x/2026-12-22.json.gz') === 'appState' && awsGroupOf('ticket_records/k/2026.json.gz') === 'records' && awsGroupOf('tables/staff/x.json.gz') === 'tables' && awsGroupOf('usage/anthropic/2026-12/x.json') === 'usage' && awsGroupOf('manifest/latest.json') === 'other', 'ほかの種類は 今までどおり');
const RATES = { usdJpy: 150, anthropicUsdPerM: { haiku: [1, 5], sonnet: [3, 15], opus: [15, 75], other: [3, 15] } };
const old1 = 'usage/anthropic/2026-11/20261125T101500-ab12-haiku-i2000-o500-sstore_a.json';
const old2 = 'usage/anthropic/2026-12/20261210T101500-cd34-sonnet-i40000-o6000-sstore_a.json';
const k1 = aiUsageKey({ ym: '2026-12', stamp: '20261223T090000', rand: 'ef56', fam: 'haiku', input: 3000, output: 400, sid: 'store_b', use: 'monitoring' });
const k2 = aiUsageKey({ ym: '2026-12', stamp: '20261223T091000', rand: 'gh78', fam: 'sonnet', input: 50000, output: 8000, sid: 'store_a', use: 'careplan' });
const k3 = aiUsageKey({ ym: '2026-12', stamp: '20261223T092000', rand: 'ij90', fam: 'sonnet', input: 30000, output: 5000, sid: 'store_a', use: 'planimport' });
R(k1.endsWith('-sstore_b.monitoring.json') && aiUsageKey({ ym: '2026-12', stamp: 's', rand: 'r', fam: 'haiku', input: 1, output: 1, sid: 'x', use: '' }).endsWith('-sx.json'), '鍵の名前の最後に 使いみち(無ければ 前と同じ形)', k1);
R(aiUseClean('Plan-Import!') === 'planimport' && aiUseClean('') === '', '使いみちは 英小文字と数字だけ');
const p = [old1, old2, k1, k2, k3].map(aiUsageParseKey);
R(p[0].use === 'monitoring' && p[0].sid === 'store_a' && p[1].use === 'plan' && p[1].sid === 'store_a', '前の記録(使いみち無し): haiku = モニタリング・sonnet = 計画書(内訳の記録なし)', p.slice(0, 2));
R(p[2].use === 'monitoring' && p[2].sid === 'store_b' && p[3].use === 'careplan' && p[4].use === 'planimport' && p[4].sid === 'store_a', '新しい記録: 店舗と 使いみちが分かれる');
R(aiUsageParseKey('usage/anthropic/2026-12/x-haiku-i1-o1-sstore-a.json').sid === 'store-a' && aiUsageParseKey('usage/other/x.json') === null, '店舗の名前に - があっても読める・関係ない鍵は数えない');
const s = aiUsageSummarize([old1, old2, k1, k2, k3, 'usage/anthropic/readme.txt'], RATES, '2026-12');
const dec = s.months.find(m => m.ym === '2026-12'), nov = s.months.find(m => m.ym === '2026-11');
R(s.months.length === 2 && s.months[0].ym === '2026-12' && dec.calls === 4 && nov.calls === 1, '月ごと(新しい月が上)', s.months.map(m => [m.ym, m.calls]));
R(dec.byStore.store_a.calls === 3 && dec.byStore.store_b.calls === 1 && dec.byStore.store_a.byUse.careplan.calls === 1 && dec.byStore.store_a.byUse.planimport.calls === 1 && dec.byStore.store_a.byUse.plan.calls === 1 && !dec.byStore.store_a.byUse.monitoring, '月 → 店舗 → 使いみち ごとの回数');
const usdA = (120000 * 3 + 19000 * 15) / 1e6; // store_a の 12 月 = sonnet 3 回
R(Math.abs(dec.byStore.store_a.estUsd - Math.round(usdA * 1000) / 1000) < 1e-9 && dec.byStore.store_a.estJpy === Math.round(usdA * 150), '店舗ごとの概算(円)', dec.byStore.store_a);
R(dec.byUse.monitoring.estJpy === Math.round(((3000 * 1 + 400 * 5) / 1e6) * 150) && dec.byUse.careplan.estJpy === Math.round(((50000 * 3 + 8000 * 15) / 1e6) * 150), '使いみちごとの概算(モニタリング = 軽いモデルの単価・計画書 = 上のモデルの単価)', dec.byUse);
R(s.month.ym === '2026-12' && s.month.calls === 4 && aiUsageSummarize([], RATES, '2027-01').month.calls === 0, '今月の分・記録が無い月は 0');
// ★ 2026-12-28 trial849: モデルの版ごとの単価(目安が 実際の約 10 倍に出ていた)
{
  const RT = { usdJpy: 150, anthropicUsdPerM: { haiku: [0.1, 0.5], sonnet: [2, 10], opus: [4, 20], other: [3, 15] }, anthropicOlder: { haiku: { below: 55, rate: [1, 5] }, sonnet: { below: 50, rate: [3, 15] }, opus: { below: 55, rate: [5, 25] } }, anthropicNoVer: { haiku: { before: '20261216', ver: 45 } }, anthropicLong: { haiku: { from: 55, over: 100000, rate: [0.5, 2.5] } } };
  R(aiVerOf('claude-haiku-5-5') === 55 && aiVerOf('claude-haiku-4-5-20251001') === 45 && aiVerOf('claude-sonnet-5') === 50 && aiVerOf('claude-sonnet-4-20250514') === 40 && aiVerOf('') === 0, 'モデルの名前から 版の数字を取る');
  const kv = aiUsageKey({ ym: '2026-12', stamp: '20261228T210000', rand: 'ab12', fam: 'haiku', input: 6000, output: 2700, sid: 'store_test', use: 'monitoring', ver: 55 });
  const pv = aiUsageParseKey(kv);
  R(kv.includes('-v55-haiku-i6000-o2700-') && pv.ver === 55 && pv.day === '20261228' && pv.use === 'monitoring' && pv.sid === 'store_test', '鍵に 版が入る・読み取れる', kv);
  R(/^usage\/anthropic\/(\d{4}-\d{2})\/.*-(haiku|sonnet|opus|other)-i(\d+)-o(\d+)-s([A-Za-z0-9_-]*)(?:\.([a-z0-9]+))?\.json$/.test(kv), '前の版の読み取り方でも 同じ鍵が読める(安定版の集計から落ちない)');
  const rate = (k) => aiRateFor(aiUsageParseKey(k), RT).join('/');
  R(rate(kv) === '0.1/0.5', '今の版(Haiku 5.5)は 入力 0.1・出力 0.5');
  R(rate(old1) === '1/5', '版の印が無い 12/16 より前の Haiku は 前の版の単価(1 / 5)', rate(old1));
  R(rate('usage/anthropic/2026-12/20261220T101500-ab12-haiku-i2000-o500-sstore_a.monitoring.json') === '0.1/0.5', '版の印が無い 12/16 からの Haiku は 今の版の単価');
  R(rate('usage/anthropic/2026-12/20261229T101500-ab12-v45-haiku-i2000-o500-sstore_a.monitoring.json') === '1/5', '新しい版に替えられず 前の版で動いた回は 前の版の単価');
  R(rate('usage/anthropic/2026-12/20261229T101500-ab12-v55-haiku-i120000-o500-sstore_a.monitoring.json') === '0.5/2.5', '入力が 10 万トークンを超える回は 長い入力の単価');
  R(rate(old2) === '2/10' && rate('usage/anthropic/2026-12/20261213T101500-ab12-opus-i2000-o500-sstore_a.json') === '4/20', '計画書(Sonnet 5.5 = 2 / 10・Opus 5.5 = 4 / 20)');
  const s2 = aiUsageSummarize([kv], RT, '2026-12');
  R(Math.abs(s2.month.estUsd - Math.round(((6000 * 0.1 + 2700 * 0.5) / 1e6) * 1000) / 1000) < 1e-9, '集計も 版ごとの単価で', s2.month);
  const lab = aiUsageSummarize(Array.from({ length: 760 }, (_, i) => aiUsageKey({ ym: '2026-12', stamp: '20261228T1' + String(10000 + i).slice(1) + '0', rand: 'r' + i, fam: 'haiku', input: 5789, output: 2474, sid: 'store_test', use: 'monitoring', ver: 55 })), RT, '2026-12');
  R(lab.month.calls === 760 && lab.month.estJpy > 150 && lab.month.estJpy < 260, '760 回(入力 440 万・出力 188 万トークン)で 約 200 円(前の単価では 約 2,000 円)', lab.month);
}
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
// ★ 2026-12-28 trial851: 管理局の AI の利用料の欄に 料金を確かめる Claude Console へのリンク(画面の文を そのまま確かめる)
{
  const fs = await import('node:fs'); const url = await import('node:url'); const path = await import('node:path');
  const src = fs.readFileSync(path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..', 'src', 'App.jsx'), 'utf8');
  const i = src.indexOf('data-testid="usage-ai-links"'); const seg = i >= 0 ? src.slice(i, i + 1600) : '';
  R(i >= 0 && ['https://platform.claude.com/spending/cost', 'https://platform.claude.com/spending/api-usage', 'https://platform.claude.com/spending/billing'].every(u => seg.includes(`'${u}'`)), 'リンクは 3 つ(かかった金額 / 使った量 / 支払い)・公式の説明に載っているアドレス');
  R(seg.includes('target="_blank"') && seg.includes('rel="noopener noreferrer"') && seg.includes('minHeight:44'), 'リンクは 別のタブで開く・押せる高さ 44px');
  R(!/#(000|111|dc2626|ef4444|b91c1c)/i.test(seg), 'リンクの色に 黒の塗りと赤を使っていない');
}
