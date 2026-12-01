/* v5.8.2 — 🍛 Food shop (ร้านข้าวราดแกง) features, active only for shops that use them:
   • two sales channels: 🏪 หน้าร้าน / 🛵 LINE MAN — each menu item has its own LINE MAN price
   • menu options with tick boxes (เลือก หมู / ไก่, เพิ่มเติม พิเศษ / ไข่ดาว…), each with its own extra price
   • "หมดแล้ว" for a whole menu item or for one option (e.g. ไก่หมด) — any staff can set it, every device follows
   • LINE MAN as a payment method; the bill remembers its channel (receipt, sales list, daily totals). */
(function () {
  PAY.lineman = ['🛵', 'LINE MAN', 'LINE MAN'];
  if (!PAY_CHOICES.includes('lineman')) PAY_CHOICES.push('lineman');
  if (typeof PAY_EDIT !== 'undefined' && !PAY_EDIT.includes('lineman')) PAY_EDIT.push('lineman');
  if (!PERMS.some(p => p[0] === 'menu_soldout')) {
    PERMS.push(['menu_soldout', 'ตั้งเมนู “หมดแล้ว” / เปิดขาย']); ALL_PERMS.push('menu_soldout');
    ['manager', 'cashier', 'stock'].forEach(r => PERM_DEF[r] && !PERM_DEF[r].includes('menu_soldout') && PERM_DEF[r].push('menu_soldout'));
  }
})();

const optGroups = p => Array.isArray(p?.options) ? p.options.filter(g => g && Array.isArray(g.choices) && g.choices.length) : [];
const hasOnline = () => S.products.some(p => num(p.online_price) > 0) || (S.shop?.checkout_methods || []).includes('lineman');
const isFoodShop = () => ['food', 'restaurant'].includes(S.shop?.business_type) || hasOnline() || S.products.some(p => optGroups(p).length);
S.channel = 'store';
const isLM = () => S.channel === 'lineman' && hasOnline();
/* base price of a menu item for the current channel */
function chPrice(p) {
  const front = num(p.promo_price) > 0 ? num(p.promo_price) : num(p.price);
  return isLM() && num(p.online_price) > 0 ? num(p.online_price) : front;
}
const choicePrice = c => isLM() && c.lprice != null && c.lprice !== '' ? num(c.lprice) : num(c.price);
function setChannel(ch) {
  S.channel = ch === 'lineman' ? 'lineman' : 'store';
  S.cart.forEach(l => repriceLine(l));
  document.documentElement.classList.toggle('ch-lm', isLM());
  drawChannel(); drawCart(); if ($('#pgrid')) drawGrid();
}

/* price of every cart line follows the channel (options included) */
const _repriceLine582 = repriceLine;
repriceLine = function (l) {
  const p = S.products.find(x => x.id === l.product_id); if (!p) return;
  if (l._opt) { l.price = chPrice(p) + l._opt.reduce((a, c) => a + choicePrice(c), 0); return; }
  if (l.unit) return;
  if (!S.wholesale || isLM()) { l.price = chPrice(p); return; }
  return _repriceLine582(l);
};

/* adding to the cart: sold-out check → option picker → channel price */
function menuOutPopup(p, what) {
  const m = modal('🚫 ' + (LANG === 'th' ? 'หมดแล้ว' : 'Sold out'), `<div style="text-align:center;padding:10px 0"><div style="font-size:46px">😢</div>
    <p style="font-size:18px;margin:8px 0"><b>${esc(p.name)}</b>${what ? ` — ${esc(what)}` : ''}</p><p class="muted">${LANG === 'th' ? 'ตั้งเป็น “หมดแล้ว” — เลือกเมนูอื่น หรือเปิดขายที่ปุ่ม 🍽️ เมนูหมด' : 'Marked as sold out'}</p></div>`,
    { foot: '<button class="btn p lg" data-ok style="min-width:140px">ตกลง</button>' });
  $('[data-ok]', m).onclick = m.close; sfx('error');
}
const _addToCart582 = addToCart;
addToCart = function (p, qty = 1, u = null) {
  if (!p) return;
  if (p.sold_out && !String(p.id).startsWith('c_')) return menuOutPopup(p);
  if (!u && optGroups(p).length) return optionPicker(p, qty);
  const r = _addToCart582(p, qty, u);
  if (!u) { const l = S.cart.find(x => x.product_id === p.id && !x.unit && !x._opt); if (l) { const old = l.price; repriceLine(l); if (l.price !== old) drawCart(); } }
  return r;
};
function optionPicker(p, qty = 1) {
  const groups = optGroups(p);
  const req = g => g.required !== false && !g.multi;
  if (groups.some(g => req(g) && g.choices.every(c => c.out))) return menuOutPopup(p, groups.find(g => req(g) && g.choices.every(c => c.out)).name);
  const sel = groups.map(g => { const ok = g.choices.map((c, i) => c.out ? -1 : i).filter(i => i >= 0); return new Set(req(g) && ok.length === 1 ? ok : []); });
  let n = Math.max(1, num(qty) || 1);
  const m = modal(p.name, `<div class="op-wrap">
    <div class="op-ch ${isLM() ? 'lm' : ''}">${isLM() ? '🛵 ราคา LINE MAN' : '🏪 ราคาหน้าร้าน'} · ${baht(chPrice(p))}</div>
    ${groups.map((g, gi) => `<div class="op-g"><div class="op-gh"><b>${esc(g.name || 'ตัวเลือก')}</b><small>${req(g) ? 'เลือก 1 อย่าง' : g.multi ? 'เลือกได้หลายอย่าง' : 'ไม่บังคับ'}</small></div>
      <div class="op-cs">${g.choices.map((c, ci) => `<button type="button" class="op-c ${c.out ? 'out' : ''}" data-g="${gi}" data-c="${ci}" ${c.out ? 'disabled' : ''}>
        <i class="tk"></i><span>${esc(c.name)}</span>${c.out ? '<em>หมด</em>' : choicePrice(c) ? `<em>+${money(choicePrice(c)).replace(/\.00$/, '')}</em>` : ''}</button>`).join('')}</div></div>`).join('')}
    <div class="op-qty"><button type="button" class="btn lg" data-q="-1">−</button><b id="opn">${n}</b><button type="button" class="btn lg" data-q="1">+</button></div></div>`,
    { sheet: innerWidth < 700, foot: '<button class="btn" data-x2>ยกเลิก</button><button class="btn p lg" id="opgo" style="flex:1"></button>' });
  $('[data-x2]', m).onclick = m.close;
  const draw = () => {
    $$('.op-c', m).forEach(b => b.classList.toggle('on', sel[+b.dataset.g].has(+b.dataset.c)));
    const picked = groups.flatMap((g, gi) => [...sel[gi]].sort((a, b) => a - b).map(ci => g.choices[ci]));
    const each = chPrice(p) + picked.reduce((a, c) => a + choicePrice(c), 0), miss = groups.find((g, gi) => req(g) && !sel[gi].size);
    const go = $('#opgo', m); go.disabled = !!miss; $('#opn', m).textContent = n;
    go.innerHTML = miss ? `กรุณา${/^เลือก/.test(miss.name || '') ? '' : 'เลือก'}${esc(miss.name || 'ตัวเลือก')}` : `🛒 เพิ่ม ${n} · ${baht(each * n)}`;
    return { picked, each };
  };
  $$('.op-c', m).forEach(b => b.onclick = () => { const gi = +b.dataset.g, ci = +b.dataset.c, g = groups[gi], s = sel[gi];
    if (g.multi) { s.has(ci) ? s.delete(ci) : s.add(ci); } else { const had = s.has(ci); s.clear(); if (!had || req(g)) s.add(ci); }
    navigator.vibrate?.(8); draw(); });
  $$('[data-q]', m).forEach(b => b.onclick = () => { n = Math.max(1, n + +b.dataset.q); draw(); });
  $('#opgo', m).onclick = () => { const { picked, each } = draw(); if ($('#opgo', m).disabled) return;
    const label = picked.map(c => c.name).join(' · ');
    const line = S.cart.find(l => l.product_id === p.id && (l.unit || '') === label && l._opt);
    if (line) { line.qty += n; sfx('add'); drawCart(); refreshBadges?.(); }
    else if (!label) { const before = S.cart.length; _addToCart582(p, n, null); const l = S.cart.length > before ? S.cart[S.cart.length - 1] : S.cart.find(x => x.product_id === p.id && !x.unit); if (l) { l._opt = []; repriceLine(l); drawCart(); } }
    else { _addToCart582(p, n, { unit: label, factor: 1, price: each }); const l = S.cart.find(x => x.product_id === p.id && x.unit === label); if (l) { l._opt = picked.map(c => ({ name: c.name, price: num(c.price), lprice: c.lprice })); repriceLine(l); drawCart(); } }
    m.close(); };
  draw();
}

/* product tiles: channel price, "เลือก หมู/ไก่" hint, sold-out */
const _productCard582 = productCard;
productCard = function (p) {
  let h = _productCard582(p);
  if (isLM()) h = h.replace(/<div class="pr"><b>[^<]*<\/b>(<s class="muted">[^<]*<\/s>)?/, `<div class="pr"><b class="lmp">🛵 ${baht(chPrice(p))}</b>`);
  const gs = optGroups(p);
  if (gs.length) { const g = gs.find(x => x.required !== false && !x.multi) || gs[0];
    h = h.replace('<div class="nm">', `<div class="optchip">${g.choices.map(c => `<span class="${c.out ? 'x' : ''}">${esc(c.name)}</span>`).join('')}</div><div class="nm">`); }
  if (p.sold_out) h = h.replace('class="pcard', 'class="pcard soldout menuout').replace(/(<div class="pcard[^>]*>)/, `$1<i class="so-tag">${LANG === 'th' ? 'หมดแล้ว' : 'SOLD OUT'}</i>`);
  return h;
};
const _fly582 = flyToCart;
flyToCart = function (card) { const p = card && S.products.find(x => x.id === card.dataset.id); if (p && (p.sold_out || optGroups(p).length)) return; return _fly582(card); };

/* channel switch on the POS screen + in the cart */
function drawChannel() {
  const tb = $('.pos .toolbar'); if (!tb) return;
  let el = $('#chseg');
  if (!hasOnline()) { el?.remove(); $('#soBtn')?.toggleAttribute('hidden', !isFoodShop()); return; }
  if (!el) { tb.insertAdjacentHTML('afterbegin', `<div class="chseg" id="chseg" role="group" aria-label="ช่องทางขาย"><button type="button" data-ch="store">🏪 หน้าร้าน</button><button type="button" data-ch="lineman">🛵 LINE MAN</button></div>`);
    el = $('#chseg'); $$('[data-ch]', el).forEach(b => b.onclick = () => { if (S.channel === b.dataset.ch) return; setChannel(b.dataset.ch); toast(isLM() ? '🛵 ขายผ่าน LINE MAN — ใช้ราคา LINE MAN' : '🏪 ขายหน้าร้าน — ใช้ราคาหน้าร้าน', 'ok'); }); }
  $$('[data-ch]', el).forEach(b => b.classList.toggle('on', b.dataset.ch === (isLM() ? 'lineman' : 'store')));
}
const _drawCart582 = drawCart;
drawCart = function () {
  _drawCart582();
  const el = $('#cart'); if (!el) return;
  el.classList.toggle('lm', isLM());
  if (hasOnline()) { $('#wsBtn', el)?.remove(); const ft = $('.ft', el) || $('.hd', el);   /* channel tag sits above the pay button (header is full on phones) */
    if (ft && !$('.chtag', el)) ft.insertAdjacentHTML('afterbegin', `<span class="chtag ${isLM() ? 'lm' : ''}">${isLM() ? '🛵 ขายผ่าน LINE MAN' : '🏪 ขายหน้าร้าน'}</span>`); }
};
const _posView582 = VIEWS.pos;
VIEWS.pos = function (pg) {
  const r = _posView582.apply(this, arguments);
  const tb = $('.pos .toolbar', pg);
  if (tb && !$('#soBtn', tb)) { $('#scanBtn', tb)?.insertAdjacentHTML('afterend', `<button class="btn" id="soBtn" ${isFoodShop() && canDo('menu_soldout') ? '' : 'hidden'}>🍽️ <span class="hide-sm">เมนูหมด</span></button>`); $('#soBtn', tb).onclick = () => soldOutManager(); }
  document.documentElement.classList.toggle('ch-lm', isLM());
  drawChannel(); startMenuSync();
  return r;
};

/* payment + saving: LINE MAN preset, the bill keeps its channel, then back to หน้าร้าน */
const _payDialog582 = payDialog;
payDialog = function () { if (isLM() && !S._payPreset && shopMethods().includes('lineman')) S._payPreset = 'lineman'; return _payDialog582.apply(this, arguments); };
const _submitSale582 = submitSale;
submitSale = async function (payload) {
  payload.channel = isLM() ? 'lineman' : 'store';
  const r = await _submitSale582(payload);
  if (isLM()) setTimeout(() => { setChannel('store'); }, 400);
  return r;
};
const _receiptHTML582 = receiptHTML;
receiptHTML = function (sale, items, cust) {
  const h = _receiptHTML582(sale, items, cust);
  if (sale?.channel !== 'lineman') return h;
  const tag = '<div class="c b" style="font-size:1.15em;margin:4px 0">🛵 LINE MAN</div>';
  const i = h.indexOf('<hr'); return i > 0 ? h.slice(0, i) + tag + h.slice(i) : tag + h;
};

/* "หมดแล้ว" manager — whole menu item or one option; saved for every device */
async function setAvail(p, soldOut, out) {
  const r = await q(sb.rpc('set_menu_availability', { p_shop: S.shop.id, p_id: p.id, p_sold_out: soldOut, p_out: out }));
  Object.assign(p, { sold_out: r.sold_out, options: r.options }); updateTile(p); return r;
}
function updateTile(p) { const el = $(`#pgrid .pcard[data-id="${p.id}"]`); if (el) el.outerHTML = productCard(p); refreshBadges?.(); }
function soldOutManager() {
  const cats = [...S.categories].sort((a, b) => num(a.sort) - num(b.sort));
  const list = () => S.products.filter(p => p.active !== false);
  const m = modal('🍽️ เมนูหมด / เปิดขาย', `<p class="muted" style="margin-top:0">แตะเพื่อสลับ — <b>หมดแล้ว</b> จะขายไม่ได้ทุกเครื่อง จนกว่าจะเปิดขายอีกครั้ง</p>
    <button type="button" class="btn p" id="soReset" style="width:100%;margin-bottom:12px">🔄 เปิดขายทุกเมนู (เริ่มวันใหม่)</button>
    <div id="soList"></div>`, { wide: true, sheet: innerWidth < 700 });
  const draw = () => {
    const all = list(), outs = all.filter(p => p.sold_out || optGroups(p).some(g => g.choices.some(c => c.out))).length;
    $('#soReset', m).disabled = !outs;
    $('#soList', m).innerHTML = cats.concat([{ id: null, name: 'ไม่มีหมวด' }]).map(c => { const ps = all.filter(p => (p.category_id || null) === c.id).sort((a, b) => a.name.localeCompare(b.name, 'th')); if (!ps.length) return '';
      return `<div class="mo-cat"><div class="mo-ch">${c.icon ? esc(c.icon) + ' ' : ''}${esc(c.name)}</div>${ps.map(p => `<div class="mo-row ${p.sold_out ? 'out' : ''}">
        <button type="button" class="mo-t" data-p="${p.id}"><i></i><span>${esc(p.name)}</span><em>${p.sold_out ? 'หมดแล้ว' : 'มีขาย'}</em></button>
        ${optGroups(p).map((g, gi) => `<div class="mo-opts">${g.choices.map((ch, ci) => `<button type="button" class="mo-o ${ch.out ? 'out' : ''}" data-p="${p.id}" data-g="${gi}" data-c="${ci}" ${p.sold_out ? 'disabled' : ''}>${esc(ch.name)}${ch.out ? ' · หมด' : ''}</button>`).join('')}</div>`).join('')}</div>`).join('')}</div>`; }).join('');
    $$('.mo-t', m).forEach(b => b.onclick = async () => { const p = S.products.find(x => x.id === b.dataset.p); b.disabled = true;
      try { await setAvail(p, !p.sold_out, null); toast(`${p.name}: ${p.sold_out ? 'หมดแล้ว' : 'เปิดขาย'}`, p.sold_out ? 'bad' : 'ok'); } catch (e) { fail(e); } draw(); });
    $$('.mo-o', m).forEach(b => b.onclick = async () => { const p = S.products.find(x => x.id === b.dataset.p), gi = +b.dataset.g, ci = +b.dataset.c; b.disabled = true;
      const out = (p.options || []).map((g, i) => (g.choices || []).map((c, j) => i === gi && j === ci ? !c.out : !!c.out));
      try { await setAvail(p, null, out); const c = p.options[gi].choices[ci]; toast(`${p.name} — ${c.name}: ${c.out ? 'หมดแล้ว' : 'เปิดขาย'}`, c.out ? 'bad' : 'ok'); } catch (e) { fail(e); } draw(); });
  };
  $('#soReset', m).onclick = async () => { if (!(await confirmBox('เปิดขายทุกเมนูที่ตั้งว่า “หมดแล้ว” ใช่ไหม?'))) return;
    try { await q(sb.rpc('reset_menu_availability', { p_shop: S.shop.id }));
      S.products.forEach(p => { p.sold_out = false; optGroups(p).forEach(g => g.choices.forEach(c => c.out = false)); });
      if ($('#pgrid')) drawGrid(); toast('เปิดขายทุกเมนูแล้ว', 'ok'); draw(); } catch (e) { fail(e); } };
  draw();
}
/* other devices: pick up sold-out changes every 20 s while the POS is open */
let MENU_SYNC;
function startMenuSync() {
  clearInterval(MENU_SYNC); if (!isFoodShop()) return;
  const tick = async () => {
    if (!$('#pgrid') || document.hidden || !navigator.onLine) return;
    try { const rows = await q(sb.from('products').select('id,sold_out,options').eq('shop_id', S.shop.id));
      rows.forEach(r => { const p = S.products.find(x => x.id === r.id); if (!p) return;
        if (!!p.sold_out !== !!r.sold_out || JSON.stringify(p.options || null) !== JSON.stringify(r.options || null)) { p.sold_out = r.sold_out; p.options = r.options; updateTile(p); } });
    } catch (e) {}
  };
  MENU_SYNC = setInterval(tick, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}

/* ---------- product form: LINE MAN price, options (ticks + extra price + หมด), sold out ---------- */
const _productForm582 = productForm;
productForm = function (p = {}, after) {
  const before = new Set(S.products.map(x => x.id));
  const cur = p?.id ? S.products.find(x => x.id === p.id) || p : p;
  const st = { online: num(cur?.online_price) || '', sold: !!cur?.sold_out, groups: JSON.parse(JSON.stringify(optGroups(cur))), touched: false };
  const after2 = async (...a) => {
    const prod = p?.id ? S.products.find(x => x.id === p.id) : S.products.find(x => !before.has(x.id));
    if (prod && st.touched) {
      const groups = st.groups.map(g => ({ name: (g.name || '').trim() || 'ตัวเลือก', required: !!g.required, multi: !!g.multi,
        choices: g.choices.filter(c => (c.name || '').trim()).map(c => ({ name: c.name.trim(), price: num(c.price), ...(c.lprice !== '' && c.lprice != null ? { lprice: num(c.lprice) } : {}), out: !!c.out })) })).filter(g => g.choices.length);
      try { Object.assign(prod, await q(sb.from('products').update({ online_price: num(st.online), sold_out: st.sold, options: groups.length ? groups : null }).eq('id', prod.id).select().single()));
        if ($('#pgrid')) drawGrid(); } catch (e) { fail(e); }
    }
    return after?.(...a);
  };
  _productForm582(p, after2);
  const m = $$('.mbg').pop(); if (!m) return;
  const priceIn = $('[name=price]', m); const host = (priceIn?.closest('.fg') || priceIn?.parentElement);
  if (!host) return;
  const food = isFoodShop();
  host.insertAdjacentHTML('afterend', `<div class="fg"><label class="f">🛵 ราคา LINE MAN</label><input class="in" type="number" step="any" min="0" id="pfOnline" inputmode="decimal" placeholder="เว้นว่าง = ราคาเดียวกับหน้าร้าน" value="${st.online}"></div>`);
  const form = $('form', m) || m;
  const box = document.createElement('div'); box.className = 'pf-opt full'; box.id = 'pfOpt';
  const anchor = $('#pfpro', m); anchor ? anchor.before(box) : form.appendChild(box);
  const draw = () => {
    box.innerHTML = `<div class="pf-ph"><b>🍽️ ตัวเลือกเมนู</b><small class="muted">เช่น เลือก หมู / ไก่ · เพิ่มเติม พิเศษ +10 — แคชเชียร์ติ๊กเลือกตอนขาย</small></div>
      <label class="row so-sw"><input type="checkbox" id="pfSold" ${st.sold ? 'checked' : ''}> 🚫 หมดแล้ว (ขายไม่ได้ชั่วคราว)</label>
      ${st.groups.map((g, gi) => `<div class="og" data-g="${gi}">
        <div class="og-h"><input class="in" data-k="name" placeholder="ชื่อกลุ่ม เช่น เลือกเนื้อสัตว์" value="${esc(g.name || '')}">
          <select class="in" data-k="mode"><option value="one" ${g.required !== false && !g.multi ? 'selected' : ''}>ต้องเลือก 1 อย่าง</option><option value="opt" ${g.required === false && !g.multi ? 'selected' : ''}>เลือก 1 อย่าง (ไม่บังคับ)</option><option value="multi" ${g.multi ? 'selected' : ''}>เลือกได้หลายอย่าง</option></select>
          <button type="button" class="btn sm bad" data-rmg title="ลบกลุ่ม">🗑</button></div>
        <div class="og-cols"><span>ตัวเลือก</span><span>+฿ หน้าร้าน</span><span>+฿ LINE MAN</span><span>หมด</span><span></span></div>
        ${g.choices.map((c, ci) => `<div class="og-c" data-c="${ci}"><input class="in" data-k="cname" placeholder="เช่น หมู" value="${esc(c.name || '')}">
          <input class="in" type="number" step="any" data-k="price" value="${num(c.price) || ''}" placeholder="0" inputmode="decimal">
          <input class="in" type="number" step="any" data-k="lprice" value="${c.lprice ?? ''}" placeholder="=" inputmode="decimal">
          <label class="og-out"><input type="checkbox" data-k="out" ${c.out ? 'checked' : ''}></label><button type="button" class="btn sm" data-rmc title="ลบ">✕</button></div>`).join('')}
        <button type="button" class="btn sm" data-addc>＋ เพิ่มตัวเลือก</button></div>`).join('')}
      <div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-preset="meat">＋ เลือก หมู / ไก่</button><button type="button" class="btn sm" data-preset="extra">＋ เพิ่มเติม (พิเศษ / ไข่ดาว)</button><button type="button" class="btn sm" data-addg>＋ กลุ่มตัวเลือกใหม่</button></div>`;
    const touch = () => { st.touched = true; };
    $('#pfSold', box).onchange = e => { st.sold = e.target.checked; touch(); };
    $$('.og', box).forEach(el => { const g = st.groups[+el.dataset.g];
      $('[data-k=name]', el).oninput = e => { g.name = e.target.value; touch(); };
      $('[data-k=mode]', el).onchange = e => { const v = e.target.value; g.required = v === 'one'; g.multi = v === 'multi'; touch(); };
      $('[data-rmg]', el).onclick = () => { st.groups.splice(+el.dataset.g, 1); touch(); draw(); };
      $('[data-addc]', el).onclick = () => { g.choices.push({ name: '', price: 0, out: false }); touch(); draw(); setTimeout(() => $$(`.og[data-g="${el.dataset.g}"] [data-k=cname]`, box).pop()?.focus(), 0); };
      $$('.og-c', el).forEach(r => { const c = g.choices[+r.dataset.c];
        $('[data-k=cname]', r).oninput = e => { c.name = e.target.value; touch(); };
        $('[data-k=price]', r).oninput = e => { c.price = e.target.value; touch(); };
        $('[data-k=lprice]', r).oninput = e => { c.lprice = e.target.value; touch(); };
        $('[data-k=out]', r).onchange = e => { c.out = e.target.checked; touch(); };
        $('[data-rmc]', r).onclick = () => { g.choices.splice(+r.dataset.c, 1); touch(); draw(); }; }); });
    $('[data-addg]', box).onclick = () => { st.groups.push({ name: '', required: true, multi: false, choices: [{ name: '', price: 0, out: false }] }); touch(); draw(); };
    $('[data-preset=meat]', box).onclick = () => { st.groups.push({ name: 'เลือกเนื้อสัตว์', required: true, multi: false, choices: [{ name: 'หมู', price: 0, out: false }, { name: 'ไก่', price: 0, out: false }] }); touch(); draw(); };
    $('[data-preset=extra]', box).onclick = () => { st.groups.push({ name: 'เพิ่มเติม', required: false, multi: true, choices: [{ name: 'พิเศษ', price: 10, out: false }, { name: 'ไข่ดาว', price: 10, out: false }] }); touch(); draw(); };
  };
  $('#pfOnline', m).oninput = e => { st.online = e.target.value; st.touched = true; };
  if (food || st.groups.length || st.sold) draw();
  else { box.innerHTML = '<button type="button" class="btn sm" id="pfOptOpen">🍽️ ตั้งตัวเลือกเมนู / หมดแล้ว (สำหรับร้านอาหาร)</button>'; $('#pfOptOpen', box).onclick = draw; }
};
