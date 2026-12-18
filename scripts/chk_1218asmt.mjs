// 2026-12-18 本部「アセスメントシートは作り直して大丈夫」trial777: 課題分析標準項目(23 項目)の形
//   ① 3-2 の記録がある方: 開くと ADL・IADL・排泄・清潔・食事が 3-2 から入り「未保存」と知らせ → 保存 → 読み直しても残る(items・date)
//   ② 1〜8 基本情報はフェイスシートの内容(主訴)を見せる
//   ③ 選択肢を押して変え、一言を入れて保存 → 個人ファイルのアセスメントにも同じ内容 / 作成予定の ① に印
//   ④ ダウンロードの HTML に 23 項目の題と選んだ値
//   ⑤ 3-2 の無い方は知らせなし・空のまま
//   実行: node scripts/chk_1218asmt.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const K = 'daycareAppData_v3';
const ids = await page.evaluate((K) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const ps = d.patients.filter(x => x.status === '利用中'); const A = ps[0], B = ps[1]; const now = Date.now();
  A.personalFile = { ...(A.personalFile || {}), assessment: undefined, faceSheet: { ...((A.personalFile || {}).faceSheet || {}), needs: '見本の主訴（歩いて買い物に行きたい）' } };
  B.personalFile = { ...(B.personalFile || {}), assessment: undefined };
  d.seikatsuKinouRecords = [{ id: 'sk_asmt_a', patientId: A.id, createdAt: now - 5 * 864e5, _savedAt: now - 5 * 864e5, recordDate: '令和8年12月1日', adl: { '食事': '自立', '移乗': '見守り', '歩行': '一部介助', '入浴': '一部介助', '整容': '自立', 'トイレ動作': '見守り', '排便管理': '自立', '排尿管理': '自立', '更衣': '自立', '階段昇降': '一部介助' }, kikyo: { '寝返り': '自立' }, iadl: { '調理': '全介助', '買い物': '一部介助', '掃除': '自立' }, shinshin: { '嚥下障害': '軽度', '筋力低下': '中等度', '聴力低下': '軽度' }, ninchi: '', kadai: '', bikou: '' }];
  d.seikatsuKinouRecords = d.seikatsuKinouRecords.filter(x => x.patientId !== B.id);
  localStorage.setItem(K, JSON.stringify(d)); return { A: A.id, B: B.id }; }, K);
const go = async (v, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [v, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const sel = (k) => page.evaluate((k) => { const b = document.querySelector(`[data-testid="asmt-${k}-opt"][aria-pressed="true"]`); return b ? b.getAttribute('data-opt') : ''; }, k);
const note = (k) => page.getByTestId(`asmt-${k}-note`).inputValue();
const saved = (pid) => page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); const p = d.patients.find(x => x.id === pid); return (p.personalFile || {}).assessment || null; }, [K, pid]);
// ①
await go('tsusho_assess', ids.A);
r.prefill_note = (await page.getByTestId('asmt-prefilled').count()) === 1 && (await page.getByTestId('asmt-dirty').count()) === 1;
r.adl = (await sel('adl')) === '一部介助' && /移乗 見守り/.test(await note('adl')) && /歩行 一部介助/.test(await note('adl'));
r.iadl = (await sel('iadl')) === '全介助' && /調理 全介助/.test(await note('iadl'));
r.haisetsu = (await sel('haisetsu')) === '見守り';
r.seiketsu = (await sel('seiketsu')) === '一部介助';
r.shokuji = (await sel('shokuji')) === '自立' && /嚥下障害 軽度/.test(await note('shokuji'));
r.health_comm = /筋力低下 中等度/.test(await note('health')) && /聴力低下 軽度/.test(await note('comm'));
// ②
await page.getByTestId('asmt-basic-toggle').click(); await page.waitForTimeout(200);
r.basic_needs = /見本の主訴/.test(await page.getByTestId('asmt-basic').innerText());
// ③
await page.locator('[data-testid="asmt-reason-opt"][data-opt="更新（定期）"]').click();
await page.locator('[data-testid="asmt-rhythm-opt"][data-opt="規則的"]').click();
await page.getByTestId('asmt-sonota-note').fill('見本の留意事項');
await page.getByTestId('asmt-text').fill('見本のまとめ');
await page.getByTestId('asmt-save').click(); await page.waitForTimeout(1200);
const s1 = await saved(ids.A);
r.saved = !!s1 && s1.items && s1.items.reason.v === '更新（定期）' && s1.items.rhythm.v === '規則的' && s1.items.adl.v === '一部介助' && s1.items.sonota.note === '見本の留意事項' && s1.text === '見本のまとめ' && /^\d{4}-\d\d-\d\d$/.test(s1.date || '');
await go('tsusho_assess', ids.A);
r.reload_kept = (await page.getByTestId('asmt-prefilled').count()) === 0 && (await page.getByTestId('asmt-dirty').count()) === 0 && (await sel('reason')) === '更新（定期）' && (await note('sonota')) === '見本の留意事項';
// 選び直して外す(同じものを押すと外れる)
await page.locator('[data-testid="asmt-rhythm-opt"][data-opt="規則的"]').click();
r.toggle_off = (await sel('rhythm')) === '' && (await page.getByTestId('asmt-dirty').count()) === 1;
await page.getByTestId('asmt-save').click(); await page.waitForTimeout(1000);
r.toggle_saved = !((await saved(ids.A)).items.rhythm);
// ④
await page.getByTestId('asmt-download').click(); await page.waitForTimeout(800);
const html = await page.evaluate(() => (window.__tsuLastDlDoc && window.__tsuLastDlDoc.html) || '');
r.dl = /課題分析標準項目/.test(html) && /今回のアセスメントの理由/.test(html) && /その他留意すべき事項/.test(html) && /見本の留意事項/.test(html) && /見本のまとめ/.test(html) && /見本の主訴/.test(html);
// ③' 作成予定の ① に印
r.tab_done = await page.evaluate(() => { const t = [...document.querySelectorAll('button,a')].find(x => /アセスメントシート/.test(x.textContent || '')); return !!t && !/未/.test(t.textContent || ''); });
// ⑤
await go('tsusho_assess', ids.B);
r.none_for_b = (await page.getByTestId('asmt-prefilled').count()) === 0 && (await sel('adl')) === '' && (await page.getByTestId('asmt-dirty').count()) === 0;
r.no_errors = errs.length === 0;
console.log(r); const ok = Object.values(r).every(Boolean); console.log(ok ? 'PASS' : 'FAIL'); await b.close(); process.exit(ok ? 0 : 1);
