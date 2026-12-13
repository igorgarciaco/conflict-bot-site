(() => {
  const cfg = window.SITE_CONFIG || {};
  const hasId = /^\d{17,20}$/.test(String(cfg.clientId || ''));

  // ---------- invite link ----------
  const inviteUrl = hasId
    ? 'https://discord.com/oauth2/authorize?' + new URLSearchParams({
        client_id: cfg.clientId,
        permissions: cfg.permissions || '93248',
        scope: 'bot applications.commands',
      })
    : null;

  const note = document.getElementById('invite-note');
  const noteText = {
    pt: 'Convite ainda não configurado: coloque o Application ID do bot em <code>config.js</code>.',
    en: 'Invite not set up yet: put the bot\'s Application ID in <code>config.js</code>.',
  };
  document.querySelectorAll('.invite').forEach((a) => {
    if (inviteUrl) {
      a.href = inviteUrl;
      a.target = '_blank';
      a.rel = 'noopener';
    } else {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        note.hidden = false;
        note.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  });

  // Re-applied after each language switch, since it lives inside translated text.
  function showPortal() {
    if (!/^https:\/\/billing\.stripe\.com\//.test(String(cfg.portalUrl || ''))) return;
    document.querySelectorAll('.portal').forEach((a) => { a.href = cfg.portalUrl; });
    document.querySelectorAll('.portal-wrap').forEach((w) => { w.hidden = false; });
  }
  showPortal();

  if (cfg.supportUrl) {
    const s = document.querySelector('.support');
    s.href = cfg.supportUrl;
    s.hidden = false;
  }

  // ---------- language ----------
  const items = [...document.querySelectorAll('[data-en]')];
  items.forEach((el) => { el.dataset.pt = el.innerHTML; });
  const titles = { pt: document.title, en: 'Conflict Bot · your Rob Run clan\'s war room' };
  const btn = document.getElementById('lang');

  function setLang(lang) {
    items.forEach((el) => { el.innerHTML = lang === 'en' ? el.dataset.en : el.dataset.pt; });
    document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR';
    document.title = titles[lang];
    btn.textContent = lang === 'en' ? 'PT' : 'EN';
    note.innerHTML = noteText[lang];
    showPortal();
    try { localStorage.setItem('lang', lang); } catch {}
    tick();
  }
  let lang = 'pt';
  try { lang = localStorage.getItem('lang') || (navigator.language.startsWith('pt') ? 'pt' : 'en'); } catch {}
  btn.addEventListener('click', () => { lang = lang === 'en' ? 'pt' : 'en'; setLang(lang); });

  // ---------- next conflict round (Brasília time, UTC-3) ----------
  const ROUNDS = ['01:30', '05:30', '09:30', '13:30', '17:30', '21:30'];
  const OFFSET_H = 3; // America/Sao_Paulo has no daylight saving time
  function nextRound(now = new Date()) {
    const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    for (let d = -1; d <= 1; d++) {
      for (const r of ROUNDS) {
        const [h, m] = r.split(':').map(Number);
        const t = base + d * 864e5 + ((h + OFFSET_H) * 60 + m) * 6e4;
        if (t > now.getTime()) return t;
      }
    }
    return now.getTime();
  }
  const pad = (n) => String(n).padStart(2, '0');
  function tick() {
    const ms = nextRound() - Date.now();
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const cd = document.getElementById('countdown');
    if (cd) cd.textContent = (h ? h + ':' : '') + pad(m) + ':' + pad(sec);
    const nr = document.getElementById('next-round');
    const mt = document.getElementById('mock-time');
    if (mt) { const d = new Date(nextRound() - OFFSET_H * 36e5); mt.textContent = pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
    if (nr) nr.textContent = h ? `${h}h${pad(m)}` : `${m} min`;
  }

  setLang(lang);
  setInterval(tick, 1000);
  document.getElementById('year').textContent = new Date().getFullYear();
})();
