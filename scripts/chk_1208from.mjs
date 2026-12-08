// 2026-12-08 trial711(本部の要望):
//   A 提供記録入力で欠席にするとき「誰からの連絡か」を選ぶ → 保存で休み連絡の控え(fromPre)に入る
//   B 休み連絡を開くと「連絡者」に初めから入っている(編集済の印にはしない)
//   C 申し送り: 誰から聞いたか(候補・その他は自由に入力)→ 申し送りと支援経過表の連絡元に入る・直せる
//   D 支援経過表: 欠席の行の連絡元が選んだ方になる(行を作る所を部品の外へ出しても前と同じに出る)
//   E 個人ファイルの「契約・同意関係」: 同じタブの中が 2 つに分かれる・足す所を選べる・移せる・前からのファイルは題名で分かれる
//   F モニタリングの AI 下書き: 渡す文に その月の支援経過表の記録が入る(連絡元の名前は渡さない・事務的な行は入れない)
//   実行: node scripts/chk_1208from.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const RES = 'tsumugi_resume_view', FAXK = 'tsumugiOpenFax', UPD = 'tsumugiSidebarOpen', MONK = 'tsumugiMonJump';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
let sent = null;
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  sent = JSON.parse(route.request().postData() || '{}');
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ s1: { sel: '', text: '検査の文1' }, goal: { sel: '', text: '検査の文2' }, s2: { sel: '', text: '検査の文3' }, s3: { sel: '', text: '検査の文4' }, s4: { sel: '', text: '検査の文5' } }) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const now = new Date(); const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; const today = iso(now); const ym = today.slice(0, 7);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAGCAYAAAD68A/GAAAAFElEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC';
const FAM = 'ご家族（長女 検査 家族）';
const S = await page.evaluate(({ today, ym, PNG, UPD }) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = Number(ym.slice(0, 4)), M = Number(ym.slice(5, 7)); const dd = Number(today.slice(8, 10));
  const p = d.patients.find(x => x.status === '利用中' && !x.endDate);
  p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.pauseHistory = []; d.holidays = [];
  p.familyName = '検査 家族'; p.familyLastName = '検査'; p.familyFirstName = '家族'; p.familyRelation = '長女'; p.emergencyContacts = []; p.cmName = '検査 ケアマネ'; p.relatedParties = [{ name: '検査 花子', relation: 'ヘルパー（訪問介護）', office: '見本ヘルパーステーション' }];
  d.ticketRecords = (d.ticketRecords || []).filter(t => !(t.patientId === p.id && Number(t.year || Y) === Y && String(t.date || '').startsWith(`${M}月`)));
  const first = dd >= 3 ? [1, 2] : [];
  first.forEach((day, i) => d.ticketRecords.push({ id: `chk_from_${i}`, patientId: p.id, name: p.name, date: `${M}月${day}日`, year: Y, status: '出席', bpUpSt: '120', bpDnSt: '70', plSt: '72', temp: '36.5', kibunArrival: 'good', tokki: i ? '歩行は安定' : '', exercises: {} }));
  d.faxDataStore = {}; d.scheduleEvents = []; d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== `${Y}年${M}月`);
  const pf = p.personalFile = p.personalFile || {};
  pf.supportProgress = [
    { id: 'sp_chk1', date: `${ym}-01`, staff: '検査 職員', from: 'ご家族（長女 検査 家族）', content: '自宅で転倒したとの連絡あり。痛みは無く受診はしていないとのこと' },
    { id: 'sp_chk2', date: `${ym}-02`, staff: '検査 職員', from: '', content: '夜間の眠りが浅い日が続いていると本人より' },
    { id: 'sp_chk_old', date: '2025-01-15', staff: '検査 職員', from: '', content: '去年の記録は渡さない' },
  ]; pf.supportProgressHidden = [];
  pf.files = (pf.files || []).filter(f => f.categoryId !== 'cat_2').concat([
    { id: 'pf_chk_a', categoryId: 'cat_2', name: 'a.png', title: '個人情報使用同意書', type: 'image', mimeType: 'image/png', data: PNG, fileDate: `${ym}-01`, uploadedAt: new Date().toISOString() },
    { id: 'pf_chk_b', categoryId: 'cat_2', name: 'b.png', title: '重要事項説明書', type: 'image', mimeType: 'image/png', data: PNG, fileDate: `${ym}-01`, uploadedAt: new Date().toISOString() },
  ]);
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem(UPD, '0'); return { pid: p.id, name: p.name, M, has2: first.length === 2 };
}, { today, ym, PNG, UPD });
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const go = async (view, pid, extra) => { await page.evaluate(([k, v, pid]) => { Object.keys(sessionStorage).forEach(x => { if (/resume/i.test(x) && x !== k) sessionStorage.removeItem(x); }); sessionStorage.setItem(k, JSON.stringify({ view: v, pid: pid == null ? null : pid, t: Date.now(), ampm: 'AM' })); }, [RES, view, pid]); if (extra) await extra(); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };

// ---------- F モニタリング(先に: 今日の欠席を入れる前の状態で)
await go('monitoring', null, () => page.evaluate(([k, ym]) => sessionStorage.setItem(k, JSON.stringify({ ym, filter: 'none' })), [MONK, ym]));
{ const row = page.locator('.tsu-mon-table tbody tr', { hasText: S.name }).first(); r.f_row = (await row.count()) === 1;
  if (r.f_row) { await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(300);
    await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
    await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(2500); }
  const pr = sent && sent.messages && sent.messages[0] ? String(sent.messages[0].content) : '';
  r.f_prompt_has_sp = /支援経過表（当月に職員が残した経過の記録/.test(pr) && pr.includes('自宅で転倒したとの連絡あり') && pr.includes('夜間の眠りが浅い');
  r.f_from_no_name = pr.includes(`${S.M}月1日（ご家族より）`) && !pr.includes('検査 家族');
  r.f_no_other_month = !pr.includes('去年の記録は渡さない');
  r.f_no_clerical = !/モニタリング（[^）]*）を実施|アカウント発行/.test(pr);
  r.f_rule = pr.includes('心身や生活の様子に関わるものは文に反映する');
  if (process.argv.includes('--dump')) console.log(pr);
  if (!r.f_prompt_has_sp) console.log('PROMPT', pr.slice(0, 200), '...', (pr.match(/支援経過表[\s\S]{0,300}/) || [''])[0]); }

// ---------- A 提供記録入力: 欠席 + 誰から
await go('record', null);
{ const sel = page.locator(`tr[data-rv-pid="${S.pid}"] select`).first();
  if (!(await sel.count())) console.log('ROW?', await page.locator('tr[data-rv-pid]').count(), (await page.locator('body').innerText()).slice(0, 200).replace(/\n/g, '|'));
  await sel.selectOption('欠席'); await page.waitForTimeout(400);
  const fp = page.getByTestId('rv-abs-from'); r.a_pick_shown = (await fp.count()) === 1;
  const opts = await fp.locator('option').allInnerTexts(); r.a_options = opts.includes('ご本人') && opts.includes(FAM) && opts.includes('ご家族') && opts.includes('ケアマネジャー（検査 ケアマネ）') && opts.includes('ヘルパー（訪問介護）（検査 花子）') && opts.includes('その他（自由に入力）');
  if (!r.a_options) console.log('OPTS', JSON.stringify(opts));
  await fp.selectOption(FAM); await page.locator('button', { hasText: /^体調不良$/ }).first().click(); await page.waitForTimeout(150);
  await page.locator('button', { hasText: /^確定$/ }).last().click(); await page.waitForTimeout(3500);
  const d = await data(); const f = (d.faxDataStore || {})[`${today}_${S.pid}`] || {};
  r.a_saved_fromPre = f.fromPre === FAM && f.reporter === undefined && f.status === undefined;
  const t = (d.ticketRecords || []).find(x => x.patientId === S.pid && x.date === `${S.M}月${Number(today.slice(8, 10))}日`);
  r.a_record_absent = !!t && t.status === '欠席' && /体調不良/.test(t.tokki || '') && t.absFrom === undefined;
  if (!r.a_saved_fromPre) console.log('FAX', JSON.stringify(d.faxDataStore).slice(0, 300)); }

// ---------- B 休み連絡: 連絡者に初めから入る
await go('absence_fax', S.pid, () => page.evaluate(([k, pid, today]) => sessionStorage.setItem(k, JSON.stringify({ type: 'absence', patientId: pid, date: today })), [FAXK, S.pid, today]));
{ const rep = page.getByTestId('fax-reporter'); r.b_form_open = (await rep.count()) >= 1;
  r.b_reporter_prefilled = r.b_form_open && (await rep.first().inputValue()) === FAM;
  if (r.b_form_open) { await rep.first().fill('ご本人（電話）'); await page.waitForTimeout(300); r.b_reporter_editable = (await rep.first().inputValue()) === 'ご本人（電話）'; } }

// ---------- C 申し送り
await go('dashboard', null);
{ await page.getByTestId('home-memo-add').click(); await page.waitForTimeout(400);
  const bt = page.getByTestId('memo-pt'); await bt.click(); await page.waitForTimeout(300); const o = page.locator(`[data-testid="memo-pt-opt"][data-value="${S.pid}"]`); await o.scrollIntoViewIfNeeded(); await o.click(); await page.waitForTimeout(300);
  await page.getByTestId('memo-text').fill('朝に痛み止めを飲んだとのこと。運動は軽めに');
  const mf = page.getByTestId('memo-from'); const opts = await mf.locator('option').allInnerTexts(); r.c_options = opts.includes(FAM) && opts.includes('職員') && opts.includes('主治医・医療機関');
  await mf.selectOption({ label: 'その他（自由に入力）' }); await page.waitForTimeout(200);
  await page.getByTestId('memo-from-other').fill('近所の方'); await page.getByTestId('memo-sp').check();
  await page.getByTestId('memo-save').click(); await page.waitForTimeout(1000);
  let d = await data(); let m = (d.scheduleEvents || []).find(e => e.kind === 'memo'); r.c_memo_from_other = !!m && m.from === '近所の方';
  const pt = d.patients.find(x => x.id === S.pid); const row = ((pt.personalFile || {}).supportProgress || []).find(e => m && e.memoId === m.id); r.c_sp_row_from = !!row && row.from === '近所の方';
  r.c_home_meta = /近所の方より/.test(await page.getByTestId(`memo-row-${m.id}`).first().innerText().catch(() => ''));
  await page.getByTestId(`memo-edit-${m.id}`).first().click(); await page.waitForTimeout(400);
  r.c_edit_shows_other = (await page.getByTestId('memo-from-other').inputValue().catch(() => '')) === '近所の方';
  await page.getByTestId('memo-from').selectOption('ご本人'); await page.waitForTimeout(150); r.c_other_hidden = (await page.getByTestId('memo-from-other').count()) === 0;
  await page.getByTestId('memo-save').click(); await page.waitForTimeout(1000);
  d = await data(); const m2 = (d.scheduleEvents || []).filter(e => e.kind === 'memo'); r.c_edit_from = m2.length === 1 && m2[0].id === m.id && m2[0].from === 'ご本人';
  // 選ばないに戻す
  await page.getByTestId(`memo-edit-${m.id}`).first().click(); await page.waitForTimeout(400); await page.getByTestId('memo-from').selectOption(''); await page.getByTestId('memo-save').click(); await page.waitForTimeout(900);
  d = await data(); const m3 = (d.scheduleEvents || []).find(e => e.id === m.id); r.c_clear_from = !!m3 && !m3.from; }

// ---------- D 支援経過表 / E 契約・同意関係(個人ファイル)
await go('master', S.pid);
{ await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click(); await page.getByTestId('personal-file-modal').waitFor({ timeout: 8000 }); await page.waitForTimeout(600);
  const pfm = page.getByTestId('personal-file-modal');
  await pfm.locator('button:visible', { hasText: '支援経過表' }).first().click(); await page.waitForTimeout(900);
  const froms = await pfm.locator('input[placeholder="連絡元"]').evaluateAll(els => els.map(e => e.value));
  const txts = await pfm.locator('textarea').evaluateAll(els => els.map(e => e.value));
  r.d_rows_render = froms.length >= 4;
  r.d_abs_row_from = txts.some((t, i) => /^欠席/.test(t) && /体調不良/.test(t)) && froms.includes('ご本人（電話）');   // 休み連絡の連絡者を書き直したあとは、その値
  r.d_memo_row = froms.includes('近所の方');
  if (!r.d_abs_row_from || !r.d_rows_render) console.log('SP', JSON.stringify(froms), JSON.stringify(txts.map(t => t.slice(0, 20))));
  await pfm.locator('button:visible', { hasText: '契約・同意関係' }).first().click(); await page.waitForTimeout(800);
  const cnt = async (k) => (await page.getByTestId(`pf-sub-count-${k}`).innerText().catch(() => '')).trim();
  r.e_two_sections = (await page.getByTestId('pf-sub-contract').count()) === 1 && (await page.getByTestId('pf-sub-consent').count()) === 1;
  r.e_legacy_split = (await cnt('contract')) === '1件' && (await cnt('consent')) === '1件' && (await page.getByTestId('pf-sub-consent').locator('input[placeholder="タイトル"]').first().inputValue()) === '個人情報使用同意書';
  await page.getByTestId('pf-sub-pick-consent').click(); await page.waitForTimeout(150);
  await page.locator('[data-testid="pf-files"] input[type=file]').first().setInputFiles({ name: 'doui2.png', mimeType: 'image/png', buffer: Buffer.from(PNG.split(',')[1], 'base64') }); await page.waitForTimeout(800);
  await page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(1800);
  r.e_upload_to_consent = (await cnt('consent')) === '2件' && (await cnt('contract')) === '1件';
  let d = await data(); let fl = (d.patients.find(x => x.id === S.pid).personalFile.files || []).filter(f => f.categoryId === 'cat_2'); r.e_sub_saved = fl.some(f => f.name === 'doui2.png' && f.sub === 'consent') && fl.filter(f => f.sub === undefined).length === 2;
  await page.getByTestId('pf-sub-contract').getByTestId('pf-sub-move').first().click(); await page.waitForTimeout(900);
  r.e_move = (await cnt('contract')) === '0件' && (await cnt('consent')) === '3件';
  d = await data(); fl = (d.patients.find(x => x.id === S.pid).personalFile.files || []).filter(f => f.categoryId === 'cat_2'); r.e_move_saved = fl.some(f => f.id === 'pf_chk_b' && f.sub === 'consent');
  // ほかのタブは今までどおり(分かれない)
  await pfm.locator('button:visible', { hasText: '基本情報' }).first().click(); await page.waitForTimeout(500); r.e_other_tab_plain = (await page.getByTestId('pf-sub-pick').count()) === 0; }
r.no_pageerror = errs.length === 0;
let bad = 0; for (const [k, v] of Object.entries(r)) { console.log((v ? 'OK  ' : 'NG  ') + k); if (!v) bad++; }
console.log(bad ? `NG ${bad}` : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad ? 1 : 0);
