// 2026-10-28 計画書の欄の制限(印刷の枠に入る量): 上限いっぱいに入れても印刷の枠が伸びない・A4からはみ出さない(長い1行・改行で行いっぱい の2通り)
//   と、画面で上限を超えて入れると入る分だけになる。枠の値は App.jsx の TSU_BOXCAP をそのまま読む
import { chromium } from 'playwright'; import fs from 'node:fs';

// ★ 2026-12-18 trial774: 計画書の「＋ 新規作成」「複製して更新」は ③ の画面の「作成の流れ」のボタン(kk-flow-start / 白紙は kk-flow-blank)にまとめた。無い画面(生活機能チェック等)は前のボタン
const _kkNew = async (page, dup) => { if (!dup && await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); if (await page.getByTestId('kk-flow-start').count()) return page.getByTestId('kk-flow-start'); return dup ? page.locator('button:visible', { hasText: '複製して更新' }).first() : page.locator('button', { hasText: '＋ 新規作成' }).first(); };
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4173'; })();
const src = fs.readFileSync('src/App.jsx', 'utf8'); const CAP = Function('return ' + src.match(/const TSU_BOXCAP = (\{[\s\S]*?\n\});/)[1])();
const wrap = (b) => 'あ'.repeat(Math.floor(b.l * b.c - (b.p || 0)));
const lines = (b) => Array.from({ length: b.l }, (_, i) => 'あ'.repeat(i === 0 ? b.c - (b.p || 0) : b.c)).join('\n');
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200)));
const K = 'daycareAppData_v3'; const r = {};
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const ids = await page.evaluate((K) => { const d = JSON.parse(localStorage.getItem(K)); const ps = (d.patients || []).filter(p => p.status === '利用中'); ps[0].careLevel = '要介護2'; ps[1].careLevel = '要支援1'; localStorage.setItem(K, JSON.stringify(d)); return { A: ps[0].id, B: ps[1].id }; }, K);
const recFor = (kind, fill) => { const T = { tk: CAP.tk, tkS: CAP.tkS, kk: CAP.kk, sk: CAP.sk, ky: CAP.ky }[kind]; const v = (k) => fill && T[k] ? fill(T[k]) : '';
  const base = { createdAt: 9e12, createdDate: '令和8年10月28日', recordDate: '令和8年10月28日' };
  if (kind === 'tk' || kind === 'tkS') { const n = kind === 'tk' ? 5 : 4; const o = { ...base, id: 'bc_' + kind, planType: kind === 'tk' ? 'kaigo' : 'shien', flow: [], services: Array.from({ length: 5 }, (_, i) => ({ from: '', to: '', content: i < n ? v('svcContent') : '', effect: i < n ? v('svcEffect') : '', jisshi: '', tassei: '' })) };
    ['keii', 'honninKibou', 'kazokuKibou', 'shakaiSanka', 'kyotakuKankyo', 'kenkoJotai', 'iryoRisk', 'longGoal', 'shortGoal', 'tokki', 'soukatsu', 'cpGaiyou'].forEach(k => { o[k] = v(k); });
    if (kind === 'tkS') o.exercises = fill ? Array.from({ length: 8 }, () => ({ content: fill({ ...T.exContent, l: 1 }), amount: fill({ ...T.exAmount, l: 1 }), freq: fill({ ...T.exFreq, l: 1 }), note: fill({ ...T.exNote, l: 1 }) })) : [];
    return o; }
  if (kind === 'kk') { const o = { ...base, id: 'bc_kk', programs: [] }; Object.keys(T).forEach(k => { o[k] = v(k); }); return o; }
  if (kind === 'sk') return { ...base, id: 'bc_sk', adl: {}, kikyo: {}, iadl: {}, shinshin: {}, ninchi: v('ninchi'), kadai: v('kadai'), bikou: v('bikou') };
  return { ...base, id: 'bc_ky', items: {}, custom: [], bikou: fill ? v('bikou') : ' ' }; };
// 2026-12-25(本部「他の計画書の箇所に取り掛かろう」): 個別機能訓練計画書(3-3)の紙にも 字の大きさ合わせ。
//   短い文 → 入るだけ大きく(data-up)・枠の上限を超えた古い長い文 → 枠に入るまで小さく(data-fit)・どちらも 紙と欄の高さは 空のときと同じ
const SHEETS = { kk: ['kinouKeikakuRecords', 'kinou_keikaku', 'A', 'kk-print-area', 'fixed'] };
const measure = async (kind, fill) => { const [arr, view, who, id] = SHEETS[kind]; const pid = ids[who]; const rec = { ...recFor(kind, fill), patientId: pid };
  await page.evaluate(([K, arr, pid, rec, v]) => { const d = JSON.parse(localStorage.getItem(K)); d[arr] = [...(d[arr] || []).filter(x => x.patientId !== pid), rec]; localStorage.setItem(K, JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })); }, [K, arr, pid, rec, view]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800);
  const html = await page.evaluate((id) => { const el = document.getElementById(id); if (!el) return ''; const c = el.cloneNode(true); c.style.display = 'block'; return id === 'tk-print-area' ? c.innerHTML : c.outerHTML; }, id);
  const m = await ctx.newPage(); await m.setViewportSize({ width: 794, height: 1123 }); await m.setContent(`<html><body style="margin:0;width:794px">${html}</body></html>`); await m.waitForTimeout(250);
  const res = await m.evaluate(() => { const root = document.body.firstElementChild; const cells = {}; document.querySelectorAll('[data-cap]').forEach(el => { const k = el.getAttribute('data-cap'); cells[k] = Math.max(cells[k] || 0, el.getBoundingClientRect().height); });
    const sh = root.querySelector('.kk-sheet') || root; return { H: root.getBoundingClientRect().height, sh: sh.scrollHeight, cells }; });
  await m.close(); return res; };
const attrs = async (fill) => { const [arr, view, who, id] = SHEETS.kk; const pid = ids[who]; const rec = { ...recFor('kk', fill), patientId: pid };
  await page.evaluate(([K, arr, pid, rec, v]) => { const d = JSON.parse(localStorage.getItem(K)); d[arr] = [...(d[arr] || []).filter(x => x.patientId !== pid), rec]; localStorage.setItem(K, JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })); }, [K, arr, pid, rec, view]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800);
  return page.evaluate(() => { const o = {}; document.querySelectorAll('#kk-print-area [data-cap]').forEach(el => { o[el.getAttribute('data-cap')] = { up: el.getAttribute('data-up'), fit: el.getAttribute('data-fit'), fs: el.style.fontSize }; }); return o; }); };
const short = () => 'あいうえお';
const over = (b) => 'あ'.repeat(Math.floor(b.l * b.c * 1.8)); // 枠の上限ができる前の 長い文(画面では もう入れられない)
const base = await measure('kk', null);
const same = (x, tag) => { const bad = []; if (x.H > base.H + 0.5) bad.push(`sheet ${base.H}->${x.H}`); if (x.sh > base.sh + 0.5) bad.push(`sh ${base.sh}->${x.sh}`); Object.keys(base.cells).forEach(k => { if (x.cells[k] > base.cells[k] + 5) bad.push(`${k} ${Math.round(base.cells[k])}->${Math.round(x.cells[k])}`); }); if (bad.length) console.log(tag, bad.slice(0, 6).join(' | ')); return bad.length === 0; };
r.short_same = same(await measure('kk', short), 'short');
const aS = await attrs(short); const ks = Object.keys(aS);
console.log('UP', JSON.stringify(Object.fromEntries(ks.map(k => [k, aS[k].up || aS[k].fit || '-'])))); r.short_up = ks.length === 18 && ks.every(k => Number(aS[k].up) > 1 && !aS[k].fit);
r.short_rows_even = ['shortKinou', 'longKinou', 'shortKatsudo', 'longKatsudo', 'shortSanka', 'longSanka'].every(k => aS[k].fs === aS.shortKinou.fs) && aS.honninKibou.fs === aS.kazokuKibou.fs && aS.henka.fs === aS.kadai.fs;
r.over_same = same(await measure('kk', over), 'over');
const aO = await attrs(over); r.over_fit = Object.keys(aO).every(k => Number(aO[k].fit) < 1 && !aO[k].up);
const aE = await attrs(null); r.empty_plain = Object.keys(aE).every(k => !aE[k].up && !aE[k].fit && aE[k].fs === '10px');
const aF = await attrs((b) => 'あ'.repeat(Math.floor(b.l * b.c - (b.p || 0)))); r.full_plain = Object.keys(aF).every(k => !aF[k].up && !aF[k].fit);
console.log(r, Object.values(r).every(Boolean) ? 'PASS' : 'FAIL'); await b.close(); process.exit(Object.values(r).every(Boolean) ? 0 : 1);
