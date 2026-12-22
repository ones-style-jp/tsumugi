// 2026-12-23 trial803 利用量の集計(api/_usage_ai.js): 写真・PDF の数え方 / AI の 月 → 店舗 → 使いみち(ブラウザなし)
//   実行(リポジトリの中で): node scripts/chk_1223usage.mjs
import { aiUsageKey, aiUsageParseKey, aiUsageSummarize, awsGroupOf, aiUseClean } from '../api/_usage_ai.js';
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
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
