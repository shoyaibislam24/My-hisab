'use strict';
/* CSV, JSON, XLSX ও PDF ডাউনলোড — সবই অফলাইনে */
function download(name, data, mime){
  const url = URL.createObjectURL(new Blob([data], {type:mime}));
  const a = Object.assign(document.createElement('a'), {href:url, download:name});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* স্প্রেডশিটে ফর্মুলা হিসেবে চলতে না দেওয়ার জন্য = + - @ দিয়ে শুরু হওয়া লেখার আগে ' বসে */
function toCSV(rows){
  const cell = v => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g,'""')}"` : s;
  };
  return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}

/* ---------- XLSX (store-only ZIP) ---------- */
const CRC_TABLE = Array.from({length:256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = bytes => { let c = ~0; for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files){
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const bytes = (...fields) => {
    const out = [];
    for (const [v, n] of fields) for (let i = 0; i < n; i++) out.push((v >>> (8*i)) & 255);
    return new Uint8Array(out);
  };
  for (const [name, text] of files) {
    const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const common = [[20,2],[0x800,2],[0,2],[0,2],[0x21,2],[crc,4],[data.length,4],[data.length,4],[nm.length,2],[0,2]];
    parts.push(bytes([0x04034b50,4], ...common), nm, data);
    central.push(bytes([0x02014b50,4],[20,2], ...common, [0,2],[0,2],[0,2],[0,4],[offset,4]), nm);
    offset += 30 + nm.length + data.length;
  }
  const size = central.reduce((a,b) => a + b.length, 0);
  const end = bytes([0x06054b50,4],[0,2],[0,2],[files.length,2],[files.length,2],[size,4],[offset,4],[0,2]);
  return new Blob([...parts, ...central, end]);
}
/* sheets: [{name, rows:[[...]]}] ; প্রথম সারি বোল্ড */
function toXLSX(sheets){
  const xml = s => String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const col = i => String.fromCharCode(65 + i);
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'http://schemas.openxmlformats.org/';
  const sheetXml = rows => `${head}<worksheet xmlns="${ns}spreadsheetml/2006/main"><cols><col min="1" max="8" width="22" customWidth="1"/></cols><sheetData>` +
    rows.map((r, i) => `<row r="${i+1}">` + r.map((v, j) => {
      const ref = col(j) + (i+1), style = i === 0 ? ' s="1"' : typeof v === 'number' ? ' s="2"' : '';
      return typeof v === 'number' ? `<c r="${ref}"${style}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(v ?? '')}</t></is></c>`;
    }).join('') + '</row>').join('') + '</sheetData></worksheet>';
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return zip([
    ['[Content_Types].xml', `${head}<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}styles+xml"/>${sheets.map((_,i) => `<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${ct}worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${head}<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${head}<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets>${sheets.map((s,i) => `<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${head}<Relationships xmlns="${ns}package/2006/relationships">${sheets.map((_,i) => `<Relationship Id="rId${i+1}" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${ns}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${head}<styleSheet xmlns="${ns}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s,i) => [`xl/worksheets/sheet${i+1}.xml`, sheetXml(s.rows)])
  ]);
}

/* ---------- PDF ----------
   বাংলা যুক্তাক্ষর ঠিক রাখতে পাতাগুলো আগে canvas-এ আঁকা হয় (ব্রাউজার নিজেই বাংলা শেপ করে),
   তারপর ছবি হিসেবে PDF-এ বসানো হয়। */
async function toPDF(title, subtitle, sections){
  await Promise.all(['400','700'].map(w => document.fonts.load(`${w} 20px "Hind Siliguri"`, 'বাংলা Abc ৳'))).catch(() => {});
  const W = 1240, H = 1754, M = 80, pages = [];
  let cv, g, y;
  const font = (size, bold) => g.font = `${bold ? 700 : 400} ${size}px "Hind Siliguri", sans-serif`;
  const newPage = () => {
    cv = Object.assign(document.createElement('canvas'), {width:W, height:H});
    g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0,0,W,H); g.textBaseline = 'middle';
    pages.push(cv); y = M;
  };
  const fit = (text, width) => {
    let s = String(text);
    if (g.measureText(s).width <= width) return s;
    const chars = [...new Intl.Segmenter('bn').segment(s)].map(x => x.segment);
    while (chars.length && g.measureText(chars.join('') + '…').width > width) chars.pop();
    return chars.join('') + '…';
  };
  newPage();
  g.fillStyle = '#1e40af'; g.fillRect(0,0,W,16);
  g.fillStyle = '#13235c'; font(44,true); g.fillText(title, M, y+20);
  g.fillStyle = '#566078'; font(26); g.fillText(subtitle, M, y+76); y += 130;
  for (const sec of sections) {
    if (!sec.rows.length) continue;
    const widths = sec.widths.map(w => w * (W - 2*M));
    const row = (cells, header) => {
      if (header) { g.fillStyle = '#1e40af'; g.fillRect(M, y, W-2*M, 48); }
      font(22, header); g.fillStyle = header ? '#fff' : '#1b2238';
      let x = M;
      cells.forEach((c, i) => {
        const right = sec.right?.includes(i);
        g.textAlign = right ? 'right' : 'left';
        g.fillText(fit(c, widths[i]-20), right ? x + widths[i] - 10 : x + 10, y + 25);
        x += widths[i];
      });
      g.textAlign = 'left';
      if (!header) { g.fillStyle = '#dfe4f0'; g.fillRect(M, y+47, W-2*M, 1); }
      y += 48;
    };
    if (y > H - M - 200) newPage();
    g.fillStyle = '#13235c'; font(30,true); g.fillText(sec.title, M, y+20); y += 56;
    row(sec.head, true);
    for (const r of sec.rows) {
      if (y > H - M - 60) { newPage(); row(sec.head, true); }
      row(r, false);
    }
    y += 36;
  }
  pages.forEach((p, i) => {
    const c = p.getContext('2d');
    c.fillStyle = '#7a8399'; c.textAlign = 'center'; c.font = '400 20px "Hind Siliguri", sans-serif';
    c.fillText(`${num(i+1)} / ${num(pages.length)}`, W/2, H-36);
  });
  return buildPDF(pages.map(p => ({w:p.width, h:p.height, jpg:atob(p.toDataURL('image/jpeg', .9).split(',')[1])})));
}
function buildPDF(images){
  const chunks = [], offsets = [];
  let len = 0;
  const put = s => { const b = Uint8Array.from(s, c => c.charCodeAt(0)); chunks.push(b); len += b.length; };
  const obj = (n, body) => { offsets[n] = len; put(`${n} 0 obj\n${body}\nendobj\n`); };
  put('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_,i) => `${3+i*3} 0 R`).join(' ')}] >>`);
  images.forEach((im, i) => {
    const p = 3 + i*3, draw = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
    obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${p+1} 0 R /Resources << /XObject << /Im0 ${p+2} 0 R >> >> >>`);
    obj(p+1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    obj(p+2, `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpg.length} >>\nstream\n${im.jpg}\nendstream`);
  });
  const xref = len, n = offsets.length;
  put(`xref\n0 ${n}\n0000000000 65535 f \n${offsets.slice(1).map(o => String(o).padStart(10,'0') + ' 00000 n \n').join('')}trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, {type:'application/pdf'});
}
