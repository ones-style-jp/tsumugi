import docx, html, re, os
from docx.oxml.ns import qn
D = docx.Document('doc.docx')
os.makedirs('img', exist_ok=True)
# numbering: numId -> fmt of level 0
fmt = {}
try:
    np_ = D.part.numbering_part.element
    absfmt = {}
    for a in np_.findall(qn('w:abstractNum')):
        lv = {}
        for l in a.findall(qn('w:lvl')):
            nf = l.find(qn('w:numFmt'))
            lv[l.get(qn('w:ilvl'))] = nf.get(qn('w:val')) if nf is not None else 'bullet'
        absfmt[a.get(qn('w:abstractNumId'))] = lv
    for n in np_.findall(qn('w:num')):
        fmt[n.get(qn('w:numId'))] = absfmt.get(n.find(qn('w:abstractNumId')).get(qn('w:val')), {})
except Exception as e:
    print('numbering', e)
imgn = [0]
def runs_html(p):
    out = []
    for child in p._p.iterchildren():
        tag = child.tag.split('}')[1]
        rs = [child] if tag == 'r' else (child.findall(qn('w:r')) if tag == 'hyperlink' else [])
        for r in rs:
            blips = r.findall('.//' + qn('a:blip'))
            for b in blips:
                rid = b.get(qn('r:embed')); part = D.part.related_parts[rid]
                imgn[0] += 1; ext = os.path.splitext(part.partname)[1] or '.png'
                fn = f'img/{imgn[0]:02d}{ext}'; open(fn, 'wb').write(part.blob)
                out.append(('IMG', fn))
            t = ''.join((x.text or '') if x.tag == qn('w:t') else ('\n' if x.tag == qn('w:br') else '') for x in r.iter() if x.tag in (qn('w:t'), qn('w:br')))
            if not t: continue
            rpr = r.find(qn('w:rPr')); b = rpr is not None and rpr.find(qn('w:b')) is not None and rpr.find(qn('w:b')).get(qn('w:val')) not in ('0', 'false')
            e = html.escape(t).replace('\n', '<br>')
            out.append(('T', f'<b>{e}</b>' if b else e))
    return out
body = D.element.body
blocks = []  # (kind, ...)
for el in body.iterchildren():
    tag = el.tag.split('}')[1]
    if tag == 'tbl':
        t = docx.table.Table(el, D)
        rows = []
        for i, row in enumerate(t.rows):
            cells = []
            for c in row.cells:
                cells.append('<br>'.join(''.join(x[1] for x in runs_html(p) if x[0] == 'T') for p in c.paragraphs))
            rows.append(cells)
        blocks.append(('table', rows)); continue
    if tag != 'p': continue
    p = docx.text.paragraph.Paragraph(el, D)
    st = p.style.name; parts = runs_html(p)
    txt = ''.join(x[1] for x in parts if x[0] == 'T')
    imgs = [x[1] for x in parts if x[0] == 'IMG']
    numPr = el.pPr.numPr if el.pPr is not None else None
    if imgs:
        for f in imgs: blocks.append(('img', f))
        if txt.strip(): blocks.append(('p', txt))
        continue
    if st.startswith('Heading'):
        blocks.append(('h' + st.split()[-1], txt)); continue
    if numPr is not None:
        nid = numPr.numId.val if numPr.numId is not None else None; il = numPr.ilvl.val if numPr.ilvl is not None else 0
        kind = 'ol' if fmt.get(str(nid), {}).get(str(il), 'bullet') != 'bullet' else 'ul'
        blocks.append(('li', kind, str(nid), int(il), txt)); continue
    if txt.strip(): blocks.append(('p', txt))
import json; json.dump(blocks, open('blocks.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(blocks), imgn[0], sum(1 for b in blocks if b[0]=='img'))
