/* v5.8.4 — 📱 iPhone fit: short labels in the phone tab bar so none are cut off */
const TAB_SHORT = { pos: ['ขาย', 'Sell'], sales: ['บิล', 'Bills'], products: ['สินค้า', 'Items'], members: ['ลูกค้า', 'Members'], stock: ['สต็อก', 'Stock'], dashboard: ['ภาพรวม', 'Home'], reports: ['รายงาน', 'Reports'] };
const _renderShell584 = renderShell;
renderShell = function () {
  const r = _renderShell584.apply(this, arguments);
  $$('.tabbar .tb[data-p]').forEach(b => { const s = TAB_SHORT[b.dataset.p]; const sp = b.querySelector('span:last-child'); if (!s || !sp) return;
    sp.textContent = b.dataset.p === 'products' && typeof isResto === 'function' && isResto() ? (LANG === 'th' ? 'เมนู' : 'Menu') : s[LANG === 'th' ? 0 : 1]; b.title = sp.textContent; });
  /* keep the tab bar even (2 | ＋ | 2) so the centre ＋ never sits on an icon; extra pages stay in เพิ่มเติม */
  const bar = $('.tabbar'), gap = bar && $('.fabgap', bar);
  if (bar && gap) { let tbs = $$('.tb', bar); while (tbs.length > 4 || tbs.length % 2) { const x = $$('.tb[data-p]', bar).pop(); if (!x) break; x.remove(); tbs = $$('.tb', bar); }
    tbs[tbs.length / 2 - 1]?.after(gap); }
  return r;
};
/* print previews: scale the A4 page to the box width on every screen (no sideways scrolling on phones) */
(function () {
  const fit = el => { const w = el.clientWidth - 16; if (w > 0) el.style.setProperty('--bks', Math.min(.62, w / 793.7).toFixed(3)); };
  const ro = 'ResizeObserver' in window ? new ResizeObserver(es => es.forEach(e => fit(e.target))) : null;
  new MutationObserver(() => $$('.bkprev:not([data-fit])').forEach(el => { el.dataset.fit = 1; fit(el); ro?.observe(el); })).observe(document.body, { childList: true, subtree: true });
})();
