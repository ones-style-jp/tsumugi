// 2026-12-15 trial757: 計画書の上の段 = 氏名・生年月日を短く・計画作成者を広く・職種は計画作成者の名前の右(通所介護 / 要支援 / 個別機能訓練)
// 使い方: node chk/chk_1215t757.mjs --port 4175
import { chromium } from 'playwright';

// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const open = async (view, care) => { // 返す pid は 1 人目の利用者
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const pid = await page.evaluate(({ view, care }) => {
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
    const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k));
    d.diarySettings = d.diarySettings || {}; d.diarySettings.staff = [...(d.diarySettings.staff || []), { id: 'st_c1', name: '見本 一郎', role: '生活相談員' }, { id: 'st_c2', name: '見本 二郎', role: '機能訓練指導員' }, { id: 'st_c3', name: '見本 三郎', role: '介護職員' }, { id: 'st_c4', name: '見本 四郎', role: '看護職員' }];
    d.patients = (d.patients || []).map(p => ({ ...p, careLevel: care, birthDate: '1925-05-20', name: '見本 長い名前の方' }));
    localStorage.setItem(k, JSON.stringify(d)); const pid = d.patients[0].id;
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: view === 'kinou_keikaku' ? pid : null, t: Date.now() })); return pid;
  }, { view, care });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page, pid };
};
// 印刷の中身を A4 の幅(190mm)で描いて測る
const measure = async (page, html) => page.evaluate(async (html) => {
  const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:190mm;background:#fff;z-index:99999;'; box.innerHTML = html; document.body.appendChild(box);
  await new Promise(r => setTimeout(r, 200));
  const t = box.querySelector('[data-tk-hdr2]'); if (!t) { box.remove(); return null; }
  const tds = [...t.querySelectorAll('td')]; const w = tds.map(x => Math.round(x.getBoundingClientRect().width));
  const au = t.querySelector('[data-tk-author]'); const line = au.querySelector('div'); const sp = line.querySelector('span');
  const sameLine = sp ? Math.abs(sp.getBoundingClientRect().top - line.getBoundingClientRect().top) < 4 : false;
  const birth = tds[2]; const birthOver = [...birth.querySelectorAll('div')].some(d => d.scrollWidth > birth.clientWidth + 1);
  const name = tds[0]; const nameOver = name.scrollWidth > name.clientWidth + 1;
  const txt = au.innerText; box.remove(); return { w, sameLine, birthOver, nameOver, txt };
}, html);
for (const [care, label] of [['要介護1', '通所介護'], ['要支援1', '要支援']]) {
  const { ctx, page } = await open('tsusho_keikaku', care);
  await (await _kkNew(page)).click(); await page.waitForTimeout(700);
  const sel = page.getByTestId('tk-author').locator('select');
  const v = await sel.locator('option').evaluateAll(os => (os.find(o => o.textContent === '見本 一郎') || {}).value || '');
  if (v) await sel.selectOption(v); await page.waitForTimeout(200);
  await page.getByTestId('tk-coauthors').locator('summary').click().catch(() => {}); await page.waitForTimeout(200);
  const boxes = page.getByTestId('tk-coauthors').locator('input[type=checkbox]'); const n = Math.min(3, await boxes.count()); for (let i = 0; i < n; i++) await boxes.nth(i).check();
  await page.locator('button', { hasText: '保存して閉じる' }).first().click(); await page.waitForTimeout(900);
  const html = await page.evaluate(() => { const el = document.getElementById('tk-print-area'); return el ? el.innerHTML : ''; });
  const m = await measure(page, html);
  if (!m) { R(false, `${label}: 上の段が見つからない`); await ctx.close(); continue; }
  R(m.w[4] > m.w[0] * 2, `${label}: 計画作成者の枠が氏名の 2 倍より広い`, m.w);
  R(m.sameLine && /計画作成者：見本 一郎\s*職種：生活相談員/.test(m.txt), `${label}: 職種は計画作成者の名前の右(同じ行)`, m.txt.split('\n')[0]);
  R(/共同作成者：/.test(m.txt) && m.txt.split('\n').length <= 3, `${label}: 共同作成者 3 名が 2 行に収まる`, m.txt.split('\n').length);
  R(!m.birthOver, `${label}: 生年月日が枠からはみ出さない`);
  R(!m.nameOver, `${label}: 長めの名前も枠からはみ出さない`);
  await ctx.close();
}
{ const { ctx, page } = await open('kinou_keikaku', '要介護1');
  await (await _kkNew(page)).click(); await page.waitForTimeout(1200);
  const cell = page.getByTestId('kk-author-cell').first();
  if (!(await cell.count())) { R(false, '個別機能訓練: 計画作成者の枠が見つからない'); }
  else {
    const m = await cell.evaluate(td0 => { const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:190mm;background:#fff;z-index:99999;'; box.appendChild(td0.closest('table').cloneNode(true)); document.body.appendChild(box); const td = box.querySelector('[data-testid="kk-author-cell"]'); const tr = td.parentElement; const w = [...tr.children].map(x => Math.round(x.getBoundingClientRect().width)); const sp = td.querySelector('span'); const top = sp ? sp.getBoundingClientRect().top : -99; const r = document.createRange(); r.setStart(td.firstChild, 0); r.setEnd(td.firstChild, 1); const o = { w, same: Math.abs(top - r.getBoundingClientRect().top) < 4 && top > 0, txt: td.innerText }; box.remove(); return o; });
    R(m.w[4] > m.w[0] * 2, '個別機能訓練: 計画作成者の枠が氏名の 2 倍より広い', m.w);
    R(m.same && /職種：/.test(m.txt.split('\n')[0]), '個別機能訓練: 職種は計画作成者の名前の右(同じ行)', m.txt.split('\n')[0]);
  }
  await ctx.close();
}

// 社会参加は 2 行(81 字 × 2)が 9px のまま入る・入りきらない量でも 枠は縦に伸びず 文字が小さくなる・①〜⑤ の段は前より低い
{ const { ctx, page, pid } = await open('tsusho_keikaku', '要介護1');
  const sheet = async (over) => { await page.evaluate(([pid, over]) => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k)); const L = (n) => 'あ'.repeat(n);
      const sv = Array.from({ length: 5 }, () => ({ from: '', to: '', content: over ? L(90) : '自宅とデイサービスの間の送迎を行う', jisshi: '', tassei: '', effect: over ? L(60) : '' }));
      d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== pid), { id: 'c757', patientId: pid, createdAt: 9e12, createdDate: '令和8年12月15日', planType: 'kaigo', services: sv, flow: [],
        shakaiSanka: over ? L(400) : L(150), keii: over ? L(600) : '', kenkoJotai: over ? L(300) : '', tokki: over ? L(300) : '', soukatsu: over ? L(400) : '' }];
      localStorage.setItem(k, JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'tsusho_keikaku', pid, t: Date.now() })); }, [pid, over]);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200);
    const html = await page.evaluate(() => { const el = document.getElementById('tk-print-area'); return el ? el.innerHTML : ''; });
    return page.evaluate(async (html) => { const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:794px;background:#fff;z-index:99999;'; box.innerHTML = html; document.body.appendChild(box); await new Promise(r => setTimeout(r, 200));
      const root = box.firstElementChild; const kids = [...root.children].map(k => Math.round(k.getBoundingClientRect().height)); const inner = [...root.children].map(k => { const t = k.querySelector('table'); return t ? Math.round(t.getBoundingClientRect().height) : null; });
      const sh = box.querySelector('[data-cap="shakaiSanka"]'); const svc = box.querySelector('[data-cap="svcContent"]');
      const o = { kids, inner, shFs: getComputedStyle(sh).fontSize, fit: box.querySelectorAll('[data-fit]').length, svcH: Math.round(svc.getBoundingClientRect().height), rootH: Math.round(root.getBoundingClientRect().height),
        over: [...box.querySelectorAll('[data-cap]')].some(td => td.scrollHeight > td.clientHeight + 2) }; box.remove(); return o; }, html); };
  const a = await sheet(false); const z = await sheet(true);
  R(parseFloat(a.shFs) >= 9 && a.fit === 0 && !a.over, '社会参加 2 行(150 字)は 小さくならずに入る(trial804 から: 余裕があれば 少し大きく)', a.shFs);
  R(a.svcH <= 50, '①〜⑤ の 1 段が低くなった(前は 65px)', a.svcH);
  R(z.rootH === a.rootH && JSON.stringify(z.inner) === JSON.stringify(a.inner) && JSON.stringify(z.kids) === JSON.stringify(a.kids), '文字が多くても 枠は縦に伸びない(段の高さが同じ)', { a: a.inner, z: z.inner });
  R(z.fit > 0 && parseFloat(z.shFs) < 9, '入りきらない欄は 文字が小さくなる', { fit: z.fit, fs: z.shFs });
  R(!z.over, '小さくした欄も 見切れない');
  await ctx.close();
}
await b.close(); console.log(ng ? `FAIL ${ng}` : `ALL PASS ${ok}`); process.exit(ng ? 1 : 0);
