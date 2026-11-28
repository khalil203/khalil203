/* v5.7.7 — 🧾 Paper forms for when the POS can't be used. Every product is
   printed with its barcode, grouped by category, from live data:
   1 ใบตรวจนับสต็อก · 2 ใบบันทึกการขาย (tally) · 3 ใบเบิกสินค้า (tick a reason). */
const PF_FORMS = {
  count: { t: 'ใบตรวจนับสต็อก', ic: '📋', rows: 22, reserve: 0 },
  sales: { t: 'ใบบันทึกการขาย (กรณีใช้ระบบไม่ได้)', short: 'ใบบันทึกการขาย', ic: '🧾', rows: 20, reserve: 13 },
  wd: { t: 'ใบเบิกสินค้า', ic: '📤', rows: 19, reserve: 11 },
};
const PF_REASONS = ['ใช้ในร้าน', 'เสีย / หมดอายุ', 'แถมลูกค้า', 'พนักงานใช้', 'อื่น ๆ'];

function pfPages(items, form, extra) {
  const ord = catOrder(), groups = new Map();
  items.forEach(p => { const k = psCid(p) || '_none'; (groups.get(k) || groups.set(k, []).get(k)).push(p); });
  const keys = [...groups.keys()].sort((a, b) => (a === '_none' ? 1e6 : ord[a] ?? 1e5) - (b === '_none' ? 1e6 : ord[b] ?? 1e5));
  const F = PF_FORMS[form], R = F.rows, pages = []; let pg = [], n = 0;
  const flush = () => { pages.push(pg); pg = []; };
  keys.forEach(k => { const c = S.categories.find(x => x.id === k), list = groups.get(k).sort((a, b) => a.name.localeCompare(b.name, 'th'));
    if (pg.length >= R - 1) flush();
    pg.push({ head: c ? c.name : 'ไม่มีหมวด', count: list.length });
    list.forEach(p => { if (pg.length >= R) flush(); pg.push({ p, i: ++n }); }); });
  if (pg.length) flush();
  const reserve = form === 'count' ? (extra ? extra + 1 : 0) : F.reserve - 5 + (extra ? extra + 1 : 0);
  if (!pages.length || (reserve && pages[pages.length - 1].length > R - reserve)) pages.push([]);
  return pages;
}
const PF_CSS = `
#print .pf-page,.bkprev .pf-page{width:210mm;height:297mm;padding:9mm 10mm 8mm;display:flex;flex-direction:column;page-break-after:always;break-after:page;overflow:hidden;background:#fff;color:#0f172a;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pf-page *{box-sizing:border-box}
.pf-hd{display:flex;align-items:flex-end;justify-content:space-between;border-bottom:.7mm solid #0f172a;padding-bottom:1.5mm}
.pf-hd .sh{font-size:10pt;font-weight:600;color:#475569}.pf-hd .tt{font-size:17pt;font-weight:800;line-height:1.15}.pf-hd .pn{font-size:10pt;font-weight:800;text-align:right}.pf-hd .pn small{display:block;font-weight:600;color:#64748b;font-size:8pt}
.pf-meta{display:flex;gap:5mm;flex-wrap:wrap;margin:2.6mm 0 1mm;align-items:flex-end}
.pf-fl{display:inline-flex;align-items:flex-end;gap:1.5mm;font-size:10pt;font-weight:600;white-space:nowrap}.pf-fl b{display:inline-block;border-bottom:.3mm dotted #334155;height:5mm}
.pf-how{font-size:8.6pt;color:#334155;background:#f1f5f9;border-radius:1.5mm;padding:1.2mm 2.5mm;margin-top:1mm}.pf-how b{font-size:10pt}
.pf-page table{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:1.5mm}
.pf-page th,.pf-page td{border:.25mm solid #94a3b8;padding:0 1.4mm;font-size:9.6pt;height:9.3mm;vertical-align:middle;overflow:hidden;white-space:nowrap}
.pf-page th{background:#0f172a;color:#fff;font-weight:600;font-size:9pt;height:6.5mm;white-space:normal;line-height:1.2;text-align:center}
.pf-page tr.th2 th{font-size:7.6pt;line-height:1.3;height:10mm;background:#334155;padding:.4mm .3mm 0}.pf-page th.rh{background:#334155}
.pf-page tr.ch td{background:#e2e8f0;font-weight:800;font-size:10pt;height:6.6mm}.pf-page tr.ch small{font-weight:600;color:#475569}
.pf-page .c{text-align:center;padding:0 .5mm}.pf-page .sys{color:#64748b}.pf-page .bx{background:#fffbeb}.pf-page .pr{font-weight:800}
.pf-nm div{font-weight:600;white-space:normal;line-height:1.3;max-height:2.75em;padding-top:.15em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.pf-nm.lg div{font-size:8.2pt}.pf-nm.xl div{font-size:7.2pt;line-height:1.22;-webkit-line-clamp:3;max-height:3.85em}
.pf-page td.bc{padding:.6mm 1.2mm 0;text-align:center;line-height:1}.pf-bc{display:block;width:34mm;height:6mm;margin:0 auto}.pf-page td.bc span{font-size:7pt;letter-spacing:.6px;color:#334155}
.pf-page td.tk{text-align:center;padding:0}.pf-page td.tk i{display:inline-block;width:4.6mm;height:4.6mm;border:.35mm solid #475569;border-radius:.8mm;vertical-align:middle}
.pf-sum{display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin-top:3mm}.pf-box{border:.3mm solid #94a3b8;border-radius:2mm;padding:2mm 3mm;display:flex;flex-direction:column;gap:1.6mm}.pf-box>b{font-size:10.5pt}
.pf-pgsum{display:flex;justify-content:flex-end;margin-top:2mm}
.pf-ft{margin-top:auto;display:flex;gap:8mm;align-items:flex-end;flex-wrap:wrap;padding-top:3mm}.pf-hint{font-size:8.4pt;color:#64748b}
`;
function pfHTML(items, o) {
  const F = PF_FORMS[o.form], pages = pfPages(items, o.form, o.extra), N = pages.length;
  const date = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  const reasons = (o.reasons || PF_REASONS).filter(Boolean).slice(0, 6);
  const fill = (l, w = 40) => `<span class="pf-fl">${l}<b style="width:${w}mm"></b></span>`;
  const hd = i => `<div class="pf-hd"><div><div class="sh">${esc(S.shop.name)}</div><div class="tt">${F.t}</div></div><div class="pn">หน้า ${i + 1}/${N}<small>ข้อมูล ณ ${esc(date)}</small></div></div>`;
  const nm = p => { const L = [...p.name].length; return `<td class="pf-nm${L > 46 ? ' xl' : L > 26 ? ' lg' : ''}"><div>${esc(p.name)}</div></td>`; };
  const bc = p => p.barcode ? `<td class="bc"><svg class="pf-bc" data-code="${esc(p.barcode)}"></svg><span>${esc(p.barcode)}</span></td>` : '<td class="bc"><span>—</span></td>';
  const cat = (r, span) => `<tr class="ch"><td colspan="${span}">${esc(r.head)} <small>(${r.count} รายการ)</small></td></tr>`;
  const blanks = (span, cells) => o.extra ? `<tr class="ch"><td colspan="${span}">สินค้าอื่น (ไม่มีในรายการ — เขียนเอง)</td></tr>` + `<tr><td></td>${cells}</tr>`.repeat(o.extra) : '';
  const tick = reasons.map(() => '<td class="tk"><i></i></td>').join('');
  const priceOf = p => lblPrices(p, 'auto').now;
  const page = (rows, i) => { const last = i === N - 1;
    if (o.form === 'count') { const sc = o.stock; const span = sc ? 7 : 6;
      return `<section class="pf-page">${hd(i)}<div class="pf-meta">${fill('วันที่', 34)}${fill('เวลาเริ่ม', 22)}${fill('เวลาเสร็จ', 22)}${fill('ผู้นับ', 40)}</div>
        <table><colgroup><col style="width:10mm"><col><col style="width:40mm"><col style="width:14mm">${sc ? '<col style="width:15mm">' : ''}<col style="width:20mm"><col style="width:${sc ? 30 : 36}mm"></colgroup>
        <tr><th>#</th><th>สินค้า</th><th>บาร์โค้ด</th><th>หน่วย</th>${sc ? '<th>ในระบบ</th>' : ''}<th>นับได้</th><th>หมายเหตุ</th></tr>
        ${rows.map(r => r.head ? cat(r, span) : `<tr><td class="c">${r.i}</td>${nm(r.p)}${bc(r.p)}<td class="c">${esc(r.p.unit || '')}</td>${sc ? `<td class="c sys">${esc(fmtQty(r.p.stock))}</td>` : ''}<td class="bx"></td><td></td></tr>`).join('')}
        ${last ? blanks(span, `<td></td><td></td><td></td>${sc ? '<td></td>' : ''}<td class="bx"></td><td></td>`) : ''}</table>
        <div class="pf-ft">${fill('ลายเซ็นผู้นับ', 50)}${fill('ลายเซ็นผู้ตรวจ', 50)}<span class="pf-hint">เขียนจำนวนที่นับได้จริงในช่อง “นับได้” · ถ้าไม่มีของเขียน 0</span></div></section>`; }
    if (o.form === 'sales') return `<section class="pf-page">${hd(i)}<div class="pf-meta">${fill('วันที่', 34)}${fill('แคชเชียร์', 44)}${fill('เวลาเริ่ม', 22)}${fill('เวลาเลิก', 22)}</div>
        <div class="pf-how">ขายได้ 1 ชิ้น → ขีด <b>|</b> 1 เส้นในช่อง “ขีดเมื่อขาย” · ครบ 5 ให้ขีดทับ <b>𝍸</b> · ปิดร้านแล้วนับขีด เขียนในช่อง “รวมชิ้น”</div>
        ${rows.length || last ? `<table><colgroup><col style="width:10mm"><col><col style="width:40mm"><col style="width:15mm"><col style="width:44mm"><col style="width:14mm"><col style="width:18mm"></colgroup>
        <tr><th>#</th><th>สินค้า</th><th>บาร์โค้ด</th><th>ราคา ฿</th><th>ขีดเมื่อขาย</th><th>รวมชิ้น</th><th>รวม ฿</th></tr>
        ${rows.map(r => r.head ? cat(r, 7) : `<tr><td class="c">${r.i}</td>${nm(r.p)}${bc(r.p)}<td class="c pr">${priceOf(r.p) == null ? '' : money(priceOf(r.p))}</td><td class="bx"></td><td></td><td></td></tr>`).join('')}
        ${last ? blanks(7, '<td></td><td></td><td></td><td class="bx"></td><td></td><td></td>') : ''}</table>` : ''}
        ${last ? `<div class="pf-sum"><div class="pf-box"><b>สรุปทั้งวัน</b>${fill('ยอดขายรวม (ทุกหน้า) ฿', 30)}${fill('รับเงินสด ฿', 30)}${fill('รับโอน / สแกน ฿', 30)}</div>
          <div class="pf-box"><b>ตรวจเงินในลิ้นชัก</b>${fill('เงินทอนตั้งต้น ฿', 30)}${fill('+ รับเงินสด ฿', 30)}${fill('= ควรมีในลิ้นชัก ฿', 30)}${fill('นับได้จริง ฿', 30)}</div></div>` : `<div class="pf-pgsum">${fill('รวมหน้านี้ ฿', 34)}</div>`}
        <div class="pf-ft">${fill('ลายเซ็นแคชเชียร์', 50)}${fill('ผู้รับเงิน / เจ้าของร้าน', 50)}<span class="pf-hint">ส่งใบนี้ให้เจ้าของร้านเพื่อบันทึกเข้าระบบภายหลัง</span></div></section>`;
    const cw = Math.min(11.5, 57 / reasons.length).toFixed(1), span = 6 + reasons.length;
    return `<section class="pf-page">${hd(i)}<div class="pf-meta">${fill('วันที่', 34)}${fill('เวลา', 22)}${fill('ผู้เบิก', 50)}</div>
        <div class="pf-how">เขียนจำนวนเฉพาะสินค้าที่เบิก แล้วทำเครื่องหมาย ✓ เหตุผล 1 ช่อง · สินค้าที่ไม่ได้เบิก ปล่อยว่าง</div>
        ${rows.length || last ? `<table><colgroup><col style="width:9mm"><col><col style="width:36mm"><col style="width:13mm"><col style="width:15mm">${reasons.map(() => `<col style="width:${cw}mm">`).join('')}<col style="width:18mm"></colgroup>
        <tr><th rowspan="2">#</th><th rowspan="2">สินค้า</th><th rowspan="2">บาร์โค้ด</th><th rowspan="2">หน่วย</th><th rowspan="2">จำนวน<br>ที่เบิก</th><th colspan="${reasons.length}" class="rh">เหตุผล — ✓ 1 ช่อง</th><th rowspan="2">หมายเหตุ</th></tr>
        <tr class="th2">${reasons.map(r => `<th>${esc(r)}</th>`).join('')}</tr>
        ${rows.map(r => r.head ? cat(r, span) : `<tr><td class="c">${r.i}</td>${nm(r.p)}${bc(r.p).replace('pf-bc"', 'pf-bc" style="width:32mm"')}<td class="c">${esc(r.p.unit || '')}</td><td class="bx"></td>${tick}<td></td></tr>`).join('')}
        ${last ? blanks(span, `<td></td><td></td><td></td><td class="bx"></td>${tick}<td></td>`) : ''}</table>` : ''}
        ${last ? `<div class="pf-sum"><div class="pf-box"><b>รวมทุกหน้า</b>${fill('จำนวนรายการที่เบิก', 30)}${fill('จำนวนชิ้นทั้งหมด', 30)}</div>
          <div class="pf-box"><b>สำหรับเจ้าของร้าน</b><span class="pf-fl">☐ ตัดสต็อกในระบบแล้ว</span>${fill('โดย', 34)}${fill('วันที่', 34)}</div></div>` : ''}
        <div class="pf-ft">${fill('ผู้เบิก', 40)}${fill('ผู้จ่ายของ', 40)}${fill('ผู้อนุมัติ', 40)}<span class="pf-hint">ตัวอย่าง: ไข่ไก่ · 2 ฟอง · ไข่แตก → ✓ ช่อง “${esc(reasons[1] || reasons[0] || '')}” · ส่งใบนี้ให้เจ้าของร้านเพื่อตัดสต็อก</span></div></section>`;
  };
  return `<style>${PF_CSS}</style>${pages.map(page).join('')}`;
}
function fmtQty(v) { const n = num(v); return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ''); }
async function drawPfBarcodes(root) {
  await loadJsBarcode();
  root.querySelectorAll('svg.pf-bc').forEach(s => { const c = s.dataset.code;
    try { JsBarcode(s, c, { format: bookBarcodeType(c), displayValue: false, margin: 0, width: 2, height: 40, flat: true }); }
    catch (e) { try { JsBarcode(s, c, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 40 }); } catch (e2) { s.remove(); } }
    s.setAttribute('preserveAspectRatio', 'none'); s.removeAttribute('width'); s.removeAttribute('height'); });
}
async function paperForms(form) {
  const o = Object.assign({ form: 'count', cats: [], stock: true, extra: 4, reasons: PF_REASONS }, JSON.parse(localStorage.getItem('pos_pf_opt') || '{}'));
  if (form) o.form = form;
  const all = () => S.products.filter(p => p.active !== false);
  const cats = [...S.categories].sort((a, b) => catOrder()[a.id] - catOrder()[b.id]).filter(c => all().some(p => p.category_id === c.id));
  const pick = () => all().filter(p => !o.cats.length || o.cats.includes(psCid(p) || '_none'));
  const m = modal('🧾 แบบฟอร์มกระดาษ (ใช้เมื่อไม่มีโทรศัพท์ / ใช้ระบบไม่ได้)', `
    <p class="muted" style="margin-top:0">ทุกสินค้ามีบาร์โค้ด แยกตามหมวด — สร้างจากข้อมูลล่าสุดทุกครั้งที่พิมพ์</p>
    <div class="fg"><label class="f">แบบฟอร์ม</label><div class="pills" id="pff">${Object.entries(PF_FORMS).map(([k, f]) => `<button type="button" data-f="${k}" class="${o.form === k ? 'on' : ''}">${f.ic} ${f.short || f.t}</button>`).join('')}</div></div>
    <div class="fg"><label class="f">หมวดหมู่ที่จะพิมพ์</label><div class="pills" id="pfc"><button type="button" data-c="" class="${o.cats.length ? '' : 'on'}">ทั้งหมด</button>${cats.map(c => `<button type="button" data-c="${c.id}" class="${o.cats.includes(c.id) ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div></div>
    <div class="grid2"><div class="fg"><label class="f" for="pfx">แถวว่างสำหรับสินค้าอื่น (หน้าสุดท้าย)</label><select class="in" id="pfx">${[0, 2, 4, 6, 8].map(n => `<option value="${n}" ${o.extra === n ? 'selected' : ''}>${n ? n + ' แถว' : 'ไม่ต้องมี'}</option>`).join('')}</select></div>
      <label class="row" id="pfsw" style="align-self:end;padding-bottom:10px"><input type="checkbox" id="pfs" ${o.stock ? 'checked' : ''}> แสดงจำนวน “ในระบบ” (ปิด = นับแบบไม่เห็นยอด)</label></div>
    <div class="fg" id="pfrw"><label class="f" for="pfr">เหตุผลการเบิก (คั่นด้วยเครื่องหมาย , สูงสุด 6)</label><input class="in" id="pfr" value="${esc(o.reasons.join(', '))}"></div>
    <div class="muted" id="pfn" style="margin:6px 0"></div><div class="bkprev" id="pfv"></div>
    <p class="muted" style="font-size:12px">พิมพ์ขนาดจริง 100% (ไม่ใช่ “พอดีหน้า”) เพื่อให้สแกนบาร์โค้ดได้</p>`,
    { wide: true, foot: '<button class="btn" id="pfpdf">⬇ ดาวน์โหลด PDF</button><button class="btn p" id="pfgo">🖨️ พิมพ์</button>' });
  const read = () => { o.extra = +$('#pfx', m).value; o.stock = $('#pfs', m).checked;
    const r = $('#pfr', m).value.split(/[,،]/).map(s => s.trim()).filter(Boolean).slice(0, 6); o.reasons = r.length ? r : PF_REASONS;
    localStorage.setItem('pos_pf_opt', JSON.stringify(o));
    $('#pfsw', m).style.display = o.form === 'count' ? '' : 'none'; $('#pfrw', m).style.display = o.form === 'wd' ? '' : 'none'; };
  const prev = async () => { read(); const it = pick(), n = pfPages(it, o.form, o.extra).length;
    $('#pfn', m).textContent = `${PF_FORMS[o.form].t} · ${it.length} สินค้า · ${n} หน้า A4`;
    const v = $('#pfv', m); v.innerHTML = pfHTML(it, o).replace(/(<section class="pf-page">[\s\S]*?<\/section>)[\s\S]*/, '$1');
    await drawPfBarcodes(v); };
  const refresh = () => prev().catch(fail);
  $$('#pff [data-f]', m).forEach(b => b.onclick = () => { o.form = b.dataset.f; $$('#pff [data-f]', m).forEach(x => x.classList.toggle('on', x === b)); refresh(); });
  $$('#pfc [data-c]', m).forEach(b => b.onclick = () => { const c = b.dataset.c;
    o.cats = !c ? [] : o.cats.includes(c) ? o.cats.filter(x => x !== c) : [...o.cats, c];
    $$('#pfc [data-c]', m).forEach(x => x.classList.toggle('on', x.dataset.c ? o.cats.includes(x.dataset.c) : !o.cats.length)); refresh(); });
  $('#pfx', m).onchange = $('#pfs', m).onchange = $('#pfr', m).onchange = refresh;
  const name = () => `${PF_FORMS[o.form].short || PF_FORMS[o.form].t}-${S.shop.name}-${new Date().toISOString().slice(0, 10)}`;
  const build = async () => { read(); const it = pick(); if (!it.length) { toast('ไม่มีสินค้าในหมวดที่เลือก', 'bad'); return null; }
    const pr = $('#print'); pr.innerHTML = pfHTML(it, o); await drawPfBarcodes(pr); return it.length; };
  const pdf = async () => { const n = await build(); if (!n) return;
    try { await Promise.all([loadH2C(), loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js')]);
      const pr = $('#print'), pages = $$('#print .pf-page'), doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
      pr.style.cssText = 'display:block;position:fixed;left:-10000px;top:0';
      for (let i = 0; i < pages.length; i++) { progress(`กำลังสร้าง PDF หน้า ${i + 1}/${pages.length}`, (i + 1) / pages.length);
        const cv = await html2canvas(pages[i], { scale: 2.2, backgroundColor: '#fff' }); if (i) doc.addPage();
        doc.addImage(cv.toDataURL('image/jpeg', .9), 'JPEG', 0, 0, 210, 297); }
      pr.style.cssText = ''; progress('', null); doc.save(name() + '.pdf');
      logAct('labels_print', 'product', `${PF_FORMS[o.form].t} ${n} สินค้า`, {});
    } catch (e) { progress('', null); $('#print').style.cssText = ''; fail(e); } };
  $('#pfpdf', m).onclick = pdf;
  $('#pfgo', m).onclick = async () => { if (isNativeApp()) return pdf(); try { const n = await build(); if (!n) return; m.close(); setTimeout(() => window.print(), 150); logAct('labels_print', 'product', `${PF_FORMS[o.form].t} ${n} สินค้า`, {}); } catch (e) { fail(e); } };
  refresh();
}
(function () {
  const addBtn = () => { const ta = $('#tact'); if (!ta || $('#pfBtn')) return;
    ta.insertAdjacentHTML('beforeend', '<button class="btn" id="pfBtn">🧾 แบบฟอร์มกระดาษ</button>'); $('#pfBtn').onclick = () => paperForms(); };
  for (const v of ['products', 'barcodes', 'stock']) { const _v = VIEWS[v]; if (!_v) continue;
    VIEWS[v] = function (pg) { const r = _v.apply(this, arguments); Promise.resolve(r).then(addBtn); return r; }; }
})();
