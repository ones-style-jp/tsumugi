// 架空のケアプラン(居宅サービス計画書 第1表〜第3表)の PDF を作る(2026-12-11)。
//   ケアプランの読み取り(AI)を試すための見本。人の名前・事業所・電話はすべて架空(「見本」「架空」)。
//   A = きれいな PDF(3 表)/ B = FAX 風にかすれた PDF(第2表だけ・短期目標と回数が A から変わっている)
//   実行: node scripts/dev/gen_careplan_sample.mjs <出力フォルダ>   (playwright のある所から)
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path';
const OUT = process.argv[2]; if (!OUT) { console.log('出力フォルダを指定してください'); process.exit(1); }
const css = `<style>*{box-sizing:border-box}body{font-family:'Hiragino Mincho ProN','Yu Mincho','Hiragino Sans',serif;font-size:10.5pt;color:#111;margin:0}
.pg{padding:10mm 10mm;page-break-after:always;width:297mm;height:209mm}.pg:last-child{page-break-after:auto}
h1{font-size:15pt;text-align:center;margin:0 0 3mm;letter-spacing:.2em}.no{position:absolute;font-size:10pt;border:1px solid #111;padding:1mm 3mm}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #111;padding:1.2mm 1.6mm;vertical-align:top;line-height:1.45}th{background:#eee;font-weight:bold;text-align:center;font-size:9.5pt}
.row{display:flex;gap:6mm;margin-bottom:1.5mm;flex-wrap:wrap}.row span b{font-weight:normal;border-bottom:1px solid #111;padding:0 2mm}.box{border:1px solid #111;padding:2mm;min-height:22mm;margin-bottom:2mm}.lb{font-size:9.5pt;font-weight:bold;margin-bottom:1mm}
.wk td{height:9.2mm;text-align:center;font-size:9.5pt}.wk .on{background:#ddd;font-weight:bold}</style>`;
const t1 = `<div class="pg"><div class="no">第1表</div><h1>居宅サービス計画書（１）</h1>
<div class="row" style="justify-content:flex-end"><span>作成年月日 <b>令和8年12月1日</b></span><span>初回・紹介・<u>継続</u></span><span><u>認定済</u>・申請中</span></div>
<div class="row"><span>利用者名 <b>見本 花子</b> 殿</span><span>生年月日 <b>昭和15年4月1日</b></span><span>住所 <b>東京都見本区見本1丁目2番3号</b></span></div>
<div class="row"><span>居宅サービス計画作成者氏名 <b>架空 太郎</b></span><span>居宅介護支援事業者・事業所名及び所在地 <b>見本居宅介護支援事業所　東京都見本区見本4丁目5番6号</b></span></div>
<div class="row"><span>居宅サービス計画作成（変更）日 <b>令和8年12月1日</b></span><span>初回居宅サービス計画作成日 <b>令和6年6月10日</b></span></div>
<div class="row"><span>認定日 <b>令和8年5月20日</b></span><span>認定の有効期間 <b>令和8年6月1日 ～ 令和9年5月31日</b></span><span>要介護状態区分 要介護1・<u><b>要介護2</b></u>・要介護3・要介護4・要介護5</span></div>
<div class="lb">利用者及び家族の生活に対する意向を踏まえた課題分析の結果</div>
<div class="box">（本人）足の力が落ちてきたが、自分の足で近所のスーパーまで買い物に行きたい。家のお風呂は怖いので、デイサービスで安心して入りたい。<br>（家族・長女）転ばずに家で過ごしてほしい。日中は仕事で不在のため、週に何回か外に出て人と話す機会を持ってほしい。</div>
<div class="lb">介護認定審査会の意見及びサービスの種類の指定</div><div class="box" style="min-height:10mm">特になし</div>
<div class="lb">総合的な援助の方針</div>
<div class="box">下肢の筋力と歩く力を保ち、転倒を防ぎながら、住み慣れた自宅での生活を続けられるよう支援します。入浴は通所介護で安全に行います。血圧が高めのため、運動や入浴の前に血圧を確かめてください。<br>緊急連絡先：長女（見本 陽子）090-0000-0001　主治医：見本内科クリニック 03-0000-0002</div>
<div class="row"><span>生活援助中心型の算定理由　1.一人暮らし　2.家族等が障害、疾病等　3.その他（　　　）</span></div></div>`;
const t2 = (v) => `<div class="pg"><div class="no">第2表</div><h1>居宅サービス計画書（２）</h1>
<div class="row"><span>利用者名 <b>見本 花子</b> 殿</span><span style="margin-left:auto">作成年月日 <b>${v.date}</b></span></div>
<table><tr><th rowspan="2" style="width:15%">生活全般の解決すべき課題（ニーズ）</th><th colspan="4">目標</th><th colspan="6">援助内容</th></tr>
<tr><th style="width:12%">長期目標</th><th style="width:8%">（期間）</th><th style="width:12%">短期目標</th><th style="width:8%">（期間）</th><th style="width:15%">サービス内容</th><th style="width:3%">※1</th><th style="width:9%">サービス種別</th><th style="width:9%">※2</th><th style="width:5%">頻度</th><th style="width:8%">期間</th></tr>
<tr><td rowspan="2">足の力が落ち、屋外を歩くとふらつく。自分で買い物に行きたい。</td><td rowspan="2">近所のスーパー（約300m）まで歩いて買い物に行ける。</td><td rowspan="2">R8.12.1～R9.5.31</td><td rowspan="2">${v.short}</td><td rowspan="2">${v.shortPer}</td>
<td>下肢の筋力訓練、歩行訓練（個別・集団）</td><td>○</td><td>地域密着型通所介護</td><td>デイサービス見本</td><td>${v.freq}</td><td>${v.shortPer}</td></tr>
<tr><td>歩行器の貸与</td><td>○</td><td>福祉用具貸与</td><td>見本福祉用具センター</td><td>随時</td><td>R8.12.1～R9.5.31</td></tr>
<tr><td>自宅の浴槽をまたぐのが怖く、一人では入浴できない。</td><td>安全に入浴し、清潔を保てる。</td><td>R8.12.1～R9.5.31</td><td>見守りがあれば、浴槽の出入りが自分でできる。</td><td>R8.12.1～R9.2.28</td>
<td>入浴の見守り・一部介助、入浴前の血圧測定</td><td>○</td><td>地域密着型通所介護</td><td>デイサービス見本</td><td>${v.freq}</td><td>R8.12.1～R9.2.28</td></tr>
<tr><td>掃除や買い物の重い荷物が負担になっている。</td><td>家の中を清潔に保ち、安心して暮らせる。</td><td>R8.12.1～R9.5.31</td><td>ヘルパーと一緒に掃除ができる。</td><td>R8.12.1～R9.2.28</td>
<td>居室・トイレの掃除、買い物の同行</td><td>○</td><td>訪問介護</td><td>見本ヘルパーステーション</td><td>週1回</td><td>R8.12.1～R9.2.28</td></tr></table>
<div style="font-size:8.5pt;margin-top:1.5mm">※1「保険給付の対象となるかどうかの区分」について、保険給付対象内サービスについては○印を付す。　※2「当該サービス提供を行う事業所」について記入する。</div></div>`;
const hours = ['8:00', '9:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
const cell = (d, h) => { if ((d === '月' || d === '木') && ['9:00', '10:00', '11:00'].includes(h)) return `<td class="on">${h === '9:00' ? '通所介護' : h === '10:00' ? '9:00～12:15' : '（送迎あり）'}</td>`; if (d === '水' && h === '10:00') return '<td class="on">訪問介護 10:00～11:00</td>'; return '<td></td>'; };
const t3 = `<div class="pg"><div class="no">第3表</div><h1>週間サービス計画表</h1>
<div class="row"><span>利用者名 <b>見本 花子</b> 殿</span><span style="margin-left:auto">作成年月日 <b>令和8年12月1日</b></span></div>
<table class="wk"><tr><th style="width:8%"></th>${['月', '火', '水', '木', '金', '土', '日'].map(d => `<th>${d}</th>`).join('')}<th style="width:16%">主な日常生活上の活動</th></tr>
${hours.map(h => `<tr><th>${h}</th>${['月', '火', '水', '木', '金', '土', '日'].map(d => cell(d, h)).join('')}<td style="text-align:left">${h === '8:00' ? '起床・朝食' : h === '12:00' ? '昼食' : h === '15:00' ? '昼寝・テレビ' : ''}</td></tr>`).join('')}</table>
<div class="row" style="margin-top:2mm"><span>週単位以外のサービス： 福祉用具貸与（歩行器）　見本内科クリニック 通院（月1回）</span></div></div>`;
const A = { date: '令和8年12月1日', short: '杖を使って、休まずに100m歩ける。', shortPer: 'R8.12.1～R9.2.28', freq: '週2回' };
const Bv = { date: '令和9年3月1日', short: '杖を使って、休まずに200m歩ける。', shortPer: 'R9.3.1～R9.5.31', freq: '週3回' };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1123, height: 794 }, deviceScaleFactor: 1.4 });
fs.mkdirSync(OUT, { recursive: true });
{ const p = await ctx.newPage(); await p.setContent(`<html><head><meta charset="utf-8">${css}</head><body>${t1}${t2(A)}${t3}</body></html>`); await p.pdf({ path: path.join(OUT, '見本ケアプラン_A_きれいなPDF_3表.pdf'), width: '297mm', height: '210mm', printBackground: true }); await p.close(); }
{ // FAX 風: 画面を画像にして、白黒・にじみ・少し傾けて PDF にする
  const p = await ctx.newPage(); await p.setContent(`<html><head><meta charset="utf-8">${css}<style>.pg{position:relative}</style></head><body style="background:#fff">${t2(Bv)}</body></html>`);
  const png = await p.locator('.pg').first().screenshot({ type: 'png' }); await p.close();
  const q = await ctx.newPage(); await q.setContent(`<html><body style="margin:0;background:#fff"><div style="width:297mm;height:209mm;overflow:hidden;display:flex;align-items:center;justify-content:center"><img src="data:image/png;base64,${png.toString('base64')}" style="width:285mm;transform:rotate(-0.9deg);filter:grayscale(1) contrast(2.4) brightness(1.12) blur(0.55px)"/></div></body></html>`);
  const jpg = await q.locator('div').first().screenshot({ type: 'jpeg', quality: 38 }); await q.close();
  const z = await ctx.newPage(); await z.setContent(`<html><body style="margin:0"><img src="data:image/jpeg;base64,${jpg.toString('base64')}" style="width:297mm;height:209mm;display:block"/></body></html>`);
  await z.pdf({ path: path.join(OUT, '見本ケアプラン_B_FAX風_第2表だけ_変更後.pdf'), width: '297mm', height: '210mm', printBackground: true }); await z.close();
  fs.writeFileSync(path.join(OUT, '見本ケアプラン_B_FAX風_第2表だけ_変更後.jpg'), jpg); }
await b.close(); console.log('ok', fs.readdirSync(OUT).map(f => `${f} ${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)}KB`).join(' / '));
