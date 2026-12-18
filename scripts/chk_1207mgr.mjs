// 2026-12-07 trial697(計画書の提案 段 1・本部「管理者が変わったら送付状や計画書の名前を自動で」):
//   ① 前に作った通所介護計画書を印刷し直しても、説明・同意の日の管理者(前任)のまま
//   ② 複製して更新すると、作成者が前任(そのときの管理者)なら今の管理者(新任)に・印刷の管理者も新任
//   ③ 「管理者（印刷）」に入れた名前が印刷に出る・空のときの見本は自動の名前
//   ④ 各種連絡の送付状: 覚えていた担当(前任::管理者)が今の名簿に無いときは既定に戻る
//   実行: node scripts/chk_1207mgr.mjs [port]
import { chromium } from 'playwright';

// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const S = await page.evaluate(() => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k));
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; const t = new Date(); const y = new Date(t); y.setDate(t.getDate() - 1); const p = new Date(t); p.setDate(t.getDate() - 40);
  const rw = (x) => `令和${x.getFullYear() - 2018}年${x.getMonth() + 1}月${x.getDate()}日`;
  d.diarySettings = d.diarySettings || {}; const st0 = (d.diarySettings.staff || []).map(s => (s && (s.role === '管理者' || s.role2 === '管理者')) ? { ...s, role: s.role === '管理者' ? '介護職員' : s.role, role2: s.role2 === '管理者' ? '' : (s.role2 || '') } : s);
  d.diarySettings.staff = [...st0, { id: 'st_chk_old', name: '見本 前任', role: '生活相談員', _roles: [{ until: iso(y), role: '管理者' }] }, { id: 'st_chk_new', name: '見本 新任', role: '管理者', _from: iso(t) }];
  d.storeMembers = (d.storeMembers || []).map(m => ({ ...m, isAdmin: false, roleLabel: m.roleLabel === '管理者' ? '介護職員' : m.roleLabel })).concat([{ id: 'm_chk_new', name: '見本 新任', roleLabel: '管理者', isAdmin: true }]);
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), manager: '見本 新任', managerLast: '見本', managerFirst: '新任' };
  const pt = (d.patients || []).find(x => x.status === '利用中' && !x.endDate); const pid = pt.id;
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(x => x.patientId !== pid).concat([{ id: `tk_${pid}_chk`, patientId: pid, createdAt: p.getTime(), createdDate: rw(p), setsumeiDate: rw(p), setsumeisha: '見本 前任', doui: '同意', author: '見本 前任', authorJob: '管理者', longGoal: '見本の長期目標', shortGoal: '見本の短期目標' }]);
  d.generalFaxDraft = { selectedManager: '見本 前任::管理者', subject: '見本', memo: '' };
  localStorage.setItem(k, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid, t: Date.now() })); return { pid }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
const printHtml = () => page.evaluate(() => { const el = document.getElementById('tk-print-area'); return el ? el.innerHTML : ''; });
const mgrOf = (h) => { const m = h.match(/管理者：([^<　]*)/); return m ? m[1].trim() : null; };
// ①
{ const h = await printHtml(); r.old_print_old_mgr = mgrOf(h) === '見本 前任'; if (!r.old_print_old_mgr) console.log('① 管理者', mgrOf(h), 'len', h.length); }
// ②
await (await _kkNew(page, true)).click(); await page.waitForTimeout(900);
{ const h = await printHtml(); r.dup_print_new_mgr = mgrOf(h) === '見本 新任';
  const au = await page.locator('input[placeholder="直接入力もできます"]').first().inputValue().catch(() => '');
  r.dup_author_new = au === '見本 新任' && (await page.getByTestId('tk-author-job').inputValue()) === '管理者';
  if (!r.dup_print_new_mgr || !r.dup_author_new) console.log('② 管理者', mgrOf(h), '作成者', au); }
// ③
// ★ trial762: 管理者の欄は選ぶ欄(管理者の役職の方だけ・空=自動)
{ const sel = page.getByTestId('tk-mgr'); r.mgr_placeholder_auto = (await sel.getAttribute('data-auto')) === '見本 新任';
  const opts = (await sel.locator('option').allTextContents()).map(t => t.trim()); r.mgr_only_admins = opts.some(t => t.includes('見本 新任')) && !opts.some(t => t === '見本 前任');
  if (!r.mgr_only_admins) console.log('③ 候補', JSON.stringify(opts));
  await sel.selectOption(''); await page.waitForTimeout(500); r.mgr_override_printed = mgrOf(await printHtml()) === '見本 新任' && (await sel.inputValue()) === ''; }
// ④ 各種連絡: 保存しないで画面を移る(複製は捨てる)
await page.evaluate(() => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'general_fax', pid: null, t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
{ const vals = await page.evaluate(() => [...document.querySelectorAll('select')].map(s => ({ v: s.value, o: [...s.options].map(o => o.value) })).filter(x => x.o.some(v => String(v).includes('::')))); 
  r.fax_has_select = vals.length > 0; r.fax_not_old = vals.length > 0 && vals.every(x => x.v !== '見本 前任::管理者') && vals.some(x => x.v && x.o.includes(x.v));
  if (!r.fax_not_old) console.log('④', JSON.stringify(vals).slice(0, 300)); }
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
