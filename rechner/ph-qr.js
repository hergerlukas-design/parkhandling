// QR-Code im ParkHandling-Stil (identisch zur Bestätigungsmail): Anthrazit-Module, rote Eckmarken, Logo in der Mitte
window.phQr = (function(){
  const DARK = '#2d2d2f', RED = '#d8262e';
  let logoP = null;
  function logo(){
    if (!logoP) logoP = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = './logo.png'; });
    return logoP;
  }
  function rr(ctx, x, y, w, h, r){
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // Rendert in ein <img>-Element; size = Anzeigegröße in CSS-Pixeln
  async function render(text, img, size){
    const q = qrcode(0, 'H'); q.addData(text); q.make();
    const n = q.getModuleCount(), quiet = 4;
    let L = Math.round(n * 0.22); if ((n - L) % 2) L++;
    const l0 = (n - L) / 2;
    const s = Math.max(6, Math.ceil((size || 260) * 2 / (n + 2 * quiet)));
    const W = (n + 2 * quiet) * s;
    const cv = document.createElement('canvas'); cv.width = cv.height = W;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, W);
    const isFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    const inLogo = (r, c) => r >= l0 && r < l0 + L && c >= l0 && c < l0 + L;
    ctx.fillStyle = DARK; ctx.beginPath();
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (isFinder(r, c) || inLogo(r, c) || !q.isDark(r, c)) continue;
      const x = (c + quiet + 0.04) * s, y = (r + quiet + 0.04) * s;
      rr(ctx, x, y, 0.92 * s, 0.92 * s, 0.22 * s);
    }
    ctx.fill();
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([fr, fc]) => {
      const x = (fc + quiet) * s, y = (fr + quiet) * s;
      ctx.fillStyle = DARK; ctx.beginPath(); rr(ctx, x, y, 7 * s, 7 * s, 1.6 * s); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); rr(ctx, x + s, y + s, 5 * s, 5 * s, 1.0 * s); ctx.fill();
      ctx.fillStyle = RED; ctx.beginPath(); rr(ctx, x + 2 * s, y + 2 * s, 3 * s, 3 * s, 0.6 * s); ctx.fill();
    });
    const lg = await logo();
    if (lg) {
      const box = L * s * 0.9, sc = Math.min(box / lg.naturalWidth, box / lg.naturalHeight);
      const lw = lg.naturalWidth * sc, lh = lg.naturalHeight * sc;
      ctx.drawImage(lg, (quiet + l0) * s + (L * s - lw) / 2, (quiet + l0) * s + (L * s - lh) / 2, lw, lh);
    }
    img.src = cv.toDataURL('image/png');
    img.alt = 'QR-Code';
    return img;
  }
  return { render };
})();
