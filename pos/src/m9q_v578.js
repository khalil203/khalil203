/* v5.7.8 — 🖨️ เอกสารพิมพ์: one page for the barcode book and the three paper
   forms. Own permission (print_docs) so the owner decides which staff can use it.
   Every print first re-loads products, prices and categories from the server, so
   names, prices, new and deleted products are always current for every account.
   Also fixes PDF download / print in the Android app (it used a helper that only
   existed inside the label printer, so the buttons silently did nothing). */
(function () {
  if (!PERMS.some(p => p[0] === 'print_docs')) {
    PERMS.push(['print_docs', 'พิมพ์เอกสาร (สมุดบาร์โค้ด / แบบฟอร์ม)']); ALL_PERMS.push('print_docs');
    ['manager', 'cashier', 'stock'].forEach(r => PERM_DEF[r] && !PERM_DEF[r].includes('print_docs') && PERM_DEF[r].push('print_docs'));
  }
  PAGE_PERM.printdocs = 'print_docs';
  PAGE_DESC.printdocs = 'พิมพ์สมุดบาร์โค้ด ใบตรวจนับสต็อก ใบบันทึกการขาย และใบเบิกสินค้า — ข้อมูลล่าสุดทุกครั้ง';
  if (!PAGES.some(p => p.id === 'printdocs')) PAGES.splice(PAGES.findIndex(p => p.id === 'settings'), 0, { id: 'printdocs', ic: '🖨️', name: 'เอกสารพิมพ์', perm: 'print_docs', roles: [] });
})();

/* re-load the catalogue so every account prints the same, current data */
async function freshCatalog() {
  if (!navigator.onLine) return false;
  const id = S.shop.id;
  const [p, c, pr] = await Promise.all([
    fetchAll(() => sb.from('products').select('*').eq('shop_id', id).order('name')),
    q(sb.from('categories').select('*').eq('shop_id', id).order('sort').order('name')),
    q(sb.from('promotions').select('*').eq('shop_id', id).order('name')),
  ]);
  Object.assign(S, { products: p, categories: c, promotions: pr });
  try { const ck = 'pos_cache_' + id, o = JSON.parse(localStorage.getItem(ck) || '{}'); Object.assign(o, { products: p, categories: c, promotions: pr }); localStorage.setItem(ck, JSON.stringify(o)); } catch {}
  return true;
}

/* A4 pages → PDF. Web: downloads the file. Android app: opens the share sheet (print, LINE, Drive, save…). */
function pdfOverlay(txt, f) {
  let el = $('#pdfov');
  if (txt == null) { el?.remove(); return; }
  if (!el) { document.body.insertAdjacentHTML('beforeend', '<div id="pdfov" class="pdfov"><div><b></b><div class="bar"><i></i></div></div></div>'); el = $('#pdfov'); }
  $('b', el).textContent = txt; $('.bar i', el).style.width = Math.round((f || 0) * 100) + '%';
}
async function pagesToPdf(sel, name) {
  const pr = $('#print');
  try {
    pdfOverlay('กำลังเตรียม PDF…', 0);
    await Promise.all([loadH2C(), loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js')]);
    if (!window.html2canvas || !window.jspdf) throw new Error('โหลดตัวสร้าง PDF ไม่ได้ — ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
    const pages = $$(sel); if (!pages.length) throw new Error('ไม่มีหน้าให้สร้าง');
    pr.style.cssText = 'display:block;position:fixed;left:-10000px;top:0;width:210mm';
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), scale = isNativeApp() ? 1.8 : 2.2;
    for (let i = 0; i < pages.length; i++) {
      pdfOverlay(`กำลังสร้าง PDF หน้า ${i + 1}/${pages.length}`, i / pages.length);
      const cv = await html2canvas(pages[i], { scale, backgroundColor: '#fff', useCORS: true, logging: false });
      if (i) doc.addPage(); doc.addImage(cv.toDataURL('image/jpeg', .88), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      cv.width = cv.height = 0;
    }
    pdfOverlay('กำลังบันทึก…', 1);
    const blob = doc.output('blob');
    if (isNativeApp()) await nativeSave(name, blob); else saveBlob(name, blob);
    toast(isNativeApp() ? 'เลือกแอปเพื่อพิมพ์ / บันทึก / ส่ง PDF' : 'ดาวน์โหลด PDF แล้ว', 'ok');
    return true;
  } catch (e) { fail(e); return false; }
  finally { pr.style.cssText = ''; pdfOverlay(null); }
}

/* window.print() does nothing in the Android app and in an iPhone/iPad home-screen app → make a PDF and open the share sheet instead */
function printViaPdf() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isNativeApp() || (ios && (navigator.standalone || matchMedia('(display-mode: standalone)').matches));
}
/* one button everywhere → this page */
const PRINT_DOCS = [
  { k: 'book', ic: '📒', t: 'สมุดบาร์โค้ด A4', d: 'ทุกสินค้า แยกหมวด ชื่อ ราคา บาร์โค้ด — ไว้สแกนขาย', open: () => barcodeBook(), need: p => p.barcode },
  { k: 'count', ic: '📋', t: 'ใบตรวจนับสต็อก', d: 'นับของจริงเทียบกับในระบบ เขียนจำนวนที่นับได้', open: () => paperForms('count') },
  { k: 'sales', ic: '🧾', t: 'ใบบันทึกการขาย', d: 'ใช้เมื่อระบบใช้ไม่ได้ — ขีดทุกครั้งที่ขาย มีราคาทุกสินค้า', open: () => paperForms('sales') },
  { k: 'wd', ic: '📤', t: 'ใบเบิกสินค้า', d: 'เบิกของออก ✓ เหตุผล: ใช้ในร้าน เสีย แถม พนักงานใช้', open: () => paperForms('wd') },
];
VIEWS.printdocs = async pg => {
  pg.innerHTML = `<div class="pdocs-top"><div><b>🖨️ เอกสารพิมพ์</b><p class="muted">ทุกเอกสารสร้างจากข้อมูลล่าสุด — เปลี่ยนชื่อ ราคา เพิ่มหรือลบสินค้าแล้ว พิมพ์ใหม่ได้ทันที</p></div>
    <span class="pdocs-sync" id="pdsync">⏳ กำลังโหลดข้อมูลล่าสุด…</span></div>
    <div class="pdocs">${PRINT_DOCS.map(x => `<button class="pdoc" data-k="${x.k}"><span class="ic">${x.ic}</span><span class="tx"><b>${x.t}</b><small>${x.d}</small><em id="pdn-${x.k}"></em></span><span class="go">›</span></button>`).join('')}</div>
    <p class="muted pdocs-tip">💡 พิมพ์ขนาดจริง 100% (ไม่ใช่ “พอดีหน้า”) เพื่อให้สแกนบาร์โค้ดได้ · ในแอป Android กด “พิมพ์” แล้วเลือกเครื่องพิมพ์หรือบันทึกเป็น PDF</p>`;
  const counts = () => { const act = S.products.filter(p => p.active !== false);
    PRINT_DOCS.forEach(x => { const el = $('#pdn-' + x.k, pg); if (el) el.textContent = `${(x.need ? act.filter(x.need) : act).length} สินค้า`; }); };
  counts();
  let ready = freshCatalog().then(ok => { const s = $('#pdsync', pg); if (s) { s.textContent = ok ? `✅ ข้อมูลล่าสุด ${new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}` : '⚠️ ออฟไลน์ — ใช้ข้อมูลที่บันทึกไว้'; s.classList.toggle('off', !ok); } counts(); })
    .catch(e => { const s = $('#pdsync', pg); if (s) { s.textContent = '⚠️ โหลดข้อมูลล่าสุดไม่ได้ — ใช้ข้อมูลที่มีอยู่'; s.classList.add('off'); } });
  $$('.pdoc', pg).forEach(b => b.onclick = async () => { b.disabled = true; try { await ready; PRINT_DOCS.find(x => x.k === b.dataset.k).open(); } catch (e) { fail(e); } finally { b.disabled = false; } });
};
(function () {
  const addBtn = () => { const ta = $('#tact'); if (!ta || $('#pdocBtn') || !canDo('print_docs')) return;
    ta.insertAdjacentHTML('beforeend', '<button class="btn" id="pdocBtn">🖨️ เอกสารพิมพ์</button>'); $('#pdocBtn').onclick = () => go('printdocs'); };
  for (const v of ['products', 'barcodes', 'stock']) { const _v = VIEWS[v]; if (!_v) continue;
    VIEWS[v] = function (pg) { const r = _v.apply(this, arguments); Promise.resolve(r).then(addBtn); return r; }; }
})();
