// 2026-12-24 trial815: 通所介護計画書の紙が あふれないか(「1日の流れ」の行が多い・運動 8 行・評価の欄・全部いっぱい)
//  ・どの入れ方でも 紙の高さと 各段の高さが 空のときと同じ・段の中身が 段の下へはみ出さない・欄の中の文が見切れない
//  ・行が多いときは 字が小さくなる(7px 未満)・とても多いときは「ほか N 行」と出て、入力の画面にも知らせが出る
//  実行: node chk/chk_1224t815.mjs --port 4175
import { chromium } from 'playwright';
const ESIGN = !process.argv.includes('--noesign');
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, l, x) => { if (c) { ok++; console.log('ok  ', l); } else { ng++; console.log('NG  ', l, x === undefined ? '' : JSON.stringify(x)); } };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const nav = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));

const P = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  const k = d.patients.find(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || ''))); const s = d.patients.find(x => x.status === '利用中' && !x.endDate && /要支援/.test(String(x.careLevel || ''))); return { k: k.id, s: s && s.id }; });
const L = (n, c = 'あ') => c.repeat(n);
const mk = (pid, type, o) => page.evaluate(([pid, type, o]) => { const k = 'daycareAppData_v3'; const d = JSON.parse(localStorage.getItem(k));
  const base = { id: 'ovf_' + type, patientId: pid, planType: type, createdAt: Date.now(), createdDate: '令和8年12月1日', author: '見本 管理者', authorJob: '管理者', shortGoal: 'あ', longGoal: 'あ', services: [], flow: [], ...o };
  d.tsushoKeikakuRecords = [...(d.tsushoKeikakuRecords || []).filter(x => x.patientId !== pid), base]; localStorage.setItem(k, JSON.stringify(d)); }, [pid, type, o]);
const measure = async (pid) => { await nav('tsusho_keikaku', pid);
  const html = await page.evaluate(() => { const el = document.getElementById('tk-print-area'); return el ? el.innerHTML : ''; });
  return page.evaluate(async (html) => { const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:794px;background:#fff;z-index:99999;'; box.innerHTML = html; document.body.appendChild(box); await new Promise(r => setTimeout(r, 300));
    const root = box.firstElementChild; const rr = root.getBoundingClientRect();
    const clip = [...box.querySelectorAll('td')].filter(td => !td.querySelector('table') && (td.scrollHeight > td.clientHeight + 2 || td.scrollWidth > td.clientWidth + 2)).map(td => (td.getAttribute('data-cap') || (td.innerText || '').slice(0, 10)) + ':' + td.scrollHeight + '>' + td.clientHeight);
    const out = [...box.querySelectorAll('td, div, span')].filter(e => { const r = e.getBoundingClientRect(); return r.height > 0 && (r.bottom > rr.bottom + 2 || r.right > rr.right + 2); }).length;
    const kidsOver = [...root.children].map((k, i) => { const kr = k.getBoundingClientRect(); let mx = kr.bottom; k.querySelectorAll('*').forEach(e => { const r = e.getBoundingClientRect(); if (r.height > 0 && r.bottom > mx) mx = r.bottom; }); return Math.round(mx - kr.bottom); });
    const nest = [...box.querySelectorAll('td > table')].map(t => { const td = t.parentElement; return Math.round(t.getBoundingClientRect().height - td.getBoundingClientRect().height); }).filter(x => x > 2);
    const ft = box.querySelector('[data-tk-flow]'); const fc = box.querySelector('[data-tk-flow-cut]');
    const o = { kidsOver, nest, fs: ft ? Number(ft.getAttribute('data-tk-flow')) : 0, cut: fc ? Number(fc.getAttribute('data-tk-flow-cut')) : 0, cutText: fc ? fc.innerText : '', rootH: Math.round(rr.height), kids: [...root.children].map(k => Math.round(k.getBoundingClientRect().height)), pages: root.children.length, clip: clip.slice(0, 8), out, scrollH: root.scrollHeight };
    box.remove(); return o; }, html); };
const flow = (n, len) => Array.from({ length: n }, (_, i) => ({ time: `${9 + Math.floor(i / 2)}:${i % 2 ? '30' : '00'}〜${9 + Math.floor(i / 2)}:${i % 2 ? '50' : '20'}`, content: L(len) }));
const svc = (n, len, ev) => Array.from({ length: n }, () => ({ from: '12月1日', to: '5月31日', content: L(len), jisshi: ev ? '実施' : '', tassei: ev ? '一部' : '', effect: ev ? L(40) : '' }));
const res = {};
for (const [tag, type, pid, o] of [
  ['k0', 'kaigo', P.k, {}], ['k8', 'kaigo', P.k, { flow: flow(8, 8), services: svc(5, 40, true) }], ['k12', 'kaigo', P.k, { flow: flow(12, 8), services: svc(5, 40, true) }],
  ['k12L', 'kaigo', P.k, { flow: flow(12, 24), services: svc(5, 40, true) }], ['k16L', 'kaigo', P.k, { flow: flow(16, 24), services: svc(5, 120, true) }],
  ['kFull', 'kaigo', P.k, { flow: flow(30, 24), services: svc(5, 200, true), keii: L(600), honninKibou: L(300), kazokuKibou: L(300), shakaiSanka: L(500), kyotakuKankyo: L(500), kenkoJotai: L(300), iryoRisk: L(300), longGoal: L(260), shortGoal: L(260), tokki: L(400), soukatsu: L(400), coAuthors: '機能訓練指導員 見本 二郎／看護職員 見本 四郎／生活相談員 見本 一郎' }],
  ['s0', 'shien', P.s, {}], ['sEv', 'shien', P.s, { services: svc(4, 40, true) }], ['s7', 'shien', P.s, { flow: flow(7, 8), services: svc(4, 40, true) }], ['s10', 'shien', P.s, { flow: flow(10, 8), services: svc(4, 40, true) }],
  ['sFull', 'shien', P.s, { flow: flow(12, 24), services: svc(4, 120, true), exercises: Array.from({ length: 8 }, () => ({ content: L(20), amount: L(10), freq: L(8), note: L(20) })), cpGaiyou: L(400), tokki: L(300), soukatsu: L(300) }],
]) { await mk(pid, type, o); res[tag] = await measure(pid); }
const same = (a, b) => JSON.stringify(res[a].kids) === JSON.stringify(res[b].kids) && res[a].rootH === res[b].rootH;
const clean = (t) => res[t].kidsOver.every(x => x <= 1) && res[t].clip.length === 0 && res[t].out === 0;
for (const [t, base, label] of [['k0', 'k0', '要介護 空'], ['s0', 's0', '要支援 空'], ['sEv', 's0', '要支援 評価を入れた'], ['k8', 'k0', '要介護 8 行'], ['k12', 'k0', '要介護 12 行'], ['k12L', 'k0', '要介護 12 行(長い文)'], ['k16L', 'k0', '要介護 16 行(長い文)'], ['kFull', 'k0', '要介護 全部いっぱい・30 行'], ['s7', 's0', '要支援 7 行'], ['s10', 's0', '要支援 10 行'], ['sFull', 's0', '要支援 運動 8・流れ 12(長い文)']])
  R(same(t, base) && clean(t), `${label}: 紙の高さ・各段の高さは 空のときと同じ・はみ出さない・見切れない`, { over: res[t].kidsOver, clip: res[t].clip, out: res[t].out });
R(res.k8.fs === 7 && res.s7.fs === 7, '少ない行(要介護 8・要支援 7)は 今までの字の大きさ(7px)', [res.k8.fs, res.s7.fs]);
R(res.k12.cut === 0 && res.s10.fs < 7 && res.s10.cut === 0 && res.k16L.fs < 7, '行が多いと 余白を詰め、次に字が小さくなり、全部入る', [res.k12.fs, res.s10.fs, res.k16L.fs]);
R(res.kFull.cut > 0 && /ほか \d+ 行/.test(res.kFull.cutText), 'とても多い(30 行)ときは「ほか N 行」と出る', [res.kFull.cut, res.kFull.cutText]);
// 入力の画面の知らせ
await mk(P.k, 'kaigo', { flow: flow(30, 24) }); await nav('tsusho_keikaku', P.k); await page.locator('button:visible', { hasText: /^編集$/ }).first().click(); await page.waitForTimeout(1200);
R(await page.getByTestId('tk-flow-over').count() === 1 && /行目までしか入りません/.test(await page.getByTestId('tk-flow-over').innerText()), '入力の画面: 入りきらないとき オレンジの知らせ', await page.getByTestId('tk-flow-over').innerText().catch(() => ''));
await mk(P.k, 'kaigo', { flow: flow(18, 8) }); await nav('tsusho_keikaku', P.k); await page.locator('button:visible', { hasText: /^編集$/ }).first().click(); await page.waitForTimeout(1200);
R(await page.getByTestId('tk-flow-over').count() === 0 && await page.getByTestId('tk-flow-small').count() === 1, '入力の画面: 字が小さくなるときは 小さな知らせだけ');
await mk(P.k, 'kaigo', { flow: flow(6, 8) }); await nav('tsusho_keikaku', P.k); await page.locator('button:visible', { hasText: /^編集$/ }).first().click(); await page.waitForTimeout(1200);
R(await page.getByTestId('tk-flow-over').count() === 0 && await page.getByTestId('tk-flow-small').count() === 0, '入力の画面: 少ない行では 何も出ない');
console.log(`結果: ok ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
