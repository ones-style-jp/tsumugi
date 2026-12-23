// 2026-12-23(本部「12/1 から管理者が変わっているのに、12/1 の日誌は前の管理者のまま」
//   「副の役職にも 何日からを。役職も それぞれ 何日から何日まで」「日誌の生活相談員に 同じ方が 2 人いる」)
//   ① 従業員名簿: 主 / 副の役職の期間(いつから〜いつまで)が出て、「日付を直す」で直せる
//   ② 日誌: 同じ名前の方が 同じ役職の欄に 2 回出ない(主の役職の行 + 副の役職の行)
//   実行: node chk/chk_1223rolemove.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, name, extra) => { if (c) { ok++; console.log('  ok  ', name); } else { ng++; console.log('  NG  ', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const w = (ms) => new Promise(r => setTimeout(r, ms));
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sh = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const sl = (s) => s.replace(/-/g, '/');
const _t = new Date(); const _d1 = new Date(_t); _d1.setDate(_t.getDate() - 9); while (_d1.getDay() === 0 || _d1.getDay() === 6 || _d1.getDay() === 1) _d1.setDate(_d1.getDate() - 1); // 交代の日(過去の 火〜金)
const T = iso(_t), D1 = iso(_d1), D0 = sh(D1, -1), D2 = sh(D1, 1), F = sh(T, 3), Y = sh(T, -1);
const b = await chromium.launch();
const msgs = [];
const open = async (vp, staff, logs) => { const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => { msgs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(700);
  await page.evaluate(([staff, logs]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    d.diarySettings = { ...(d.diarySettings || {}), staff }; if (logs) d.diaryLogs = { ...(d.diaryLogs || {}), ...logs };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [staff, logs || null]);
  return { ctx, page }; };
let page = null;
const goDiary = async (date) => { await page.evaluate((date) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'diary', pid: null, date, ampm: 'AM', t: Date.now() })), date); await page.reload({ waitUntil: 'networkidle' }); await w(2200); };
const goSettings = async () => { await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await w(2000); { const vt = page.locator('[data-testid="settings-vtab-staff"]:visible'); if (await vt.count()) await vt.first().click(); else await page.locator('button:visible', { hasText: '従業員名簿' }).first().click(); } await w(800); }; // スマホは 上の横のタブ
const save = async () => { const sv = page.locator('button:visible', { hasText: /^保存$/ }); await sv.first().click(); await w(1500); };
const mgrLine = async () => ((await page.locator('text=は上記記録を確認しました').first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
const staffOf = async (id) => page.evaluate((id) => (JSON.parse(localStorage.getItem('daycareAppData_v3')).diarySettings.staff || []).find(x => x.id === id), id);
const pop = () => page.getByTestId('staff-role-pop');
const closePop = async () => { if (await pop().count()) { await page.getByTestId('staff-role-pop-close').click(); await w(300); } };
const openHist = () => page.locator('[data-testid="staff-role-pop-hist"]').evaluateAll(els => els.forEach(e => { e.open = true; })).catch(() => {}); // ★ 2026-12-23: 前の役職は「これまでの役職」の中(たたんである)
const openPop = async (id) => { await closePop(); await page.getByTestId(`staff-role-change-${id}`).click(); await w(400); await openHist(); };
const act = async (id) => { await page.getByTestId(`staff-role-pop-act-${id}`).click(); await w(250); };
const chip = (field, k) => pop().locator(`[data-testid="staff-role-period"][data-field="${field}"][data-k="${k}"]`);
const edit = (field, k) => pop().locator(`[data-testid="staff-role-period-edit"][data-field="${field}"][data-k="${k}"]`);
const txt = async (loc) => { await openHist(); return ((await loc.first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim(); };
const role2Of = async (id) => (await page.getByTestId(`staff-row-${id}`).getByTestId('staff-role2').count()) ? await page.getByTestId(`staff-row-${id}`).getByTestId('staff-role2').getAttribute('data-role2') : '';

// 交代の日 = D1。承認が 1 日おくれて、名簿の役職は D2 から変わっている(前任: D1 まで管理者 / 新任: D1 まで介護職員)
let o = await open({ width: 1366, height: 1000 }, [
  { id: 'ds_old', role: '生活相談員', role2: '', name: '検査 前任', ampm: 'both', _roles: [{ until: D1, role: '管理者', role2: '' }] },
  { id: 'ds_new', role: '管理者', role2: '', name: '検査 新任', ampm: 'both', _roles: [{ until: D1, role: '介護職員', role2: '' }] },
  { id: 'ds_sub', role: '介護職員', role2: '生活相談員', name: '検査 副職', ampm: 'both' },   // 副の役職(履歴なし = いつからが無い)
  { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' },
  { id: 'ds_k4', role: '機能訓練指導員', role2: '', name: '検査 訓練', ampm: 'both' } ]); page = o.page;

// ---- A 直す前: 交代の日(D1)の日誌は 前の管理者 ----
await goDiary(D1);
const a0 = await mgrLine(); R(/検査 前任は上記記録を確認しました/.test(a0), 'A 直す前: 交代の日の日誌は 前の管理者のまま(本部の報告の再現)', a0);

// ---- B 名簿の行は すっきり・「役職の変更」の小窓に 主 / 副の役職の期間 ----
await goSettings();
R(await page.locator('[data-testid="staff-role-period"]').count() === 0 && await page.locator('select[data-testid="staff-role2"]').count() === 0, 'B 行には 期間の札も 副の役職の選ぶ欄も 出さない');
R(await role2Of('ds_sub') === '生活相談員' && await role2Of('ds_k2') === '', 'B 副の役職のある方だけ 行に「副: 〇〇」の札');
await openPop('ds_new');
const tN0 = await txt(chip('role', 0)), tN1 = await txt(chip('role', 1));
R(new RegExp(`介護職員 はじめ 〜 ${sl(D1)}`).test(tN0) && new RegExp(`管理者 ${sl(D2)} 〜 現在`).test(tN1), 'B 新しい管理者の小窓: 主の役職の期間(介護職員 はじめ〜 / 管理者 承認の日〜現在)', [tN0, tN1]);
R(await edit('role', 0).count() === 0 && await edit('role', 1).count() === 1, 'B「日付を直す」は 主の 2 つめ以降');
R(await chip('role2', 0).count() === 0 && await page.getByTestId('staff-role-pop-act-subend').count() === 0 && /副の役職を付ける/.test(await txt(page.getByTestId('staff-role-pop-act-sub'))), 'B 副の役職が無い方: 副の行なし・「副の役職を付ける」だけ（終えるは出ない）');
R(await page.getByTestId('staff-role-pop-main').count() === 0 && await page.getByTestId('staff-role-pop-sub').count() === 0 && await page.getByTestId('staff-role-pop-hist').count() === 1, 'B 開いたときは いまの役職だけ（入力の欄は することを選んでから・前の役職は たたんである）');
await openPop('ds_sub');
const tS = await txt(chip('role2', 0)); R(/生活相談員 はじめ 〜 現在/.test(tS) && await edit('role2', 0).count() === 1, 'B 副の役職にも 期間が出る(はじめ 〜 現在)と「日付を直す」', tS);

// ---- C 主: 先の日付には直せない ----
await openPop('ds_new'); await edit('role', 1).click(); await w(400);
R(await page.getByTestId('staff-role-move').count() === 1 && (await page.getByTestId('staff-role-move-date').inputValue()) === D2 && await page.getByTestId('staff-role-move-date-to').count() === 0, 'C 主の役職の「日付を直す」: いつからだけ(いまの日付が入っている)');
await page.getByTestId('staff-role-move-date').fill(F); await page.getByTestId('staff-role-move-ok').click(); await w(400);
R(msgs.some(m => /今日より先の日付にできません/.test(m)) && await page.getByTestId('staff-role-move').count() === 1, 'C 先の日付は 知らせて止める(小窓は開いたまま)', msgs.slice(-1));
msgs.length = 0;

// ---- D 新しい管理者を 交代の日(D1)からに → 管理者が 2 名の知らせ ----
await page.getByTestId('staff-role-move-date').fill(D1); await page.getByTestId('staff-role-move-ok').click(); await w(500);
R(await page.getByTestId('staff-role-move').count() === 0 && await pop().count() === 1, 'D 直すと 日付の小窓だけ閉じる(役職の小窓は 開いたまま)');
R(new RegExp(`管理者 ${sl(D1)} 〜 現在`).test(await txt(chip('role', 1))) && new RegExp(`はじめ 〜 ${sl(D0)}`).test(await txt(chip('role', 0))), 'D 期間が 交代の日からに変わる(前の役職は その前の日まで)', await txt(chip('role', 1)));
R(msgs.some(m => /管理者が 2 名になります/.test(m) && /検査 前任/.test(m) && /検査 新任/.test(m)), 'D その日に管理者が 2 名になることを知らせる', msgs);
msgs.length = 0;

// ---- E 前の管理者も 交代の日からに → 知らせは出ない ----
await openPop('ds_old'); await edit('role', 1).click(); await w(400);
await page.getByTestId('staff-role-move-date').fill(D1); await page.getByTestId('staff-role-move-ok').click(); await w(500);
R(new RegExp(`生活相談員 ${sl(D1)} 〜 現在`).test(await txt(chip('role', 1))), 'E 前の管理者も 交代の日からに変わる');
R(!msgs.some(m => /管理者が/.test(m)), 'E 管理者が 1 名にそろったので 知らせは出ない', msgs);

// ---- F 副の役職: いつから・いつまで ----
await openPop('ds_sub'); await edit('role2', 0).click(); await w(400);
R(await page.getByTestId('staff-role-move-date-to').count() === 1 && (await page.getByTestId('staff-role-move-date').inputValue()) === '', 'F 副の役職の「日付を直す」: いつから(空 = はじめから)と いつまで');
await page.getByTestId('staff-role-move-date').fill(D1); await page.getByTestId('staff-role-move-ok').click(); await w(500);
const f1 = await txt(chip('role2', 1)); R(new RegExp(`生活相談員 ${sl(D1)} 〜 現在`).test(f1), 'F 副の役職の いつからを入れる', f1);
await edit('role2', 1).click(); await w(400);
await page.getByTestId('staff-role-move-date-to').fill(D0); await page.getByTestId('staff-role-move-ok').click(); await w(400);
R(msgs.some(m => /「いつまで」は、「いつから」と同じ日か/.test(m)), 'F いつまでが いつからより前は 止める', msgs.slice(-1)); msgs.length = 0;
await page.getByTestId('staff-role-move-date-to').fill(F); await page.getByTestId('staff-role-move-ok').click(); await w(500);
const f2 = await txt(chip('role2', 1)); R(new RegExp(`生活相談員 ${sl(D1)} 〜 ${sl(F)}`).test(f2), 'F 副の役職の いつまでを入れる(先の日でもよい)', f2);
R(new RegExp(`予定 ${sl(sh(F, 1))} から`).test(await txt(page.getByTestId('staff-role-pop-pending'))), 'F 先の日の終わりは「予定」の行にも出る', await txt(page.getByTestId('staff-role-pop-pending')));
await closePop();
R(await role2Of('ds_sub') === '生活相談員', 'F 終わりの日までは 行の「副: 生活相談員」の札は そのまま');

// ---- G 保存 → 開き直しても残る ----
await save(); await goSettings();
const sn = await staffOf('ds_new'), so = await staffOf('ds_old'), ss = await staffOf('ds_sub');
R(sn && sn.role === '管理者' && JSON.stringify(sn._roles) === JSON.stringify([{ until: D0, role: '介護職員', role2: '' }]), 'G 保存: 新しい管理者は 交代の前の日まで 介護職員', sn && sn._roles);
R(so && so.role === '生活相談員' && JSON.stringify(so._roles) === JSON.stringify([{ until: D0, role: '管理者', role2: '' }]), 'G 保存: 前の管理者は 交代の前の日まで 管理者', so && so._roles);
R(ss && ss.role === '介護職員' && (ss.role2 || '') === '' && JSON.stringify(ss._roles) === JSON.stringify([{ until: D0, role: '介護職員', role2: '' }, { until: F, role: '介護職員', role2: '生活相談員' }]), 'G 保存: 副の役職は 交代の日から 終わりの日まで', ss && ss._roles);
await openPop('ds_sub');
R(new RegExp(`${sl(D1)} 〜 ${sl(F)}`).test(await txt(chip('role2', 1))), 'G 開き直しても 期間は 直したまま');
// いつまでを消す → 終わりなしに戻る
await edit('role2', 1).click(); await w(400); await page.getByTestId('staff-role-move-clear-to').click(); await w(300); await page.getByTestId('staff-role-move-ok').click(); await w(500);
const g3 = await txt(chip('role2', 1)); R(new RegExp(`${sl(D1)} 〜 現在`).test(g3), 'G「空にする（終わりなし）」で いつまでを消せる', g3);
await closePop(); await save();

// ---- H 日誌: 交代の日は 新しい管理者・その前の日は 前の管理者・今日は 新しい管理者 ----
await goDiary(D1); const g1 = await mgrLine(); R(/検査 新任は上記記録を確認しました/.test(g1), 'H 交代の日の日誌は 新しい管理者', g1);
const boxD1 = await txt(page.getByTestId('diary-staffbox-生活相談員')); R(/検査 前任/.test(boxD1) && /検査 副職/.test(boxD1), 'H 交代の日の日誌の生活相談員の欄: 前の管理者と 副の役職の方', boxD1);
await goDiary(D0); const g0 = await mgrLine(); R(/検査 前任は上記記録を確認しました/.test(g0), 'H その前の日の日誌は 前の管理者のまま', g0);
const boxD0 = await txt(page.getByTestId('diary-staffbox-生活相談員')); R(!/検査 副職/.test(boxD0), 'H その前の日は 副の役職の方は 生活相談員の欄に出ない', boxD0);
await goDiary(T); const gt = await mgrLine(); R(/検査 新任は上記記録を確認しました/.test(gt), 'H 今日の日誌は 新しい管理者(変わらない)', gt);

// ---- J「役職の変更」の小窓で 変える・付ける・終える ----
await goSettings(); msgs.length = 0;
const inGroup = (role, id) => page.locator(`[data-testid="staff-group-${role}"] [data-testid="staff-row-${id}"]`).count();
await openPop('ds_k2'); await act('main');
const okB = page.getByTestId('staff-role-pop-main-ok'); const okSt = await okB.evaluate(el => { const c = getComputedStyle(el); return [parseFloat(c.borderTopWidth), c.backgroundColor, el.getBoundingClientRect().height]; });
R(await okB.isDisabled() && okSt[0] >= 1.5 && !/rgba\(0, 0, 0, 0\)|transparent/.test(okSt[1]) && okSt[2] >= 44, 'J 次の役職を選ぶまで「変える」は押せない（押せないときも ボタンの形: 枠と地の色）', okSt);
await page.getByTestId('staff-role-pop-main-sel').selectOption('看護師'); await w(250); R((await page.getByTestId('staff-role-pop-main-date').inputValue()) === T, 'J いつからは 今日が入っている');
R(await page.getByTestId('staff-role-pop-qual').count() === 1, 'J 資格が要る役職(看護師)を選ぶと 資格の欄が出る（資格を入れていない方）');
await okB.click(); await w(400);
R(msgs.some(m => /資格を選んでください/.test(m)) && (await staffOf('ds_k2')).role === '介護職員' && await page.getByTestId('staff-role-pop-main').count() === 1 && await chip('role', 1).count() === 0, 'J 資格を選ばないと 変えられない（知らせて止める）', msgs.slice(-1)); msgs.length = 0;
await page.getByTestId('staff-role-pop-qual').selectOption('看護師'); await okB.click(); await w(500);
R(await page.getByTestId('staff-role-pop-main').count() === 0 && (await page.getByTestId('staff-qual1-ds_k2').inputValue()) === '看護師', 'J 変えると 入力の欄は閉じる・選んだ資格は 行の「資格1」に入る');
R(new RegExp(`介護職員 はじめ 〜 ${sl(Y)}`).test(await txt(chip('role', 0))) && new RegExp(`看護師 ${sl(T)} 〜 現在`).test(await txt(chip('role', 1))), 'J 主の役職を変える: 前の役職は 前の日までに(終わりの日は 自動)', [await txt(chip('role', 0)), await txt(chip('role', 1))]);
await act('sub'); await page.getByTestId('staff-role-pop-sub-sel').selectOption('生活相談員'); await w(250); R(await page.getByTestId('staff-role-pop-qual').count() === 0, 'J 資格が入っている方には 資格の欄は出ない');
await page.getByTestId('staff-role-pop-sub-date').fill(D1); await page.getByTestId('staff-role-pop-sub-ok').click(); await w(500);
R(new RegExp(`生活相談員 ${sl(D1)} 〜 現在`).test(await txt(chip('role2', 1))), 'J 副の役職を付ける(いつから)', await txt(page.getByTestId('staff-role-pop-sub')));
await closePop();
R(await inGroup('看護師', 'ds_k2') === 1 && await role2Of('ds_k2') === '生活相談員', 'J 行は 新しい役職の枠へ・「副: 生活相談員」の札');
await openPop('ds_k2'); await act('subend'); await page.getByTestId('staff-role-pop-sub-end-date').fill(Y); await page.getByTestId('staff-role-pop-sub-end-ok').click(); await w(500);
R(new RegExp(`生活相談員 ${sl(D1)} 〜 ${sl(Y)}`).test(await txt(chip('role2', 1))) && await page.getByTestId('staff-role-pop-sub-end-ok').count() === 0 && await page.getByTestId('staff-role-pop-act-subend').count() === 0, 'J 副の役職を終える(いつまで)→ 期間に終わりが入り「終える」は消える', await txt(page.getByTestId('staff-role-pop-sub')));
await closePop(); R(await role2Of('ds_k2') === '', 'J 行の「副」の札が消える');
await save(); const sk = await staffOf('ds_k2');
R(sk && sk.role === '看護師' && (sk.role2 || '') === '' && JSON.stringify(sk._roles) === JSON.stringify([{ until: D0, role: '介護職員', role2: '' }, { until: Y, role: '介護職員', role2: '生活相談員' }]), 'J 保存: 役職の履歴に 主 / 副の変更が入る', sk && sk._roles);
R(!msgs.some(m => /エラー|失敗/.test(m)), 'J 知らせのエラーなし', msgs);
await o.ctx.close();

// ---- K 名簿に出ていない 同じ方の同じ役職の行(本部「名簿では 11 月の最後の日までなのに、日誌では 12/1 も管理者」) ----
o = await open({ width: 1366, height: 1000 }, [
  { id: 'ds_oa', role: '生活相談員', role2: '', name: '検査 前任', ampm: 'both', _roles: [{ until: D0, role: '管理者', role2: '' }] },   // 名簿に出る行(日付は直してある)
  { id: 'ds_ob', role: '生活相談員', role2: '', name: '検査　前任', ampm: 'both', _roles: [{ until: D1, role: '管理者', role2: '' }] },  // 名簿に出ない行(承認の日のまま)
  { id: 'ds_n', role: '管理者', role2: '', name: '検査 新任', ampm: 'both', _roles: [{ until: D0, role: '介護職員', role2: '' }] },
  { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' } ]); page = o.page; msgs.length = 0;
const mgrBox = async () => (await page.getByTestId('diary-staffbox-管理者').first().innerText()).split(/\n/).map(x => x.trim()).filter(x => /検査/.test(x));
await goDiary(D1); const k0 = await mgrBox(); R(k0.some(x => /前任/.test(x)) && k0.some(x => /新任/.test(x)), 'K 直す前: 交代の日の日誌の管理者の欄に 前の管理者も出る(本部の報告の再現)', k0);
await goSettings();
R(await page.getByTestId('staff-row-ds_oa').count() === 1 && await page.getByTestId('staff-row-ds_ob').count() === 0, 'K 名簿には 同じ方の行は 1 行だけ');
await openPop('ds_oa');
R(new RegExp(`管理者 はじめ 〜 ${sl(D0)}`).test(await txt(chip('role', 0))) && await page.getByTestId('staff-role-pop-twin').count() === 1, 'K 小窓: 期間は 交代の前の日まで・「もう 1 つの行の期間が ちがっています」の知らせ');
await page.getByTestId('staff-role-pop-twin-fix').click(); await w(500);
R(await page.getByTestId('staff-role-pop-twin').count() === 0, 'K「下の期間にそろえる」→ 知らせが消える');
await closePop(); await save();
const kb = await staffOf('ds_ob'); R(kb && JSON.stringify(kb._roles) === JSON.stringify([{ until: D0, role: '管理者', role2: '' }]) && kb.role === '生活相談員', 'K 保存: 出ていない行も 交代の前の日まで 管理者', kb && kb._roles);
await goDiary(D1); const k1 = await mgrBox(); R(k1.length === 1 && /新任/.test(k1[0]), 'K 交代の日の日誌の管理者の欄は 新しい管理者だけ', k1);
R(/検査 新任は上記記録を確認しました/.test(await mgrLine()), 'K「〇〇は上記記録を確認しました」も 新しい管理者');
// これからは 出ている行を直すと 出ていない行にも同じ履歴が入る
await goSettings(); await openPop('ds_oa'); await edit('role', 1).click(); await w(400);
await page.getByTestId('staff-role-move-date').fill(D2); await page.getByTestId('staff-role-move-ok').click(); await w(500);
R(await page.getByTestId('staff-role-pop-twin').count() === 0, 'K 日付を直しても ちがいの知らせは出ない(出ていない行も いっしょに直る)');
await act('main'); await page.getByTestId('staff-role-pop-main-sel').selectOption('看護師'); await w(250); await page.getByTestId('staff-role-pop-qual').selectOption('看護師'); await page.getByTestId('staff-role-pop-main-ok').click(); await w(500);
await closePop(); await save();
const ka = await staffOf('ds_oa'), kb2 = await staffOf('ds_ob');
R(ka && kb2 && ka.role === '看護師' && kb2.role === '看護師' && JSON.stringify(ka._roles) === JSON.stringify(kb2._roles) && ka._roles[0].until === D1, 'K 役職の変更・日付の直しは 出ていない行にも入る', [ka && ka._roles, kb2 && kb2._roles]);
await o.ctx.close();

// ---- L 資格が要る役職(生活相談員・機能訓練指導員・看護師)は 資格を入れてから保存 / 名簿の幅 / 退職 ----
o = await open({ width: 1440, height: 1000 }, [
  { id: 'ds_m', role: '管理者', role2: '', name: '検査 新任', ampm: 'both', quals: ['介護福祉士', ''] },
  { id: 'ds_k4', role: '機能訓練指導員', role2: '', name: '検査 訓練', ampm: 'both' },                    // 前からいる方(資格が空)
  { id: 'ds_k5', role: '生活相談員', role2: '', name: '検査 相談', ampm: 'both', quals: ['社会福祉士', ''] },
  { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' } ]); page = o.page; msgs.length = 0;
await goSettings();
R((await page.getByTestId('staff-qual1-ds_k4').getAttribute('data-need')) === '1' && /必須/.test(await page.getByTestId('staff-qual1-ds_k4').locator('option').first().innerText()) && (await page.getByTestId('staff-qual1-ds_k2').getAttribute('data-need')) === null && (await page.getByTestId('staff-qual1-ds_k5').getAttribute('data-need')) === null, 'L 資格が要る役職で 資格が空の方は「資格1」に必須の印（介護職員・資格のある方には出ない）');
const wq = await page.getByTestId('staff-qual1-ds_k5').evaluate(el => el.getBoundingClientRect().width), wr = await page.getByTestId('staff-row-ds_k5').evaluate(el => el.getBoundingClientRect().width);
R(wq <= 210 && wq >= 150 && wr <= 900, 'L 広い画面でも 資格の欄は 中身の大きさ・名簿は ほかの設定と同じ幅', [Math.round(wq), Math.round(wr)]);
// 前からいる方の資格が空でも ほかの直しの保存は止めない
await page.getByTestId('staff-from-ds_k2').fill(D0); await w(300); await save();
R(!msgs.some(m => /資格を入れてから/.test(m)) && (await staffOf('ds_k2'))._from === D0, 'L 前からいる方の資格が空でも ほかの直しの保存は止めない', msgs); msgs.length = 0;
// 新しく足した方は 資格を入れるまで保存できない
await page.getByTestId('staff-add-生活相談員').click(); await w(500);
const lrow = page.locator('[data-testid="staff-group-生活相談員"] [data-testid^="staff-row-"]').last(); const lid = (await lrow.getAttribute('data-testid')).replace('staff-row-', '');
await lrow.locator('input[placeholder="姓"]').fill('検査'); await lrow.locator('input[placeholder="名"]').fill('追加'); await lrow.locator('input[placeholder="名"]').blur(); await w(500);
await save();
R(msgs.some(m => /資格を入れてから、保存してください/.test(m) && /検査 追加（生活相談員）/.test(m)) && !(await staffOf(lid)), 'L 生活相談員に足した方は 資格を入れるまで 保存できない（名前と役職を知らせる）', msgs.slice(-1)); msgs.length = 0;
await page.getByTestId('staff-qual1-' + lid).selectOption({ index: 1 }); await w(300); await save();
const ladd = await staffOf(lid); R(!msgs.some(m => /資格を入れてから/.test(m)) && ladd && ladd.role === '生活相談員' && !!(ladd.quals || [])[0], 'L 資格を選ぶと 保存できる', [msgs, ladd && ladd.quals]); msgs.length = 0;
// 資格を消して保存 → 止める
await page.getByTestId('staff-qual1-ds_k5').selectOption(''); await w(300); await save();
R(msgs.some(m => /資格を入れてから/.test(m) && /検査 相談/.test(m)) && ((await staffOf('ds_k5')).quals || [])[0] === '社会福祉士', 'L 資格を消したままの保存は 止める', msgs.slice(-1)); msgs.length = 0;
await page.getByTestId('staff-qual1-ds_k5').selectOption('社会福祉士'); await w(300);
// 小窓で 資格が要る役職を 副に付ける → 資格の欄(必須)
await openPop('ds_k2'); await act('sub'); await page.getByTestId('staff-role-pop-sub-sel').selectOption('機能訓練指導員'); await w(250);
R(await page.getByTestId('staff-role-pop-qual').count() === 1, 'L 副の役職に 資格が要る役職を選んでも 資格の欄が出る');
await page.getByTestId('staff-role-pop-sub-ok').click(); await w(400);
R(msgs.some(m => /資格を選んでください/.test(m)) && await role2Of('ds_k2') === '', 'L 資格を選ばないと 付けられない', msgs.slice(-1)); msgs.length = 0;
await page.getByTestId('staff-role-pop-qual').selectOption({ index: 1 }); await page.getByTestId('staff-role-pop-sub-ok').click(); await w(500); await closePop();
R(await role2Of('ds_k2') === '機能訓練指導員' && !!(await page.getByTestId('staff-qual1-ds_k2').inputValue()), 'L 資格を選ぶと 付けられる（行の資格1 にも入る）');
// 退職: することに「退職・異動」・次の役職の一覧にも「退職」
await openPop('ds_k2'); await act('main');
R(await page.getByTestId('staff-role-pop-main-sel').locator('option[value="__retire"]').count() === 1, 'L 次の役職の一覧に「退職・異動（在籍を終える）」がある');
await page.getByTestId('staff-role-pop-main-sel').selectOption('__retire'); await w(250);
R(/いつまで（最後の勤務日）/.test(await txt(page.getByTestId('staff-role-pop-main'))) && /退職にする/.test(await txt(page.getByTestId('staff-role-pop-main-ok'))) && (await page.getByTestId('staff-role-pop-act-retire').getAttribute('aria-pressed')) === 'true', 'L 退職を選ぶと 日付は「いつまで（最後の勤務日）」・ボタンは「退職にする」');
await page.getByTestId('staff-role-pop-main-date').fill(F); await page.getByTestId('staff-role-pop-main-ok').click(); await w(500);
R(new RegExp(`在籍は ${sl(F)} まで`).test(await txt(page.getByTestId('staff-role-pop-to'))) && (await page.getByTestId('staff-to-ds_k2').inputValue()) === F, 'L 退職にすると 在籍の「いつまで」に入る（小窓にも出る）', await txt(page.getByTestId('staff-role-pop-to')));
await closePop(); await save();
const lk2 = await staffOf('ds_k2'); R(lk2 && lk2._to === F && lk2.role === '介護職員' && lk2.role2 === '機能訓練指導員', 'L 保存: 最後の勤務日が入る（役職は そのまま）', lk2 && [lk2._to, lk2.role, lk2.role2]);
await openPop('ds_m'); await act('retire'); R((await page.getByTestId('staff-role-pop-main-sel').inputValue()) === '__retire', 'L「退職・異動」のボタンからも 同じ入力へ'); await act('retire'); R(await page.getByTestId('staff-role-pop-main').count() === 0, 'L もう一度押すと 入力の欄を閉じる'); await closePop();
R(!msgs.some(m => /エラー|失敗/.test(m)), 'L 知らせのエラーなし', msgs);
await o.ctx.close();
// スマホ: 小窓が画面に収まる・することのボタンは 44px
o = await open({ width: 390, height: 844 }, [ { id: 'ds_m', role: '管理者', role2: '生活相談員', name: '検査 新任', ampm: 'both', quals: ['介護福祉士', ''], _roles: [{ until: D0, role: '介護職員', role2: '' }] } ]); page = o.page;
await goSettings(); await openPop('ds_m');
const ph = await page.evaluate(() => { const d = document.querySelector('[data-testid="staff-role-pop"] [role="dialog"]').getBoundingClientRect(); const bs = [...document.querySelectorAll('[data-testid^="staff-role-pop-act-"]')].map(b => b.getBoundingClientRect()); return { l: d.left, r: d.right, n: bs.length, minH: Math.min(...bs.map(b => b.height)), maxR: Math.max(...bs.map(b => b.right)) }; });
R(ph.l >= 0 && ph.r <= 390 && ph.n === 4 && ph.minH >= 44 && ph.maxR <= ph.r, 'L スマホ: 小窓は画面の中・することは 4 つ（44px 以上）', ph);
await o.ctx.close();

// ---- I 日誌: 同じ方が 同じ役職の欄に 2 回出ない(主の役職の行 + 副の役職の行・名前の字が 髙 / 高 で違っても) ----
const dupStaff = [
  { id: 'ds_a', role: '管理者', role2: '生活相談員', name: '検査 髙任', ampm: 'both' },                 // 1 行にまとめた行(副 = 生活相談員)
  { id: 'ds_b', role: '生活相談員', role2: '', name: '検査 高任', ampm: 'both', _to: Y },               // まとめる前の 生活相談員の行(きのうまで)
  { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' } ];
const names = async (role) => (await page.getByTestId(`diary-staffbox-${role}`).first().innerText()).split(/\n/).map(x => x.trim()).filter(x => /検査/.test(x));
o = await open({ width: 1366, height: 1000 }, dupStaff, { [`${D1}_AM`]: { staff: {} } }); page = o.page;
await goDiary(D1);
const i1 = await names('生活相談員'), i2 = await names('管理者');
R(i1.length === 1, 'I 生活相談員の欄に 同じ方は 1 回だけ(直す前は 2 回)', i1); R(i2.length === 1, 'I 管理者の欄には 今までどおり 1 回', i2);
await goDiary(T); const i3 = await names('生活相談員'); R(i3.length === 1 && /髙任/.test(i3[0]), 'I 今日(前の行の在籍が終わったあと)も 1 回', i3);
await o.ctx.close();
// 副の役職の行にチェックがあるときは その行を残す(チェックが消えて見えない)
o = await open({ width: 390, height: 844 }, dupStaff, { [`${D1}_AM`]: { staff: { ds_a: true, 'ds_a@sub:生活相談員': true }, staffSubV: 1 } }); page = o.page;
await goDiary(D1);
const pa = page.getByTestId('dpc-staff-ds_a'), pb = page.getByTestId('dpc-staff-ds_b');
R(await pa.count() === 2 && await pb.count() === 0 && (await pa.nth(1).getAttribute('aria-pressed')) === 'true', 'I スマホ: 副の役職の行にチェックがあれば その行を残す(チェックつき)', [await pa.count(), await pb.count()]);
await o.ctx.close();
o = await open({ width: 390, height: 844 }, dupStaff, { [`${D1}_AM`]: { staff: { ds_b: true } } }); page = o.page;
await goDiary(D1);
R(await page.getByTestId('dpc-staff-ds_b').count() === 1 && await page.getByTestId('dpc-staff-ds_a').count() === 1 && (await page.getByTestId('dpc-staff-ds_b').getAttribute('aria-pressed')) === 'true', 'I スマホ: 主の役職の行にチェックがあれば その行を残す');
await o.ctx.close();

// ---- M 名前が空の管理者の行(本部の閲覧用の行)が先にあっても、日誌の管理者は 名簿の管理者 ----
o = await open({ width: 1366, height: 1000 }, [
  { id: 'ds_sync_hq_viewer', role: '管理者', name: '' },
  { id: 'ds_n', role: '管理者', role2: '', name: '検査 新任', ampm: 'both' },
  { id: 'ds_k2', role: '介護職員', role2: '', name: '検査 介護', ampm: 'both' } ]); page = o.page;
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), manager: '検査 古い' }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
await goDiary(T); const m1 = await mgrLine(); R(/検査 新任は上記記録を確認しました/.test(m1), 'M 名前が空の管理者の行があっても 日誌の管理者は 名簿の管理者(事業所情報の前の名前にならない)', m1);
await o.ctx.close();

await b.close();
console.log(`\n結果: ok ${ok} / NG ${ng}`); process.exit(ng ? 1 : 0);
