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
  // Also re-applied after each language switch, since some invite links live inside translated text.
  function applyInvite() {
    document.querySelectorAll('.invite').forEach((a) => {
      if (a.dataset.ready) return;
      a.dataset.ready = '1';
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
  }
  applyInvite();

  // Re-applied after each language switch, since it lives inside translated text.
  function showPortal() {
    if (!/^https:\/\/billing\.stripe\.com\//.test(String(cfg.portalUrl || ''))) return;
    document.querySelectorAll('.portal').forEach((a) => { a.href = cfg.portalUrl; });
    document.querySelectorAll('.portal-wrap').forEach((w) => { w.hidden = false; });
  }
  showPortal();

  // ---------- streamer referral (?ref=CODE), kept for 30 days in this browser ----------
  const REF_KEY = 'ref';
  const REF_DAYS = 30;
  const REF_CODE = /^[A-Za-z0-9-]{2,30}$/;
  try {
    const fromUrl = new URLSearchParams(location.search).get('ref');
    if (fromUrl && REF_CODE.test(fromUrl)) {
      localStorage.setItem(REF_KEY, JSON.stringify({ code: fromUrl.toUpperCase(), at: Date.now() }));
    }
  } catch {}
  function streamerCode() {
    try {
      const saved = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
      if (saved && REF_CODE.test(saved.code) && Date.now() - saved.at < REF_DAYS * 864e5) return saved.code;
    } catch {}
    return null;
  }

  // ---------- subscribe (Stripe payment link with the server id) ----------
  // The bot reads client_reference_id from the finished checkout and turns Premium on for that server.
  const payLink = /^https:\/\/buy\.stripe\.com\//.test(String(cfg.paymentLink || '')) ? cfg.paymentLink : null;
  const form = document.getElementById('subscribe');
  const field = document.getElementById('server-id');
  const errorBox = document.getElementById('server-error');
  const errors = {
    pt: { empty: 'Cole o ID do servidor.', bad: 'Isso não parece um ID de servidor: são só números, com 17 a 20 dígitos.', off: 'A assinatura ainda não está disponível.' },
    en: { empty: 'Paste the server ID.', bad: 'That doesn\'t look like a server ID: only digits, 17 to 20 of them.', off: 'Subscriptions are not available yet.' },
  };
  /** Server id from what was pasted: the id itself, or a discord.com/channels/<server>/<channel> link. */
  function serverIdFrom(text) {
    const t = String(text || '').trim();
    const link = t.match(/discord(?:app)?\.com\/channels\/(\d{17,20})/);
    if (link) return link[1];
    const digits = t.replace(/[\s-]/g, '');
    return /^\d{17,20}$/.test(digits) ? digits : null;
  }
  let errorKey = null;
  function showError(key) {
    errorKey = key;
    errorBox.hidden = !key;
    errorBox.textContent = key ? errors[document.documentElement.lang === 'en' ? 'en' : 'pt'][key] : '';
    field.setAttribute('aria-invalid', key && key !== 'off' ? 'true' : 'false');
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!payLink) return showError('off');
    if (!field.value.trim()) { showError('empty'); return field.focus(); }
    const id = serverIdFrom(field.value);
    if (!id) { showError('bad'); return field.focus(); }
    showError(null);
    const url = new URL(payLink);
    // "<server id>_<streamer code>" when the visitor came through a streamer link; the bot splits it.
    const ref = streamerCode();
    url.searchParams.set('client_reference_id', ref ? id + '_' + ref : id);
    window.location.href = url.toString();
  });
  field.addEventListener('input', () => { if (errorKey) showError(null); });

  // Web panel of the bot (server admins and streamers log in with Discord).
  if (/^https:\/\//.test(String(cfg.panelUrl || ''))) {
    const p = document.getElementById('panel-link');
    p.href = cfg.panelUrl;
    p.hidden = false;
  }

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
    applyInvite();
    if (errorKey) showError(errorKey);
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
