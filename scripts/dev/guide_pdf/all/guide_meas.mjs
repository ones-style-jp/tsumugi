import { chromium } from 'playwright';
const [,, htmlPath] = process.argv; const b = await chromium.launch(); const mm = 96 / 25.4;
const p = await b.newPage({ viewport: { width: Math.round(174 * mm), height: 1000 } }); await p.emulateMedia({ media: 'print' });
await p.goto('file://' + htmlPath, { waitUntil: 'load' }); await p.waitForTimeout(500);
const out = await p.evaluate((mm) => { const r = []; let prevBottom = null;
  for (const el of document.body.children) { if (el.tagName === 'H2') { r.push('## ' + el.textContent); prevBottom = el.getBoundingClientRect().bottom; continue; }
    if (el.tagName === 'SECTION') { const bb = el.getBoundingClientRect(); const lead = prevBottom != null ? Math.round((bb.top - prevBottom) / mm) : 0; r.push(`  ${Math.round(bb.height / mm)}mm ${lead > 12 ? '(前に ' + lead + 'mm) ' : ''}${el.querySelector('h3').textContent}`); prevBottom = bb.bottom; } }
  return r; }, mm);
console.log(out.join('\n')); await b.close();
