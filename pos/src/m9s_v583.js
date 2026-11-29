/* v5.8.3 — 🍛 Restaurant mode for food shops (business type food/restaurant):
   no barcodes, no stock counting, menu-first screens, blue theme like the main shop,
   menu kept in sync with the shop's LINE MAN page (server checks every 15 min + "ซิงค์ตอนนี้"). */
const isResto = () => ['food', 'restaurant'].includes(S.shop?.business_type);
const RESTO_HIDE_PAGES = ['stock', 'receive', 'purchases', 'suppliers', 'barcodes'];
const _pageOK583 = pageOK;
pageOK = function (p) { if (isResto() && RESTO_HIDE_PAGES.includes(p.id)) return false; return _pageOK583(p); };
const _renderShell583 = renderShell;
renderShell = function () {
  const pp = PAGES.find(p => p.id === 'products');
  if (pp) { pp._name ??= pp.name; pp.name = isResto() ? 'เมนูอาหาร' : pp._name; pp.ic = isResto() ? '🍽️' : '📦'; }
  document.documentElement.classList.toggle('resto', isResto());
  return _renderShell583.apply(this, arguments);
};

/* sell screen: no barcode scanning or personal stock use */
const _posView583 = VIEWS.pos;
VIEWS.pos = function (pg) {
  const r = _posView583.apply(this, arguments);
  if (isResto()) { $$('.pos .left button', pg).forEach(b => { if (b.dataset.c === 'pu' || /สแกนบาร์โค้ด/.test(b.textContent)) b.remove(); }); $('#scanBtn', pg)?.remove(); }
  return r;
};

/* menu page: no stock tools; add LINE MAN sync */
const _prodView583 = VIEWS.products;
VIEWS.products = function (pg) {
  const r = _prodView583.apply(this, arguments);
  Promise.resolve(r).then(() => {
    if (!isResto()) return;
    ['#uRcv', '#uCnt', '#uHist', '#unitBtn', '#livescan'].forEach(s => $(s)?.remove());
    const ttl = $('#ttl'); if (ttl) ttl.textContent = 'เมนูอาหาร';
    const pc = $('#pcount'); if (pc) pc.textContent = pc.textContent.replace(/\s*·\s*มูลค่าสต็อก.*$/, '').replace('รายการ', 'เมนู');
    $$('#pg input[type=search], #pg input.in').forEach(i => { if (/บาร์โค้ด/.test(i.placeholder)) i.placeholder = 'ค้นหาเมนู'; });
    const add = $('#addBtn'); if (add) add.textContent = '+ เพิ่มเมนู';
    $$('#pg button').forEach(b => { if (/ไม่มีบาร์โค้ด|สต็อกต่ำ|หมดสต็อก|ใกล้หมด|ขายต่ำกว่าทุน/.test(b.textContent)) b.remove(); });
    
    const ta = $('#tact'); if (ta && !$('#lmSync', ta) && canDo('edit_products')) {
      ta.insertAdjacentHTML('afterbegin', '<button class="btn" id="lmSync">🔄 ซิงค์เมนู LINE MAN</button>');
      $('#lmSync', ta).onclick = () => menuSyncDialog();
    }
  });
  return r;
};

/* product form: hide barcode / stock / supplier fields */
const _productForm583 = productForm;
productForm = function () {
  const r = _productForm583.apply(this, arguments);
  if (isResto()) { const m = $$('.mbg').pop();
    if (m) { ['barcode', 'sku', 'stock', 'low_stock', 'max_stock', 'wholesale_price', 'expiry_date', 'lot_no', 'supplier_id', 'track_stock', 'brand'].forEach(n => $$(`[name="${n}"]`, m).forEach(el => (el.closest('.fg') || el.closest('label') || el).style.display = 'none'));
      $$('.mh h3', m).forEach(h => h.textContent = h.textContent.replace('สินค้า', 'เมนู'));
      $$('button', m).forEach(b => { if (/สร้างบาร์โค้ด|พิมพ์ฉลาก|หน่วยนับ|🏷/.test(b.textContent)) (b.closest('.fg') || b).style.display = 'none'; }); } }
  return r;
};

/* print hub: only the paper sales sheet makes sense */
const _printDocs583 = VIEWS.printdocs;
VIEWS.printdocs = function (pg) {
  const r = _printDocs583.apply(this, arguments);
  if (isResto()) $$('.pdoc', pg).forEach(b => { if (b.dataset.k !== 'sales') b.remove(); });
  return r;
};

/* receipt: big queue number for the kitchen / pickup */
const _receiptHTML583 = receiptHTML;
receiptHTML = function (sale, items, cust) {
  const h = _receiptHTML583(sale, items, cust);
  if (!isResto() || !sale?.bill_no) return h;
  const n = parseInt(String(sale.bill_no).split('-').pop(), 10); if (!n) return h;
  const tag = `<div class="c" style="font-size:2.1em;font-weight:900;line-height:1.1;margin:4px 0">คิว ${n}</div>`;
  const i = h.indexOf('<hr'); return i > 0 ? h.slice(0, i) + tag + h.slice(i) : tag + h;
};

/* ---------- LINE MAN menu sync ---------- */
async function runMenuSync(body = {}) {
  const { data: s } = await sb.auth.getSession();
  const res = await fetch(`${window.POS_CONFIG.url}/functions/v1/menu-sync`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s?.session?.access_token || ''), apikey: window.POS_CONFIG.key },
    body: JSON.stringify({ shop_id: S.shop.id, ...body }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(j.error || 'ซิงค์ไม่สำเร็จ (' + res.status + ')');
  return j;
}
async function menuSyncNow(btn, extra) {
  if (btn) { btn.disabled = true; btn.dataset.t ??= btn.textContent; btn.textContent = '⏳ กำลังซิงค์…'; }
  try {
    const r = await runMenuSync(extra);
    if (r.cleared) { S.shop.menu_source_url = null; toast('ลบลิงก์แล้ว', 'ok'); return r; }
    await freshCatalog(); S.shop.menu_synced_at = new Date().toISOString();
    if (S.page && VIEWS[S.page]) go(S.page);
    const parts = [r.added?.length && `เพิ่ม ${r.added.length} เมนู`, r.price?.length && `ราคาเปลี่ยน ${r.price.length}`, r.soldout?.length && `หมด ${r.soldout.length}`, r.back?.length && `กลับมาขาย ${r.back.length}`, r.hidden?.length && `ซ่อน ${r.hidden.length}`].filter(Boolean);
    toast(`✅ ซิงค์ ${r.total} เมนูจาก LINE MAN${parts.length ? ' — ' + parts.join(' · ') : ' — ข้อมูลตรงกันแล้ว'}`, 'ok');
    return r;
  } catch (e) { fail(e); } finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } }
}
function menuSyncDialog() {
  const url = S.shop.menu_source_url || '', at = S.shop.menu_synced_at ? new Date(S.shop.menu_synced_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : 'ยังไม่เคย';
  const m = modal('🔄 ซิงค์เมนูจาก LINE MAN', `<p class="muted" style="margin-top:0">ระบบดึง ชื่อเมนู · ราคา LINE MAN · รูป · เมนูใหม่ · สถานะ “หมดชั่วคราว” จากหน้าร้านบน LINE MAN อัตโนมัติทุก 15 นาที<br>ราคาหน้าร้านที่คุณตั้งเองจะไม่ถูกเปลี่ยน</p>
    <div class="fg"><label class="f" for="lmUrl">ลิงก์ร้านบน LINE MAN / Wongnai</label><input class="in" id="lmUrl" inputmode="url" placeholder="https://lin.ee/…" value="${esc(url)}" ${can('owner', 'manager') ? '' : 'disabled'}></div>
    <p class="muted" style="font-size:13px">ซิงค์ล่าสุด: <b>${esc(at)}</b></p>`,
    { foot: '<button class="btn" data-x2>ปิด</button><button class="btn p lg" id="lmGo" style="flex:1">🔄 ซิงค์ตอนนี้</button>' });
  $('[data-x2]', m).onclick = m.close;
  $('#lmGo', m).onclick = async () => { const u = $('#lmUrl', m).value.trim(); const r = await menuSyncNow($('#lmGo', m), u !== url ? { url: u } : {}); if (r) { if (u !== url) S.shop.menu_source_url = u || null; m.close(); } };
}

/* every device picks up menu changes (prices, new dishes, photos, sold out) without reloading */
startMenuSync = function () {
  clearInterval(MENU_SYNC); if (!isFoodShop()) return;
  const tick = async () => {
    if (!$('#pgrid') || document.hidden || !navigator.onLine) return;
    try {
      const rows = await q(sb.from('products').select('id,name,price,online_price,promo_price,image_url,active,sold_out,options,category_id').eq('shop_id', S.shop.id));
      const ids = new Set(S.products.map(p => p.id));
      if (rows.some(r => !ids.has(r.id)) || rows.length !== S.products.length) { await freshCatalog(); drawGrid(); return; }
      rows.forEach(r => { const p = S.products.find(x => x.id === r.id);
        if (Object.keys(r).some(k => JSON.stringify(p[k] ?? null) !== JSON.stringify(r[k] ?? null))) { const priceCh = p.price !== r.price || p.online_price !== r.online_price; Object.assign(p, r);
          if (r.active === false) $(`#pgrid .pcard[data-id="${p.id}"]`)?.remove(); else updateTile(p);
          if (priceCh) { S.cart.forEach(l => l.product_id === p.id && repriceLine(l)); drawCart(); } } });
    } catch (e) {}
  };
  MENU_SYNC = setInterval(tick, 20000);
  if (!startMenuSync._vis) { startMenuSync._vis = true; document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#pgrid') && isFoodShop()) tick(); }); }
};
