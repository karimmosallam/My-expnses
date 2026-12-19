/* Masarefy files made on the phone: the month report as a PDF and all entries as an Excel file.
   Nothing here reads or saves app data; app.js hands in plain numbers and text, and gets a file back.
   Everything runs on the phone, nothing is sent anywhere. */
(function (root) {
  'use strict';
  const enc = s => new TextEncoder().encode(s);
  function concat(chunks) {
    const n = chunks.reduce((s, c) => s + c.length, 0), out = new Uint8Array(n); let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  // ---------- PDF: one picture per A4 page ----------
  function pdfFromJpegs(pages) {
    const W = 595.28, H = 841.89, chunks = [], offs = []; let len = 0;
    const push = x => { const b = typeof x === 'string' ? enc(x) : x; chunks.push(b); len += b.length; };
    const obj = (id, body) => { offs[id] = len; push(id + ' 0 obj\n' + body + '\nendobj\n'); };
    push('%PDF-1.4\n');
    push(new Uint8Array([37, 226, 227, 207, 211, 10]));
    const n = pages.length;
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + pages.map((_, i) => (3 + 3 * i) + ' 0 R').join(' ') + '] /Count ' + n + ' >>');
    pages.forEach((p, i) => {
      const pid = 3 + 3 * i, cid = pid + 1, iid = pid + 2;
      obj(pid, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + iid + ' 0 R >> >> /Contents ' + cid + ' 0 R >>');
      const cs = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(cid, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
      offs[iid] = len;
      push(iid + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.bytes.length + ' >>\nstream\n');
      push(p.bytes); push('\nendstream\nendobj\n');
    });
    const total = 3 + 3 * n, xref = len;
    let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    push(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return concat(chunks);
  }
  function jpegBytes(canvas) {
    const b64 = canvas.toDataURL('image/jpeg', 0.9).split(',')[1], bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // d = { rtl, title, sub, labels:{...}, total, prevTotal, salary, otherIncome, cats:[{name,amount,pct,color}], fixed, variable,
  //       card:{purchases,instalments,debt}|null, cmp:[{name,cur,prev}], made, fmt(n), cu }
  function monthPDF(d, makeCanvas) {
    const W = 1240, H = 1754, M = 84, FOOT = 90, F = '"Inter", -apple-system, "Helvetica Neue", Arial, sans-serif';
    const C = { navy: '#1e2246', navy2: '#434aa0', gold: '#e3b950', text: '#141626', muted: '#63677e', line: '#e8e9f1', soft: '#f6f6fa', red: '#c2402f', green: '#138a5a', amber: '#d39b28' };
    const rtl = !!d.rtl, L = d.labels, fmt = d.fmt;
    const pages = []; let ctx, y;
    const X = x => rtl ? W - x : x;                    // mirror x for Arabic
    const A = a => !rtl ? a : a === 'left' ? 'right' : a === 'right' ? 'left' : a;
    function newPage() {
      const c = makeCanvas(W, H); ctx = c.getContext('2d'); pages.push(c);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.textBaseline = 'alphabetic';
      y = M;
      if (pages.length > 1) { text(d.title + ' · ' + d.sub, M, y + 20, 26, 600, C.muted); y += 64; }
    }
    function ensure(h) { if (y + h > H - M - FOOT) newPage(); }
    function font(px, w) { ctx.font = (w || 400) + ' ' + px + 'px ' + F; }
    function fit(s, maxW) { s = String(s == null ? '' : s); if (ctx.measureText(s).width <= maxW) return s; while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }
    function text(s, x, yy, px, w, color, align, maxW) {
      font(px, w); ctx.fillStyle = color || C.text; ctx.textAlign = A(align || 'left');
      ctx.direction = rtl && /[\u0600-\u06FF]/.test(String(s)) ? 'rtl' : 'ltr'; // numbers and English read left to right even on an Arabic page
      ctx.fillText(maxW ? fit(s, maxW) : String(s), X(x), yy);
    }
    function rr(x, yy, w, h, r, fill) { // rounded box in page coordinates (x from the reading start)
      const x0 = rtl ? W - x - w : x;
      ctx.beginPath(); ctx.moveTo(x0 + r, yy); ctx.arcTo(x0 + w, yy, x0 + w, yy + h, r); ctx.arcTo(x0 + w, yy + h, x0, yy + h, r); ctx.arcTo(x0, yy + h, x0, yy, r); ctx.arcTo(x0, yy, x0 + w, yy, r); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
    }
    const money = n => fmt(n) + ' ' + d.cu;
    function heading(s) { ensure(110); y += 30; text(s, M, y + 34, 34, 700, C.text); y += 62; }

    newPage();
    // header card
    const hh = 300;
    const g = ctx.createLinearGradient(0, y, W, y + hh); g.addColorStop(0, C.navy2); g.addColorStop(0.55, C.navy); g.addColorStop(1, '#121430');
    rr(M, y, W - 2 * M, hh, 36, g);
    text('Masarefy', M + 48, y + 66, 28, 700, C.gold);
    text(d.title + ' · ' + d.sub, M + 48, y + 112, 34, 600, '#ffffff', 'left', W - 2 * M - 96);
    text(L.total, M + 48, y + 176, 26, 500, 'rgba(255,255,255,.75)');
    text(money(d.total), M + 48, y + 250, 72, 800, '#ffffff', 'left', 700);
    const ch = d.prevTotal > 0 ? Math.round((d.total - d.prevTotal) / d.prevTotal * 100) : null;
    text(L.last + ' ' + money(d.prevTotal), W - M - 48, y + 176, 26, 500, 'rgba(255,255,255,.75)', 'right');
    if (ch !== null) text((ch > 0 ? '+' : ch < 0 ? '−' : '') + Math.abs(ch) + '%', W - M - 48, y + 250, 48, 700, ch > 0 ? '#ffb4a6' : '#9be3bb', 'right');
    y += hh + 32;
    // small boxes
    function boxes(items) {
      const gap = 24, bw = (W - 2 * M - gap * (items.length - 1)) / items.length, bh = 140;
      ensure(bh + 10);
      items.forEach((it, i) => {
        const bx = M + i * (bw + gap); rr(bx, y, bw, bh, 26, C.soft);
        text(it[0], bx + 28, y + 50, 24, 500, C.muted, 'left', bw - 56);
        let px = 38; font(px, 700); while (px > 22 && ctx.measureText(money(it[1])).width > bw - 56) { px -= 2; font(px, 700); }
        text(money(it[1]), bx + 28, y + 106, px, 700, it[2] || C.text, 'left', bw - 56);
      });
      y += bh;
    }
    boxes([[L.salary, d.salary, C.green], [L.other, d.otherIncome], [L.fixed, d.fixed], [L.variable, d.variable]]);

    // spending by category
    heading(L.cats);
    if (!d.cats.length) { text(L.none, M, y + 30, 28, 400, C.muted); y += 60; }
    const max = Math.max(1, ...d.cats.map(c => c.amount));
    const nameW = 330, amtW = 290, barX = M + nameW + 20, barW = W - 2 * M - nameW - amtW - 40;
    d.cats.forEach(c => {
      ensure(64);
      ctx.beginPath(); ctx.arc(X(M + 12), y + 26, 11, 0, Math.PI * 2); ctx.fillStyle = c.color; ctx.fill();
      text(c.name, M + 36, y + 36, 28, 500, C.text, 'left', nameW - 40);
      rr(barX, y + 14, barW, 24, 12, C.line);
      rr(barX, y + 14, Math.max(24, barW * c.amount / max), 24, 12, c.color);
      text(money(c.amount), W - M - 100, y + 36, 28, 700, C.text, 'right');
      text(c.pct + '%', W - M, y + 36, 24, 500, C.muted, 'right');
      y += 64;
    });

    // fixed vs variable
    heading(L.fv);
    ensure(120);
    const tot = Math.max(0, d.fixed) + Math.max(0, d.variable), fw = tot > 0 ? (W - 2 * M) * Math.max(0, d.fixed) / tot : 0;
    rr(M, y, W - 2 * M, 34, 17, C.line);
    if (tot > 0) { rr(M, y, W - 2 * M, 34, 17, C.amber); if (fw > 0) rr(M, y, Math.max(34, fw), 34, 17, C.navy); }
    y += 76;
    const fpct = tot > 0 ? Math.round(d.fixed / tot * 100) : 0;
    rr(M, y - 22, 22, 22, 6, C.navy);
    text(L.fixed + ' ' + money(d.fixed) + ' (' + fpct + '%)', M + 32, y, 26, 600, C.text);
    rr(W / 2 + 10, y - 22, 22, 22, 6, C.amber);
    text(L.variable + ' ' + money(d.variable) + ' (' + (tot > 0 ? 100 - fpct : 0) + '%)', W / 2 + 42, y, 26, 600, C.text);
    y += 20;

    // card
    if (d.card) { heading(L.card); boxes([[L.cardBuy, d.card.purchases], [L.cardInst, d.card.instalments], [L.cardDebt, d.card.debt, C.red]]); }

    // compared with last month
    if (d.cmp.length) {
      heading(L.cmp);
      const c1 = W - M - 440, c2 = W - M - 220, c3 = W - M;
      ensure(60);
      text(L.cat, M, y + 30, 24, 600, C.muted); text(L.thisM, c1, y + 30, 24, 600, C.muted, 'right'); text(L.lastM, c2, y + 30, 24, 600, C.muted, 'right'); text(L.diff, c3, y + 30, 24, 600, C.muted, 'right');
      y += 50;
      d.cmp.forEach(r => {
        ensure(54);
        ctx.fillStyle = C.line; ctx.fillRect(M, y, W - 2 * M, 2);
        const df = Math.round((r.cur - r.prev) * 100) / 100;
        text(r.name, M, y + 38, 26, 500, C.text, 'left', c1 - M - 220);
        text(fmt(r.cur), c1, y + 38, 26, 600, C.text, 'right'); text(fmt(r.prev), c2, y + 38, 26, 500, C.muted, 'right');
        text((df > 0 ? '+' : df < 0 ? '−' : '') + fmt(Math.abs(df)), c3, y + 38, 26, 700, df > 0 ? C.red : df < 0 ? C.green : C.muted, 'right');
        y += 54;
      });
    }
    // footer on every page
    pages.forEach((c, i) => {
      ctx = c.getContext('2d'); ctx.direction = rtl ? 'rtl' : 'ltr';
      ctx.fillStyle = C.line; ctx.fillRect(M, H - M - 40, W - 2 * M, 2);
      text('Masarefy', M, H - M + 4, 22, 600, C.muted); font(22, 600);
      text('· ' + d.made, M + ctx.measureText('Masarefy').width + 10, H - M + 4, 22, 500, C.muted);
      text((i + 1) + ' / ' + pages.length, W - M, H - M + 4, 22, 500, C.muted, 'right');
    });
    // free each page as soon as it is encoded: Safari is slow to give canvas memory back
    return pdfFromJpegs(pages.map(c => { const bytes = jpegBytes(c); c.width = c.height = 0; return { w: W, h: H, bytes }; }));
  }

  // ---------- ZIP (stored, no compression) and XLSX ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const parts = [], cd = []; let off = 0;
    for (const f of files) {
      const nm = enc(f.name), data = typeof f.data === 'string' ? enc(f.data) : f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cd.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + data.length;
    }
    const cdLen = cd.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdLen, true); e.setUint32(16, off, true);
    return concat(parts.concat(cd, [new Uint8Array(e.buffer)]));
  }
  const xesc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  // "2026-12-18T14:30" -> Excel date number (the clock time as written, no time zone)
  function xlDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s || ''); if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) / 86400000 + 25569;
  }
  // sheets: [{ name, widths:[..], rows:[[cell]] }], first row is the header. cell: text, number, or {date:'2026-12-18T14:30'} or {money:123.4}
  function xlsx(sheets, rtl) {
    const sheetXml = sh => {
      const rows = sh.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => {
        const ref = colName(ci) + (ri + 1);
        if (v == null || v === '') return '';
        if (ri === 0) return '<c r="' + ref + '" t="inlineStr" s="1"><is><t>' + xesc(v) + '</t></is></c>';
        if (typeof v === 'object' && 'date' in v) { const n = xlDate(v.date); return n == null ? '' : '<c r="' + ref + '" s="' + (/T\d|\s\d/.test(v.date) ? 2 : 4) + '"><v>' + n + '</v></c>'; }
        if (typeof v === 'object' && 'month' in v) { const n = xlDate(v.month + '-01'); return n == null ? '' : '<c r="' + ref + '" s="5"><v>' + n + '</v></c>'; }
        if (typeof v === 'object' && 'money' in v) return Number.isFinite(Number(v.money)) ? '<c r="' + ref + '" s="3"><v>' + Number(v.money) + '</v></c>' : '';
        if (typeof v === 'number') return Number.isFinite(v) ? '<c r="' + ref + '"><v>' + v + '</v></c>' : '';
        return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xesc(v) + '</t></is></c>';
      }).join('') + '</row>').join('');
      const last = colName(Math.max(0, sh.rows[0].length - 1)) + Math.max(1, sh.rows.length);
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<sheetViews><sheetView workbookViewId="0"' + (rtl ? ' rightToLeft="1"' : '') + '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        '<cols>' + (sh.widths || []).map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>' +
        '<sheetData>' + rows + '</sheetData><autoFilter ref="A1:' + last + '"/></worksheet>';
    };
    const files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        sheets.map((s, i) => '<sheet name="' + xesc(String(s.name).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>' +
        '<definedNames>' + sheets.map((s, i) => '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + xesc(String(s.name).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31)).replace(/'/g, "''") + '\'!$A$1:$' + colName(Math.max(0, s.rows[0].length - 1)) + '$' + Math.max(1, s.rows.length) + '</definedName>').join('') + '</definedNames></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<numFmts count="4"><numFmt numFmtId="167" formatCode="mmm yyyy"/><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm"/><numFmt numFmtId="165" formatCode="#,##0.00"/><numFmt numFmtId="166" formatCode="yyyy-mm-dd"/></numFmts>' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE9ECFB"/><bgColor indexed="64"/></patternFill></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
        '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="167" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' }
    ].concat(sheets.map((s, i) => ({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s) })));
    return zip(files);
  }

  root.Reports = { pdfFromJpegs, monthPDF, zip, xlsx, crc32, xlDate };
})(typeof window !== 'undefined' ? window : globalThis);
