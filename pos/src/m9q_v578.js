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
/* Fast PDF.
   • Chrome / Android app / Edge / Firefox: each page is drawn by the browser itself (SVG snapshot) — ~0.1 s a page.
   • Safari (iPhone/iPad/Mac): falls back to html2canvas, one page at a time with the rest of the app skipped.
   • Barcodes are added as sharp vector bars, so they scan at any zoom.
   • The PDF is prepared in the background while the window is open, and cached — tapping the button is instant. */
const PDF_CACHE = new Map(), PDF_JOBS = new Map(); let PDF_GEN = 0, FO_OK, PDF_FONTS;
function pdfHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + str.length; }
function barcodeBars(code) {
  const o = {}; try { JsBarcode(o, code, { format: bookBarcodeType(code), displayValue: false, margin: 0, flat: true }); }
  catch (e) { try { JsBarcode(o, code, { format: 'CODE128', displayValue: false, margin: 0, flat: true }); } catch (e2) { return null; } }
  return (o.encodings || []).map(e => e.data).join('');
}
const toDataURL = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
/* the app font (Google Fonts) embedded once, so the SVG snapshot looks the same as the screen */
function pdfFonts() {
  return PDF_FONTS ||= (async () => {
    try {
      const href = $('link[href*="fonts.googleapis"]')?.href; if (!href) return '';
      const css = await (await fetch(href)).text(), fam = getComputedStyle(document.body).fontFamily.split(',')[0].replace(/["']/g, '').trim();
      const blocks = css.match(/@font-face\s*{[^}]*}/g) || [], out = [];
      for (const bl of blocks) {
        if (!bl.includes(fam)) continue;
        const ur = (bl.match(/unicode-range:([^;]+)/) || [])[1] || '';
        if (ur && !/U\+0E|U\+0000-00FF/i.test(ur)) continue;
        const u = (bl.match(/url\(([^)]+)\)/) || [])[1]; if (!u) continue;
        out.push(bl.replace(u, await toDataURL(await (await fetch(u.replace(/["']/g, ''))).blob())));
      }
      return out.join('\n');
    } catch (e) { return ''; }
  })();
}
async function foCanvas(page, css, scale) {
  const w = page.offsetWidth, h = page.offsetHeight, c = page.cloneNode(true);
  const cs = getComputedStyle(page);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml" id="pdfwork" style="font-family:${cs.fontFamily.replace(/"/g, "'")};font-size:15px;line-height:1.55;color:#0f172a;-webkit-font-smoothing:antialiased"><style>${css.replace(/</g, '\\3c ')}</style>${new XMLSerializer().serializeToString(c)}</div></foreignObject></svg>`;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
  const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}
async function foSupported() {
  if (FO_OK !== undefined) return FO_OK;
  try { const d = document.createElement('div'); d.style.cssText = 'width:20px;height:20px'; d.textContent = 'ก'; document.body.appendChild(d);
    const cv = await foCanvas(d, '', 1); d.remove(); cv.toDataURL(); FO_OK = true; } catch (e) { FO_OK = false; }
  return FO_OK;
}
async function makePdf(html, cls, gen, silent) {
  await Promise.all([loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'), loadJsBarcode()]);
  const fo = await foSupported(); if (!fo) await loadH2C();
  if (!window.jspdf || (!fo && !window.html2canvas)) throw new Error('โหลดตัวสร้าง PDF ไม่ได้ — ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
  const fonts = fo ? await pdfFonts() : '';
  const work = document.createElement('div'); work.id = 'pdfwork'; work.setAttribute('aria-hidden', 'true');
  work.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;pointer-events:none;background:#fff';
  work.innerHTML = html.replaceAll('#print ', '#pdfwork ');
  /* Chrome/Edge/Android: barcodes → same-size empty boxes, then drawn as vector bars on top (layout matches exactly).
     Safari/Firefox snapshots lay tables out a little differently, so there the bars are drawn inside the snapshot itself. */
  const overlay = !fo || (!!window.chrome && /Chrome\//.test(navigator.userAgent));
  work.querySelectorAll('svg[data-code]').forEach(s => {
    if (overlay) { const d = document.createElement('div'); d.className = s.getAttribute('class') || ''; d.dataset.code = s.dataset.code;
      d.setAttribute('style', (s.getAttribute('style') || '') + ';visibility:hidden'); s.replaceWith(d); return; }
    const c = s.dataset.code; try { JsBarcode(s, c, { format: bookBarcodeType(c), displayValue: false, margin: 0, width: 2, height: 40, flat: true }); }
    catch (e) { try { JsBarcode(s, c, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 40 }); } catch (e2) {} }
    s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('shape-rendering', 'crispEdges'); s.removeAttribute('width'); s.removeAttribute('height'); s.removeAttribute('data-code');
  });
  document.body.appendChild(work);
  try {
    const pages = [...work.querySelectorAll(cls)]; if (!pages.length) throw new Error('ไม่มีหน้าให้สร้าง');
    const css = fonts + [...work.querySelectorAll('style')].map(s => s.textContent).join('\n');
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const keep = new Set(['HEAD', 'STYLE', 'LINK', 'META', 'TITLE', 'BASE']);
    for (let i = 0; i < pages.length; i++) {
      if (silent && gen !== PDF_GEN) throw new Error('cancelled');
      const page = pages[i]; if (!silent) pdfOverlay(`กำลังสร้าง PDF หน้า ${i + 1}/${pages.length}`, i / pages.length);
      const pb = page.getBoundingClientRect(), k = 210 / pb.width;
      const bars = [...page.querySelectorAll('[data-code]')].map(s => { const r = s.getBoundingClientRect(); return { x: (r.left - pb.left) * k, y: (r.top - pb.top) * k, w: r.width * k, h: r.height * k, code: s.dataset.code }; });
      const cv = fo ? await foCanvas(page, css, overlay ? 1.7 : 2.4) : await html2canvas(page, { scale: 1.6, backgroundColor: '#fff', logging: false, useCORS: true,
        ignoreElements: el => !keep.has(el.tagName) && !el.closest?.('head') && !el.contains(page) && !page.contains(el),
      });
      if (i) doc.addPage(); doc.addImage(cv.toDataURL('image/jpeg', overlay ? .86 : .88), 'JPEG', 0, 0, 210, 297, undefined, 'FAST'); cv.width = cv.height = 0;
      doc.setFillColor(0, 0, 0);
      for (const b of bars) { const d = barcodeBars(b.code); if (!d) continue; const m = b.w / d.length;
        for (let j = 0; j < d.length;) { if (d[j] !== '1') { j++; continue; } let e = j; while (d[e] === '1') e++; doc.rect(b.x + j * m, b.y, (e - j) * m, b.h, 'F'); j = e; } }
      await new Promise(r => setTimeout(r, 0));
    }
    return doc.output('blob');
  } finally { work.remove(); }
}
/* build (or reuse) the PDF for what is in #print now. silent = background preparation, no UI. */
async function pagesToPdf(html, cls, name, { silent = false } = {}) {
  const key = pdfHash(cls + html);
  const deliver = async blob => { if (isNativeApp()) await nativeSave(name, blob); else saveBlob(name, blob);
    toast(isNativeApp() || printViaPdf() ? 'เลือกแอปเพื่อพิมพ์ / บันทึก / ส่ง PDF' : 'ดาวน์โหลด PDF แล้ว', 'ok'); return true; };
  try {
    let blob = PDF_CACHE.get(key);
    if (!blob) {
      let job = PDF_JOBS.get(key);
      if (!job) { const gen = silent ? ++PDF_GEN : PDF_GEN; job = makePdf(html, cls, gen, silent); PDF_JOBS.set(key, job); job.finally(() => PDF_JOBS.delete(key)).catch(() => {}); }
      if (!silent) pdfOverlay('กำลังเตรียม PDF…', 0);
      try { blob = await job; }
      catch (e) { if (!silent && /cancelled/.test(e.message)) { const j2 = makePdf(html, cls, PDF_GEN, false); PDF_JOBS.set(key, j2); blob = await j2; } else throw e; }
      if (PDF_CACHE.size > 6) PDF_CACHE.delete(PDF_CACHE.keys().next().value); PDF_CACHE.set(key, blob);
    }
    return silent ? true : await deliver(blob);
  } catch (e) { if (!silent) fail(e); return false; }
  finally { if (!silent) pdfOverlay(null); }
}
/* prepare the PDF in the background for the current options (debounced) */
let PDF_PREP_T;
function prepPdf(buildHTML, cls) {
  clearTimeout(PDF_PREP_T);
  PDF_PREP_T = setTimeout(async () => {
    try { if (!(await foSupported()) && !printViaPdf()) return;   /* Safari browser prints directly — no need to pre-build */
      const html = await buildHTML(); if (!html) return; const key = pdfHash(cls + html); if (PDF_CACHE.has(key) || PDF_JOBS.has(key)) return;
      const gen = ++PDF_GEN, job = makePdf(html, cls, gen, true); PDF_JOBS.set(key, job);
      job.then(b => { if (PDF_CACHE.size > 6) PDF_CACHE.delete(PDF_CACHE.keys().next().value); PDF_CACHE.set(key, b); }).catch(() => {}).finally(() => PDF_JOBS.delete(key));
    } catch (e) {}
  }, 700);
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
