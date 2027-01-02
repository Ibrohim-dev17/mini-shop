/* ==========================================================================
   ADMIN: HAQIQIY FAYL YUKLASH (XLSX va PDF). Tashqi kutubxonasiz.
   - xlsx(): Excel (Office Open XML) fayl: sarlavha qalin, raqamlar #,##0, ustun kengligi,
     birinchi qator qotirilgan, jami qatori.
   - pdf(): A4 PDF, jadval sahifalarga bo'linadi, sarlavha har sahifada, sahifa raqami.
     Matn brauzer shriftida chiziladi, shuning uchun o'zbek (o'/g') va rus harflari to'g'ri chiqadi.
   - save(): telefonda ulashish oynasi (navigator.share), aks holda yuklab olish havolasi.
   ========================================================================== */
window.AdminExport = (function () {
  const enc = s => new TextEncoder().encode(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const num = v => typeof v === 'number' && isFinite(v);

  // ---------- ZIP (STORE, siqishsiz) ----------
  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function concat(parts) { const n = parts.reduce((s, p) => s + p.length, 0); const out = new Uint8Array(n); let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; }); return out; }
  function zip(files) {
    const locals = [], centrals = []; let off = 0;
    files.forEach(f => {
      const name = enc(f.name), data = f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      locals.push(new Uint8Array(h.buffer), name, data);
      centrals.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    });
    const cen = concat(centrals), cenLen = cen.length;
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cenLen, true); e.setUint32(16, off, true);
    return concat(locals.concat([cen, new Uint8Array(e.buffer)]));
  }

  // ---------- XLSX ----------
  const colName = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function sheetXml(sh) {
    const cols = sh.widths || [];
    const colsXml = '<cols>' + cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
    let r = 0, rowsXml = '';
    const row = (cells, style, ht) => {
      r++;
      const cx = cells.map((v, i) => {
        const ref = colName(i) + r;
        const isNum = sh.numCols && sh.numCols.has(i) && num(v);
        if (isNum) return `<c r="${ref}" s="${style.num}"><v>${v}</v></c>`;
        if (v === '' || v == null) return `<c r="${ref}" s="${style.txt}"/>`;
        return `<c r="${ref}" s="${style.txt}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
      }).join('');
      rowsXml += `<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cx}</row>`;
    };
    const ST = { txt: 0, num: 2 };
    (sh.meta || []).forEach(m => row([m], { txt: 0, num: 0 }));
    if (sh.meta && sh.meta.length) row([], ST);
    const headRow = r + 1;
    row(sh.head, { txt: 1, num: 1 }, 22);
    sh.rows.forEach(rw => row(rw, ST));
    if (sh.totals) row(sh.totals, { txt: 3, num: 5 });
    const last = colName(Math.max(0, (sh.head || []).length - 1)) + r;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="${headRow}" topLeftCell="A${headRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/>${colsXml}<sheetData>${rowsXml}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF1F2937"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FF111111"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF7ED"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border><border><left/><right/><top style="medium"><color rgb="FFF97316"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="0" fontId="2" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="164" fontId="2" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  function xlsx(sheets) {
    const names = sheets.map((s, i) => (s.name || ('Sheet' + (i + 1))).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31));
    const files = [
      { name: '[Content_Types].xml', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>') },
      { name: '_rels/.rels', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
      { name: 'xl/workbook.xml', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>') },
      { name: 'xl/_rels/workbook.xml.rels', data: enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
      { name: 'xl/styles.xml', data: enc(STYLES) }
    ];
    sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc(sheetXml(s)) }));
    return new Blob([zip(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------- PDF (rasm sahifalar, A4) ----------
  function layout(o) {
    // o: { title, meta[], head[], rows[][], totals[], numCols:Set, widths? }
    const W = 794, H = 1123, M = 40, ROW = 26, HEAD = 28, FOOT = 50;
    const n = o.head.length, numW = 96;
    const widths = o.head.map((_, i) => (o.numCols && o.numCols.has(i)) ? numW : 0);
    const fixed = widths.reduce((s, w) => s + w, 0);
    const textIdx = o.head.map((_, i) => i).filter(i => !(o.numCols && o.numCols.has(i)));
    const tw = (W - 2 * M - fixed) / Math.max(1, textIdx.length);
    textIdx.forEach(i => widths[i] = tw);
    return { W, H, M, ROW, HEAD, FOOT, n, widths };
  }
  async function pdfBlob(o) {
    const L = layout(o);
    const firstTop = L.M + 70 + (o.meta ? o.meta.length * 16 : 0);
    const bodyH = L.H - L.FOOT;
    // sahifalarga bo'lish
    const rows = o.rows || [];
    const fit = top => Math.max(1, Math.floor((bodyH - top - L.HEAD) / L.ROW));
    const pages = []; let i = 0, cap = fit(firstTop);
    do { const take = rows.slice(i, i + cap); pages.push({ rows: take }); i += take.length; cap = fit(L.M + 20); } while (i < rows.length);
    if (o.totals) {
      const lastCap = pages.length === 1 ? fit(firstTop) : fit(L.M + 20);
      if (pages[pages.length - 1].rows.length < lastCap) pages[pages.length - 1].totals = true;
      else pages.push({ rows: [], totals: true });
    }
    const P = pages.length;
    const dpi = 2, images = [];
    for (let p = 0; p < P; p++) {
      const cv = document.createElement('canvas'); cv.width = L.W * dpi; cv.height = L.H * dpi;
      const g = cv.getContext('2d'); g.scale(dpi, dpi);
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, L.W, L.H);
      g.fillStyle = '#111111'; g.textBaseline = 'middle';
      let y = L.M;
      if (p === 0) {
        g.font = 'bold 20px Arial, Helvetica, sans-serif'; g.fillText(o.title || '', L.M, y + 12);
        y += 34;
        g.font = '12px Arial, Helvetica, sans-serif'; g.fillStyle = '#555555';
        (o.meta || []).forEach(m => { g.fillText(m, L.M, y + 6); y += 16; });
        y += 14;
      } else { g.font = 'bold 12px Arial, Helvetica, sans-serif'; g.fillStyle = '#555555'; g.fillText(o.title || '', L.M, y + 6); y += 20; }
      // sarlavha qatori
      const drawRow = (vals, yy, h, style) => {
        let x = L.M;
        if (style === 'head') { g.fillStyle = '#f1f5f9'; g.fillRect(L.M, yy, L.W - 2 * L.M, h); }
        if (style === 'total') { g.fillStyle = '#fff7ed'; g.fillRect(L.M, yy, L.W - 2 * L.M, h); }
        vals.forEach((v, c) => {
          const w = L.widths[c]; const isNum = o.numCols && o.numCols.has(c);
          g.font = (style === 'head' || style === 'total' ? 'bold ' : '') + (style === 'head' ? '11px' : '12px') + ' Arial, Helvetica, sans-serif';
          g.fillStyle = '#111111';
          let s = (typeof v === 'number' && isFinite(v)) ? v.toLocaleString('en-US').replace(/,/g, ' ') : String(v == null ? '' : v); const max = w - 12;
          while (g.measureText(s).width > max && s.length > 1) s = s.slice(0, -2) + '…';
          const tx = isNum ? x + w - 6 - g.measureText(s).width : x + 6;
          g.fillText(s, tx, yy + h / 2);
          x += w;
        });
        g.fillStyle = style === 'total' ? '#f97316' : '#e3e3e8';
        g.fillRect(L.M, yy + h - 1, L.W - 2 * L.M, style === 'total' ? 1.5 : 0.8);
      };
      drawRow(o.head, y, L.HEAD, 'head'); y += L.HEAD;
      pages[p].rows.forEach(r => { drawRow(r, y, L.ROW); y += L.ROW; });
      if (pages[p].totals) drawRow(o.totals, y, L.ROW + 4, 'total');
      g.font = '10px Arial, Helvetica, sans-serif'; g.fillStyle = '#777777';
      const foot = (o.footer || '') + '   ' + (p + 1) + ' / ' + P;
      g.textAlign = 'right'; g.fillText(foot, L.W - L.M, L.H - 24); g.textAlign = 'left';
      const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.92));
      images.push({ data: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height });
    }
    // PDF fayl
    const parts = []; const offs = []; let len = 0;
    const add = u => { parts.push(u); len += u.length; };
    const addS = s => add(enc(s));
    addS('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
    const N = 2 + 3 * P;
    const obj = (k, fn) => { offs[k] = len; addS(k + ' 0 obj\n'); fn(); addS('\nendobj\n'); };
    obj(1, () => addS('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => addS('<< /Type /Pages /Kids [' + images.map((_, p) => (3 + 3 * p) + ' 0 R').join(' ') + '] /Count ' + P + ' >>'));
    images.forEach((im, p) => {
      const pg = 3 + 3 * p, ct = 4 + 3 * p, im0 = 5 + 3 * p;
      obj(pg, () => addS(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${im0} 0 R >> >> /Contents ${ct} 0 R >>`));
      const stream = enc('q 595.28 0 0 841.89 0 0 cm /Im0 Do Q');
      obj(ct, () => { addS(`<< /Length ${stream.length} >>\nstream\n`); add(stream); addS('\nendstream'); });
      obj(im0, () => { addS(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n`); add(im.data); addS('\nendstream'); });
    });
    const xref = len;
    let x = 'xref\n0 ' + (N + 1) + '\n0000000000 65535 f \n';
    for (let k = 1; k <= N; k++) x += String(offs[k]).padStart(10, '0') + ' 00000 n \n';
    addS(x + 'trailer\n<< /Size ' + (N + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob([concat(parts)], { type: 'application/pdf' });
  }

  // ---------- Saqlash / ulashish ----------
  function showLink(blob, name) {
    const url = URL.createObjectURL(blob);
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;z-index:10000;background:#111;color:#fff;border-radius:12px;padding:12px 14px;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.35)';
    bar.innerHTML = '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>';
    bar.querySelector('span').textContent = name;
    const a = document.createElement('a'); a.href = url; a.download = name; a.textContent = '⬇ Yuklash';
    a.style.cssText = 'color:#f97316;font-weight:700;text-decoration:none;flex-shrink:0';
    const x = document.createElement('button'); x.textContent = '×'; x.style.cssText = 'background:none;border:0;color:#fff;font-size:20px;flex-shrink:0';
    x.onclick = () => { bar.remove(); URL.revokeObjectURL(url); };
    bar.appendChild(a); bar.appendChild(x); document.body.appendChild(bar);
    setTimeout(() => { if (bar.isConnected) bar.remove(); URL.revokeObjectURL(url); }, 10 * 60 * 1000);
  }
  async function save(blob, name, type) {
    const file = (typeof File === 'function') ? new File([blob], name, { type: type || blob.type }) : null;
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: name });
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    // Yuklab olish: avval avtomatik, keyin har doim ko'rinadigan havola (Telegram ichida avtomatik ishlamasligi mumkin)
    try {
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {}
    showLink(blob, name);
  }

  return {
    xlsx,
    pdf: pdfBlob,
    // Qulay: fayl yaratib saqlaydi
    async exportXlsx(fileName, sheets) { const b = xlsx(sheets); await save(b, fileName, b.type); },
    async exportPdf(fileName, opts) { const b = await pdfBlob(opts); await save(b, fileName, b.type); },
    save
  };
})();
