// Gemeinsame Funktionen für Ticket- und Check-in-Seite
window.PH = (function(){
  const API = 'https://orqkeiveksshijktxepv.supabase.co/functions/v1/booking-checkout';
  const KEY = 'sb_publishable_rgbppyLVrYvHbIOn2YR8CA_M1pD__6b';
  const TICKET = location.origin + '/ticket.html#';
  async function call(body){
    const r = await fetch(API, { method:'POST', headers:{ 'Content-Type':'application/json', 'apikey':KEY }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; e.data = j; throw e; }
    return j;
  }
  // Mitarbeiter-Anmeldung als Cookie (30 Tage, nur dieses Gerät)
  const ck = n => (document.cookie.split('; ').find(x => x.startsWith(n + '=')) || '').slice(n.length + 1);
  const staff = {
    get(){ const t = decodeURIComponent(ck('ph_staff') || ''); const exp = +t.split('.')[0]; return exp > Date.now() ? t : ''; },
    set(t){ document.cookie = 'ph_staff=' + encodeURIComponent(t) + '; Max-Age=2592000; Path=/; Secure; SameSite=Strict'; },
    clear(){ document.cookie = 'ph_staff=; Max-Age=0; Path=/; Secure; SameSite=Strict'; }
  };
  async function scall(body){
    try { return await call(Object.assign({ staff_token: staff.get() }, body)); }
    catch(e){ if (e.status === 401) { staff.clear(); location.href = '/checkin.html?next=' + encodeURIComponent(location.pathname + location.hash); } throw e; }
  }
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const d = s => s ? String(s).slice(0,10).split('-').reverse().join('.') : '';
  const wd = (s, en) => { if (!s) return ''; const x = new Date(s + 'T12:00:00'); return x.toLocaleDateString(en ? 'en-GB' : 'de-DE', { weekday:'short' }); };
  const dt = s => s ? new Date(s).toLocaleString('de-DE', { timeZone:'Europe/Berlin', day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }) + ' Uhr' : '';
  const eur = n => (n == null ? '' : Number(n).toFixed(2).replace('.', ',') + ' €');
  function qrSvg(text, cell){
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: cell || 6, margin: 4, scalable: true, alt: 'QR-Code' });
  }
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone:'Europe/Berlin' }).format(new Date());
  return { call, scall, staff, esc, d, wd, dt, eur, qrSvg, TICKET, today };
})();
