/* Conflict Bot web panel, on the site (GitHub Pages). Its data comes from the panel function (Supabase),
   which the bot keeps up to date; changes made here are queued there and applied by the bot in a few seconds.
   No framework: a hash router and a small DOM helper. Everything from the server goes in as text, never as HTML. */
(() => {
  'use strict';

  const API = String((window.SITE_CONFIG || {}).panelApi || '').replace(/\/+$/, '');
  const TOKEN_KEY = 'panelToken';
  const loginUrl = API ? `${API}/auth/login` : '#';

  // Back from the Discord login: the panel function puts the session in the #fragment. Keep it and clean the address.
  let loginFailed = false;
  {
    const frag = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (frag.get('token')) {
      try { localStorage.setItem(TOKEN_KEY, frag.get('token')); } catch {}
      history.replaceState(null, '', location.pathname + location.search + '#/');
    } else if (frag.get('erro')) {
      loginFailed = true;
      history.replaceState(null, '', location.pathname + location.search + '#/');
    }
  }
  const token = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };

  // ---------- helpers ----------
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const $ = (sel) => document.querySelector(sel);
  const main = $('#main');

  const usd = (cents) => 'US$ ' + (cents / 100).toFixed(2).replace('.', ',');
  const money = (cents, currency) => {
    try {
      return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: (currency || 'usd').toUpperCase() }).format(cents / 100);
    } catch { return usd(cents); }
  };
  const date = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const dateTime = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
  const monthName = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  };
  const thisMonth = () => new Date().toISOString().slice(0, 7);
  const relDays = (ms) => {
    const d = Math.round((ms - Date.now()) / 864e5);
    if (d === 0) return 'hoje';
    return d > 0 ? `em ${d} dia${d > 1 ? 's' : ''}` : `há ${-d} dia${d < -1 ? 's' : ''}`;
  };

  let toastTimer;
  function toast(text, kind = 'ok') {
    const t = $('#toast');
    t.textContent = text;
    t.className = 'toast ' + kind;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 4000);
  }

  async function api(path, { method = 'GET', body } = {}) {
    const headers = { Authorization: `Bearer ${token() || ''}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
      throw new Error('Sem conexão com o painel. Tente de novo em instantes.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      try { localStorage.removeItem(TOKEN_KEY); } catch {}
      if (state.me) { state.me = null; render(); }
      throw new Error(data.error || 'Entre de novo.');
    }
    if (!res.ok) throw new Error(data.error || 'Algo deu errado.');
    return data;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Sends a change and waits for the bot to apply it (it checks permissions and values again). */
  async function change(path, opts) {
    const { commandId } = await api(path, opts);
    toast('Enviado. O bot aplica em alguns segundos…');
    for (let i = 0; i < 60; i++) {
      await sleep(i < 10 ? 1500 : 3000);
      const c = await api(`/api/commands/${commandId}`);
      if (c.status === 'done') return;
      if (c.status === 'error') throw new Error(c.error || 'O bot recusou a mudança.');
    }
    throw new Error('O bot ainda não respondeu. Ele pode estar desligado; a mudança será aplicada quando ele voltar.');
  }

  /** "Atualizado pelo bot há 20 s", with a warning when the bot has been quiet for a while. */
  function freshness(botSeenAt) {
    if (!botSeenAt) return h('p', { class: 'warn' }, 'O bot ainda não mandou dados para o painel. Confira PANEL_API_URL e PANEL_SYNC_SECRET no .env do bot.');
    const s = Math.max(0, Math.round((Date.now() - botSeenAt) / 1000));
    const ago = s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
    if (s > 180) return h('p', { class: 'warn' }, `O bot não fala com o painel há ${ago}. Ele pode estar desligado: os dados podem estar velhos e as mudanças esperam ele voltar.`);
    return h('p', { class: 'fine' }, `Dados do bot de ${ago} atrás.`);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copiado.'); } catch { toast('Não deu para copiar. Selecione e copie.', 'err'); }
  }

  const avatar = (src, name, cls = 'avatar') =>
    src ? h('img', { class: cls, src, alt: '', width: 48, height: 48 }) : h('span', { class: cls + ' initials', 'aria-hidden': 'true' }, (name || '?').trim().slice(0, 2).toUpperCase());

  const PLAN_CLASS = { trial: 'trial', free: 'free', premium: 'premium', unlimited: 'unlimited' };
  const PLAN_PT = { trial: 'Teste', free: 'Free', premium: 'Premium', unlimited: 'Ilimitado' };
  const badge = (plan) => h('span', { class: 'badge ' + (PLAN_CLASS[plan.plan] || '') }, PLAN_PT[plan.plan] || plan.name, plan.plan === 'premium' && plan.paid ? ' · assinatura' : '');

  function planSentence(p) {
    if (p.plan === 'unlimited') return 'Tudo liberado, sem data para acabar.';
    if (p.plan === 'premium' && p.paid) return 'Tudo liberado. A assinatura renova todo mês até ser cancelada.';
    if (p.plan === 'premium') return p.premiumUntil ? `Tudo liberado até ${date(p.premiumUntil)} (${relDays(p.premiumUntil)}).` : 'Tudo liberado, sem data para acabar.';
    if (p.plan === 'trial') return `Teste grátis com tudo liberado até ${dateTime(p.trialEndsAt)} (${relDays(p.trialEndsAt)}).`;
    return `O teste terminou em ${date(p.trialEndsAt)}. O Free cobre só conflitos.`;
  }

  const stat = (label, value, hint, cls = '') => h('div', { class: 'stat ' + cls }, h('span', { class: 'stat-label' }, label), h('strong', { class: 'stat-value' }, value), hint ? h('span', { class: 'stat-hint' }, hint) : null);

  function table(headers, rows, empty) {
    if (!rows.length) return h('p', { class: 'empty' }, empty);
    return h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, headers.map((x) => h('th', { scope: 'col', class: x.num ? 'num' : null }, x.label ?? x)))),
      h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => h('td', { class: headers[i]?.num ? 'num' : null }, c))))),
    ));
  }

  function openDialog(title, body, actions) {
    const dlg = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog', class: 'dialog-body' },
        h('h2', {}, title),
        body,
        h('div', { class: 'actions' }, actions),
      ),
    );
    dlg.addEventListener('close', () => dlg.remove());
    // Enter runs the main (last) action; Cancel just closes.
    const form = dlg.querySelector('form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      dlg.querySelector('.actions .btn:last-child')?.click();
    });
    dlg.querySelectorAll('button[value="cancel"]').forEach((b) => {
      b.type = 'button';
      b.addEventListener('click', () => dlg.close());
    });
    document.body.append(dlg);
    dlg.showModal();
    return dlg;
  }

  // ---------- state & routing ----------
  const state = { me: undefined };

  function route() {
    const hash = location.hash.replace(/^#/, '') || '/';
    const [path, query = ''] = hash.split('?');
    return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(query) };
  }

  function renderHeader() {
    const nav = $('#nav');
    const me = $('#me');
    nav.replaceChildren();
    me.replaceChildren();
    if (!state.me) return;
    const { parts } = route();
    const link = (href, label, active) => h('a', { href, class: active ? 'active' : null, 'aria-current': active ? 'page' : null }, label);
    nav.append(link('#/', 'Servidores', !parts[0] || parts[0] === 's'));
    if (state.me.streamerCodes.length) nav.append(link('#/streamer', 'Streamer', parts[0] === 'streamer'));
    if (state.me.isOwner) nav.append(link('#/admin', 'Admin', parts[0] === 'admin'));
    me.append(
      avatar(state.me.user.avatar, state.me.user.username, 'avatar sm'),
      h('span', { class: 'me-name' }, state.me.user.username || 'Você'),
      h('button', { class: 'btn ghost sm', type: 'button', onclick: logout }, 'Sair'),
    );
  }

  async function logout() {
    await fetch(`${API}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token() || ''}` } }).catch(() => {});
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
    state.me = null;
    location.hash = '#/';
    render();
  }

  async function render() {
    if (state.me === undefined) {
      state.me = null;
      if (API && token()) { try { state.me = await api('/api/me'); } catch { state.me = null; } }
    }
    renderHeader();
    if (!state.me) return renderLogin();
    const { parts, params } = route();
    main.replaceChildren(h('p', { class: 'loading' }, 'Carregando…'));
    try {
      if (parts[0] === 's' && parts[1]) await renderGuild(parts[1]);
      else if (parts[0] === 'streamer') await renderStreamer(params.get('code'));
      else if (parts[0] === 'admin') await renderAdmin(parts[1] || 'servidores', params);
      else renderHome();
    } catch (e) {
      main.replaceChildren(h('div', { class: 'panel error-box' }, h('h2', {}, 'Não deu para abrir'), h('p', {}, e.message), h('a', { class: 'btn', href: '#/' }, 'Voltar')));
    }
    main.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', () => {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    render();
  });

  // ---------- login ----------
  function renderLogin() {
    const failed = loginFailed;
    main.replaceChildren(
      h('section', { class: 'login' },
        h('div', { class: 'login-card' },
          h('span', { class: 'logo big', 'aria-hidden': 'true' }, '⚔'),
          h('h1', {}, 'Painel do Conflict Bot'),
          h('p', { class: 'lead' }, 'Entre com a sua conta do Discord. Você só vê os servidores em que tem a permissão Gerenciar Servidor.'),
          failed ? h('p', { class: 'error' }, 'O login não terminou. Tente de novo.') : null,
          API ? h('a', { class: 'btn discord', href: loginUrl }, 'Entrar com Discord')
            : h('p', { class: 'warn' }, 'O painel ainda não foi configurado: preencha panelApi em config.js.'),
          h('ul', { class: 'login-list' },
            h('li', {}, h('b', {}, 'Admins de servidor: '), 'veja o plano, assine ou cancele o Premium e configure cargos, canais e fuso.'),
            h('li', {}, h('b', {}, 'Streamers: '), 'acompanhe cada assinatura que veio pelo seu link, quanto você ganhou e o que já foi pago.'),
          ),
          h('p', { class: 'fine' }, 'O painel lê só o seu nome, avatar e a lista dos seus servidores. Nada é publicado no seu nome.'),
        ),
      ),
    );
  }

  // ---------- home: servers ----------
  function renderHome() {
    const guilds = state.me.guilds;
    const withBot = guilds.filter((g) => g.botIn);
    const without = guilds.filter((g) => !g.botIn);
    const card = (g) => h('li', { class: 'guild-card' },
      avatar(g.icon, g.name),
      h('div', { class: 'guild-info' },
        h('strong', {}, g.name),
        g.plan ? badge(g.plan) : h('span', { class: 'muted small' }, 'Bot ainda não está aqui'),
      ),
      g.botIn
        ? h('a', { class: 'btn sm', href: `#/s/${g.id}` }, 'Gerenciar')
        : g.inviteUrl ? h('a', { class: 'btn ghost sm', href: g.inviteUrl, target: '_blank', rel: 'noopener' }, 'Adicionar bot') : null,
    );
    main.replaceChildren(
      h('div', { class: 'page-head' },
        h('h1', {}, 'Seus servidores'),
        freshness(state.me.botSeenAt),
        h('p', { class: 'muted' }, 'Servidores em que você é dono ou tem Gerenciar Servidor. Entrou em outro? ', h('a', { href: loginUrl }, 'Atualize a lista'), '.'),
      ),
      withBot.length ? h('ul', { class: 'guild-grid' }, withBot.map(card)) : h('div', { class: 'panel empty-state' },
        h('h2', {}, 'O bot ainda não está em nenhum servidor seu'),
        h('p', {}, 'Adicione o Conflict Bot e volte aqui para configurar. Você ganha 7 dias com tudo liberado.'),
        state.me.inviteUrl ? h('a', { class: 'btn', href: state.me.inviteUrl, target: '_blank', rel: 'noopener' }, 'Adicionar ao Discord') : null,
      ),
      without.length ? h('details', { class: 'more' }, h('summary', {}, `Outros servidores que você gerencia (${without.length})`), h('ul', { class: 'guild-grid' }, without.map(card))) : null,
    );
  }

  // ---------- one server ----------
  const FIELDS = [
    { key: 'officerRoleId', kind: 'role', label: 'Cargo de oficial', help: 'Cria e encerra conflitos, fecha relatórios. Quem tem Gerenciar Servidor sempre pode.' },
    { key: 'fighterRoleId', kind: 'role', label: 'Cargo Fighter', help: 'Só quem tem este cargo se inscreve nos conflitos. Vazio = todos.', none: 'Todos podem se inscrever' },
    { key: 'conflictChannelId', kind: 'channel', label: 'Canal de conflitos', help: 'Onde saem os posts de conflito.' },
    { key: 'reportChannelId', kind: 'channel', label: 'Canal de relatório', help: 'Onde o /report close publica.' },
    { key: 'raidChannelId', kind: 'channel', label: 'Canal de raids', help: 'Alertas de raid e planos de raid.', premium: true },
    { key: 'raidPingRoleId', kind: 'role', label: 'Cargo pingado nos raids', help: 'Ex.: Defensores. Vazio = não pinga ninguém.', none: 'Não pingar', premium: true },
    { key: 'saleChannelId', kind: 'channel', label: 'Canal de vendas', help: 'Filas de venda (/sale-plan).', premium: true },
    { key: 'timezone', kind: 'timezone', label: 'Fuso horário', help: 'Fuso em que os oficiais digitam os horários.' },
  ];

  async function renderGuild(id) {
    const g = await api(`/api/guilds/${id}`);
    const p = g.plan;

    // Plan
    const features = [
      ['Conflitos, inscrições, reservas e presença', true],
      ['Defesa automática, relatórios e /base', true],
      [p.maxOpenConflicts === null ? 'Conflitos abertos sem limite' : `Até ${p.maxOpenConflicts} conflitos abertos ao mesmo tempo`, p.maxOpenConflicts === null],
      ['Publicar conflito pelo print (/conflict from-image)', p.fromImage],
      ['Alertas de raid, planos de raid e filas de venda', p.extras],
    ];
    const activeSubs = g.subscriptions.filter((s) => s.active);
    const planBox = h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h2', {}, 'Plano'), badge(p)),
      h('p', { class: 'lead' }, planSentence(p)),
      p.maxOpenConflicts !== null ? h('div', { class: 'meter-row' },
        h('span', {}, `Conflitos abertos: ${p.openConflicts} de ${p.maxOpenConflicts}`),
        h('div', { class: 'meter', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': p.maxOpenConflicts, 'aria-valuenow': p.openConflicts },
          (() => { const b = h('span', {}); b.style.width = Math.min(100, (p.openConflicts / p.maxOpenConflicts) * 100) + '%'; return b; })()),
      ) : h('p', { class: 'muted small' }, `Conflitos abertos agora: ${p.openConflicts}`),
      h('ul', { class: 'features' }, features.map(([t, ok]) => h('li', { class: ok ? 'yes' : 'no' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, ok ? '✓' : '✕'), h('span', { class: 'sr' }, ok ? 'Incluído: ' : 'Não incluído: '), t))),
      h('div', { class: 'actions left' },
        g.subscribeUrl ? h('a', { class: 'btn premium-btn', href: g.subscribeUrl, target: '_blank', rel: 'noopener' }, `💎 Assinar Premium · ${String(g.priceLabel || '').replace('/month', '/mês')}`) : null,
        g.portalUrl && g.subscriptions.length ? h('a', { class: 'btn ghost', href: g.portalUrl, target: '_blank', rel: 'noopener' }, 'Gerenciar assinatura (cancelar, trocar cartão)') : null,
      ),
      g.subscribeUrl ? h('p', { class: 'fine' }, 'O pagamento é pelo Stripe. O Premium liga sozinho em poucos minutos, com um aviso no servidor.') : null,
      g.subscriptions.length ? h('div', {},
        h('h3', {}, 'Assinaturas deste servidor'),
        table(['Início', 'Situação', 'Pago até'], g.subscriptions.map((s) => [
          date(s.createdAt),
          h('span', { class: 'pill ' + (s.active ? 'ok' : 'off') }, s.active ? (s.status === 'past_due' ? 'Cartão recusado, tentando de novo' : 'Ativa') : 'Encerrada'),
          s.paidUntil ? date(s.paidUntil) : '—',
        ]), ''),
        g.portalUrl ? h('p', { class: 'fine' }, 'No portal, entre com o e-mail usado no pagamento. Cancelando, o Premium continua até o fim do mês pago.') : null,
      ) : null,
      activeSubs.length > 1 ? h('p', { class: 'warn' }, 'Este servidor tem mais de uma assinatura ativa. Cancele as que sobraram no portal para não pagar em dobro.') : null,
    );

    // Setup form
    const form = h('form', { class: 'setup', novalidate: true });
    const controls = {};
    for (const f of FIELDS) {
      let control;
      if (f.kind === 'timezone') {
        control = h('input', { id: f.key, name: f.key, list: 'tz-list', value: g.settings.timezone || '', placeholder: g.defaultTimezone, autocomplete: 'off', spellcheck: 'false' });
      } else {
        const opts = f.kind === 'role' ? g.roles : g.channels;
        const none = f.none || (f.kind === 'channel' ? 'Canal onde o comando for usado' : 'Nenhum');
        control = h('select', { id: f.key, name: f.key },
          h('option', { value: '' }, `— ${none} —`),
          f.kind === 'channel'
            ? groupChannels(opts)
            : opts.map((o) => h('option', { value: o.id }, '@' + o.name)),
        );
        control.value = g.settings[f.key] || '';
      }
      controls[f.key] = control;
      const problem = g.problems.find((x) => x.key === f.key);
      form.append(h('div', { class: 'field' + (problem ? ' has-problem' : '') },
        h('label', { for: f.key }, f.label, f.premium && !p.extras ? h('span', { class: 'tag' }, 'Premium') : null),
        control,
        h('span', { class: 'help' }, f.help),
        problem ? h('span', { class: 'problem' }, '⚠ ', problem.text) : null,
      ));
    }
    form.append(h('datalist', { id: 'tz-list' }, (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : []).map((z) => h('option', { value: z }))));
    const saveBtn = h('button', { class: 'btn', type: 'submit' }, 'Salvar configuração');
    form.append(h('div', { class: 'actions left' }, saveBtn, h('span', { class: 'muted small' }, 'Os mesmos campos do /setup no Discord.')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {};
      for (const f of FIELDS) {
        const v = controls[f.key].value.trim();
        if ((g.settings[f.key] || '') !== v) body[f.key] = v || null;
      }
      if (!Object.keys(body).length) return toast('Nada mudou.');
      saveBtn.disabled = true;
      try {
        await change(`/api/guilds/${id}/settings`, { method: 'PUT', body });
        toast('Configuração salva. Já vale no Discord.');
        await renderGuild(id);
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        saveBtn.disabled = false;
      }
    });

    main.replaceChildren(
      h('a', { class: 'back', href: '#/' }, '← Servidores'),
      h('div', { class: 'page-head guild-head' },
        avatar(g.icon, g.name, 'avatar lg'),
        h('div', {}, h('h1', {}, g.name), h('p', { class: 'muted' }, g.memberCount ? `${g.memberCount} membros` : ''), freshness(g.botSeenAt)),
      ),
      h('div', { class: 'cols' },
        planBox,
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('h2', {}, 'Configuração do bot')),
          g.problems.length ? h('p', { class: 'warn' }, 'Tem coisa para arrumar: veja os avisos abaixo.') : null,
          form,
        ),
      ),
    );
  }

  function groupChannels(channels) {
    const groups = new Map();
    for (const c of channels) {
      const k = c.category || '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(c);
    }
    return [...groups].map(([cat, list]) => {
      const opts = list.map((c) => h('option', { value: c.id }, '#' + c.name));
      return cat ? h('optgroup', { label: cat }, opts) : opts;
    });
  }

  // ---------- streamer ----------
  async function renderStreamer(code) {
    const data = await api('/api/streamer' + (code ? `?code=${encodeURIComponent(code)}` : ''));
    main.replaceChildren(
      h('div', { class: 'page-head' },
        h('h1', {}, 'Suas indicações'),
        h('p', { class: 'muted' }, 'Tudo o que entrou pelo seu link, pagamento por pagamento. Os servidores aparecem só com o fim do ID, para proteger os clãs.'),
        freshness(data.botSeenAt),
      ),
      ...data.streamers.map(streamerBlock),
    );
  }

  function streamerBlock(s) {
    return h('section', { class: 'streamer' },
      h('div', { class: 'panel' },
        h('div', { class: 'panel-head' },
          h('h2', {}, s.name, ' ', h('span', { class: 'code' }, s.code)),
          s.active ? h('span', { class: 'pill ok' }, 'Código ativo') : h('span', { class: 'pill off' }, 'Código desativado'),
        ),
        h('div', { class: 'link-row' },
          h('input', { class: 'mono', value: s.link, readonly: true, 'aria-label': 'Seu link de indicação', onfocus: (e) => e.target.select() }),
          h('button', { class: 'btn sm', type: 'button', onclick: () => copy(s.link) }, 'Copiar link'),
        ),
        h('p', { class: 'fine' }, `Você ganha ${usd(s.commissionCents)} por mensalidade paga de cada servidor que assinar pelo seu link, enquanto ele continuar assinando. O link fica guardado no navegador de quem clicou por 30 dias.`),
        h('div', { class: 'stats' },
          stat('Total ganho', usd(s.totals.earnedCents), `${s.payments.length} mensalidade(s) paga(s)`),
          stat('Já recebido', usd(s.totals.paidOutCents), `${s.payouts.length} pagamento(s) para você`),
          stat('A receber', usd(s.totals.balanceCents), 'Pago uma vez por mês, por Pix ou PayPal', s.totals.balanceCents > 0 ? 'accent' : ''),
          stat('Servidores assinando agora', String(s.payingNow), `${s.referred.length} indicado(s) no total`),
        ),
      ),
      h('div', { class: 'cols' },
        h('div', { class: 'panel' },
          h('h3', {}, 'Por mês'),
          table(['Mês', { label: 'Mensalidades', num: true }, { label: 'Ganho', num: true }, { label: 'Recebido', num: true }],
            s.months.map((m) => [monthName(m.month), m.payments, usd(m.earnedCents), m.paidOutCents ? usd(m.paidOutCents) : '—']),
            'Ainda não entrou nenhuma mensalidade pelo seu link.'),
        ),
        h('div', { class: 'panel' },
          h('h3', {}, 'Pagamentos que você recebeu'),
          table(['Data', 'Referente a', { label: 'Valor', num: true }, 'Obs.'],
            s.payouts.map((p) => [date(p.paidAt), monthName(p.month), usd(p.amountCents), p.note || '']),
            'Nenhum pagamento registrado ainda.'),
        ),
      ),
      h('div', { class: 'cols' },
        h('div', { class: 'panel' },
          h('h3', {}, 'Servidores indicados'),
          table(['Servidor', 'Desde', 'Situação', { label: 'Mensalidades', num: true }, { label: 'Você ganhou', num: true }],
            s.referred.map((r) => [h('span', { class: 'mono' }, r.server), date(r.since), h('span', { class: 'pill ' + (r.active ? 'ok' : 'off') }, r.active ? 'Assinando' : 'Cancelou'), r.payments, usd(r.earnedCents)]),
            'Nenhum servidor assinou pelo seu link ainda.'),
        ),
        h('div', { class: 'panel' },
          h('h3', {}, 'Cada mensalidade'),
          table(['Data', 'Servidor', { label: 'O servidor pagou', num: true }, { label: 'Sua parte', num: true }],
            s.payments.map((p) => [date(p.paidAt), h('span', { class: 'mono' }, p.server), money(p.invoiceAmount, p.currency), usd(p.commissionCents)]),
            'Nada por aqui ainda.'),
        ),
      ),
    );
  }

  // ---------- admin ----------
  async function renderAdmin(tab, params) {
    const tabs = h('div', { class: 'tabs', role: 'tablist' },
      [['servidores', 'Servidores'], ['streamers', 'Streamers']].map(([k, label]) =>
        h('a', { href: `#/admin/${k}`, role: 'tab', class: tab === k ? 'active' : null, 'aria-selected': String(tab === k) }, label)),
    );
    const body = tab === 'streamers' ? await adminStreamers(params.get('mes') || thisMonth()) : await adminServers();
    main.replaceChildren(h('div', { class: 'page-head' }, h('h1', {}, 'Administração'), tabs), body);
  }

  async function adminServers() {
    const data = await api('/api/admin/guilds');
    const t = data.totals;
    const search = h('input', { type: 'search', placeholder: 'Buscar por nome ou ID', class: 'search', 'aria-label': 'Buscar servidor' });
    const list = h('div', {});
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      const rows = data.servers.filter((s) => !q || (s.name || '').toLowerCase().includes(q) || s.id.includes(q));
      list.replaceChildren(table(['Servidor', 'Plano', 'Até', { label: 'Membros', num: true }, { label: 'Conflitos abertos', num: true }, ''],
        rows.map((s) => [
          h('div', { class: 'cell-guild' }, avatar(s.icon, s.name || '?', 'avatar xs'), h('div', {}, h('strong', {}, s.name || '(bot saiu)'), h('span', { class: 'mono small muted' }, s.id), s.note ? h('span', { class: 'small muted' }, s.note) : null)),
          badge(s.plan),
          s.plan.plan === 'trial' ? date(s.plan.trialEndsAt) : s.plan.plan === 'premium' ? (s.plan.premiumUntil ? date(s.plan.premiumUntil) : 'sem fim') : '—',
          s.memberCount ?? '—',
          s.plan.openConflicts,
          h('div', { class: 'row-actions' },
            s.botIn ? h('a', { class: 'btn ghost xs', href: `#/s/${s.id}` }, 'Abrir') : null,
            h('button', { class: 'btn ghost xs', type: 'button', onclick: () => premiumDialog(s) }, 'Premium'),
          ),
        ]), 'Nenhum servidor.'));
    };
    search.addEventListener('input', draw);
    draw();
    return h('div', {},
      h('div', { class: 'stats' },
        stat('Servidores com o bot', String(t.servers)),
        stat('Em teste', String(t.trial)),
        stat('Free', String(t.free)),
        stat('Premium', String(t.premium), `${t.paying} pagando pelo Stripe`, 'accent'),
      ),
      h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h2', {}, 'Todos os servidores'), search), list),
    );
  }

  function premiumDialog(s) {
    const days = h('input', { type: 'number', min: 1, max: 3650, id: 'pd-days', placeholder: 'vazio = sem data' });
    const note = h('input', { id: 'pd-note', maxlength: 200, placeholder: 'ex.: pagou por Pix', value: s.note || '' });
    const run = async (action) => {
      try {
        await change(`/api/admin/guilds/${s.id}/premium`, { method: 'POST', body: { action, days: days.value || null, note: note.value } });
        toast(action === 'grant' ? 'Premium ligado.' : 'Premium desligado.');
        dlg.close();
        render();
      } catch (e) { toast(e.message, 'err'); }
    };
    const dlg = openDialog(`Premium de ${s.name || s.id}`,
      h('div', { class: 'stack' },
        h('p', { class: 'muted' }, planSentence(s.plan)),
        h('label', { for: 'pd-days' }, 'Por quantos dias'), days,
        h('span', { class: 'help' }, 'Somado ao Premium que ainda estiver valendo.'),
        h('label', { for: 'pd-note' }, 'Anotação (só você vê)'), note,
        s.plan.paid ? h('p', { class: 'warn' }, 'Este servidor paga pelo Stripe. Desligar aqui não cancela a assinatura: cancele no painel do Stripe.') : null,
      ),
      [
        h('button', { class: 'btn ghost', value: 'cancel' }, 'Fechar'),
        h('button', { class: 'btn danger', type: 'button', onclick: () => run('revoke') }, 'Desligar'),
        h('button', { class: 'btn', type: 'button', onclick: () => run('grant') }, 'Ligar Premium'),
      ]);
  }

  async function adminStreamers(month) {
    const data = await api(`/api/admin/streamers?month=${encodeURIComponent(month)}`);
    const monthInput = h('input', { type: 'month', value: data.month, 'aria-label': 'Mês', onchange: (e) => { if (e.target.value) location.hash = `#/admin/streamers?mes=${e.target.value}`; } });
    const totalMonth = data.streamers.reduce((s, r) => s + r.monthEarnedCents, 0);
    const totalOwed = data.streamers.reduce((s, r) => s + Math.max(0, r.balanceCents), 0);
    const byCode = Object.fromEntries(data.streamers.map((s) => [s.code, s]));
    return h('div', {},
      h('div', { class: 'stats' },
        stat(`Comissões de ${monthName(data.month)}`, usd(totalMonth)),
        stat('A pagar (todos os meses)', usd(totalOwed), 'Ganho menos o que já foi pago', totalOwed > 0 ? 'accent' : ''),
        stat('Streamers ativos', String(data.streamers.filter((s) => s.active).length)),
        stat('Servidores pagando por indicação', String(data.streamers.reduce((s, r) => s + r.paying, 0))),
      ),
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h2', {}, 'Streamers'), h('div', { class: 'row-actions' }, monthInput, h('button', { class: 'btn sm', type: 'button', onclick: () => streamerDialog() }, '+ Novo streamer'))),
        table(['Streamer', { label: `Ganho no mês`, num: true }, { label: 'Pago no mês', num: true }, { label: 'Saldo a pagar', num: true }, { label: 'Assinando', num: true }, ''],
          data.streamers.map((s) => [
            h('div', {}, h('strong', {}, s.name), ' ', h('span', { class: 'code' }, s.code), s.active ? null : h('span', { class: 'pill off' }, 'removido'),
              h('div', { class: 'small muted' }, s.userId ? `Discord: ${s.userName || s.userId}` : 'Sem conta do Discord ligada (não vê o painel)'),
              s.payoutInfo ? h('div', { class: 'small muted' }, 'Pagar em: ', s.payoutInfo) : null),
            `${usd(s.monthEarnedCents)} (${s.monthPayments})`,
            s.monthPaidOutCents ? usd(s.monthPaidOutCents) : '—',
            h('strong', { class: s.balanceCents > 0 ? 'accent-text' : null }, usd(s.balanceCents)),
            `${s.paying} de ${s.referred}`,
            h('div', { class: 'row-actions' },
              h('button', { class: 'btn xs', type: 'button', onclick: () => payoutDialog(s, data.month) }, 'Registrar pagamento'),
              h('a', { class: 'btn ghost xs', href: `#/streamer?code=${encodeURIComponent(s.code)}` }, 'Ver como streamer'),
              h('button', { class: 'btn ghost xs', type: 'button', onclick: () => copy(s.link) }, 'Copiar link'),
              h('button', { class: 'btn ghost xs', type: 'button', onclick: () => streamerDialog(s) }, 'Editar'),
              s.active ? h('button', { class: 'btn ghost xs danger-text', type: 'button', onclick: () => removeStreamer(s) }, 'Remover') : null,
            ),
          ]), 'Nenhum streamer ainda. Crie o primeiro com “+ Novo streamer”.'),
        h('p', { class: 'fine' }, `Cada mensalidade paga de um servidor indicado rende ${usd(data.commissionCents)}. Reembolsos não são descontados sozinhos: confira no Stripe antes de pagar.`),
      ),
      h('section', { class: 'panel' },
        h('h2', {}, 'Pagamentos feitos aos streamers'),
        table(['Data', 'Streamer', 'Referente a', { label: 'Valor', num: true }, 'Obs.', ''],
          data.payouts.map((p) => [date(p.paidAt), byCode[p.code]?.name ? `${byCode[p.code].name} (${p.code})` : p.code, monthName(p.month), usd(p.amountCents), p.note || '',
            h('button', { class: 'btn ghost xs danger-text', type: 'button', onclick: () => deletePayout(p) }, 'Apagar')]),
          'Nenhum pagamento registrado.'),
      ),
    );
  }

  function streamerDialog(s) {
    const field = (id, label, attrs, help) => [h('label', { for: id }, label), h('input', { id, ...attrs }), help ? h('span', { class: 'help' }, help) : null];
    const dlg = openDialog(s ? `Editar ${s.code}` : 'Novo streamer',
      h('div', { class: 'stack' },
        field('st-code', 'Código', { value: s?.code || '', maxlength: 30, required: true, readonly: s ? true : null, placeholder: 'GAULES', autocapitalize: 'characters' }, 'Vai no link: site?ref=CÓDIGO. Letras, números e hífen.'),
        field('st-name', 'Nome', { value: s?.name || '', maxlength: 100, required: true }),
        field('st-user', 'ID do Discord do streamer', { value: s?.userId || '', inputmode: 'numeric', placeholder: 'ex.: 123456789012345678' }, 'Com ele, o streamer entra no painel e vê os próprios números. Modo Desenvolvedor > clique direito no perfil > Copiar ID.'),
        field('st-pay', 'Como pagar', { value: s?.payoutInfo || '', maxlength: 200, placeholder: 'Pix: chave… / PayPal: e-mail…' }, 'Só você vê.'),
      ),
      [
        h('button', { class: 'btn ghost', value: 'cancel' }, 'Cancelar'),
        h('button', { class: 'btn', type: 'button', onclick: async () => {
          try {
            await change('/api/admin/streamers', { method: 'POST', body: { code: $('#st-code').value.trim(), name: $('#st-name').value, userId: $('#st-user').value.trim(), payoutInfo: $('#st-pay').value } });
            toast('Streamer salvo.');
            dlg.close();
            render();
          } catch (e) { toast(e.message, 'err'); }
        } }, 'Salvar'),
      ]);
  }

  function payoutDialog(s, month) {
    const suggested = Math.max(0, s.balanceCents);
    const amount = h('input', { id: 'po-amount', type: 'number', min: '0.01', step: '0.01', value: suggested ? (suggested / 100).toFixed(2) : '' });
    const monthIn = h('input', { id: 'po-month', type: 'month', value: month });
    const note = h('input', { id: 'po-note', maxlength: 200, placeholder: 'ex.: Pix enviado, id da transação' });
    const dlg = openDialog(`Pagamento para ${s.name}`,
      h('div', { class: 'stack' },
        h('p', { class: 'muted' }, `Saldo a pagar: ${usd(s.balanceCents)}. ${s.payoutInfo ? 'Pagar em: ' + s.payoutInfo : ''}`),
        h('label', { for: 'po-amount' }, 'Valor (US$)'), amount,
        h('label', { for: 'po-month' }, 'Referente ao mês'), monthIn,
        h('label', { for: 'po-note' }, 'Observação (o streamer vê)'), note,
        h('p', { class: 'fine' }, 'Isto só registra o pagamento que você já fez por Pix ou PayPal. O painel não envia dinheiro.'),
      ),
      [
        h('button', { class: 'btn ghost', value: 'cancel' }, 'Cancelar'),
        h('button', { class: 'btn', type: 'button', onclick: async () => {
          try {
            await change('/api/admin/payouts', { method: 'POST', body: { code: s.code, month: monthIn.value, amountCents: Math.round(Number(amount.value) * 100), note: note.value } });
            toast('Pagamento registrado.');
            dlg.close();
            render();
          } catch (e) { toast(e.message, 'err'); }
        } }, 'Registrar'),
      ]);
  }

  function confirmDialog(title, text, okLabel, fn) {
    const dlg = openDialog(title, h('p', {}, text), [
      h('button', { class: 'btn ghost', value: 'cancel' }, 'Cancelar'),
      h('button', { class: 'btn danger', type: 'button', onclick: async () => { try { await fn(); dlg.close(); render(); } catch (e) { toast(e.message, 'err'); } } }, okLabel),
    ]);
  }
  const removeStreamer = (s) => confirmDialog(`Remover ${s.code}?`, 'Assinaturas novas por este código deixam de render comissão. Os servidores que já vieram por ele continuam contando enquanto pagarem.', 'Remover',
    async () => { await change(`/api/admin/streamers/${encodeURIComponent(s.code)}/remove`, { method: 'POST' }); toast('Código removido.'); });
  const deletePayout = (p) => confirmDialog('Apagar este pagamento?', `${usd(p.amountCents)} para ${p.code}, referente a ${monthName(p.month)}. Use só se foi registrado por engano.`, 'Apagar',
    async () => { await change(`/api/admin/payouts/${p.id}`, { method: 'DELETE' }); toast('Pagamento apagado.'); });

  render();
})();
