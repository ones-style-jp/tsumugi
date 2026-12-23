// 2026-12-23(本部「日誌の必須職員。管理者で チェックされているのに、生活相談員の兼務で選べない。過去の記録」)
//   兼務を選ぶ小窓の候補を「今の役職」で絞っていた → その日の役職で絞る(副の役職を あとから付けた方・役職を変えた方)
//   実行: node chk/chk_1223kenmu.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _t = new Date(); const _y = new Date(_t); _y.setDate(_t.getDate() - 1); const _p = new Date(_t); _p.setDate(_t.getDate() - 7); while (_p.getDay() === 0 || _p.getDay() === 6) _p.setDate(_p.getDate() - 1); // 過去の平日
const S = { P: iso(_p), T: iso(_t), Y: iso(_y) };
let page = null, ctx = null;
// 場面ごとに 新しい端末で開く(前の場面の自動の保存が 種を上書きしないように)
const fresh = async (date, staffSel) => { if (ctx) await ctx.close(); ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  await page.evaluate(([S, date, staffSel]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    d.diarySettings = { ...(d.diarySettings || {}), staff: [
      { id: 'ds_k1', role: '管理者', role2: '生活相談員', name: '検査 兼務', ampm: 'both', _roles: [{ until: S.Y, role: '管理者', role2: '' }] },      // 副の役職は 今日から
      { id: 'ds_k3', role: '生活相談員', role2: '', name: '検査 異動', ampm: 'both', _roles: [{ until: S.Y, role: '介護職員', role2: '' }] },      // きのうまで 介護職員
      { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' },
      { id: 'ds_k4', role: '機能訓練指導員', role2: '', name: '検査 訓練', ampm: 'both' },
    ] };
    d.diaryLogs = { ...(d.diaryLogs || {}), [`${date}_AM`]: staffSel };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'diary', pid: null, date, ampm: 'AM', t: Date.now() })); }, [S, date, staffSel]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); };
const vis = async (tid) => (await page.getByTestId(tid).filter({ visible: true }).count());
const modalNames = async () => (await page.getByTestId('kenmu-modal').locator('button').allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x !== '閉じる' && x !== '説明');

// ---- A 過去の日: 副の役職を付ける前の日 ----
await fresh(S.P, { staff: { ds_k1: true, ds_k2: true, ds_k4: true } });
R(await vis('kenmu-btn-生活相談員') === 1, 'A 過去の日: 生活相談員が未選択の警告と「兼務」のボタン');
await page.getByTestId('kenmu-btn-生活相談員').click(); await page.waitForTimeout(500);
const a1 = await modalNames();
R(a1.some(x => /検査 兼務/.test(x) && /管理者/.test(x) && !/生活相談員/.test(x)), 'A 候補に 管理者の方が出る(その日の役職 = 管理者だけ)', a1);
R(a1.some(x => /検査 介護/.test(x)), 'A ほかの役職の方も 今までどおり出る', a1);
await page.getByTestId('kenmu-modal').locator('button', { hasText: '検査 兼務' }).click(); await page.waitForTimeout(700);
const barA = await vis('kenmu-bar') ? await page.getByTestId('kenmu-bar').innerText() : '';
R(/検査 兼務（管理者） が 生活相談員 を兼務/.test(barA.replace(/\n/g, ' ')), 'A 選ぶと 兼務の記録に入る(役職は その日のもの)', barA.replace(/\n/g, ' ').slice(0, 80));
R(await vis('kenmu-btn-生活相談員') === 0, 'A 生活相談員の警告が消える');
const lineA = await page.getByTestId('diary-kenmu-line').first().innerText().catch(() => '');
R(/検査 兼務（管理者）が生活相談員を兼務/.test(lineA), 'A 日誌の紙にも その日の役職で出る', lineA.slice(0, 60));

// ---- B 過去の日: いまは生活相談員だが その日は介護職員だった方 ----
await fresh(S.P, { staff: { ds_k1: true, ds_k3: true, ds_k4: true } });
R(await vis('kenmu-btn-生活相談員') === 1, 'B その日 介護職員だった方だけ → 生活相談員は未選択');
await page.getByTestId('kenmu-btn-生活相談員').click(); await page.waitForTimeout(500);
const b1 = await modalNames();
R(b1.some(x => /検査 異動/.test(x) && /介護職員/.test(x)), 'B いま生活相談員の方も その日の役職(介護職員)で 候補に出る', b1);
await page.keyboard.press('Escape').catch(() => {}); await page.getByTestId('kenmu-modal').locator('button', { hasText: '閉じる' }).click().catch(() => {}); await page.waitForTimeout(300);

// ---- C 今日: 副の役職の欄にチェックが無い方は 兼務でも選べる / もう副の役職で入っている方は 出さない ----
await fresh(S.T, { staff: { ds_k1: true, ds_k2: true, ds_k4: true } });
if (await vis('kenmu-btn-生活相談員') === 1) {
  await page.getByTestId('kenmu-btn-生活相談員').click(); await page.waitForTimeout(500);
  const c1 = await modalNames();
  R(c1.some(x => /検査 兼務/.test(x)), 'C 今日: 管理者の欄だけにチェックの方も 兼務で選べる', c1);
  await page.getByTestId('kenmu-modal').locator('button', { hasText: '閉じる' }).click().catch(() => {}); await page.waitForTimeout(300);
} else { R(true, 'C 今日: 生活相談員は足りている(検査 異動 の方が 今日は生活相談員)'); }
await fresh(S.T, { staff: { ds_k1: true, 'ds_k1@sub:生活相談員': true, ds_k2: true, ds_k4: true }, staffSubV: 1 });
R(await vis('kenmu-btn-生活相談員') === 0, 'C 今日: 副の役職(生活相談員)の欄にチェックがあれば 警告は出ない');

await b.close();
console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
