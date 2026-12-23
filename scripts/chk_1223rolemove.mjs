// 2026-12-23(本部「12/1 から管理者が変わっているのに、12/1 の日誌は前の管理者のまま」)
//   管理者の交代は 本部が承認した日から名簿の役職が変わる → 交代の日の日誌は 前の管理者のまま。
//   各種設定の従業員名簿で、もう始まっている役職の変更の「いつから」を直せるようにした(日付を直す)。
//   実行: node chk/chk_1223rolemove.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, name, extra) => { if (c) { ok++; console.log('  ok  ', name); } else { ng++; console.log('  NG  ', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const w = (ms) => new Promise(r => setTimeout(r, ms));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sh = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const sl = (s) => s.replace(/-/g, '/');
const _t = new Date(); const _d1 = new Date(_t); _d1.setDate(_t.getDate() - 9); while (_d1.getDay() === 0 || _d1.getDay() === 6 || _d1.getDay() === 1) _d1.setDate(_d1.getDate() - 1); // 交代の日(過去の 火〜金)
const T = iso(_t), D1 = iso(_d1), D0 = sh(D1, -1), D2 = sh(D1, 1), F = sh(T, 3);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
const msgs = []; page.on('dialog', d => { msgs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(700);
// 交代の日 = D1。承認が 1 日おくれて、名簿の役職は D2 から変わっている(前任: D1 まで管理者 / 新任: D1 まで介護職員)
await page.evaluate(([D1]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
  d.diarySettings = { ...(d.diarySettings || {}), staff: [
    { id: 'ds_old', role: '生活相談員', role2: '', name: '検査 前任', ampm: 'both', _roles: [{ until: D1, role: '管理者', role2: '' }] },
    { id: 'ds_new', role: '管理者', role2: '', name: '検査 新任', ampm: 'both', _roles: [{ until: D1, role: '介護職員', role2: '' }] },
    { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' },
    { id: 'ds_k4', role: '機能訓練指導員', role2: '', name: '検査 訓練', ampm: 'both' },
  ] };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [D1]);
const goDiary = async (date) => { await page.evaluate((date) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'diary', pid: null, date, ampm: 'AM', t: Date.now() })), date); await page.reload({ waitUntil: 'networkidle' }); await w(2200); };
const goSettings = async () => { await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await w(2000); await page.getByTestId('settings-vtab-staff').click(); await w(800); };
const save = async () => { const sv = page.locator('button:visible', { hasText: /^保存$/ }); await sv.first().click(); await w(1500); };
const mgrLine = async () => ((await page.locator('text=は上記記録を確認しました').first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
const staffOf = async (id) => page.evaluate((id) => (JSON.parse(localStorage.getItem('daycareAppData_v3')).diarySettings.staff || []).find(x => x.id === id), id);

// ---- A 直す前: 交代の日(D1)の日誌は 前の管理者 ----
await goDiary(D1);
const a0 = await mgrLine(); R(/検査 前任は上記記録を確認しました/.test(a0), 'A 直す前: 交代の日の日誌は 前の管理者のまま(本部の報告の再現)', a0);

// ---- B 名簿: いつから その役職かが出る ----
await goSettings();
const chipNew = page.getByTestId('staff-role-since-ds_new'), chipOld = page.getByTestId('staff-role-since-ds_old');
R(await chipNew.count() === 1 && new RegExp(`${sl(D2)} から 管理者`).test(await chipNew.innerText()), 'B 新しい管理者の行に「(承認の日) から 管理者」', await chipNew.allInnerTexts());
R(await chipOld.count() === 1 && new RegExp(`${sl(D2)} から 生活相談員`).test(await chipOld.innerText()), 'B 前の管理者の行に「(承認の日) から 生活相談員」', await chipOld.allInnerTexts());
R(await page.getByTestId('staff-role-since-ds_k2').count() === 0, 'B 役職を変えていない方には 出ない');

// ---- C 先の日付には直せない / 同じ日は何もしない ----
await page.getByTestId('staff-role-since-edit-ds_new').click(); await w(400);
R(await page.getByTestId('staff-role-move').count() === 1 && (await page.getByTestId('staff-role-move-date').inputValue()) === D2, 'C「日付を直す」で小窓が開き、いまの日付が入っている');
await page.getByTestId('staff-role-move-date').fill(F); await page.getByTestId('staff-role-move-ok').click(); await w(400);
R(msgs.some(m => /今日より先の日付には直せません/.test(m)) && await page.getByTestId('staff-role-move').count() === 1, 'C 先の日付は 知らせて止める(小窓は開いたまま)', msgs.slice(-1));
msgs.length = 0;

// ---- D 新しい管理者を 交代の日(D1)からに直す → 管理者が 2 名の知らせ ----
await page.getByTestId('staff-role-move-date').fill(D1); await page.getByTestId('staff-role-move-ok').click(); await w(500);
R(await page.getByTestId('staff-role-move').count() === 0, 'D 直すと 小窓が閉じる');
R(new RegExp(`${sl(D1)} から 管理者`).test(await chipNew.innerText()), 'D 行の表示が 交代の日からに変わる', await chipNew.allInnerTexts());
R(msgs.some(m => /管理者が 2 名になります/.test(m) && /検査 前任/.test(m) && /検査 新任/.test(m)), 'D その日に管理者が 2 名になることを知らせる(もう 1 人も直してもらう)', msgs);
msgs.length = 0;

// ---- E 前の管理者も 交代の日からに直す → 知らせは出ない ----
await page.getByTestId('staff-role-since-edit-ds_old').click(); await w(400);
await page.getByTestId('staff-role-move-date').fill(D1); await page.getByTestId('staff-role-move-ok').click(); await w(500);
R(new RegExp(`${sl(D1)} から 生活相談員`).test(await chipOld.innerText()), 'E 前の管理者の行も 交代の日からに変わる', await chipOld.allInnerTexts());
R(!msgs.some(m => /管理者が/.test(m)), 'E 管理者が 1 名にそろったので 知らせは出ない', msgs);

// ---- F 保存 → 開き直しても残る ----
await save(); await goSettings();
const sn = await staffOf('ds_new'), so = await staffOf('ds_old');
R(sn && sn.role === '管理者' && JSON.stringify(sn._roles) === JSON.stringify([{ until: D0, role: '介護職員', role2: '' }]), 'F 保存: 新しい管理者は 交代の前の日まで 介護職員', sn && sn._roles);
R(so && so.role === '生活相談員' && JSON.stringify(so._roles) === JSON.stringify([{ until: D0, role: '管理者', role2: '' }]), 'F 保存: 前の管理者は 交代の前の日まで 管理者', so && so._roles);
R(new RegExp(`${sl(D1)} から 管理者`).test(await page.getByTestId('staff-role-since-ds_new').innerText()), 'F 開き直しても 行の表示は 交代の日から');

// ---- G 日誌: 交代の日は 新しい管理者・その前の日は 前の管理者・今日は 新しい管理者 ----
await goDiary(D1); const g1 = await mgrLine(); R(/検査 新任は上記記録を確認しました/.test(g1), 'G 交代の日の日誌は 新しい管理者', g1);
await goDiary(D0); const g0 = await mgrLine(); R(/検査 前任は上記記録を確認しました/.test(g0), 'G その前の日の日誌は 前の管理者のまま', g0);
await goDiary(T); const gt = await mgrLine(); R(/検査 新任は上記記録を確認しました/.test(gt), 'G 今日の日誌は 新しい管理者(変わらない)', gt);

await b.close();
console.log(`\n結果: ok ${ok} / NG ${ng}`); process.exit(ng ? 1 : 0);
