/* v5.7.6 — 📒 A4 barcode book: every product grouped by category, with clear
   name, price and a scannable barcode. Built from live data, so new products
   and price changes are in it the next time you print. */
const BOOK = { RH: 30, HH: 12, GAP: 2.4, AVAIL: 268, COLS: 3 };   // mm
function bookPages(items) {
  const ord = catOrder(), groups = new Map();
  items.forEach(p => { const k = psCid(p) || '_none'; (groups.get(k) || groups.set(k, []).get(k)).push(p); });
  const keys = [...groups.keys()].sort((a, b) => (a === '_none' ? 1e6 : ord[a] ?? 1e5) - (b === '_none' ? 1e6 : ord[b] ?? 1e5));
  const pages = []; let pg, used;
  const newPage = () => { pg = { rows: [] }; pages.push(pg); used = 0; };
  const fits = h => used + (pg.rows.length ? BOOK.GAP : 0) + h <= BOOK.AVAIL;
  const add = (r, h) => { used += (pg.rows.length ? BOOK.GAP : 0) + h; pg.rows.push(r); };
  const cats = [];
  newPage();
  keys.forEach(k => {
    const c = S.categories.find(x => x.id === k), list = groups.get(k).sort((a, b) => a.name.localeCompare(b.name, 'th'));
    const head = { name: c ? c.name : 'ไม่มีหมวด', icon: c?.icon || '', color: c ? (c.color || catColor(c.id)) : '#64748b', count: list.length };
    if (!fits(BOOK.HH + BOOK.GAP + BOOK.RH)) newPage();
    add({ head }, BOOK.HH); cats.push({ ...head, page: pages.length });
    for (let i = 0; i < list.length; i += BOOK.COLS) { if (!fits(BOOK.RH)) newPage(); add({ items: list.slice(i, i + BOOK.COLS), color: head.color, cat: head.name }, BOOK.RH); }
  });
  pages.forEach((p, i) => { const first = p.rows[0]; p.title = [...(first.head ? [] : [first.cat + ' (ต่อ)']), ...p.rows.filter(r => r.head).map(r => r.head.name)]; });
  return { pages, cats };
}
const BOOK_CSS = `
#print .bk-page,.bkprev .bk-page{width:210mm;height:297mm;padding:8mm 8mm 7mm;display:flex;flex-direction:column;page-break-after:always;break-after:page;overflow:hidden;background:#fff;color:#0f172a;font-family:inherit;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bk-page *{box-sizing:border-box}
.bk-hd{display:flex;align-items:center;gap:3mm;height:12mm;flex:0 0 12mm;border-bottom:.6mm solid #0f172a;margin-bottom:3mm}
.bk-hd .sh{font-weight:800;font-size:15pt}.bk-hd .bk{font-size:8.5pt;color:#475569;font-weight:600;line-height:1.2}
.bk-hd .ct{margin-left:auto;font-size:10pt;font-weight:700;color:#334155;text-align:right;max-width:90mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bk-hd .pn{font-weight:800;font-size:11pt;background:#0f172a;color:#fff;border-radius:2mm;padding:.6mm 2.4mm;margin-left:2mm;white-space:nowrap}
.bk-gr{display:flex;flex-direction:column;gap:2.4mm}
.bk-rw{display:grid;grid-template-columns:repeat(3,1fr);gap:2.4mm;height:30mm}.bk-rw.h{height:12mm}
.bk-ch{grid-column:1/-1;display:flex;align-items:center;gap:3mm;border-radius:2.6mm;padding:0 5mm;background:var(--cc);color:#fff}
.bk-ch b{font-size:15pt;font-weight:800}.bk-ch span{margin-left:auto;font-size:10pt;font-weight:700;background:rgba(255,255,255,.22);border-radius:99mm;padding:.4mm 3mm}
.bk-cd{border:.3mm solid #cbd5e1;border-left:1.6mm solid var(--cc);border-radius:2.2mm;padding:1.6mm 2.4mm 1.2mm;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.bk-nm{font-weight:700;font-size:10pt;line-height:1.18;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.36em}
.bk-nm.lg{font-size:8.4pt}
.bk-pr{display:flex;align-items:baseline;gap:1.4mm;white-space:nowrap;margin-top:.6mm}.bk-pr b{font-size:15pt;font-weight:800;color:#b91c1c;line-height:1}.bk-pr small{font-size:8pt;color:#64748b}.bk-pr s{font-size:8.5pt;color:#94a3b8}
.bk-bc{width:100%;height:9.5mm;display:block;margin-top:auto}
.bk-dg{text-align:center;font-size:8.5pt;letter-spacing:.55mm;font-weight:700;line-height:1.1;margin-top:.3mm}
.bk-toc h2{font-size:22pt;margin:6mm 0 2mm}.bk-toc p{color:#475569;margin:0 0 6mm;font-size:10pt}
.bk-toc .tr{display:flex;align-items:center;gap:3mm;padding:2.6mm 0;border-bottom:.3mm dashed #cbd5e1;font-size:12pt}
.bk-toc .tr i{width:4mm;height:4mm;border-radius:50%;background:var(--cc)}.bk-toc .tr b{font-weight:700}.bk-toc .tr small{color:#64748b}.bk-toc .tr em{margin-left:auto;font-style:normal;font-weight:800}
`;
function bookBarcodeType(c) {
  if (!/^\d+$/.test(c) || ![8, 13].includes(c.length)) return 'CODE128';
  const n = c.length - 1; let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (c.length === 13 ? (i % 2 ? 3 : 1) : (i % 2 ? 1 : 3));
  return (10 - s % 10) % 10 === +c[n] ? (c.length === 13 ? 'EAN13' : 'EAN8') : 'CODE128';
}
function bookHTML(items, o) {
  const { pages, cats } = bookPages(items), off = o.toc ? 1 : 0, total = pages.length + off;
  const date = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  const hd = (title, n) => `<div class="bk-hd"><span class="sh">${esc(S.shop.name)}</span><span class="bk">สมุดบาร์โค้ดสินค้า<br>ราคา ณ ${esc(date)}</span><span class="ct">${esc(title)}</span><span class="pn">${n}/${total}</span></div>`;
  const card = (p, color) => { const pr = lblPrices(p, o.price), now = pr.now, was = pr.old;
    return `<div class="bk-cd" style="--cc:${esc(color)}"><div class="bk-nm${[...p.name].length > 34 ? ' lg' : ''}">${esc(p.name)}</div>
      ${now == null ? '' : `<div class="bk-pr">${was ? `<s>฿${money(was)}</s>` : ''}<b>฿${money(now)}</b><small>/ ${esc(p.unit || 'ชิ้น')}</small></div>`}
      <svg class="bk-bc" data-code="${esc(p.barcode)}"></svg><div class="bk-dg">${esc(p.barcode)}</div></div>`; };
  const toc = o.toc ? `<section class="bk-page bk-toc">${hd('สารบัญ', 1)}<h2>สารบัญหมวดหมู่</h2><p>${items.length} รายการ · ${cats.length} หมวด · พิมพ์ ${esc(date)}</p>
    ${cats.map(c => `<div class="tr" style="--cc:${esc(c.color)}"><i></i><b>${esc((c.icon ? c.icon + ' ' : '') + c.name)}</b><small>${c.count} รายการ</small><em>หน้า ${c.page + off}</em></div>`).join('')}</section>` : '';
  return `<style>${BOOK_CSS}</style>${toc}${pages.map((p, i) => `<section class="bk-page">${hd(p.title.join(' · '), i + 1 + off)}<div class="bk-gr">${p.rows.map(r => r.head
    ? `<div class="bk-rw h"><div class="bk-ch" style="--cc:${esc(r.head.color)}"><b>${esc((r.head.icon ? r.head.icon + ' ' : '') + r.head.name)}</b><span>${r.head.count} รายการ</span></div></div>`
    : `<div class="bk-rw">${r.items.map(p => card(p, r.color)).join('')}</div>`).join('')}</div></section>`).join('')}`;
}
async function drawBookBarcodes(root) {
  await loadJsBarcode();
  root.querySelectorAll('svg.bk-bc').forEach(s => { const c = s.dataset.code;
    try { JsBarcode(s, c, { format: bookBarcodeType(c), displayValue: false, margin: 0, width: 2, height: 60, flat: true }); }
    catch (e) { try { JsBarcode(s, c, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 60 }); } catch (e2) { s.remove(); } }
    s.setAttribute('preserveAspectRatio', 'none'); });
}
async function barcodeBook() {
  const o = Object.assign({ cats: [], price: 'auto', toc: true }, JSON.parse(localStorage.getItem('pos_book_opt') || '{}'));
  const all = () => S.products.filter(p => p.active !== false && p.barcode);
  const cats = [...S.categories].sort((a, b) => catOrder()[a.id] - catOrder()[b.id]).filter(c => all().some(p => p.category_id === c.id));
  const pick = () => all().filter(p => !o.cats.length || o.cats.includes(psCid(p) || '_none'));
  const m = modal('📒 สมุดบาร์โค้ด A4 (ทุกสินค้า แยกตามหมวด)', `
    <p class="muted" style="margin-top:0">สร้างจากข้อมูลสินค้าล่าสุดทุกครั้ง — เพิ่มสินค้าหรือเปลี่ยนราคาแล้ว กดพิมพ์ใหม่ได้เลย</p>
    <div class="fg"><label class="f">หมวดหมู่ที่จะพิมพ์</label><div class="pills" id="bkc"><button type="button" data-c="" class="${o.cats.length ? '' : 'on'}">ทั้งหมด</button>${cats.map(c => `<button type="button" data-c="${c.id}" class="${o.cats.includes(c.id) ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div></div>
    <div class="grid2"><div class="fg"><label class="f" for="bkp">ราคาที่แสดง</label><select class="in" id="bkp">${Object.entries(LBL_PRICE).map(([k, l]) => `<option value="${k}" ${o.price === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <label class="row" style="align-self:end;padding-bottom:10px"><input type="checkbox" id="bkt" ${o.toc ? 'checked' : ''}> หน้าสารบัญหมวดหมู่</label></div>
    <div class="muted" id="bkn" style="margin:6px 0"></div><div class="bkprev" id="bkv"></div>
    <p class="muted" style="font-size:12px">พิมพ์ขนาดจริง 100% (ไม่ใช่ “พอดีหน้า”) เพื่อให้สแกนบาร์โค้ดได้</p>`,
    { wide: true, foot: '<button class="btn" id="bkpdf">⬇ ดาวน์โหลด PDF</button><button class="btn p" id="bkgo">🖨️ พิมพ์</button>' });
  const read = () => { o.price = $('#bkp', m).value; o.toc = $('#bkt', m).checked; localStorage.setItem('pos_book_opt', JSON.stringify(o)); };
  const prev = async () => { read(); const it = pick(), { pages } = bookPages(it);
    $('#bkn', m).textContent = `${it.length} สินค้า · ${pages.length + (o.toc ? 1 : 0)} หน้า A4`;
    const v = $('#bkv', m); v.innerHTML = bookHTML(it.slice(0, 24), { ...o, toc: false }).replace(/(<section class="bk-page">[\s\S]*?<\/section>)[\s\S]*/, '$1');
    await drawBookBarcodes(v); };
  $$('#bkc [data-c]', m).forEach(b => b.onclick = () => { const c = b.dataset.c;
    o.cats = !c ? [] : o.cats.includes(c) ? o.cats.filter(x => x !== c) : [...o.cats, c];
    $$('#bkc [data-c]', m).forEach(x => x.classList.toggle('on', x.dataset.c ? o.cats.includes(x.dataset.c) : !o.cats.length)); prev().catch(fail); });
  $('#bkp', m).onchange = $('#bkt', m).onchange = () => prev().catch(fail);
  const build = async () => { read(); const it = pick(); if (!it.length) { toast('ไม่มีสินค้าที่มีบาร์โค้ดในหมวดที่เลือก', 'bad'); return null; }
    const pr = $('#print'); pr.innerHTML = bookHTML(it, o); await drawBookBarcodes(pr); return it.length; };
  const pdf = async () => { const n = await build(); if (!n) return;
    try { await Promise.all([loadH2C(), loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js')]);
      const pages = $$('#print .bk-page'), doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
      const pr = $('#print'); pr.style.cssText = 'display:block;position:fixed;left:-10000px;top:0';
      for (let i = 0; i < pages.length; i++) { progress(`กำลังสร้าง PDF หน้า ${i + 1}/${pages.length}`, (i + 1) / pages.length);
        const cv = await html2canvas(pages[i], { scale: 2.2, backgroundColor: '#fff' }); if (i) doc.addPage();
        doc.addImage(cv.toDataURL('image/jpeg', .9), 'JPEG', 0, 0, 210, 297); }
      pr.style.cssText = ''; progress('', null);
      doc.save(`สมุดบาร์โค้ด-${S.shop.name}-${new Date().toISOString().slice(0, 10)}.pdf`); logAct('labels_print', 'product', `สมุดบาร์โค้ด ${n} สินค้า`, {});
    } catch (e) { progress('', null); $('#print').style.cssText = ''; fail(e); } };
  $('#bkpdf', m).onclick = pdf;
  $('#bkgo', m).onclick = async () => { if (isNativeApp()) return pdf(); try { const n = await build(); if (!n) return; m.close(); setTimeout(() => window.print(), 150); logAct('labels_print', 'product', `สมุดบาร์โค้ด ${n} สินค้า`, {}); } catch (e) { fail(e); } };
  prev().catch(fail);
}
(function () {
  const addBtn = (pg, where) => { const ta = $('#tact'); if (!ta || $('#bookBtn')) return;
    ta.insertAdjacentHTML(where, '<button class="btn" id="bookBtn">📒 สมุดบาร์โค้ด A4</button>'); $('#bookBtn').onclick = barcodeBook; };
  for (const v of ['products', 'barcodes']) { const _v = VIEWS[v]; if (!_v) continue;
    VIEWS[v] = function (pg) { const r = _v.apply(this, arguments); Promise.resolve(r).then(() => addBtn(pg, 'beforeend')); return r; }; }
})();
