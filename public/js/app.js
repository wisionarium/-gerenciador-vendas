/* SellDay PWA — SPA vanilla */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const store = {
  get token() { return localStorage.getItem('ec_token'); },
  set token(v) { v ? localStorage.setItem('ec_token', v) : localStorage.removeItem('ec_token'); },
  get user() { try { return JSON.parse(localStorage.getItem('ec_user')); } catch { return null; } },
  set user(v) { v ? localStorage.setItem('ec_user', JSON.stringify(v)) : localStorage.removeItem('ec_user'); },
};

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(store.token ? { Authorization: 'Bearer ' + store.token } : {}),     ...(opts.headers || {}) },
    });
  } catch {
    throw new Error('Sem conexão com o servidor. Deixe a janela do servidor aberta e recarregue a página (Ctrl+F5).');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(data.error || 'Erro inesperado.'); err.data = data; throw err; }
  return data;
}

// ---------- utils ----------
// data local do aparelho (horário de parede, ex: SP): evita virar o dia 3h antes,
// às 21h, como acontecia com toISOString (UTC) — dessincronizava ponto e mês do banco
const todayISO = () => {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
const fmtV = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const fmtInt = (n) => (Number(n) || 0).toLocaleString('pt-BR');
const fmtPct = (n) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%');
const fmtBRL = (cents) => ((Number(cents) || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDateBR = (iso) => { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const WEEKDAYS_BR = ['Domingo', 'Segunda Feira', 'Terça Feira', 'Quarta Feira', 'Quinta Feira', 'Sexta Feira', 'Sábado'];
const weekdayBR = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso + 'T12:00:00');
  return isNaN(dt) ? '' : WEEKDAYS_BR[dt.getDay()];
};
const fmtDateBRWeek = (iso) => (weekdayBR(iso) ? `${fmtDateBR(iso)} - ${weekdayBR(iso)}` : fmtDateBR(iso));
// forma curta p/ chips: Dom, Seg, Ter, Qua, Qui, Sex, Sáb
const WEEKDAYS_BR_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const weekdayShortBR = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso + 'T12:00:00');
  return isNaN(dt) ? '' : WEEKDAYS_BR_SHORT[dt.getDay()];
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// folga semanal / escala de domingos (espelha o backend): A=semanas ímpares, B=pares
const DOWS_PT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DOWS_PT_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
function isoWeekJS(dateISO) {
  const dt = new Date(dateISO + 'T12:00:00');
  const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const fday = (first.getUTCDay() + 6) % 7;
  first.setUTCDate(first.getUTCDate() - fday + 3);
  return 1 + Math.round((d - first) / 6048e5);
}
function sundayWorked(dateISO, scale) {
  if (scale === 'all') return true;
  if (scale !== 'A' && scale !== 'B') return false;
  const odd = isoWeekJS(dateISO) % 2 === 1;
  return scale === 'A' ? odd : !odd;
}
function weekKeyJS(dateISO) {
  const dt = new Date(dateISO + 'T12:00:00');
  const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const fmtDayBR = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—');
// busca/filtro da Equipe (puro, testável): q já normalizada; f = {role,store,active,company,dayoff,scale}
const normSearch = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function matchTeam(u, q, f) {
  if (q) {
    const hay = normSearch(`${u.name || ''} ${u.email || ''} ${u.job_title || ''}`);
    if (!hay.includes(q)) return false;
  }
  if (f.role && u.role !== f.role) return false;
  if (f.store && (u.store_name || 'Sede') !== f.store) return false;
  if (f.active && String(u.active ? 1 : 0) !== f.active) return false;
  if (f.company === 'none') { if (u.company_id != null) return false; }
  else if (f.company && String(u.company_id ?? '') !== f.company) return false;
  const hasDayoff = !(u.dayoff_dow == null || u.dayoff_dow === '');
  if (f.dayoff === 'yes' && !hasDayoff) return false;
  if (f.dayoff === 'no' && hasDayoff) return false;
  if (f.scale && (u.sunday_scale || 'off') !== f.scale) return false;
  return true;
}
const sectorLabel = (s) => (s === 'presencial' ? 'Presencial' : 'Online');
const sectorTag = (s) => `<span class="chip ${(s || 'online') === 'presencial' ? 'lime' : 'wa'}" style="font-size:10px;padding:1px 8px">${sectorLabel(s || 'online')}</span>`;
// Normalização de canal para exibição e gravação
const normalizeChannel = (ch) => {
  const c = String(ch || '').trim().toLowerCase();
  if (c === 'crm') return 'CRM';
  if (c === 'whatsapp') return 'WhatsApp';
  if (c === 'presencial') return 'Presencial';
  if (c === 'online') return 'Online';
  return ch || 'Online';
};
// prévia da comissão (espelha a regra do backend): base por loja+setor ou bônus; metade se dividida
// storeRef: boolean is_main | objeto loja {is_main} | nome (legado: 'Sede'=matriz)
function previewCommission(sellers, pids, bonusCents, storeRef) {
  if (!pids.length) return null;
  const sectors = pids.map((id) => {
    const s = (sellers || []).find((x) => Number(x.id) === Number(id));
    return (s && s.sector) || 'online';
  });
  let isMain = true;
  if (typeof storeRef === 'boolean') isMain = storeRef;
  else if (storeRef && typeof storeRef === 'object') isMain = !!storeRef.is_main;
  else if (typeof storeRef === 'string') isMain = !storeRef || storeRef === 'Sede';
  let base;
  if (bonusCents != null) base = bonusCents;
  else if (!isMain) base = 2500;
  else base = sectors.every((s) => s === 'presencial') ? 3500 : 2500;
  const each = pids.length === 1 ? base : Math.round(base / 2);
  return { base, each, count: pids.length, isBonus: bonusCents != null };
}
const parseBonusReais = (str) => {
  const v = Math.round(Number(String(str ?? '').replace(',', '.')) * 100);
  return Number.isFinite(v) && v > 0 ? v : null;
};

function monthRange(offset = 0) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const to = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
  return { from, to };
}
function weekRange() {
  const n = new Date();
  const day = (n.getDay() + 6) % 7; // segunda=0
  const mon = new Date(n); mon.setDate(n.getDate() - day);
  const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
  const f = (d) => d.toISOString().slice(0, 10);
  return { from: f(mon), to: f(sun) };
}
const PERIODS = {
  hoje: () => { const t = todayISO(); return { from: t, to: t, label: 'Hoje' }; },
  ontem: () => { const d = new Date(); d.setDate(d.getDate() - 1); const t = d.toISOString().slice(0, 10); return { from: t, to: t, label: 'Ontem' }; },
  semana: () => ({ ...weekRange(), label: 'Esta semana' }),
  mes: () => ({ ...monthRange(0), label: 'Este mês' }),
  mespassado: () => ({ ...monthRange(-1), label: 'Mês passado' }),
};

let adminPeriod = { key: 'mes', ...PERIODS.mes() };

// período próprio da tela Vendas (não mexe no período do painel)
let salesPeriod = { key: 'mes', ...PERIODS.mes() };
let salesPrevPeriod = null;

let adminSeller = '';

let adminSector = '';

let adminStore = '';
function toast(msg, type = 'ok') {
  const box = $('#alertBox');
  box.innerHTML = `<div class="alert ${type === 'ok' ? 'alert-ok' : 'alert-err'}">${esc(msg)}</div>`;
  setTimeout(() => { box.innerHTML = ''; }, 4000);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- shell / nav ----------
const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5 12 4l8 7.5V20a1.5 1.5 0 0 1-1.5 1.5H14v-6h-4v6H5.5A1.5 1.5 0 0 1 4 20z"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="2.5" x2="12" y2="21.5"/><path d="M16.8 6.2H9.6a3.3 3.3 0 0 0 0 6.6h4.8a3.3 3.3 0 0 1 0 6.6H7.2"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3.5h7l5 5V20.5H7z"/><path d="M14 3.5V9h5"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 21V10h4v11zm7 0V3h4v18zm7 0v-7h4v7z"/></svg>',
  team: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-4 0-8 2-8 5v2h16v-2c0-3-4-5-8-5z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
};
function setNav() {
  const u = store.user;
  const nav = $('#bottomNav');
  const badge = $('#userBadge');
  const logout = $('#logoutBtn');
  if (!u) { nav.style.display = 'none'; badge.textContent = ''; logout.style.display = 'none'; return; }
  const roleLabel = u.role === 'admin' ? 'Admin' : u.role === 'manager' ? `Gerente • ${u.store_name || ''}` : u.role === 'driver' ? `Motorista • ${u.store_name || ''}` : u.role === 'staff' ? `Equipe • ${u.store_name || ''}` : 'Vendedora';
  badge.textContent = `${u.name} • ${roleLabel}`;
  logout.style.display = '';
  nav.style.display = '';
  const fab = `<button class="fab" id="fabSale" aria-label="Nova venda">+</button>`;
  if (u.role === 'admin') {
    nav.innerHTML = `
      <a href="#/admin" title="Início">${ICONS.home}</a>
      <a href="#/admin/vendas" title="Vendas">${ICONS.tag}</a>
      ${fab}
      <a href="#/admin/relatorio" title="Relatório">${ICONS.chart}</a>
      <a href="#/admin/vendedoras" title="Equipe">${ICONS.team}</a>`;
  } else if (u.role === 'manager') {
    nav.innerHTML = `
      <a href="#/admin" title="Início">${ICONS.home}</a>
      <a href="#/admin/vendas" title="Vendas">${ICONS.tag}</a>
      ${fab}
      <a href="#/admin/relatorio" title="Relatório">${ICONS.chart}</a>
      <a href="#/admin/ponto" title="Ponto">${ICONS.clock}</a>`;
  } else if (u.role === 'staff' || u.role === 'driver') {
    nav.innerHTML = `
      <a href="#/funcionario" title="Início">${ICONS.home}</a>
      ${fab}
      <a href="#/funcionario/historico" title="Histórico">${ICONS.doc}</a>`;
  } else {
    nav.innerHTML = `
      <a href="#/vendedora" title="Início">${ICONS.home}</a>
      ${fab}
      <a href="#/vendedora/historico" title="Histórico">${ICONS.doc}</a>`;
  }
  const fabBtn = $('#fabSale');
  if (fabBtn) fabBtn.onclick = () => modalEscolhaRegistro();
  const h = location.hash;
  const mark = (sel) => $$(sel).forEach((a) => {
    const href = a.getAttribute('href');
    if (!href) return;
    a.classList.toggle('active', href === '#/admin' || href === '#/vendedora' || href === '#/funcionario' ? h === href : h.startsWith(href));
  });
  mark('#bottomNav a');
}
$('#logoutBtn').onclick = () => modalConfirmLogout();

// navegação sem empilhar histórico: o gesto de "voltar" do iPhone não tem para onde ir,
// a navbar (e os links internos) é o único jeito de trocar de tela
function go(h) {
  if (location.hash === h) return;
  location.replace(h);
}
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});

// ---------- router ----------
window.addEventListener('hashchange', route);
async function route() {
  setNav();
  const h = location.hash || '#/login';
  document.body.classList.toggle('seller-home', h === '#/vendedora' || h === '#/funcionario');
  document.body.classList.toggle('history-top', h === '#/vendedora/historico' || h === '#/vendedora/vendas' || h === '#/vendedora/config' || h === '#/funcionario/historico' || h === '#/funcionario/config');
  const app = $('#app');
  const u = store.user;
  if (!u && h !== '#/login') { go('#/login'); return; }
  if (u && h === '#/login') { go(u.role === 'seller' ? '#/vendedora' : (u.role === 'staff' || u.role === 'driver') ? '#/funcionario' : '#/admin'); return; }

  try {
    if (h === '#/login' || h === '') return viewLogin(app);
    if (h === '#/funcionario') {
      if (u.role !== 'staff' && u.role !== 'driver' && u.role !== 'admin') { go(u.role === 'seller' ? '#/vendedora' : '#/login'); return; }
      return viewStaff(app);
    }
    if (h === '#/funcionario/config') {
      if (u.role !== 'staff' && u.role !== 'driver') { go(u.role === 'seller' ? '#/vendedora/config' : '#/login'); return; }
      return viewConfig(app, '#/funcionario');
    }
    if (h === '#/funcionario/historico') {
      if (u.role !== 'staff' && u.role !== 'driver' && u.role !== 'admin') { go(u.role === 'seller' ? '#/vendedora/historico' : '#/login'); return; }
      return viewStaffHistory(app);
    }
    if (h.startsWith('#/vendedora')) {
      if (u.role !== 'seller' && u.role !== 'admin') throw new Error('Sem permissão.');
      if (h === '#/vendedora/config') {
        if (u.role !== 'seller') { go('#/admin'); return; }
        return viewConfig(app);
      }
      if (h === '#/vendedora/historico' || h === '#/vendedora/vendas') return viewHistory(app);
      return viewSeller(app);
    }
    if (h.startsWith('#/admin')) {
      if (u.role !== 'admin' && u.role !== 'manager') { go((u.role === 'staff' || u.role === 'driver') ? '#/funcionario' : '#/vendedora'); return; }
      // gerente: tudo da loja, menos Equipe, Comissões e Arquivo
      if (u.role === 'manager' && (h === '#/admin/vendedoras' || h === '#/admin/comissoes' || h === '#/admin/arquivo')) { go('#/admin'); return; }
      if (h === '#/admin/vendas') return viewAllSales(app);
      if (h === '#/admin/arquivo') return viewArchive(app);
      if (h === '#/admin/ponto') return viewPonto(app);
      if (h === '#/admin/comissoes') return viewComissoes(app);
      if (h === '#/admin/relatorio') return viewReport(app);
      if (h === '#/admin/vendedoras') return viewTeam(app);
      if (h.startsWith('#/admin/vendedora/')) return viewSellerDetail(app, h.split('/').pop());
      return viewAdmin(app);
    }
    return viewLogin(app);
  } catch (e) {
    app.innerHTML = `<div class="card"><h3>Erro ao carregar</h3><p class="muted">${esc(e.message)}</p></div>`;
  }
}

// ---------- LOGIN ----------
function viewLogin(app) {
  setNav();
  app.innerHTML = `
    <div class="login-wrap">
      <div class="card">
        <h2 style="margin:0">Entrar</h2>
        <p class="muted" style="margin:6px 0 0">Acesse com seu e-mail e senha.</p>
        <form id="loginForm">
          <label>E-mail</label>
          <input id="email" type="email" autocomplete="username" placeholder="voce@equipe.com" required>
          <label>Senha</label>
          <div style="position:relative">
            <input id="pass" type="password" autocomplete="current-password" placeholder="••••••" required style="padding-right:52px">
            <button type="button" id="showPass" title="Mostrar senha" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);border:none;background:transparent;font-size:18px;cursor:pointer">👁️</button>
          </div>
          <div style="height:14px"></div>
          <button class="btn btn-primary btn-big" type="submit">Entrar</button>
        </form>
      </div>
    </div>`;
  $('#showPass').onclick = () => {
    const p = $('#pass');
    p.type = p.type === 'password' ? 'text' : 'password';
  };
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const { token, user } = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: $('#email').value.trim(), password: $('#pass').value }),
      });
      store.token = token; store.user = user;
      // força re-render mesmo se o hash já for o destino (troca de conta na mesma rota)
      const dest = user.role === 'seller' ? '#/vendedora' : (user.role === 'staff' || user.role === 'driver') ? '#/funcionario' : '#/admin';
      if (location.hash === dest) route();
      else go(dest);
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- shared widgets ----------
// whole=true (padrão): visão geral/empresa — vendas totais (registros inteiros) no molde principal;
// créditos fracionados da equipe ficam no sub se houver divisão.
// whole=false: visão com filtro de vendedora — mantém o crédito fracionado da pessoa no molde.
function kpiCards(s, prefix = '', whole = true) {
  const conv = whole ? (s.calls > 0 ? (s.records / s.calls) * 100 : null) : s.conversion;
  const vSales = whole ? fmtInt(s.records) : fmtV(s.salesCredit);
  const onlineCredit = s.online ?? ((s.whatsapp || 0) + (s.crm || 0));
  const vOn = whole ? fmtInt(s.onlineRecords ?? ((s.waRecords ?? 0) + (s.crmRecords ?? 0)) ?? onlineCredit) : fmtV(onlineCredit);
  const vPres = whole ? fmtInt(s.presRecords ?? s.presencial) : fmtV(s.presencial);
  const subSales = whole ? '' : `<div class="sub">${fmtInt(s.records)} registro(s)</div>`;
  return `
  <div class="grid-kpi">
    <div class="card kpi"><div class="label">🛵 Vendas ${prefix}</div><div class="value mono">${vSales}</div>${subSales}</div>
    <div class="card kpi"><div class="label">📞 Chamadas ${prefix}</div><div class="value mono">${fmtInt(s.calls)}</div></div>
    <div class="card kpi"><div class="label">🌐 Online</div><div class="value mono">${vOn}</div><div class="sub">Conversão: ${fmtPct(conv)}</div></div>
    <div class="card kpi"><div class="label">🏬 Presencial</div><div class="value mono">${vPres}</div></div>
  </div>`;
}

// KPIs da vendedora: só Chamadas + Vendas (sem canais separados)
function kpiCardsSeller(s) {
  return `
  <div class="grid-kpi two">
    <div class="card kpi"><div class="label">📞 Chamadas</div><div class="value mono">${fmtInt(s.calls)}</div></div>
    <div class="card kpi"><div class="label">🛵 Vendas</div><div class="value mono">${fmtV(s.salesCredit)}</div><div class="sub">${fmtInt(s.records)} registro(s) • Conversão: ${fmtPct(s.conversion)}</div></div>
  </div>`;
}

// detalhe da vendedora (admin): online → Chamadas+Vendas; presencial → só Vendas
function kpiCardsDetail(s, seller) {
  const vCard = `<div class="card kpi"><div class="label">🛵 Vendas • mês</div><div class="value mono">${fmtV(s.salesCredit)}</div><div class="sub">${fmtInt(s.records)} registro(s)</div></div>`;
  if ((seller?.sector || 'online') === 'presencial') return `<div class="grid-kpi two">${vCard}</div>`;
  return `<div class="grid-kpi two">
    <div class="card kpi"><div class="label">📞 Chamadas • mês</div><div class="value mono">${fmtInt(s.calls)}</div></div>
    ${vCard}</div>`;
}

function periodPills(currentKey, onPick) {
  const keys = [['mes', 'Mês'], ['semana', 'Semana'], ['ontem', 'Ontem'], ['hoje', 'Hoje'], ['custom', 'Personalizado']];
  return `<div class="pill-filter" id="periodPills">${keys.map(([k, l]) => `<button data-k="${k}" class="${currentKey === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
}

function bindPeriodPills(cb) {
  $('#periodPills')?.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'custom') { cb({ key: 'custom' }); return; }
    cb({ key: k, ...PERIODS[k]() });
  });
}

const chanChip = (ch) => {
  const c = String(ch || '').trim().toLowerCase();
  if (c === 'presencial') return 'lime';
  if (c === 'crm') return 'crm';
  return 'wa';
};
const trafficTag = (t) => t === 'anuncios'
  ? `<span class="chip" style="background:#e0f2fe;color:#0284c7;font-weight:600;font-size:11px;padding:2px 7px" title="Origem: Anúncios">📢 Anúncios</span>`
  : `<span class="chip" style="background:#f0fdf4;color:#16a34a;font-weight:600;font-size:11px;padding:2px 7px" title="Origem: Orgânico">🌱 Orgânico</span>`;
function saleCard(s, delBtn = '') {
  const parts = (s.participants || []).map((p) => `${esc(p.seller_name)} → ${fmtV(p.credit)}`).join(' · ');
  return `
  <div class="sale-card" style="padding:10px 12px">
    <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap">
      <b>${esc(s.customer_name)}${s.is_bonus ? ' ⭐' : ''}</b>
      <span style="white-space:nowrap">${s.store_name && s.store_name !== 'Sede' ? `${storeTag(s.store_name)} ` : ''}<span class="chip ${chanChip(s.channel)}">${esc(normalizeChannel(s.channel))}</span> ${trafficTag(s.traffic_source)}${s.is_bonus && s.bonus_cents != null ? ` <span class="chip" title="Bônus exclusivo">🎁 ${fmtBRL(s.bonus_cents)}</span>` : ''}</span>
    </div>
    <div class="muted" style="font-size:12.5px;margin-top:2px">${esc(s.product)} • ${esc(s.color)} • ${fmtDateBR(s.sale_date)} • 👥 ${parts}</div>
    ${delBtn ? `<div class="sale-foot" style="margin-top:4px">${delBtn}</div>` : ''}
  </div>`;
}

// card do histórico no painel da vendedora (vendas + canceladas do mês)
function sellerHistoryCard(x, sellerId) {
  const canceled = x.kind === 'canceled';
  const parts = Array.isArray(x.participants) ? x.participants : [];
  const mine = parts
    .filter((p) => Number(p.seller_id) === Number(sellerId))
    .reduce((a, p) => a + Number(p.credit || 0), 0);
  const others = parts.filter((p) => Number(p.seller_id) !== Number(sellerId));
  const credits = [
    `<b class="mono" style="color:var(--brand)">+${fmtV(mine)}</b>`,
    ...others.map((p) => `${esc(p.seller_name)} – ${fmtV(p.credit)}`),
  ].join(' • ');
  const tags = canceled
    ? '<span class="chip cancel">CANCELADO</span>'
    : `<span class="hist-store">${x.store_name && x.store_name !== 'Sede' ? storeTag(x.store_name) : ''}<span class="chip ${chanChip(x.channel)}">${esc(normalizeChannel(x.channel))}</span> ${trafficTag(x.traffic_source)}${x.is_bonus && x.bonus_cents != null ? ` <span class="chip" title="Bônus exclusivo">🎁 ${fmtBRL(x.bonus_cents)}</span>` : ''}</span>`;
  return `
  <div class="sale-card hist-card${canceled ? ' is-canceled' : ''}">
    <div class="hist-head">
      <b>${esc(x.customer_name)}${x.is_bonus ? ' ⭐' : ''}</b>
      <span class="hist-tags">${tags}</span>
    </div>
    <div class="hist-sub">${esc(x.product)} • ${esc(x.color)} • ${fmtDateBR(x.sale_date)} • ${credits}</div>
  </div>`;
}

// linha estilo "transação" p/ últimas vendas da vendedora
function txRow(s, meId) {
  const mine = (s.participants || []).filter((p) => p.seller_id === meId).reduce((a, p) => a + Number(p.credit), 0);
  const isPres = normalizeChannel(s.channel) === 'Presencial';
  return `
  <div class="tx">
    <div class="tx-ico ${isPres ? 'pres' : 'wa'}">${isPres ? '🏬' : '🌐'}</div>
    <div class="tx-mid"><b>${esc(s.customer_name)}</b><span>${esc(s.product)} • ${esc(s.color)} • ${fmtDateBR(s.sale_date)}</span></div>
    <div class="tx-amt">+${fmtV(mine)}<small>${esc(normalizeChannel(s.channel))}</small></div>
  </div>`;
}

// linha estilo Canva p/ lista da vendedora (com nomes das participantes)
function sliRow(s, meId, i = -1) {
  const names = (s.participants || []).map((p) => p.seller_name).join(', ');
  const mine = (s.participants || []).filter((p) => p.seller_id === meId).reduce((a, p) => a + Number(p.credit), 0);
  const delay = i >= 0 ? ` style="animation-delay:${Math.min(i, 9) * 70}ms"` : '';
  return `
  <div class="sli"${delay}>
    <div class="sli-mid"><b>${esc(s.customer_name)}</b><span>${esc(s.product)} - ${esc(s.color)} - ${fmtDateBR(s.sale_date)}</span></div>
    <div class="sli-side"><div class="sli-credit">+${fmtV(mine)}</div><div class="sli-parts">${esc(names)}</div></div>
  </div>`;
}

function rangeFor(k) {
  const t = todayISO();
  if (k === 'hoje') return { from: t, to: t, label: 'Hoje' };
  if (k === 'ontem') {
    const d = new Date(); d.setDate(d.getDate() - 1);
    const y = d.toISOString().slice(0, 10);
    return { from: y, to: y, label: 'Ontem' };
  }
  return { ...weekRange(), label: 'Semana' };
}

function motivFor(sales, target) {
  if (target == null || target <= 0) return 'Defina sua meta do mês! 🎯';
  const p = sales / target;
  if (p >= 1) return 'Meta batida! 🎉';
  if (p >= 0.7) return 'Estamos quase lá!';
  if (p > 0) return 'Bom começo, vamos subir! 🚀';
  return 'Um novo dia, novas vendas! 💪';
}

// contagem 0 → valor (sensação de progresso)
function countUp(el, target, dur = 1300) {
  if (!el) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmtV(target); return; }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmtV(target * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function modalGoal(current, month) {
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">Minha meta de ${month.slice(5, 7)}/${month.slice(0, 4)}</h3>
    <p class="muted" style="font-size:13px">Quantas vendas você quer fazer neste mês?</p>
    <form id="fGoal">
      <label>Meta (vendas)</label>
      <input id="gVal" type="number" min="0" max="100000" step="0.5" value="${current ?? ''}" placeholder="Ex: 50" required>
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Salvar</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#fGoal').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/goals', { method: 'PUT', body: JSON.stringify({ month, target: Number($('#gVal').value) }) });
      closeModal(); toast('Meta salva!'); route();
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- SELLER HOME (layout Canva) ----------
async function viewSeller(app) {
  const me = store.user;
  const t = todayISO();
  const m = monthRange(0);
  const mk = t.slice(0, 7);
  app.innerHTML = `<div class="card"><p class="muted">Carregando…</p></div>`;
  // cada bloco tem fallback: a home nunca trava por causa de um widget
  const [monthSum, goalRes, phraseRes] = await Promise.all([
    api(`/api/stats/summary?from=${m.from}&to=${m.to}`).catch(() => ({ salesCredit: 0, calls: 0, conversion: null, records: 0, online: 0, presencial: 0 })),
    api(`/api/goals/me?month=${mk}`).catch(() => ({ target: null })),
    api('/api/phrases/today').catch(() => ({ text: '' })),
  ]);
  const target = goalRes.target;
  app.innerHTML = `
    <div class="seller-head">
      <div class="seller-top">
        <div class="ava-wrap">
          <a class="ava" href="#/vendedora/config" title="Configurações">${me.avatar_url ? `<img src="${me.avatar_url}" alt="Foto de perfil">` : esc((me.name || '?')[0].toUpperCase())}</a>
          <span class="ava-cam" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.2-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94L14.4 2.81c-.03-.44-.4-.81-.85-.81h-3.1c-.45 0-.82.37-.85.81l-.38 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96c-.22-.08-.47.02-.59.22l-1.92 3.32c-.12.2-.06.47.12.61l2.03 1.58c-.04.3-.06.61-.06.94s.02.64.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.2.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.38 2.54c.03.44.4.81.85.81h3.1c.45 0 .82-.37.85-.81l.38-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47-.02.59-.22l1.92-3.32c-.12-.2-.06-.47-.12-.61l-2.03-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg></span>
        </div>
        <div class="seller-hi" style="flex:1">Olá, ${esc(me.name.split(' ')[0])}</div>
        <button class="saldo-top" id="saldoBtn" title="Ocultar/mostrar saldo"><span id="saldoTxt">Saldo: —</span></button>
      </div>
      <div class="seller-motiv">${motivFor(monthSum.salesCredit, target)}</div>
      <div class="goal-pill">
        <div class="goal-left"><div class="goal-lab">Vendas deste mês:</div><div class="goal-num mono" id="goalMonth">0</div></div>
        <div class="goal-div"></div>
        <button class="goal-right" id="goalEdit" title="Definir minha meta">
          <div class="goal-lab">Meta</div>
          <div class="goal-num mono">${target == null ? '—' : fmtV(target)}</div>
        </button>
      </div>
      <div class="ponto-strip" id="pontoStrip"><span>🕒 Carregando ponto…</span></div>
    </div>
    <div class="phrase"><div class="phrase-title">Frase do dia:</div>
      ${phraseRes.author ? `<div class="phrase-text">“${esc(phraseRes.text)}”</div><div class="phrase-author">— ${esc(phraseRes.author)} <button class="share-btn" id="sharePhrase" title="Compartilhar frase"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="10.7" x2="15.4" y2="6.3"/><line x1="8.6" y1="13.3" x2="15.4" y2="17.7"/></svg></button></div>` : ''}
      ${!phraseRes.author && phraseRes.canWrite && phraseRes.locked !== false ? `<button class="btn btn-accent" id="writePhrase">✍️ Hoje é seu dia! Escrever a frase</button>` : ''}
      ${!phraseRes.author && !phraseRes.canWrite && phraseRes.locked !== false && phraseRes.drawnSellerName ? `<div class="muted" style="font-size:12px;margin-top:8px">Aguardando ${esc(phraseRes.drawnSellerName.split(' ')[0])} escrever…</div>` : ''}
      ${!phraseRes.author && phraseRes.preCutoff ? `<div class="muted" style="font-size:12px;margin-top:8px">🕗 Sorteio às 8h entre quem já bateu ponto.</div>` : ''}
      ${!phraseRes.author && phraseRes.waiting ? `<div class="muted" style="font-size:12px;margin-top:8px">Aguardando o primeiro ponto para sortear…</div>` : ''}
    </div>
    <div class="mini-pills" id="homePills">
      <button data-k="hoje" class="on">Hoje</button>
      <button data-k="ontem">Ontem</button>
      <button data-k="semana">Semana</button>
    </div>
    <div id="homeList"><div class="card empty">Carregando…</div></div>
    <div class="foot">Desenvolvido pela Wisionarium</div>
  `;
  $('#goalEdit').onclick = () => modalGoal(target, mk);
  countUp($('#goalMonth'), monthSum.salesCredit);
  // saldo da vendedora = comissão do MÊS vigente (cada mês conta do zero, sem
  // "pendente"). Meses anteriores ficam armazenados e podem ser revistos no
  // seletor de mês do histórico.
  api('/api/commissions/me').then((r) => { saldoCents = r.month_cents; renderSaldo(); }).catch(() => {});
  let saldoCents = null;
  let saldoHidden = false;
  try { saldoHidden = localStorage.getItem('ec_saldo_hide_' + me.id) === '1'; } catch {}
  const renderSaldo = () => {
    const txt = $('#saldoTxt');
    if (txt) txt.textContent = saldoCents == null ? 'Saldo: —' : (saldoHidden ? 'Saldo: R$ ••••••' : `Saldo: ${fmtBRL(saldoCents)}`);
  };
  renderSaldo();
  $('#saldoBtn').onclick = () => {
    saldoHidden = !saldoHidden;
    try { localStorage.setItem('ec_saldo_hide_' + me.id, saldoHidden ? '1' : '0'); } catch {}
    renderSaldo();
  };
  const wp = $('#writePhrase');
  if (wp) wp.onclick = () => modalPhrase();
  const sp = $('#sharePhrase');
  if (sp) sp.onclick = () => modalSharePhrase(phraseRes.text, phraseRes.author);
  const loadList = async (k) => {
    const r = rangeFor(k);
    try {
      const { sales } = await api(`/api/sales?from=${r.from}&to=${r.to}`);
      $('#homeList').innerHTML = sales.length
        ? compactListHTML(sales, (s, idx) => sliRow(s, me.id, idx), 8)
        : '<div class="card empty">Nenhuma venda neste período.</div>';
      bindCompactList($('#homeList'));
    } catch (e) {
      $('#homeList').innerHTML = `<div class="card empty">${esc(e.message)}</div>`;
    }
  };
  $('#homePills').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#homePills button').forEach((x) => x.classList.toggle('on', x === b));
    loadList(b.dataset.k);
  };
  loadList('hoje');
  const renderPonto = (punch) => {
    const el = $('#pontoStrip');
    if (!el) return;
    if (!punch) {
      el.innerHTML = `<span>🕒 Hoje: —</span>`;
    } else if (punch.check_in_at && !punch.check_out_at) {
      el.innerHTML = `<span>🕒 Entrada ${esc(punch.in_hhmm || '')} • Saída —</span>`;
    } else {
      el.innerHTML = `<span>🕒 Entrada ${esc(punch.in_hhmm || '')} • Saída ${esc(punch.out_hhmm || '')}</span>`;
    }
  };
  const loadPonto = async () => {
    try {
      const r = await api('/api/ponto/hoje');
      renderPonto(r.punch);
    } catch { renderPonto(null); }
  };
  loadPonto();
}

// ---------- PONTO da vendedora (QR + GPS, só na batida) ----------
function getGeo() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Este celular não tem GPS.'));
    navigator.geolocation.getCurrentPosition(resolve, (err) => {
      if (err.code === 1) reject(new Error('Localização negada. Ative em Ajustes → Privacidade → Localização e escolha "Ao usar o app".'));
      else if (err.code === 2) reject(new Error('Sem sinal de GPS. Ative a localização e tente perto da entrada.'));
      else if (err.code === 3) reject(new Error('Tempo esgotado no GPS. Tente de novo.'));
      else reject(new Error('Não foi possível obter a localização.'));
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  });
}
function modalPonto(onSaved) {
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">Bater ponto 🕒</h3>
    <p class="muted" style="font-size:13px">Toque em Escanear e <b>permita a câmera</b> (marque "Ao usar o app"). Vale para entrada e saída — a localização é usada <b>só agora</b>. Esqueceu a entrada e já passou das 13h? Registra como <b>saída</b>.</p>
    <button class="btn btn-big" id="scanBtn">📷 Escanear QR</button>
    <div id="scanBox" style="display:none;margin-top:10px"><div id="qrReader" style="width:100%"></div><video id="scanVideo" playsinline muted style="width:100%;border-radius:14px;background:#000;display:none"></video>
    <p class="muted" id="scanStatus" style="font-size:12px">Aponte para o QR…</p></div>
    <button class="btn btn-ghost btn-big" type="button" id="cancel" style="margin-top:10px">Cancelar</button>
  </div></div>`;
  $('#cancel').onclick = () => { stopScan(); closeModal(); };
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') { stopScan(); closeModal(); } };
  let stream = null;
  let scanning = false;
  let done = false;
  const stopScan = () => { scanning = false; try { window.__qrScanner?.stop().catch(() => {}); } catch {} window.__qrScanner = null; if (stream) { try { stream.getTracks().forEach((t) => t.stop()); } catch {} stream = null; } const v = $('#scanVideo'); if (v) { try { v.srcObject = null; v.innerHTML = ''; } catch {} } };
  const punch = async (code, confirmExit = false) => {
    if (done) return;
    done = true;
    scanning = false;
    const st = $('#scanStatus');
    try {
      if (st) st.textContent = 'QR lido! Obtendo localização…';
      const pos = await getGeo();
      if (st) st.textContent = 'Registrando…';
      const r = await api('/api/ponto/bater', {
        method: 'POST',
        body: JSON.stringify({
          qr_code: String(code).toUpperCase(),
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          ...(confirmExit ? { confirm_exit: true } : {}),
        }),
      });
      stopScan(); closeModal();
      toast(r.type === 'in' ? `Entrada registrada: ${r.punch.in_hhmm}` : (r.incomplete ? `Saída ${r.punch.out_hhmm} registrada sem entrada hoje — avise o admin para completar.` : `Saída registrada: ${r.punch.out_hhmm}`));
      if (onSaved) onSaved();
    } catch (err) {
      // saída muito rápida após a entrada: provável batida dupla — confirma antes
      if (err && err.data && err.data.need_confirm) {
        const inH = err.data.in_hhmm || '';
        if (confirm(`Você bateu a ENTRADA às ${inH} há poucos minutos.\n\nTem certeza que está SAINDO agora?\n\nOK = registrar saída • Cancelar = manter só a entrada.`)) {
          done = false;
          if (st) st.textContent = 'Confirmando saída…';
          return punch(code, true);
        }
        done = false;
        if (st) st.textContent = 'Aponte para o QR…';
        toast('Saída cancelada. Só a entrada foi mantida.', 'err');
        return;
      }
      done = false; if (st) st.textContent = 'Aponte para o QR…'; toast(err.message, 'err');
    }
  };
  // abre DIRETO no toque (sem telas no meio): o iOS só libera a câmera dentro do gesto
  $('#scanBtn').onclick = async () => {
    if (window.Html5Qrcode) {
      $('#scanBox').style.display = 'block';
      $('#scanBtn').disabled = true;
      try {
        const qr = new Html5Qrcode('qrReader');
        window.__qrScanner = qr;
        scanning = true;
        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: 250 },
          (decoded) => { try { qr.stop().catch(() => {}); } catch {} scanning = false; punch(String(decoded).trim()); },
          () => {}
        );
      } catch (err) {
        scanning = false;
        $('#scanBtn').disabled = false;
        if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) { modalCameraHelp(); return; }
        toast(`Não abriu a câmera (${(err && (err.name || err.message)) || 'erro'}). Tente de novo.`, 'err');
      }
      return;
    }
    // 2) fallback: detector nativo (Chrome/Edge em HTTPS)
    if (!('BarcodeDetector' in window)) { toast('Leitura de QR indisponível. Atualize o app e tente de novo.', 'err'); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch { toast('Permita a câmera para escanear.', 'err'); return; }
    $('#scanBox').style.display = 'block';
    $('#scanBtn').disabled = true;
    const video = $('#scanVideo');
    video.style.display = 'block';
    video.srcObject = stream;
    await video.play().catch(() => {});
    const det = new BarcodeDetector({ formats: ['qr_code'] });
    scanning = true;
    const tick = async () => {
      if (!scanning || done) return;
      try {
        const codes = await det.detect(video);
        if (codes?.length && codes[0].rawValue) { punch(codes[0].rawValue.trim()); return; }
      } catch {}
      setTimeout(tick, 400);
    };
    tick();
  };
}

// câmera bloqueada: ensina a liberar (o navegador não pergunta de novo sozinho)
function modalCameraHelp() {
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">📷 Câmera bloqueada</h3>
    <p class="muted" style="font-size:14px;line-height:1.6"><b>iPhone (app instalado):</b> abra <b>Ajustes → role até SellDay → Câmera → Ativar</b>.<br><br><b>iPhone (no Safari):</b> toque no <b>"aA" ao lado do endereço → Ajustes do site → Câmera → Permitir</b>.<br><br><b>Android:</b> <b>Configurações → Apps → SellDay/Chrome → Permissões → Câmera → Permitir</b>.</p>
    <button class="btn btn-accent btn-big" id="camOk">Entendi</button>
  </div></div>`;
  $('#camOk').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
}

// ---------- TEMA da vendedora (só verdes, fundo sempre branco) ----------
function applyThemeVars(t) {
  if (!t) return;
  const r = document.documentElement.style;
  r.setProperty('--brand', t.brand);
  r.setProperty('--brand-2', t.brand2);
  r.setProperty('--accent', t.accent);
  r.setProperty('--brand-soft', t.soft);
  r.setProperty('--accent-weak', t.weak);
  r.setProperty('--on-accent', t.onAccent || '#fff');
  r.setProperty('--lime', t.lime || '#cdf14d');
}
try {
  const su = store.user;
  if (su && (su.role === 'seller' || su.role === 'staff' || su.role === 'driver')) {
    const cached = JSON.parse(localStorage.getItem('ec_theme_' + su.id) || 'null');
    if (cached) applyThemeVars(cached);
  }
} catch { /* sem tema em cache */ }
async function refreshTheme() {
  try {
    if (store.user?.role !== 'seller' && store.user?.role !== 'staff' && store.user?.role !== 'driver') return;
    const { theme } = await api('/api/settings/theme');
    if (theme) {
      applyThemeVars(theme);
      localStorage.setItem('ec_theme_' + store.user.id, JSON.stringify(theme));
    }
  } catch { /* mantém padrão */ }
}

// upload da foto de perfil (redimensiona no celular antes de enviar)
function processAvatar(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Escolha um arquivo de imagem.'));
    const img = new Image();
    img.onload = () => {
      try {
        const S = 160, c = document.createElement('canvas');
        c.width = c.height = S;
        const ctx = c.getContext('2d');
        const sc = Math.max(S / img.width, S / img.height);
        const w = img.width * sc, hh = img.height * sc;
        ctx.fillStyle = '#0b3b2c'; ctx.fillRect(0, 0, S, S);
        ctx.drawImage(img, (S - w) / 2, (S - hh) / 2, w, hh);
        resolve(c.toDataURL('image/jpeg', 0.82));
      } catch { reject(new Error('Não foi possível ler a imagem.')); }
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    img.src = URL.createObjectURL(file);
  });
}
function modalPhrase() {
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">Frase de hoje ✍️</h3>
    <p class="muted" style="font-size:13px">Você foi sorteada! Escreva algo para inspirar a equipe (máx. 140 caracteres).</p>
    <form id="fPhrase">
      <label>Sua frase</label>
      <textarea id="phText" rows="3" maxlength="140" placeholder="Ex: Hoje é dia de recorde!" style="width:100%;padding:13px 14px;border:1px solid var(--line);border-radius:14px;font-size:15px;font-family:inherit" required></textarea>
      <div class="muted" style="font-size:12px;text-align:right"><span id="phCount">0</span>/140</div>
      <div style="height:8px"></div>
      <button class="btn btn-primary btn-big" type="submit">Publicar frase</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#phText').oninput = (e) => { $('#phCount').textContent = e.target.value.length; };
  $('#fPhrase').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/phrases/daily', { method: 'POST', body: JSON.stringify({ text: $('#phText').value }) });
      closeModal(); toast('Frase publicada! 💚'); route();
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- COMPARTILHAR frase do dia (arte para baixar) ----------
const SHARE_THEMES = [
  { name: 'Clássico', bg: '#f4efe6', rect: '#3d8b66', brand: '#0e3b2e' },
  { name: 'Escuro', bg: '#0e3b2e', rect: '#cdf14d', brand: '#cdf14d' },
  { name: 'Rosa', bg: '#fdeef4', rect: '#a11c50', brand: '#7c1039' },
  { name: 'Areia', bg: '#faf5e9', rect: '#8a5f28', brand: '#5c3d17' },
];

function wrapText(ctx, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

// cor de texto legível sobre um fundo (branco ou escuro)
function contrastOn(hex) {
  const h = String(hex).replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.5 ? '#1f2937' : '#ffffff';
}

function drawPhraseArt(canvas, text, author, c) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.shadowColor = 'rgba(0,0,0,0)';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, W, H);
  const phraseColor = contrastOn(c.rect);
  const subColor = contrastOn(c.bg);
  // @wisionarium topo direito com transparência
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = subColor;
  ctx.font = '600 30px "Open Sans", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('@WISIONARIUM', W - 60, 85);
  ctx.restore();
  // Sell Day à esquerda (retângulo passa por cima, como na referência)
  ctx.fillStyle = c.brand;
  ctx.textAlign = 'left';
  ctx.font = '400 300px Allura, cursive';
  ctx.fillText('Sell', 60, 520);
  ctx.font = '400 340px "Yeseva One", serif';
  ctx.fillText('DAY', 60, 800);
  // frase dentro do retângulo (altura conforme o texto)
  ctx.font = '700 46px "Open Sans", sans-serif';
  const maxW = 460;
  const lines = wrapText(ctx, text, maxW);
  const lh = 64;
  const padV = 55, padH = 45;
  const rw = maxW + padH * 2;
  const rh = lines.length * lh + padV * 2 - 14;
  const rx = W - rw - 60;
  const ry = Math.round((H - (rh + 70)) / 2);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 45;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = c.rect;
  if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(rx, ry, rw, rh, 36); ctx.fill(); }
  else ctx.fillRect(rx, ry, rw, rh);
  ctx.restore();
  ctx.fillStyle = phraseColor;
  ctx.textAlign = 'center';
  lines.forEach((ln, i) => ctx.fillText(ln, rx + rw / 2, ry + padV + 34 + i * lh));
  // nome da vendedora abaixo do retângulo
  ctx.fillStyle = subColor;
  ctx.font = '400 36px "Open Sans", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('– ' + author, rx + rw, ry + rh + 62);
}

function modalSharePhrase(text, author) {
  let custom = { ...SHARE_THEMES[0] };
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">Compartilhar frase 📤</h3>
    <p class="muted" style="font-size:13px">Escolha um modelo pronto ou ajuste cada cor.</p>
    <canvas id="shareCanvas" width="1080" height="1080" style="width:100%;border-radius:16px;border:1px solid var(--line)"></canvas>
    <label>Modelos prontos</label>
    <div class="check-list" id="themeList">
      ${SHARE_THEMES.map((t, i) => `<div class="check ${i === 0 ? 'on' : ''}" data-i="${i}"><span class="swdot" style="background:linear-gradient(135deg, ${t.bg} 50%, ${t.rect} 50%)"></span>${esc(t.name)}</div>`).join('')}
    </div>
    <div class="row" style="margin-top:4px">
      <div style="flex:1"><label>Fundo</label><input type="color" id="cBg" value="${custom.bg}" style="height:48px;padding:6px"></div>
      <div style="flex:1"><label>Retângulo</label><input type="color" id="cRect" value="${custom.rect}" style="height:48px;padding:6px"></div>
      <div style="flex:1"><label>Sell Day</label><input type="color" id="cBrand" value="${custom.brand}" style="height:48px;padding:6px"></div>
    </div>
    <p class="muted" style="font-size:12px">O texto da frase se ajusta sozinho (branco ou escuro) pra sempre contrastar.</p>
    <div style="height:12px"></div>
    <button class="btn btn-accent btn-big" id="dlArt">⬇️ Baixar imagem</button>
    <button class="btn btn-ghost btn-big" type="button" id="cancel">Fechar</button>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  const redraw = async () => {
    try { await document.fonts.ready; } catch {}
    drawPhraseArt($('#shareCanvas'), text, author, custom);
  };
  const syncInputs = () => { $('#cBg').value = custom.bg; $('#cRect').value = custom.rect; $('#cBrand').value = custom.brand; };
  $('#themeList').onclick = (e) => {
    const c = e.target.closest('.check'); if (!c) return;
    custom = { ...SHARE_THEMES[Number(c.dataset.i)] };
    $$('#themeList .check').forEach((x) => x.classList.toggle('on', x === c));
    syncInputs();
    redraw();
  };
  $('#cBg').oninput = (e) => { custom.bg = e.target.value; redraw(); };
  $('#cRect').oninput = (e) => { custom.rect = e.target.value; redraw(); };
  $('#cBrand').oninput = (e) => { custom.brand = e.target.value; redraw(); };
  $('#dlArt').onclick = () => {
    const a = document.createElement('a');
    a.download = 'frase-do-dia.png';
    a.href = $('#shareCanvas').toDataURL('image/png');
    a.click();
    toast('Imagem baixada!');
  };
  redraw();
}

// ---------- CONFIGURAÇÕES da vendedora ----------
async function viewConfig(app, back = '#/vendedora') {
  const me = store.user;
  app.innerHTML = `
    <a href="${back}" class="muted" style="font-size:13px">← Voltar</a>
    <h2 style="margin:6px 0">Configurações</h2>
    <div class="card">
      <div class="row" style="align-items:center;flex-wrap:nowrap">
        <div class="ava-wrap">
          <div class="ava" style="width:64px;height:64px;font-size:26px">${me.avatar_url ? `<img src="${me.avatar_url}" alt="Foto de perfil">` : esc((me.name || '?')[0].toUpperCase())}</div>
        </div>
        <div style="flex:1"><b>${esc(me.name)}</b><br><span class="muted" style="font-size:12px">${esc(me.email)}</span></div>
      </div>
      <div style="height:10px"></div>
      <button class="btn btn-big" id="cfgPhoto">📷 Trocar foto de perfil</button>
      <input type="file" id="cfgAvaInput" accept="image/*" style="display:none">
    </div>
    <h3 class="section-title">Chave PIX</h3>
    <div class="card">
      <p class="muted" style="font-size:13px">Para receber suas comissões. O admin vê essa chave na hora do pagamento.</p>
      <div class="row" style="flex-wrap:nowrap;align-items:end">
        <div style="flex:1"><label>Sua chave PIX</label><input id="pixKey" placeholder="CPF, telefone, e-mail ou aleatória" value="${esc(me.pix_key || '')}" maxlength="120"></div>
        <button class="btn btn-primary" id="pixSave">Salvar</button>
      </div>
    </div>
    <h3 class="section-title">Notificações</h3>
    <div class="card" id="pushCard">
      <p class="muted" style="font-size:13px;line-height:1.5">Receba avisos de ponto e da frase do dia mesmo com o app fechado.</p>
      <div id="pushStatus" class="muted" style="font-size:13px">Verificando…</div>
      <div style="height:8px"></div>
      <button class="btn btn-big" id="pushEnable">🔔 Ativar notificações</button>
      <button class="btn btn-ghost btn-big" id="pushDisable" style="display:none;margin-top:8px">Desativar neste aparelho</button>
    </div>
    <h3 class="section-title">Cor principal (fundo escuro)</h3>
    <div class="card">
      <div class="check-list" id="darkGrid"><p class="muted">Carregando…</p></div>
    </div>
    <h3 class="section-title">Cor detalhe (clara)</h3>
    <div class="card">
      <div class="check-list" id="lightGrid"><p class="muted">Carregando…</p></div>
      <p class="muted" style="font-size:12px">Sem branco: o fundo fica sempre branco e os textos se ajustam sozinhos.</p>
    </div>
    <div style="height:14px"></div>
    <button class="btn btn-big" id="cfgLogout">Sair da conta</button>
    <div class="foot">Desenvolvido pela Wisionarium</div>
  `;
  $('#cfgPhoto').onclick = () => $('#cfgAvaInput').click();
  $('#cfgAvaInput').onchange = () => {
    const f = $('#cfgAvaInput').files[0]; if (!f) return;
    processAvatar(f)
      .then((url) => api('/api/me/avatar', { method: 'PUT', body: JSON.stringify({ avatar: url }) }))
      .then(({ user }) => { store.user = user; toast('Foto atualizada!'); route(); })
      .catch((e) => toast(e.message, 'err'));
  };
  $('#cfgLogout').onclick = () => modalConfirmLogout();
  // chave PIX (carrega fresca do banco e salva)
  api('/api/me').then(({ user }) => {
    if (user && $('#pixKey') && document.body.contains($('#pixKey'))) {
      $('#pixKey').value = user.pix_key || '';
      store.user = user;
    }
  }).catch(() => {});
  $('#pixSave').onclick = async () => {
    try {
      const { user } = await api('/api/me/pix', { method: 'PUT', body: JSON.stringify({ pix_key: $('#pixKey').value }) });
      store.user = user;
      toast('Chave PIX salva!');
    } catch (err) { toast(err.message, 'err'); }
  };
  try {
    const { darks, lights, dark, light } = await api('/api/settings/theme');
    const paint = (gridId, map, current, colorOf) => {
      $('#' + gridId).innerHTML = Object.entries(map).map(([id, t]) => `
        <div class="check ${id === current ? 'on' : ''}" data-v="${id}">
          <span class="swdot" style="background:${colorOf(t)}"></span>${esc(t.name)}
        </div>`).join('');
    };
    let selDark = dark, selLight = light;
    const save = async () => {
      try {
        const { theme } = await api('/api/settings/theme', { method: 'PUT', body: JSON.stringify({ dark: selDark, light: selLight }) });
        applyThemeVars(theme);
        localStorage.setItem('ec_theme_' + me.id, JSON.stringify(theme));
        toast('Tema aplicado! 💚');
      } catch (err) { toast(err.message, 'err'); }
    };
    paint('darkGrid', darks, selDark, (t) => `linear-gradient(135deg, ${t.brand} 50%, ${t.brand2} 50%)`);
    paint('lightGrid', lights, selLight, (t) => `linear-gradient(135deg, ${t.accent} 50%, ${t.soft} 50%)`);
    const mark = () => {
      $$('#darkGrid .check').forEach((x) => x.classList.toggle('on', x.dataset.v === selDark));
      $$('#lightGrid .check').forEach((x) => x.classList.toggle('on', x.dataset.v === selLight));
    };
    $('#darkGrid').onclick = (e) => {
      const c = e.target.closest('[data-v]'); if (!c) return;
      selDark = c.dataset.v; mark(); save();
    };
    $('#lightGrid').onclick = (e) => {
      const c = e.target.closest('[data-v]'); if (!c) return;
      selLight = c.dataset.v; mark(); save();
    };
  } catch (e) {
    $('#darkGrid').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
  // ---------- Push opt-in ----------
  const pushSupported = () => ('Notification' in window) && ('PushManager' in window) && ('serviceWorker' in navigator);
  const b64ToU8 = (b64) => {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  const playPushSound = () => {
    try { const a = new Audio('/sfx/love-alarm-notification.mp3'); a.play().catch(() => {}); } catch {}
  };
  const pushSet = (st, showEnable, showDisable) => {    const s = $('#pushStatus');
    if (s) s.textContent = st;
    if ($('#pushEnable')) $('#pushEnable').style.display = showEnable ? '' : 'none';
    if ($('#pushDisable')) $('#pushDisable').style.display = showDisable ? '' : 'none';
  };
  const refreshPushUI = async () => {
    if (!pushSupported()) { pushSet('Este aparelho/navegador não suporta notificações push.', false, false); return; }
    if (Notification.permission === 'denied') {
      pushSet('Notificações bloqueadas. iPhone: Ajustes → SellDay → Notificações → Permitir. Android: Configurações → Apps → SellDay/Chrome → Notificações → Permitir.', false, false);
      return;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) pushSet('Ativadas neste aparelho ✅', false, true);
      else pushSet(Notification.permission === 'granted' ? 'Permissão ok, falta ativar neste aparelho.' : 'Desativadas. Toque em Ativar e permita.', true, false);
    } catch { pushSet('Não foi possível verificar. Tente de novo.', true, false); }
  };
  $('#pushEnable').onclick = async () => {
    const btn = $('#pushEnable');
    try {
      if (!pushSupported()) { toast('Aparelho sem suporte a push.', 'err'); return; }
      btn.disabled = true;
      pushSet('Ativando…', false, false);
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Permissão negada. Libere nas configurações do celular.', 'err'); refreshPushUI(); btn.disabled = false; return; }
      const { publicKey } = await api('/api/push/vapid-public');
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(publicKey) });
      const raw = sub.toJSON();
      await api('/api/push/subscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint, keys: raw.keys, ua: navigator.userAgent }) });
      toast('Notificações ativadas! 🔔');
      playPushSound();
    } catch (e) { toast(e.message || 'Não foi possível ativar.', 'err'); }
    btn.disabled = false;
    refreshPushUI();
  };
  $('#pushDisable').onclick = async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      const endpoint = sub ? sub.endpoint : undefined;
      if (sub) await sub.unsubscribe().catch(() => {});
      await api('/api/push/unsubscribe', { method: 'DELETE', body: JSON.stringify({ endpoint }) }).catch(() => {});
      toast('Notificações desativadas neste aparelho.');
    } catch (e) { toast(e.message || 'Erro ao desativar.', 'err'); }
    refreshPushUI();
  };
  refreshPushUI();
}

// ---------- HOME do funcionário (só ponto, padrão vendedora) ----------
function staffPunchRow(x, showDate = true) {
  const hol = x.is_holiday ? ` <span class="chip" style="font-size:10px;padding:1px 8px" title="${esc(x.holiday_label || 'Feriado')}">🎉 Feriado</span>` : '';
  const auto = x.auto_closed ? ` <span class="chip" style="font-size:10px;padding:1px 8px" title="Saída lançada sozinha no fim do expediente">🤖 auto</span>` : '';
  return `
  <div class="sale-card" style="padding:10px 12px"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap">
    <span><span class="muted" style="font-size:12px">${showDate ? `Dia: ${fmtDateBRWeek(x.date)}` : fmtDateBRWeek(x.date)}</span>${hol}${auto}<br>
    <span style="font-size:13px">Entrada: ${x.in_hhmm || '—'} • Saída: ${x.out_hhmm || '—'}</span></span>
    <span class="mono" style="font-size:13px;font-weight:800">${x.extra_min > 0 ? `+${esc(x.extra_label)}` : '—'}${x.swap_with ? ` <span class="chip" style="font-size:10px;padding:1px 8px;background:#e0f2fe;color:#075985" title="Troca com ${fmtDayBR(x.swap_with)}">🔄</span>` : ''}</span>
  </div></div>`;
}
async function viewStaff(app) {
  const me = store.user;
  const t = todayISO();
  const mk = t.slice(0, 7);
  app.innerHTML = `<div class="card"><p class="muted">Carregando…</p></div>`;
  const [hoje, mes, phraseRes] = await Promise.all([
    api('/api/ponto/hoje').catch(() => ({ punch: null })),
    api(`/api/ponto/eu?month=${mk}`).catch(() => ({ punches: [] })),
    api('/api/phrases/today').catch(() => ({ text: '' })),
  ]);
  const totalExtra = (mes.punches || []).reduce((a, p) => a + (Number(p.extra_min) || 0), 0);
  const fmtDurLocal = (min) => `${Math.floor(min / 60)}h ${min % 60}min`;
  const p = hoje.punch;
  const recent = (mes.punches || []).slice(0, 5);
  app.innerHTML = `
    <div class="seller-head">
      <div class="seller-top">
        <div class="ava-wrap">
          <a class="ava" href="#/funcionario/config" title="Configurações">${me.avatar_url ? `<img src="${me.avatar_url}" alt="Foto de perfil">` : esc((me.name || '?')[0].toUpperCase())}</a>
          <span class="ava-cam" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.2-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94L14.4 2.81c-.03-.44-.4-.81-.85-.81h-3.1c-.45 0-.82.37-.85.81l-.38 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96c-.22-.08-.47.02-.59.22l-1.92 3.32c-.12.2-.06.47.12.61l2.03 1.58c-.04.3-.06.61-.06.94s.02.64.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.2.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.38 2.54c.03.44.4.81.85.81h3.1c.45 0 .82-.37.85-.81l.38-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47-.02.59-.22l1.92-3.32c-.12-.2-.06-.47-.12-.61l-2.03-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg></span>
        </div>
        <div class="seller-hi" style="flex:1">Olá, ${esc(me.name.split(' ')[0])}</div>
      </div>
      <div style="text-align:center;color:#fff;font-size:17px;font-weight:700;margin-top:10px">${p ? `Hoje: ${p.in_hhmm || '--:--'} - Saída: ${p.out_hhmm || '--:--'}` : 'Hoje: sem registro ainda'}</div>
      <div class="card" style="background:#fff;text-align:center;margin:12px 4px 0;border:none;color:#111">
        <div style="font-size:12px;color:#4b5563">Hora extra total:</div>
        <div class="mono" style="font-size:26px;font-weight:800;color:#111">${fmtDurLocal(totalExtra)}</div>
      </div>
    </div>
    <div class="phrase"><div class="phrase-title">Frase do dia:</div>
      ${phraseRes.author ? `<div class="phrase-text">“${esc(phraseRes.text)}”</div><div class="phrase-author">— ${esc(phraseRes.author)}</div>`
        : phraseRes.preCutoff ? `<div class="muted" style="font-size:12px">🕗 Sorteio às 8h entre quem já bateu ponto.</div>`
        : phraseRes.waiting ? `<div class="muted" style="font-size:12px">Aguardando o primeiro ponto para sortear…</div>`
        : phraseRes.drawnSellerName ? `<div class="muted" style="font-size:12px">Aguardando ${esc(phraseRes.drawnSellerName.split(' ')[0])} escrever…</div>`
        : `<div class="muted" style="font-size:12px">Ainda não publicada hoje.</div>`}
    </div>
    <div class="mini-pills"><button class="on" style="pointer-events:none">Recente</button></div>
    <div id="staffRecent">${recent.length ? recent.map((x) => staffPunchRow(x, false)).join('') : '<div class="card empty">Nenhum ponto recente.</div>'}</div>
    <div class="foot">Desenvolvido pela Wisionarium</div>
  `;
}

// ---------- HISTÓRICO do funcionário (só seletor de mês) ----------
async function viewStaffHistory(app) {
  const t = todayISO();
  app.innerHTML = `
    <h2 style="margin:4px 0">Meu histórico</h2>
    <div class="card">
      <div class="row" style="flex-wrap:nowrap;align-items:end">
        <div style="flex:1"><label>Mês</label><input type="month" id="shMonth" value="${t.slice(0, 7)}" max="${t.slice(0, 7)}"></div>
        <button class="btn btn-primary" id="shGo">Ver mês</button>
      </div>
      <div id="shTotal" style="margin-top:12px"></div>
      <div id="shList" style="margin-top:8px"><p class="muted">Carregando…</p></div>
    </div>
    <div class="foot">Desenvolvido pela Wisionarium</div>`;
  const load = async () => {
    const month = $('#shMonth').value || t.slice(0, 7);
    const box = $('#shList');
    box.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      const { punches } = await api(`/api/ponto/eu?month=${month}`);
      const total = (punches || []).reduce((a, p) => a + (Number(p.extra_min) || 0), 0);
      $('#shTotal').innerHTML = `<p class="muted" style="font-size:13px;margin:0">Extra no mês: <b class="mono">${Math.floor(total / 60)}h ${total % 60}min</b> • ${punches.length} dia(s)</p>`;
      box.innerHTML = punches.length
        ? compactListHTML(punches, (x) => staffPunchRow(x), 10)
        : '<div class="card empty">Nenhum ponto neste mês.</div>';
      bindCompactList(box);
    } catch (e) { box.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
  };
  $('#shGo').onclick = load;
  $('#shMonth').onchange = load;
  await load();
}

// ---------- HISTÓRICO da vendedora (ícone papel): Vendas (como sempre) + Horas (ponto) ----------
async function viewHistory(app) {
  const me = store.user;
  const t = todayISO();
  app.innerHTML = `
    <h2 style="margin:4px 0">Meu histórico</h2>
    <div class="mini-pills" id="hMainTabs" style="margin-bottom:10px">
      <button data-m="vendas" class="on">Vendas</button>
      <button data-m="canc">❌ Canc.</button>
      <button data-m="horas">⏱ Horas</button>
    </div>
    <div id="hSalesWrap">
      <div class="hist-filters">
        <div class="mini-pills" id="hPills">
          <button data-k="mes" class="on">Mês</button>
          <button data-k="semana">Semana</button>
          <button data-k="ontem">Ontem</button>
          <button data-k="hoje">Hoje</button>
        </div>
        <div class="row" style="flex-wrap:nowrap;align-items:end;margin-top:8px">
          <div style="flex:1"><label style="margin-top:0">Mês referente</label><input type="month" id="hMonthRef" max="${t.slice(0, 7)}"></div>
          <button class="btn btn-primary" id="hMonthGo">Ver</button>
        </div>
        <div class="search-row">
          <input id="hQ" placeholder="Buscar cliente, produto…">
        </div>
      </div>
      <div id="hCommTotal"></div>
      <div id="hList"><div class="card empty">Carregando…</div></div>
    </div>
    <div id="hHoursWrap" style="display:none">
      <div class="card">
        <div><label style="margin-top:0">Mês</label><input type="month" id="hhMonth" value="${t.slice(0, 7)}" max="${t.slice(0, 7)}" style="font-size:17px;padding:14px"></div>
        <button class="btn btn-primary btn-big" id="hhGo" style="width:100%;margin-top:10px">Ver mês</button>
        <div id="hhTotal" style="margin-top:12px"></div>
        <div id="hhList" style="margin-top:8px"><p class="muted">Carregando…</p></div>
      </div>
    </div>
    <div id="hCancWrap" style="display:none">
      <div class="card">
        <div><label style="margin-top:0">Mês</label><input type="month" id="hcMonth" value="${t.slice(0, 7)}" max="${t.slice(0, 7)}" style="font-size:17px;padding:14px"></div>
        <button class="btn btn-primary btn-big" id="hcGo" style="width:100%;margin-top:10px">Ver mês</button>
        <div id="hcTotal" style="margin-top:12px"></div>
        <div id="hcList" style="margin-top:8px"><p class="muted">Carregando…</p></div>
      </div>
    </div>
    <div class="foot">Desenvolvido pela Wisionarium</div>
  `;
  let key = 'mes';
  let customMonth = ''; // YYYY-MM escolhido no seletor (fica armazenado por mês)
  const monthRangeYM = (ym) => {
    const [y, m] = String(ym).split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const p2 = (n) => String(n).padStart(2, '0');
    return { from: `${y}-${p2(m)}-01`, to: `${y}-${p2(m)}-${p2(last)}`, label: `${p2(m)}/${y}` };
  };
  const load = async () => {
    const r = customMonth ? monthRangeYM(customMonth) : (key === 'mes' ? { ...monthRange(0), label: 'Mês' } : rangeFor(key));
    const qs = new URLSearchParams({ from: r.from, to: r.to });
    if ($('#hQ').value.trim()) qs.set('q', $('#hQ').value.trim());
    try {
      const { sales } = await api(`/api/sales?${qs}`);
      const mine = sales.reduce((a, s) => a + s.participants.filter((p) => p.seller_id === me.id).reduce((x, p) => x + Number(p.credit), 0), 0);
      $('#hList').innerHTML = `
        <p class="muted" style="margin:4px 0 10px">${r.label} • ${sales.length} registro(s) • <b class="mono">${fmtV(mine)} vendas</b></p>
        ${sales.length ? compactListHTML(sales, (s) => sliRow(s, me.id), 10) : '<div class="card empty">Nenhuma venda neste período.</div>'}`;
      bindCompactList($('#hList'));
    } catch (e) {
      $('#hList').innerHTML = `<div class="card empty">${esc(e.message)}</div>`;
    }
    // comissão do mês em destaque (só em visão mensal; cada mês conta do zero)
    const commBox = $('#hCommTotal');
    if (commBox) {
      const ym = customMonth || (key === 'mes' ? t.slice(0, 7) : '');
      if (ym) {
        try {
          const c = await api(`/api/commissions/me?month=${ym}`);
          commBox.innerHTML = `
          <div class="card" style="margin-bottom:12px"><div style="text-align:center;padding:8px 8px 10px">
            <div style="font-size:12px;color:#4b5563">Comissão no mês (${esc(ym.slice(5, 7))}/${esc(ym.slice(0, 4))})</div>
            <div class="mono" style="font-size:38px;font-weight:800;line-height:1.25">${fmtBRL(Number(c.month_cents) || 0)}</div>
          </div></div>`;
        } catch { commBox.innerHTML = ''; }
      } else commBox.innerHTML = '';
    }
  };
  $('#hPills').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#hPills button').forEach((x) => x.classList.toggle('on', x === b));
    key = b.dataset.k; customMonth = '';
    const mi = $('#hMonthRef'); if (mi) mi.value = '';
    load();
  };
  $('#hMonthGo').onclick = () => {
    const v = $('#hMonthRef').value;
    if (!v) return toast('Escolha o mês.', 'err');
    customMonth = v; key = 'mes';
    $$('#hPills button').forEach((x) => x.classList.toggle('on', x.dataset.k === 'mes'));
    load();
  };
  let deb = null;
  $('#hQ').oninput = () => { clearTimeout(deb); deb = setTimeout(load, 400); };
  load();
  // aba Horas: entradas/saídas + hora extra do mês (mesmo relatório do funcionário)
  let hoursLoaded = false;
  const loadHours = async () => {
    const month = $('#hhMonth').value || t.slice(0, 7);
    const box = $('#hhList');
    box.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      const { punches } = await api(`/api/ponto/eu?month=${month}`);
      const total = (punches || []).reduce((a, p) => a + (Number(p.extra_min) || 0), 0);
      $('#hhTotal').innerHTML = `
        <div style="text-align:center;padding:16px 8px 10px">
          <div style="font-size:12px;color:#4b5563">Hora extra total no mês</div>
          <div class="mono" style="font-size:38px;font-weight:800;line-height:1.25">${Math.floor(total / 60)}h ${total % 60}min</div>
        </div>`;
      box.innerHTML = punches.length
        ? compactListHTML(punches, (x) => staffPunchRow(x), 10)
        : '<div class="card empty">Nenhum ponto neste mês.</div>';
      bindCompactList(box);
    } catch (e) { box.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
  };
  $('#hhGo').onclick = loadHours;
  $('#hhMonth').onchange = loadHours;
  // aba Cancelamentos: descontos do mês + vendas canceladas em que participou
  let cancLoaded = false;
  const loadCanc = async () => {
    const month = $('#hcMonth').value || t.slice(0, 7);
    const box = $('#hcList');
    box.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      const { discounts, canceled } = await api(`/api/me/cancellations?month=${month}`);
      const totC = (discounts || []).reduce((a, d) => a + Number(d.amount_cents || 0), 0);
      const totQ = (discounts || []).reduce((a, d) => a + Number(d.qty || 0), 0);
      $('#hcTotal').innerHTML = `
        <div style="text-align:center;padding:16px 8px 10px">
          <div style="font-size:12px;color:#4b5563">${fmtV(totQ)} cancelamento(s)</div>
          <div class="mono" style="font-size:30px;font-weight:800;line-height:1.25">-${fmtBRL(totC)}</div>
        </div>`;
      const discCards = (discounts || []).map((d) => `
        <div class="sale-card" style="padding:10px 12px">
          <div class="row" style="justify-content:space-between;align-items:center"><b>${esc(d.customer_name || 'Cancelamento')}</b><b class="mono">-${fmtBRL(d.amount_cents)}</b></div>
          <div class="muted" style="font-size:12.5px;margin-top:2px">${d.product ? `🧾 ${esc(d.product)} • ` : ''}vendida ${(d.sale_date || d.month_ref) ? fmtDateBR(d.sale_date || (d.month_ref + '-01')) : esc(d.month_ref || '—')}</div>
          ${d.note ? `<div class="muted" style="font-size:12px">${esc(d.note)}</div>` : ''}
        </div>`).join('');
      const pendCards = (canceled || []).filter((c) => {
        // respeita o mês da venda cancelada (não a data em que o cancelamento foi lançado)
        return String(c.sale_date || '').slice(0, 7) === month;
      }).slice(0, 50).map((c) => {
        const mine = (c.participants || []).filter((p) => p.seller_id === me.id).reduce((a, p) => a + Number(p.credit), 0);
        const hasDisc = (discounts || []).some((d) => Number(d.canceled_sale_id) === Number(c.id));
        return `
        <div class="sale-card" style="padding:10px 12px;opacity:${hasDisc ? '1' : '.85'}">
          <div class="row" style="justify-content:space-between;align-items:center"><b>${esc(c.customer_name)}</b><span class="chip ${hasDisc ? 'wa' : 'lime'}" style="font-size:10px">${hasDisc ? 'descontado' : 'aguardando desconto'}</span></div>
          <div class="muted" style="font-size:12.5px;margin-top:2px">🧾 ${esc(c.product)} • ${esc(c.color)} • +${fmtV(mine)} vendida ${fmtDateBR(c.sale_date)}</div>
          <div class="muted" style="font-size:12px">Cancelada ${fmtDateBR(String(c.canceled_at || '').slice(0, 10))}${c.reason ? ` • ${esc(c.reason)}` : ''}</div>
        </div>`;
      }).join('');
      box.innerHTML = (discCards || pendCards)
        ? `${discCards ? `<p class="muted" style="font-size:12px;margin:8px 0 4px">Descontos neste mês</p>${discCards}` : '<div class="card empty">Nenhum desconto neste mês.</div>'}${pendCards ? `<p class="muted" style="font-size:12px;margin:12px 0 4px">Minhas vendas canceladas</p>${pendCards}` : ''}`
        : '<div class="card empty">Nenhum cancelamento.</div>';
    } catch (e) { box.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
  };
  $('#hcGo').onclick = loadCanc;
  $('#hcMonth').onchange = loadCanc;
  $('#hMainTabs').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#hMainTabs button').forEach((x) => x.classList.toggle('on', x === b));
    const m = b.dataset.m;
    $('#hSalesWrap').style.display = m === 'vendas' ? '' : 'none';
    $('#hHoursWrap').style.display = m === 'horas' ? '' : 'none';
    $('#hCancWrap').style.display = m === 'canc' ? '' : 'none';
    if (m === 'horas' && !hoursLoaded) { hoursLoaded = true; loadHours(); }
    if (m === 'canc' && !cancLoaded) { cancLoaded = true; loadCanc(); }
  };
}

async function viewMySales(app) {
  app.innerHTML = `<h2 style="margin:4px 0">Minhas vendas</h2><div class="card"><p class="muted">Carregando…</p></div>`;
  const m = monthRange(0);
  const { sales } = await api(`/api/sales?from=${m.from}&to=${m.to}`);
  const mine = sales.reduce((a, s) => a + (s.participants || [])
    .filter((p) => String(p.seller_id) === String(store.user?.id))
    .reduce((x, p) => x + Number(p.credit || 0), 0), 0);
  app.innerHTML = `
    <h2 style="margin:4px 0">Minhas vendas</h2>
    <p class="muted">Este mês • ${sales.length} registro(s) • <b class="mono">${fmtV(mine)} vendas</b></p>
    ${sales.length ? sales.map(saleCard).join('') : '<div class="card empty">Não há vendas registradas neste período.</div>'}`;
}

// ---------- modals ----------
function closeModal() { $('#modalRoot').innerHTML = ''; }

// confirmação de saída (evita toque acidental ao rolar a tela)
function modalConfirmLogout() {
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">Sair da conta?</h3>
    <p class="muted" style="font-size:14px">Você precisará fazer login de novo para entrar.</p>
    <button class="btn btn-big" id="logoutYes" style="border-radius:10px;background:#fff">Sair</button>
    <div style="height:10px"></div>
    <button class="btn btn-ghost btn-big" id="cancel">Cancelar</button>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#logoutYes').onclick = () => { store.token = null; store.user = null; closeModal(); if (location.hash === '#/login') route(); else go('#/login'); };
}

function modalCalls() {
  if (store.user?.role !== 'admin') { toast('Apenas o administrador pode registrar chamadas.', 'err'); return; }
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">Registrar chamadas</h3>
    <form id="fCalls">
      <label>Data</label><input type="date" id="cDate" value="${todayISO()}" max="${todayISO()}" required>
      <label>Quantidade de chamadas</label><input type="number" id="cQty" min="1" max="2000" placeholder="Ex: 30" required>
      <div style="height:12px"></div>
      <button class="btn btn-primary btn-big" type="submit">Registrar chamadas</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#fCalls').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const body = { date: $('#cDate').value, quantity: Number($('#cQty').value) };
      if (store.user.role === 'admin') {
        const { sellers } = await api('/api/sellers');
        // admin escolhe: usa prompt simples via select injetado? simplifica: primeira ativa
        body.seller_id = sellers[0]?.id;
      }
      await api('/api/calls', { method: 'POST', body: JSON.stringify(body) });
      closeModal(); toast('Chamadas registradas!'); route();
    } catch (err) { toast(err.message, 'err'); }
  };
}

function modalSale(sellers, stores) {
  if (store.user?.role !== 'admin' && store.user?.role !== 'manager') { toast('Apenas o administrador pode registrar vendas.', 'err'); return; }
  const me = store.user;
  const lockedStore = me.role === 'manager' ? (stores || []).find((s) => Number(s.id) === Number(me.store_id)) : null;
  const saleStores = lockedStore ? [lockedStore] : (stores || []);
  const preselected = [];
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">Nova venda</h3>
    <p class="muted" style="font-size:13px">Individual = 1,0 • Compartilhada (2–4) = 0,5 cada.<br>⚠️ Cadastre <b>1 vez só</b> com todas as participantes — ela já aparece no histórico de cada uma.</p>
    <form id="fSale">
      <label>Cliente *</label><input id="sClient" required placeholder="Nome do cliente">
      <label>Produto *</label><input id="sProduct" required placeholder="Ex: Scooter X">
      <label>Cor *</label><input id="sColor" required placeholder="Ex: Preta">
      <label>Loja *</label>
      <select id="sStore">${saleStores.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
      <label>Canal da venda *</label>
      <select id="sChannel"><option value="WhatsApp">WhatsApp</option><option value="CRM">CRM</option><option value="Presencial">Presencial</option><option value="Online">Online</option></select>
      <label>Origem do Tráfego *</label>
      <select id="sTraffic">
        <option value="organico">🌱 Orgânico</option>
        <option value="anuncios">📢 Anúncios</option>
      </select>
      <label>Data</label><input type="date" id="sDate" value="${todayISO()}" max="${todayISO()}">
      <label>Participantes (1 a 4) *</label>
      <details class="tray" id="pTray">
        <summary id="pTraySum">Selecionar participantes…</summary>
        <div class="check-list" id="plist"></div>
      </details>
      <label style="display:flex;gap:8px;align-items:center;font-weight:normal;margin-top:10px"><input type="checkbox" id="sBonus" style="width:auto"> ⭐ Valor exclusivo (bônus de modelo especial)</label>
      <div id="sBonusBox" style="display:none">
        <label>Comissão exclusiva por vendedora (R$) *</label>
        <input id="sBonusVal" type="number" min="0.01" max="1000" step="0.01" placeholder="Ex: 50,00">
      </div>
      <div class="card" id="sPreview" style="margin-top:10px;background:var(--brand-soft)"><p class="muted" style="margin:0;font-size:13px">Selecione as participantes para ver a comissão.</p></div>
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Registrar venda</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  const sBonusCents = () => ($('#sBonus').checked ? parseBonusReais($('#sBonusVal').value) : null);
  const sStoreName = () => {
    const opt = $('#sStore').selectedOptions?.[0];
    return opt ? opt.textContent.trim() : 'Sede';
  };
  const refreshSalePreview = () => {
    const pids = $$('#plist .check.on').map((c) => Number(c.dataset.id));
    const pv = previewCommission(sellers, pids, sBonusCents(), sStoreName());
    $('#sPreview').innerHTML = !pv
      ? '<p class="muted" style="margin:0;font-size:13px">Selecione as participantes para ver a comissão.</p>'
      : `<p style="margin:0;font-size:13px">💰 Comissão: <b>${fmtBRL(pv.each)} cada</b> <span class="muted">(${pv.isBonus ? 'bônus exclusivo' : 'base ' + fmtBRL(pv.base) + ' • ' + esc(sStoreName())} • ${pv.count} participante${pv.count > 1 ? 's' : ''})</span></p>`;
  };
  $('#sStore').onchange = () => { loadEligible(); refreshSalePreview(); };
  $('#sDate').onchange = () => loadEligible();
  // chip da participante: visitante mostra a loja de origem (ex.: Sede) mesmo sendo Sede
  const plistChip = (s, on) => `<div class="check${on ? ' on' : ''}" data-id="${s.id}" data-name="${esc(s.name)}" data-sector="${esc(s.sector || 'online')}">${esc(s.name)} ${sectorTag(s.sector)}${s.visitor || (s.store_name && s.store_name !== 'Sede') ? ` ${storeTag(s.store_name || 'Sede')}` : ''}</div>`;
  const renderPlist = (list) => {
    const keep = new Set($$('#plist .check.on').map((c) => Number(c.dataset.id)));
    const vis = list.filter((s) => s.active !== false);
    $('#plist').innerHTML = vis.length
      ? vis.map((s) => plistChip(s, keep.has(Number(s.id)) || preselected.includes(s.id))).join('')
      : '<div class="empty">Ninguém elegível (sem nativas nem ponto nesta data).</div>';
    syncTray();
  };
  const syncTray = () => {
    const sel = $$('#plist .check.on').map((x) => x.dataset.name || x.textContent.trim());
    $('#pTraySum').textContent = sel.length ? sel.join(', ') : 'Selecionar participantes…';
    refreshSalePreview();
  };
  // gerente: só nativas da loja + visitantes com ponto lá na data (admin vê todas)
  const loadEligible = async () => {
    if (me.role !== 'manager') { renderPlist(sellers); return; }
    try {
      const { sellers: elig } = await api(`/api/sellers/eligible?store_id=${$('#sStore').value}&date=${$('#sDate').value || todayISO()}`);
      renderPlist(elig);
    } catch (e) { toast(e.message || 'Falha ao carregar elegíveis.', 'err'); renderPlist(sellers.filter((s) => Number(s.store_id) === Number(me.store_id))); }
  };
  $('#sBonus').onchange = () => { $('#sBonusBox').style.display = $('#sBonus').checked ? 'block' : 'none'; refreshSalePreview(); };
  $('#sBonusVal').oninput = refreshSalePreview;
  $('#plist').onclick = (e) => {
    const c = e.target.closest('.check'); if (!c) return;
    c.classList.toggle('on');
    if ($$('#plist .check.on').length > 4) { c.classList.remove('on'); toast('Máximo de 4 participantes.', 'err'); }
    syncTray();
  };
  loadEligible();
  $('#fSale').onsubmit = async (e) => {
    e.preventDefault();
    const pids = $$('#plist .check.on').map((c) => Number(c.dataset.id));
    if (!pids.length) return toast('Selecione ao menos 1 participante.', 'err');
    const isBonus = $('#sBonus').checked;
    if (isBonus && sBonusCents() == null) return toast('Informe o valor do bônus.', 'err');
    try {
      await api('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: $('#sClient').value.trim(),
          product: $('#sProduct').value.trim(),
          color: $('#sColor').value.trim(),
          channel: $('#sChannel').value,
          traffic_source: $('#sTraffic').value || 'organico',
          sale_date: $('#sDate').value || todayISO(),
          store_id: Number($('#sStore').value),
          participant_ids: pids,
          is_bonus: isBonus,
          bonus_value: isBonus ? Number(String($('#sBonusVal').value).replace(',', '.')) : undefined,
        }),
      });
      closeModal(); toast('Venda registrada!'); route();
    } catch (err) { toast(err.message, 'err'); }
  };
}

function modalCancelSale(sale, onSaved) {
  if (store.user?.role !== 'admin' && store.user?.role !== 'manager') { toast('Apenas o administrador pode cancelar vendas.', 'err'); return; }
  const parts = (sale.participants || []).map((p) => esc(p.seller_name)).join(', ');
  const otherMonth = String(sale.sale_date || '').slice(0, 7) !== todayISO().slice(0, 7);
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">Cancelar venda #${sale.id}?</h3>
    <p class="muted" style="font-size:13px"><b>${esc(sale.customer_name)}</b> • ${esc(sale.product)} • ${esc(sale.color)} • ${fmtDateBR(sale.sale_date)}${parts ? `<br>👥 ${parts}` : ''}</p>
    <p class="muted" style="font-size:13px">A venda sai das listas, do ranking e das comissões. Essa ação não pode ser desfeita.</p>
    ${otherMonth ? `<p class="muted" style="font-size:12px;background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:8px">Esta venda é de outro mês. O ranking do mês atual <b>não será alterado</b>; ela sairá do ranking e da comissão do mês da venda (${esc(fmtDateBR(sale.sale_date).slice(3))}).</p>` : ''}
    <form id="fCancelSale">
      <label>Motivo do cancelamento *</label>
      <label style="display:flex;gap:8px;align-items:center;font-weight:normal"><input type="radio" name="reason" value="desistencia" checked style="width:auto"> Desistência do cliente</label>
      <label style="display:flex;gap:8px;align-items:center;font-weight:normal"><input type="radio" name="reason" value="outros" style="width:auto"> Outros</label>
      <label style="margin-top:8px">Observação (opcional)</label>
      <input id="cNote" maxlength="140" placeholder="Ex: cliente pediu para aguardar">
      <div style="height:12px"></div>
      <button class="btn btn-primary btn-big" type="submit">Confirmar cancelamento</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Voltar</button>
      <div style="height:8px"></div>
      <button class="btn btn-ghost btn-big btn-del" type="button" id="hardDel" style="color:var(--red)">🗑️ Excluir venda em definitivo</button>
      <p class="muted" style="font-size:11px;margin:4px 0 0">Cancelar: sai das vendas e vai para o histórico de canceladas. Excluir: some de tudo, sem rastro (erro de cadastro).</p>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#hardDel').onclick = async () => {
    if (!confirm(`Excluir a venda #${sale.id} EM DEFINITIVO?\n\nEla some de tudo (vendas, ranking, comissões) e NÃO vai para o histórico de canceladas.\nUse só para erro de cadastro.`)) return;
    if (!confirm('Tem certeza absoluta? Essa ação não pode ser desfeita.')) return;
    try {
      await api(`/api/sales/${sale.id}`, { method: 'DELETE' });
      closeModal(); toast('Venda excluída em definitivo.'); if (onSaved) onSaved();
    } catch (err) { toast(err.message, 'err'); }
  };
  $('#fCancelSale').onsubmit = async (e) => {
    e.preventDefault();
    const reason = ($('input[name="reason"]:checked') || {}).value;
    if (!['desistencia', 'outros'].includes(reason)) return toast('Escolha o motivo do cancelamento.', 'err');
    try {
      await api(`/api/sales/${sale.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason, note: $('#cNote').value.trim() }),
      });
      closeModal(); toast('Venda cancelada.'); if (onSaved) onSaved();
    } catch (err) { toast(err.message, 'err'); }
  };
}

function modalEditSale(sale, sellers, stores, onSaved) {
  if (store.user?.role !== 'admin' && store.user?.role !== 'manager') { toast('Apenas o administrador pode editar vendas.', 'err'); return; }
  const selIds = (sale.participants || []).map((p) => Number(p.seller_id));
  const wasBonus = !!sale.is_bonus;
  const wasBonusReais = sale.bonus_cents != null ? (Number(sale.bonus_cents) / 100).toFixed(2) : '';
  const me = store.user;
  const lockedStore = me.role === 'manager' ? (stores || []).find((s) => Number(s.id) === Number(me.store_id)) : null;
  const editStores = lockedStore ? [lockedStore] : (stores || []);
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">Editar venda #${sale.id}</h3>
    <p class="muted" style="font-size:13px">Individual = 1,0 • Compartilhada (2–4) = 0,5 cada.</p>
    <form id="fEditSale">
      <label>Cliente *</label><input id="eClient" required value="${esc(sale.customer_name)}">
      <label>Produto *</label><input id="eProduct" required value="${esc(sale.product)}">
      <label>Cor *</label><input id="eColor" required value="${esc(sale.color)}">
      <label>Loja *</label>
      <select id="eStore">${editStores.map((s) => `<option value="${s.id}" ${Number(sale.store_id) === Number(s.id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      <label>Canal da venda *</label>
      <select id="eChannel">
        <option value="WhatsApp" ${normalizeChannel(sale.channel) === 'WhatsApp' ? 'selected' : ''}>WhatsApp</option>
        <option value="CRM" ${normalizeChannel(sale.channel) === 'CRM' ? 'selected' : ''}>CRM</option>
        <option value="Presencial" ${normalizeChannel(sale.channel) === 'Presencial' ? 'selected' : ''}>Presencial</option>
        <option value="Online" ${normalizeChannel(sale.channel) === 'Online' ? 'selected' : ''}>Online</option>
      </select>
      <label>Origem do Tráfego *</label>
      <select id="eTraffic">
        <option value="organico" ${sale.traffic_source === 'anuncios' ? '' : 'selected'}>🌱 Orgânico</option>
        <option value="anuncios" ${sale.traffic_source === 'anuncios' ? 'selected' : ''}>📢 Anúncios</option>
      </select>
      <label>Data</label><input type="date" id="eDate" value="${esc(sale.sale_date)}" max="${todayISO()}">
      <label>Participantes (1 a 4) *</label>
      <details class="tray" id="eTray">
        <summary id="eTraySum">Selecionar participantes…</summary>
        <div class="check-list" id="eplist"></div>
      </details>
      <label style="display:flex;gap:8px;align-items:center;font-weight:normal;margin-top:10px"><input type="checkbox" id="eBonus" style="width:auto" ${wasBonus ? 'checked' : ''}> ⭐ Valor exclusivo (bônus de modelo especial)</label>
      <div id="eBonusBox" style="display:${wasBonus ? 'block' : 'none'}">
        <label>Comissão exclusiva por vendedora (R$) *</label>
        <input id="eBonusVal" type="number" min="0.01" max="1000" step="0.01" placeholder="Ex: 50,00" value="${wasBonusReais}">
      </div>
      <div class="card" id="ePreview" style="margin-top:10px;background:var(--brand-soft)"></div>
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Salvar alterações</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  const eBonusCents = () => ($('#eBonus').checked ? parseBonusReais($('#eBonusVal').value) : null);
  const eStoreName = () => {
    const opt = $('#eStore').selectedOptions?.[0];
    return opt ? opt.textContent.trim() : 'Sede';
  };
  const refreshEditPreview = () => {
    const pids = $$('#eplist .check.on').map((c) => Number(c.dataset.id));
    const pv = previewCommission(sellers, pids, eBonusCents(), eStoreName());
    $('#ePreview').innerHTML = !pv
      ? '<p class="muted" style="margin:0;font-size:13px">Selecione as participantes para ver a comissão.</p>'
      : `<p style="margin:0;font-size:13px">💰 Comissão: <b>${fmtBRL(pv.each)} cada</b> <span class="muted">(${pv.isBonus ? 'bônus exclusivo' : 'base ' + fmtBRL(pv.base) + ' • ' + esc(eStoreName())} • ${pv.count} participante${pv.count > 1 ? 's' : ''})</span></p>`;
  };
  $('#eStore').onchange = () => { loadEligibleE(); refreshEditPreview(); };
  $('#eDate').onchange = () => loadEligibleE();
  const eplistChip = (s, on) => `<div class="check${on ? ' on' : ''}" data-id="${s.id}" data-name="${esc(s.name)}" data-sector="${esc(s.sector || 'online')}">${esc(s.name)} ${sectorTag(s.sector)}${s.visitor || (s.store_name && s.store_name !== 'Sede') ? ` ${storeTag(s.store_name || 'Sede')}` : ''}</div>`;
  const renderEplist = (list) => {
    const keep = new Set([...$$('#eplist .check.on').map((c) => Number(c.dataset.id)), ...selIds]);
    const pinned = sellers.filter((s) => selIds.includes(Number(s.id)) && !list.some((x) => Number(x.id) === Number(s.id)));
    const vis = [...pinned, ...list].filter((s) => s.active !== false || selIds.includes(Number(s.id)));
    $('#eplist').innerHTML = vis.length
      ? vis.map((s) => eplistChip(s, keep.has(Number(s.id)))).join('')
      : '<div class="empty">Ninguém elegível (sem nativas nem ponto nesta data).</div>';
    syncTrayE();
  };
  const syncTrayE = () => {
    const sel = $$('#eplist .check.on').map((x) => x.dataset.name || x.textContent.trim());
    $('#eTraySum').textContent = sel.length ? sel.join(', ') : 'Selecionar participantes…';
    refreshEditPreview();
  };
  // gerente: só nativas da loja + visitantes com ponto lá na data (admin vê todas);
  // quem já está na venda continua selecionável mesmo se sair do filtro
  const loadEligibleE = async () => {
    if (me.role !== 'manager') { renderEplist(sellers); return; }
    try {
      const { sellers: elig } = await api(`/api/sellers/eligible?store_id=${$('#eStore').value}&date=${$('#eDate').value || sale.sale_date}`);
      renderEplist(elig);
    } catch (e) { toast(e.message || 'Falha ao carregar elegíveis.', 'err'); renderEplist(sellers.filter((s) => Number(s.store_id) === Number(me.store_id))); }
  };
  $('#eBonus').onchange = () => { $('#eBonusBox').style.display = $('#eBonus').checked ? 'block' : 'none'; refreshEditPreview(); };
  $('#eBonusVal').oninput = refreshEditPreview;
  $('#eplist').onclick = (e) => {
    const c = e.target.closest('.check'); if (!c) return;
    c.classList.toggle('on');
    if ($$('#eplist .check.on').length > 4) { c.classList.remove('on'); toast('Máximo de 4 participantes.', 'err'); }
    syncTrayE();
  };
  loadEligibleE();
  $('#fEditSale').onsubmit = async (e) => {
    e.preventDefault();
    const pids = $$('#eplist .check.on').map((c) => Number(c.dataset.id));
    if (!pids.length) return toast('Selecione ao menos 1 participante.', 'err');
    const isBonus = $('#eBonus').checked;
    if (isBonus && eBonusCents() == null) return toast('Informe o valor do bônus.', 'err');
    try {
      await api(`/api/sales/${sale.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          customer_name: $('#eClient').value.trim(),
          product: $('#eProduct').value.trim(),
          color: $('#eColor').value.trim(),
          channel: $('#eChannel').value,
          traffic_source: $('#eTraffic').value || 'organico',
          sale_date: $('#eDate').value || sale.sale_date,
          store_id: Number($('#eStore').value),
          participant_ids: pids,
          is_bonus: isBonus,
          bonus_value: isBonus ? Number(String($('#eBonusVal').value).replace(',', '.')) : undefined,
        }),
      });
      closeModal(); toast('Venda atualizada!'); if (onSaved) onSaved();
    } catch (err) { toast(err.message, 'err'); }
  };
}

const storeTag = (name) => !name || name === 'Sede'
  ? `<span class="chip wa" style="font-size:10px;padding:1px 8px">Sede</span>`
  : `<span class="chip lime" style="font-size:10px;padding:1px 8px">${esc(name)}</span>`;

// ---------- ADMIN ----------
async function viewAdmin(app) {
  const isManager = store.user?.role === 'manager';
  if (isManager) adminStore = String(store.user.store_id || '');
  let stores = [];
  try { stores = (await api('/api/stores')).stores; } catch {}
  app.innerHTML = `
    <div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:4px 0">Visão geral${isManager ? ` <span class="muted" style="font-size:13px">• ${esc(store.user.store_name || '')}</span>` : ''}</h2><div class="row"><a class="btn" href="#/admin/ponto" style="text-decoration:none">🕒 Ponto</a>${isManager ? '' : '<a class="btn" href="#/admin/comissoes" style="text-decoration:none">💰 Comissões</a>'}</div></div>
    <div id="kpiWrap"><div class="card"><p class="muted">Carregando…</p></div></div>
    ${periodPills(adminPeriod.key)}
    <div id="customRow" style="display:${adminPeriod.key === 'custom' ? 'block' : 'none'}" class="card">
      <div class="row"><div style="flex:1"><label>De</label><input type="date" id="fFrom" value="${adminPeriod.from || ''}"></div>
      <div style="flex:1"><label>Até</label><input type="date" id="fTo" value="${adminPeriod.to || ''}"></div></div>
      <div style="height:10px"></div><button class="btn btn-primary" id="applyCustom">Aplicar</button>
    </div>
    <div class="row" style="margin:10px 0">
      <div style="flex:1;min-width:0"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Vendedores:</span><select id="fSeller" style="width:100%"><option value="">Todos os vendedores</option></select></div>
      <div style="flex:1;min-width:0"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Setor da vendedora:</span><select id="fSector" style="width:100%"><option value="">Todos</option><option value="online" ${adminSector === 'online' ? 'selected' : ''}>Online</option><option value="presencial" ${adminSector === 'presencial' ? 'selected' : ''}>Presencial</option></select></div>
      ${isManager ? '' : `<div style="flex:1;min-width:0"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Empresa:</span><select id="fStore" style="width:100%"><option value="">Todas</option>${stores.map((s) => `<option value="${s.id}" ${String(adminStore) === String(s.id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>`}
    </div>
    <div id="rankWrap"></div>
    <div id="salesWrap" style="margin-top:6px"></div>`;
  const fStoreEl = $('#fStore');
  if (fStoreEl) fStoreEl.onchange = () => {
    const hadSeller = !!adminSeller;
    adminStore = fStoreEl.value;
    adminSeller = '';
    route();
    if (hadSeller) toast('Filtro de vendedora limpo ao trocar a empresa.');
  };
  bindPeriodPills((p) => {
    if (p.key === 'custom') { adminPeriod = { key: 'custom', from: adminPeriod.from, to: adminPeriod.to }; route(); return; }
    adminPeriod = p; route();
  });
  $('#applyCustom')?.addEventListener('click', () => {
    adminPeriod = { key: 'custom', from: $('#fFrom').value, to: $('#fTo').value, label: 'Personalizado' };
    loadAdminBody();
  });

  const sellersRes = await api(`/api/sellers${adminSector ? `?sector=${adminSector}` : ''}`);
  const sellers = adminStore ? sellersRes.sellers.filter((s) => String(s.store_id) === String(adminStore)) : sellersRes.sellers;
  const sel = $('#fSeller');
  sel.innerHTML = `<option value="">Todos os vendedores</option>` + sellers.map((s) => `<option value="${s.id}" ${String(adminSeller) === String(s.id) ? 'selected' : ''}>${esc(s.name)} (${sectorLabel(s.sector)})</option>`).join('');
  sel.onchange = () => { adminSeller = sel.value; loadAdminBody(); };
  $('#fSector').onchange = (e) => {
    const hadSeller = !!adminSeller;
    adminSector = e.target.value;
    adminSeller = '';
    route();
    if (hadSeller) toast('Filtro de vendedora limpo ao trocar o setor.');
  };
  await loadAdminBody();

  async function loadAdminBody() {
    const { from, to } = adminPeriod;
    const qs = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
    const sectorQs = adminSector ? `&sector=${adminSector}` : '';
    const storeQs = adminStore ? `&store_id=${adminStore}` : '';
    const kpi = $('#kpiWrap');
    const rank = $('#rankWrap');
    const salesBox = $('#salesWrap');
    const [summary, ranking] = await Promise.all([
      api(`/api/stats/summary?${qs}${adminSeller ? `&seller_id=${adminSeller}` : sectorQs + storeQs}`),
      api(`/api/stats/ranking?${qs}${sectorQs}${storeQs}`),
    ]);
    const filtered = adminSeller ? ranking.ranking.filter((r) => String(r.seller_id) === String(adminSeller)) : ranking.ranking;
    const withChannel = filtered;
    const sellerName = adminSeller ? ((sellers.find((s) => String(s.id) === String(adminSeller)) || {}).name || '') : '';
    const storeName = adminStore ? ((stores.find((s) => String(s.id) === String(adminStore)) || {}).name || '') : '';
    const activeFilters = [
      adminSeller ? `Vendedora: ${sellerName}` : 'Vendedoras: todas',
      `Setor: ${adminSector ? sectorLabel(adminSector) : 'todos'}`,
      ...(isManager ? [] : [`Empresa: ${storeName || 'todas'}`]),
    ].join(' • ');
    kpi.innerHTML = `
      <p class="muted" style="margin:12px 0 2px">${esc(adminPeriod.label || '')} • ${from ? fmtDateBR(from) : '…'} a ${to ? fmtDateBR(to) : '…'}</p>
      <p class="muted" style="margin:0 0 10px;font-size:12px">Filtros: ${esc(activeFilters)}</p>
      ${kpiCards(summary, '', !adminSeller)}
    `;
    const rankRow = (r, i) => `<tr>
      <td>${i + 1}</td>
          <td><a href="#/admin/vendedora/${r.seller_id}" style="text-decoration:none"><span class="row rank-seller-row" style="align-items:center;gap:8px;flex-wrap:nowrap"><span class="ava sm">${r.avatar_url ? `<img src="${r.avatar_url}" alt="">` : esc((r.name || '?')[0].toUpperCase())}</span><span class="rank-seller"><b>${esc(r.name)}</b> ${sectorTag(r.sector)} ${storeTag(r.store_name)}</span></span></a></td>
      <td class="mono num">${fmtInt(r.calls)}</td><td class="mono num"><b>${fmtV(r.sales)}</b></td>
    </tr>`;
    const rankHead = '<table class="rank-table"><colgroup><col class="c-pos"><col class="c-seller"><col class="c-num"><col class="c-num"></colgroup><thead><tr><th>#</th><th>Vendedora</th><th class="num">Chamadas</th><th class="num">Vendas</th></tr></thead><tbody>';
    const first5 = withChannel.slice(0, 5).map(rankRow).join('');
    const restRank = withChannel.slice(5);
    rank.innerHTML = `
      <h3 class="section-title">Ranking</h3>
      ${withChannel.length ? `
      <div class="card rank-card" style="padding:0;overflow:hidden">
        ${rankHead}${first5}</tbody>${restRank.length ? `<tbody data-rest style="display:none">${restRank.map((r, k) => rankRow(r, k + 5)).join('')}</tbody>` : ''}
        </table>
        ${restRank.length ? `<div style="padding:10px"><button class="btn btn-ghost btn-big" data-more>Ver mais (${restRank.length})</button></div>` : ''}
      </div>` : '<div class="card empty">Não há dados neste período.</div>'}
    `;
    bindCompactList(rank);
    // breve histórico de vendas (até 5) abaixo do ranking — Ver mais abre a aba de vendas
    if (salesBox) {
      salesBox.innerHTML = `<h3 class="section-title">Últimas vendas</h3><div class="card"><p class="muted">Carregando…</p></div>`;
      try {
        const salesQs = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}), ...(adminSeller ? { seller_id: adminSeller } : {}), ...(adminStore ? { store_id: adminStore } : {}) });
        const { sales } = await api(`/api/sales?${salesQs}`);
        const recent = (sales || []).slice(0, 5);
        salesBox.innerHTML = `
          <h3 class="section-title">Últimas vendas</h3>
          ${recent.length ? `<div class="card" style="padding:8px;display:flex;flex-direction:column;gap:8px">${recent.map((s) => saleCard(s)).join('')}
            <a class="btn btn-ghost btn-big" href="#/admin/vendas" style="text-decoration:none;text-align:center">Ver mais</a>
          </div>` : '<div class="card empty">Nenhuma venda neste período.</div>'}
        `;
      } catch {
        salesBox.innerHTML = `<h3 class="section-title">Últimas vendas</h3><div class="card empty">Não foi possível carregar as vendas. <a href="#/admin/vendas">Ver mais</a></div>`;
      }
    }
  }
}

async function viewArchive(app) {
  app.innerHTML = `
    <a href="#/admin" class="muted" style="font-size:13px">← Voltar</a>
    <h2 style="margin:6px 0">Arquivo 🗃️</h2>
    <p class="muted" style="font-size:13px">Vendas com +90 dias, só leitura.</p>
    <div class="card"><label>Buscar</label><input id="aQ" placeholder="Cliente, produto…">
    <div style="height:10px"></div><button class="btn btn-primary" id="aGo">Buscar</button></div>
    <div id="aList" style="margin-top:12px"><div class="card"><p class="muted">Carregando…</p></div></div>`;
  const load = async () => {
    const q = $('#aQ').value.trim();
    try {
      const { sales } = await api(`/api/maintenance/archive${q ? `?q=${encodeURIComponent(q)}` : ''}`);
      $('#aList').innerHTML = sales.length
        ? compactListHTML(sales, (s) => {
          const parts = (s.participants || []).map((p) => `${esc(p.seller_name)} → ${fmtV(p.credit)}`).join(' · ');
          return `<div class="sale-card" style="padding:10px 12px">
            <div class="row" style="justify-content:space-between;align-items:center">
              <b>${esc(s.customer_name)}</b><span class="muted mono" style="font-size:12px">${fmtDateBR(s.sale_date)}</span>
            </div>
            <div class="muted" style="font-size:12.5px;margin-top:2px">${esc(s.product)} • ${esc(s.color)} • ${esc(normalizeChannel(s.channel))} • 👥 ${parts}</div>
          </div>`;
        }, 10)
        : '<div class="card empty">Nada no arquivo.</div>';
      bindCompactList($('#aList'));
    } catch (e) { $('#aList').innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
  };
  $('#aGo').onclick = load;
  let deb = null;
  $('#aQ').oninput = () => { clearTimeout(deb); deb = setTimeout(load, 400); };
  await load();
}

// menu do botão central: admin registra vendas/chamadas, vendedora só bate ponto
function modalEscolhaRegistro() {
  // gerente registra vendas (sem chamadas, sem comissões); vendedora só bate ponto
  if (store.user?.role === 'manager') {
    api('/api/sellers').then(({ sellers }) => {
      modalSale(sellers || [], [{ id: store.user.store_id, name: store.user.store_name || 'Minha loja' }]);
    }).catch((e) => toast(e.message, 'err'));
    return;
  }
  if (store.user?.role !== 'admin') {
    modalPonto(() => route());
    return;
  }
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">O que deseja registrar?</h3>
    <p class="muted" style="font-size:13px">Escolha uma opção abaixo.</p>
    <button class="btn btn-accent btn-big" id="chSale">🛵 Registrar venda</button>
    <div style="height:10px"></div>
    <button class="btn btn-primary btn-big" id="chCalls">📞 Registrar chamadas</button>
    <button class="btn btn-ghost btn-big" id="cancel">Cancelar</button>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#chSale').onclick = async () => {
    try {
      const [{ sellers }, { stores }] = await Promise.all([api('/api/sellers'), api('/api/stores')]);
      modalSale(sellers, stores);
    } catch (e) { toast(e.message, 'err'); }
  };
  $('#chCalls').onclick = () => modalCallsAdmin();
}

function modalCallsAdmin() {
  if (store.user?.role !== 'admin') { toast('Apenas o administrador pode registrar chamadas.', 'err'); return; }
  api('/api/sellers').then(({ sellers }) => {
    $('#modalRoot').innerHTML = `
    <div class="modal-bg" id="mbg"><div class="modal">
      <h3 style="margin:0">Registrar chamadas</h3>
      <form id="fCallsA">
        <label>Vendedora</label><select id="cSeller">${sellers.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
        <label>Data</label><input type="date" id="cDate" value="${todayISO()}" max="${todayISO()}">
        <label>Quantidade</label><input type="number" id="cQty" min="1" max="2000" required>
        <div style="height:12px"></div>
        <button class="btn btn-primary btn-big" type="submit">Registrar</button>
        <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
      </form>
    </div></div>`;
  $('#cancel').onclick = closeModal;
    $('#fCallsA').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/calls', { method: 'POST', body: JSON.stringify({ seller_id: Number($('#cSeller').value), date: $('#cDate').value, quantity: Number($('#cQty').value) }) });
        closeModal(); toast('Chamadas registradas!'); route();
      } catch (err) { toast(err.message, 'err'); }
    };
  });
}

async function viewAllSales(app) {
  const isManager = store.user?.role === 'manager';
  let stores = [];
  try { stores = (await api('/api/stores')).stores; } catch {}
  app.innerHTML = `<h2 style="margin:4px 0">Vendas${isManager ? ` <span class="muted" style="font-size:13px">• ${esc(store.user.store_name || '')}</span>` : ''}</h2>
    <div class="card">
      <div class="row" style="flex-wrap:wrap;align-items:end;gap:8px">
        <div style="flex:1;min-width:120px"><label>Buscar</label><input id="q" placeholder="Cliente, produto, cor…"></div>
        <div style="flex:0 0 142px"><label>Data</label><input type="date" id="saleDate" max="${todayISO()}" value="${salesPeriod.key === 'date' ? esc(salesPeriod.from || '') : ''}"></div>
      </div>
      <div style="margin-top:10px">${periodPills(salesPeriod.key)}</div>
      <div id="saleCustomRow" style="display:${salesPeriod.key === 'custom' ? 'block' : 'none'};margin-top:10px">
        <div class="row"><div style="flex:1"><label>De</label><input type="date" id="saleFrom" value="${salesPeriod.key === 'custom' ? esc(salesPeriod.from || '') : ''}"></div>
        <div style="flex:1"><label>Até</label><input type="date" id="saleTo" value="${salesPeriod.key === 'custom' ? esc(salesPeriod.to || '') : ''}"></div></div>
      </div>
      <div class="row" style="margin-top:10px;flex-wrap:wrap;align-items:center;gap:8px">
        <select id="fSellerSales" style="flex:1;min-width:140px"><option value="">Todas as vendedoras</option></select>
        ${isManager ? '' : `<select id="fStoreSales" style="flex:1;min-width:140px"><option value="">Todas as lojas</option>${stores.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>`}
        <select id="ch" style="flex:1;min-width:130px"><option value="">Todos os canais</option><option value="WhatsApp">WhatsApp</option><option value="CRM">CRM</option><option value="Online">Online</option><option value="Presencial">Presencial</option></select>
        <select id="fTrafficSales" style="flex:1;min-width:130px"><option value="">Todo tráfego</option><option value="organico">🌱 Orgânico</option><option value="anuncios">📢 Anúncios</option></select>
        <button class="btn btn-primary" id="go">Filtrar</button>
      </div>
    </div>
    <div id="saleTotal" class="muted" style="margin:12px 4px 0;font-size:13px"></div>
    <div id="list" style="margin-top:12px"><div class="card"><p class="muted">Carregando…</p></div></div>`;
  try {
    const { sellers } = await api('/api/sellers');
    $('#fSellerSales').innerHTML = `<option value="">Todas as vendedoras</option>` + sellers.map((s) => `<option value="${s.id}" ${String(adminSeller) === String(s.id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  } catch {}
  const load = async () => {
    const sid = $('#fSellerSales').value || '';
    const stid = $('#fStoreSales')?.value || '';
    const pFrom = salesPeriod.from || '';
    const pTo = salesPeriod.to || '';
    const qs = new URLSearchParams({ ...(pFrom ? { from: pFrom } : {}), ...(pTo ? { to: pTo } : {}), ...(sid ? { seller_id: sid } : {}), ...(stid ? { store_id: stid } : {}), ...($('#ch').value ? { channel: $('#ch').value } : {}), ...($('#fTrafficSales')?.value ? { traffic_source: $('#fTrafficSales').value } : {}), ...($('#q').value ? { q: $('#q').value } : {}) });
    const { sales } = await api(`/api/sales?${qs}`);
    const totalEl = $('#saleTotal');
    if (totalEl) {
      const total = sales.reduce((a, s) => a + (s.participants || [])
        .filter((p) => !sid || String(p.seller_id) === String(sid))
        .reduce((x, p) => x + Number(p.credit || 0), 0), 0);
      totalEl.textContent = `Total de ${fmtV(total)} vendas (${fmtInt(sales.length)} registro(s)).`;
    }
    $('#list').innerHTML = sales.length
      ? compactListHTML(sales, (s) => saleCard(s, `<button class="btn btn-ghost" style="font-size:12px;padding:6px 10px" data-edit="${s.id}">Editar</button> <button class="btn btn-ghost btn-del" style="font-size:12px;padding:6px 10px" data-del="${s.id}">Cancelar</button>`), 8)
      : '<div class="card empty">Não há vendas registradas neste período.</div>';
    bindCompactList($('#list'));
    $$('#list [data-del]').forEach((b) => (b.onclick = () => {
      const sale = sales.find((x) => String(x.id) === String(b.dataset.del));
      if (!sale) return;
      modalCancelSale(sale, load);
    }));
    $$('#list [data-edit]').forEach((b) => (b.onclick = async () => {
      const sale = sales.find((x) => String(x.id) === String(b.dataset.edit));
      if (!sale) return;
      try {
        const [{ sellers }, { stores }] = await Promise.all([api('/api/sellers'), api('/api/stores')]);
        modalEditSale(sale, sellers, stores, load);
      } catch (e) { toast(e.message, 'err'); }
    }));
  };
  $('#go').onclick = load;
  $('#fSellerSales').onchange = load;
  $('#ch').onchange = load;
  const ftSales = $('#fTrafficSales');
  if (ftSales) ftSales.onchange = load;
  const fsSales = $('#fStoreSales');
  if (fsSales) fsSales.onchange = load;
  // datas: dia específico, atalhos (Hoje/Ontem/Semana/Mês) ou De/Até
  const syncPeriodUI = () => {
    $$('#periodPills button').forEach((b) => b.classList.toggle('active', b.dataset.k === salesPeriod.key));
    const cr = $('#saleCustomRow');
    if (cr) cr.style.display = salesPeriod.key === 'custom' ? 'block' : 'none';
  };
  $('#periodPills').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.k;
    salesPrevPeriod = null;
    const d = $('#saleDate');
    if (d) d.value = '';
    const f = $('#saleFrom'), t = $('#saleTo');
    if (k === 'custom') {
      if (f) f.value = salesPeriod.from || '';
      if (t) t.value = salesPeriod.to || '';
      salesPeriod = { key: 'custom', from: (f && f.value) || '', to: (t && t.value) || '' };
    } else {
      salesPeriod = { key: k, ...PERIODS[k]() };
    }
    syncPeriodUI();
    load();
  };
  $('#saleDate').onchange = () => {
    const d = $('#saleDate').value;
    if (d) {
      if (salesPeriod.key !== 'date') salesPrevPeriod = salesPeriod;
      salesPeriod = { key: 'date', from: d, to: d };
      const f = $('#saleFrom'), t = $('#saleTo');
      if (f) f.value = '';
      if (t) t.value = '';
    } else {
      salesPeriod = salesPrevPeriod || { key: 'mes', ...PERIODS.mes() };
      salesPrevPeriod = null;
    }
    syncPeriodUI();
    load();
  };
  ['#saleFrom', '#saleTo'].forEach((sel) => {
    const el = $(sel);
    if (el) el.onchange = () => {
      salesPeriod = { key: 'custom', from: $('#saleFrom').value, to: $('#saleTo').value };
      const d = $('#saleDate');
      if (d) d.value = '';
      syncPeriodUI();
      load();
    };
  });
  await load();
}

// lista compacta com "Ver mais" inline (reutilizável em todas as listas)
function compactListHTML(items, renderFn, initial = 5) {
  const shown = items.slice(0, initial).map((it, k) => renderFn(it, k)).join('');
  const rest = items.length - initial;
  if (rest <= 0) return shown;
  return `${shown}<div data-rest style="display:none">${items.slice(initial).map((it, k) => renderFn(it, k + initial)).join('')}</div>
    <button class="btn btn-ghost btn-big" data-more>Ver mais (${rest})</button>`;
}
function bindCompactList(box) {
  if (!box) return;
  const rests = [...box.querySelectorAll('[data-rest]')];
  const btns = [...box.querySelectorAll('[data-more]')];
  btns.forEach((btn, i) => {
    if (btn._bound) return;
    btn._bound = true;
    // o botão pode estar logo após o [data-rest] ou dentro de um wrapper (caso Equipe)
    let rest = null;
    const prev = btn.previousElementSibling;
    if (prev && prev.hasAttribute && prev.hasAttribute('data-rest')) rest = prev;
    else if (btn.parentElement && btn.parentElement.previousElementSibling && btn.parentElement.previousElementSibling.hasAttribute && btn.parentElement.previousElementSibling.hasAttribute('data-rest')) rest = btn.parentElement.previousElementSibling;
    else rest = rests[i] || rests[0];
    if (!rest) return;
    const total = rest.children.length;
    btn.onclick = (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      const isHidden = rest.style.display === 'none';
      const isTbody = rest.tagName === 'TBODY';
      rest.style.display = isHidden ? (isTbody ? 'table-row-group' : 'block') : 'none';
      btn.textContent = isHidden ? 'Ver menos' : `Ver mais (${total})`;
    };
  });
}

let pontoTab = 'dia';
// ---------- PONTO (admin): abas Dia / Extras / Escala Dom / Feriados / QR-Loja ----------
// permissão de editar horários do ponto: admin (matriz) sempre; gerente só com a
// permissão da loja ligada (Equipe → Lojas filiais). Vendedora/funcionário nunca.
function canEditPonto() {
  const u = store.user;
  if (!u) return false;
  if (u.role === 'admin') return true;
  return !!(u.store_perms && u.store_perms.edit_ponto);
}
async function viewPonto(app) {
  const t = todayISO();
  app.innerHTML = `
    <a href="#/admin" class="muted" style="font-size:13px">← Voltar</a>
    <h2 style="margin:6px 0">Ponto 🕒</h2>
    <div class="mini-pills" id="pontoTabs">
      <button data-tab="dia" class="${pontoTab === 'dia' ? 'on' : ''}">Dia</button>
      <button data-tab="extras" class="${pontoTab === 'extras' ? 'on' : ''}">Extras</button>
      <button data-tab="folgas" class="${pontoTab === 'folgas' ? 'on' : ''}">Folgas</button>
      <button data-tab="feriados" class="${pontoTab === 'feriados' ? 'on' : ''}">Feriados</button>
      <button data-tab="loja" class="${pontoTab === 'loja' ? 'on' : ''}">QR / Loja</button>
    </div>
    <div id="pontoBody" style="margin-top:12px"></div>
    <div class="foot">Desenvolvido pela Wisionarium</div>`;
  const body = $('#pontoBody');
  const showTab = async (tab) => {
    pontoTab = tab;
    $$('#pontoTabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
    if (tab === 'dia') return tabPontoDia(body, t);
    if (tab === 'extras') return tabPontoExtras(body, t);
    if (tab === 'folgas') return tabPontoFolgas(body);
    if (tab === 'feriados') return tabPontoFeriados(body);
    return tabPontoLoja(body);
  };
  $('#pontoTabs').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    showTab(b.dataset.tab);
  };
  await showTab(pontoTab);
}

// Nova/renomear loja (admin). QR é gerado sozinho; localização ajusta depois no cartão.
function modalStore(s, reload) {
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">${s ? `Renomear — ${esc(s.name)}` : 'Nova loja'}</h3>
    <form id="fStoreForm">
      <label>Nome da loja *</label><input id="stName" maxlength="60" required placeholder="Ex: Filial Centro" value="${esc(s?.name || '')}">
      ${s ? '' : '<p class="muted" style="font-size:12px">QR e localização são configurados em seguida, no cartão da loja.</p>'}
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Salvar</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#fStoreForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const body = JSON.stringify({ name: $('#stName').value });
      if (s) await api(`/api/stores/${s.id}`, { method: 'PUT', body });
      else await api('/api/stores', { method: 'POST', body });
      closeModal(); toast('Loja salva!'); if (reload) reload();
    } catch (err) { toast(err.message, 'err'); }
  };
}

async function tabPontoLoja(body) {
  body.innerHTML = `<div id="qrBox"><p class="muted">Carregando lojas…</p></div>`;
  const isAdmin = store.user?.role === 'admin';
  try {
    const { stores } = await api('/api/stores/qr');
    if (!stores.length) {
      $('#qrBox').innerHTML = `${isAdmin ? `<div class="card" style="margin-bottom:12px"><button class="btn btn-primary btn-big" id="stAdd" style="width:100%">+ Nova loja</button></div>` : ''}<div class="card empty">Nenhuma loja cadastrada.</div>`;
      const stAdd0 = $('#stAdd');
      if (stAdd0) stAdd0.onclick = () => modalStore(null, () => tabPontoLoja(body));
      return;
    }
    $('#qrBox').innerHTML = `
      ${isAdmin ? `<div class="card" style="margin-bottom:12px"><button class="btn btn-primary btn-big" id="stAdd" style="width:100%">+ Nova loja</button></div>` : ''}
      ${stores.map((s) => `
      <div class="card" style="margin-bottom:12px">
        <div class="row" style="align-items:center;flex-wrap:nowrap">
          <img src="${s.qrImage}" alt="QR ${esc(s.name)}" style="width:96px;height:96px;border-radius:12px">
          <div style="flex:1"><b>${esc(s.name)}</b>${s.is_main ? ' <span class="chip lime" style="font-size:10px">Matriz</span>' : ''}
            <div class="mono" style="font-weight:800;letter-spacing:.06em">${esc(s.qr_code)}</div>
            <span class="muted" style="font-size:12px">${s.lat != null && s.lng != null ? `📍 Local definido ✓ • raio ${s.radius_m}m` : '📍 Local ainda não definido'}</span>
          </div>
        </div>
        ${s.lat != null && s.lng != null ? `<div style="margin-top:6px;font-size:13px"><span class="mono">${Number(s.lat).toFixed(6)}, ${Number(s.lng).toFixed(6)}</span> • <a href="https://maps.google.com/?q=${s.lat},${s.lng}" target="_blank" rel="noopener">Ver no mapa</a></div>` : ''}
        <div class="row" style="margin-top:10px">
          <button class="btn" data-printqr="${s.id}">🖨️ Imprimir QR</button>
          <button class="btn btn-ghost" data-geostore="${s.id}">📍 Ajustar localização</button>
          ${isAdmin ? `<button class="btn btn-ghost" data-rename="${s.id}">Renomear</button>
          <button class="btn btn-ghost" data-storedel="${s.id}" title="Excluir loja">🗑️</button>` : ''}
        </div>
        <div id="geo-${s.id}" style="margin-top:8px"></div>
      </div>`).join('')}`;
    const stAdd = $('#stAdd');
    if (stAdd) stAdd.onclick = () => modalStore(null, () => tabPontoLoja(body));
    const byId = Object.fromEntries(stores.map((s) => [s.id, s]));
    $('#qrBox').onclick = async (e) => {
      const pr = e.target.closest('[data-printqr]');
      if (pr) {
        const s = byId[pr.dataset.printqr];
        const w = window.open('', '_blank');
        w.document.write(`<html><head><title>QR Ponto — ${esc(s.name)}</title></head><body style="text-align:center;font-family:sans-serif;padding:40px"><h1>${esc(s.name)} — Ponto</h1><img src="${s.qrImage}" style="width:320px;height:320px"><h2 style="letter-spacing:.1em">${esc(s.qr_code)}</h2><p>Escaneie ao chegar e ao sair. A localização é verificada (raio ${s.radius_m}m).</p><script>onload=()=>{print();}<\/script></body></html>`);
        w.document.close();
        return;
      }
      const rn = e.target.closest('[data-rename]');
      if (rn) { modalStore(byId[rn.dataset.rename], () => tabPontoLoja(body)); return; }
      const sd = e.target.closest('[data-storedel]');
      if (sd) {
        const s = byId[sd.dataset.storedel];
        if (!s) return;
        if (!confirm(`Excluir a loja ${s.name}?\n\nSó é possível sem gente, pontos nem vendas vinculados.`)) return;
        try { await api(`/api/stores/${s.id}`, { method: 'DELETE' }); toast('Loja excluída!'); tabPontoLoja(body); }
        catch (err) { toast(err.message, 'err'); }
        return;
      }
      const gs = e.target.closest('[data-geostore]');
      if (gs) {
        const s = byId[gs.dataset.geostore];
        const box = $(`#geo-${s.id}`);
        box.innerHTML = `
          <div class="card" style="background:var(--brand-soft);margin:0">
            <b style="font-size:13px">1) GPS aqui na loja</b><br>
            <span class="muted" style="font-size:12px">Fique na entrada, com céu visível.</span>
            <div style="height:6px"></div>
            <button class="btn" data-geogps="${s.id}">Usar minha posição</button>
            <div id="geogps-${s.id}" style="margin-top:6px;font-size:13px"></div>
            <div style="height:10px"></div>
            <b style="font-size:13px">2) Buscar pelo CEP</b>
            <div class="row" style="flex-wrap:nowrap;margin-top:4px">
              <input id="geocz-${s.id}" inputmode="numeric" placeholder="Ex: 25900-000" style="flex:1">
              <button class="btn" data-geosearch="${s.id}">Buscar</button>
            </div>
            <div id="geores-${s.id}" style="margin-top:6px;font-size:13px"></div>
            <div style="height:10px"></div>
            <b style="font-size:13px">3) Manual — cole do Google Maps</b><br>
            <span class="muted" style="font-size:12px">No Maps: segure o dedo na porta da loja → Compartilhar → copie as coordenadas.</span>
            <div class="row" style="margin-top:4px">
              <div style="flex:1"><input id="geolat-${s.id}" inputmode="decimal" placeholder="Latitude"></div>
              <div style="flex:1"><input id="geolng-${s.id}" inputmode="decimal" placeholder="Longitude"></div>
              <div style="flex:0 1 90px"><input id="georad-${s.id}" type="number" min="30" max="2000" value="${s.radius_m ?? 200}" title="Raio (m)"></div>
            </div>
            <div style="height:6px"></div>
            <button class="btn btn-accent" data-geosave="${s.id}">Salvar localização</button>
          </div>`;
        return;
      }
      const gps = e.target.closest('[data-geogps]');
      if (gps) {
        const s = byId[gps.dataset.geogps];
        const out = $(`#geogps-${s.id}`);
        out.innerHTML = `<span class="muted">Obtendo posição…</span>`;
        try {
          const pos = await getGeo();
          const acc = Math.round(pos.coords.accuracy || 0);
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          out.innerHTML = `📍 <span class="mono">${lat}, ${lng}</span> <span class="muted">(precisão ±${acc}m)</span><br>
            ${acc > 150 ? `<b style="color:var(--red)">Sinal fraco — saia para a calçada e tente de novo antes de salvar.</b><br>` : `<span style="color:var(--brand)">Sinal bom ✓</span><br>`}
            <a href="https://maps.google.com/?q=${lat},${lng}" target="_blank" rel="noopener">Ver no mapa</a>
            <div style="height:6px"></div>
            <button class="btn btn-accent" data-geousesave="${s.id}" data-lat="${lat}" data-lng="${lng}">Salvar este ponto</button>`;
        } catch (err) { out.innerHTML = `<span style="color:var(--red)">${esc(err.message)}</span>`; }
        return;
      }
      const usesave = e.target.closest('[data-geousesave]');
      if (usesave) {
        const s = byId[usesave.dataset.geousesave];
        const radInput = $(`#georad-${s.id}`);
        const rad = radInput ? Number(radInput.value || s.radius_m || 200) : Number(s.radius_m ?? 200);
        try {
          await api(`/api/stores/${s.id}`, { method: 'PUT', body: JSON.stringify({ lat: Number(usesave.dataset.lat), lng: Number(usesave.dataset.lng), radius_m: rad }) });
          toast(`Localização da ${s.name} salva!`);
          tabPontoLoja(body);
        } catch (err) { toast(err.message, 'err'); }
        return;
      }
      const sch = e.target.closest('[data-geosearch]');
      if (sch) {
        const s = byId[sch.dataset.geosearch];
        const out = $(`#geores-${s.id}`);
        const cep = String($(`#geocz-${s.id}`).value || '').replace(/\D/g, '');
        if (cep.length !== 8) { out.innerHTML = `<span style="color:var(--red)">Digite os 8 números do CEP.</span>`; return; }
        out.innerHTML = `<span class="muted">Buscando CEP…</span>`;
        try {
          // 1) ViaCEP resolve o CEP para logradouro/bairro/cidade (o Nominatim sozinho
          // erra feio com só "postalcode" no BR); 2) geocodifica o endereço completo
          const vc = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
          if (vc.erro) { out.innerHTML = `<span style="color:var(--red)">CEP não encontrado. Confira o número ou use o modo manual.</span>`; return; }
          const q = [vc.logradouro, vc.bairro, `${vc.localidade} - ${vc.uf}`, 'Brasil'].filter(Boolean).join(', ');
          const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&countrycodes=br&q=${encodeURIComponent(q)}&limit=1`, { headers: { Accept: 'application/json' } });
          const j = await r.json();
          if (!j.length) { out.innerHTML = `<span style="color:var(--red)">Encontrei o endereço (${esc(q)}) mas não a coordenada. Cole do Google Maps no modo manual.</span>`; return; }
          const lat = Number(Number(j[0].lat).toFixed(6));
          const lng = Number(Number(j[0].lon).toFixed(6));
          out.innerHTML = `📍 ${esc([vc.logradouro, vc.bairro, `${vc.localidade}/${vc.uf}`].filter(Boolean).join(' • '))}<br>
            <span class="mono">${lat}, ${lng}</span> • <a href="https://maps.google.com/?q=${lat},${lng}" target="_blank" rel="noopener">Ver no mapa</a><br>
            <span class="muted" style="font-size:12px">Confira no mapa se é a porta da loja antes de salvar (CEP cobre a rua toda).</span>
            <div style="height:6px"></div>
            <button class="btn btn-accent" data-geousesave="${s.id}" data-lat="${lat}" data-lng="${lng}">Usar este ponto</button>`;
        } catch (err) { out.innerHTML = `<span style="color:var(--red)">Sem internet para buscar o CEP. Tente o GPS ou o modo manual.</span>`; }
        return;
      }
      const sv = e.target.closest('[data-geosave]');
      if (sv) {
        const s = byId[sv.dataset.geosave];
        const lat = Number(String($(`#geolat-${s.id}`).value || '').trim().replace(',', '.'));
        const lng = Number(String($(`#geolng-${s.id}`).value || '').trim().replace(',', '.'));
        const rad = Number($(`#georad-${s.id}`).value || s.radius_m || 200);
        if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
          toast('Coordenadas inválidas. Confira latitude (-90 a 90) e longitude (-180 a 180).', 'err');
          return;
        }
        // RJ fica em lat ~-23..-22 e lng ~-44..-41: fora disso quase sempre é lat/lng trocado
        // (o ponto cairia no "meio do mato" ou até no oceano)
        if (lat > 0 || lat < -24 || lat > -21 || lng > -40 || lng < -45) {
          if (!confirm(`Atenção: ${lat}, ${lng} parece fora do RJ (lat deve ser ~-22 e lng ~-43). Pode estar com latitude e longitude TROCADAS.\n\nSalvar mesmo assim?`)) return;
        }
        try {
          await api(`/api/stores/${s.id}`, { method: 'PUT', body: JSON.stringify({ lat, lng, radius_m: rad }) });
          toast(`Localização da ${s.name} salva!`);
          tabPontoLoja(body);
        } catch (err) { toast(err.message, 'err'); }
      }
    };
  } catch (e) { $('#qrBox').innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
}
  // dia
let pontoKind = '';
async function tabPontoDia(body, t) {
  const isManager = store.user?.role === 'manager';
  const canEdit = canEditPonto();
  let stores = [];
  // gerente não tem o seletor de loja (travado na dele) — e /api/stores é só-admin
  if (!isManager) {
    try { stores = (await api('/api/stores')).stores; } catch {}
  }
  body.innerHTML = `
    <div class="card">
      <div class="row" style="flex-wrap:nowrap;align-items:end">
        <div style="flex:1"><label>Data</label><input type="date" id="pDate" value="${t}" max="${t}"></div>
        ${isManager ? '' : `<div style="flex:1"><label>Loja</label><select id="pStore"><option value="">Todas</option>${stores.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>`}
        <button class="btn btn-primary" id="pGo">Ver dia</button>
      </div>
      <div class="mini-pills" id="pKind" style="margin-top:10px">
        <button data-k="" class="${!pontoKind ? 'on' : ''}">Todos</button>
        <button data-k="seller" class="${pontoKind === 'seller' ? 'on' : ''}">Vendedoras</button>
        <button data-k="staff" class="${pontoKind === 'staff' ? 'on' : ''}">Funcionários</button>
        <button data-k="driver" class="${pontoKind === 'driver' ? 'on' : ''}">Motoristas</button>
      </div>
      ${isManager && !canEdit ? '<p class="muted" style="font-size:12px;margin:8px 0 0">🔒 Edição de horários bloqueada para esta loja — somente visualização. Peça liberação ao admin (matriz).</p>' : ''}
      <div style="margin-top:10px"><input id="pSearch" placeholder="🔍 Buscar por nome…" autocomplete="off" style="width:100%"></div>
      <div id="pDay" style="margin-top:12px"><p class="muted">Carregando…</p></div>
    </div>`;
  $('#pKind').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    pontoKind = b.dataset.k;
    $$('#pKind button').forEach((x) => x.classList.toggle('on', x === b));
    loadDay();
  };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let allRows = [];
  let metaDay = null;
  let currentDate = t;
  const rowHTML = (r) => {
    const ava = `<span class="ava sm" data-ponto-user="${r.seller_id}" style="cursor:pointer">${r.avatar_url ? `<img src="${r.avatar_url}" alt="">` : esc((r.name || '?')[0].toUpperCase())}</span>`;
    const extra = r.punch && r.punch.extra_min > 0 ? ` <span class="chip lime">＋${esc(r.punch.extra_label)}</span>` : '';
    const swapped = r.punch?.swapped ? ` <span class="chip" style="font-size:10px;padding:1px 8px;background:#e0f2fe;color:#075985" title="Troca com ${fmtDayBR(r.punch.swap_with)}${r.punch.provisional ? ' (provisória)' : ''} — conta como dia normal">🔄 troca</span>` : '';
    const elsewhere = r.punch?.punch_store && r.punch.punch_store !== (r.store_name || 'Sede') ? ` ${storeTag(r.punch.punch_store)}` : '';
    const wd = weekdayShortBR(currentDate);
    return `
      <div class="sale-card" data-ponto-card="${r.seller_id}" style="cursor:pointer" title="Ver mês completo"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap">
        <span class="row" style="align-items:center;gap:8px;flex-wrap:nowrap">${ava}<span><b data-ponto-user="${r.seller_id}" style="cursor:pointer" title="Ver mês completo">${esc(r.name)}</b> ${r.role === 'driver' ? '<span class="chip" style="font-size:10px;padding:1px 8px;background:#e0f2fe;color:#0369a1">Motorista</span>' : r.role === 'staff' ? '<span class="chip" style="font-size:10px;padding:1px 8px">Funcionário</span>' : sectorTag(r.sector)}${r.custom_schedule ? ' <span class="chip" style="font-size:10px;padding:1px 8px" title="Carga horária especial (ver Equipe)">⏱ especial</span>' : ''}${elsewhere}<br>
        <span class="chip" style="font-size:10px;padding:1px 8px" title="${esc(fmtDateBRWeek(currentDate))}">${esc(wd)}</span>${r.punch.auto_closed ? ' <span class="chip" style="font-size:10px;padding:1px 8px" title="Saída lançada sozinha no fim do expediente (ponto esquecido)">🤖 auto</span>' : ''}${swapped}
        <span class="mono" style="font-size:15px;font-weight:800">${r.punch.in_hhmm || '—'} → ${r.punch.out_hhmm || '—'}</span></span></span>
        <span style="text-align:right">${extra}${canEdit ? `<br><button class="btn btn-ghost" style="font-size:12px;padding:4px 8px" data-fix="${r.punch.id}">corrigir</button>` : ''}</span>
      </div></div>`;
  };
  const absentHTML = (r) => `
    <div class="sale-card" data-ponto-card="${r.seller_id}" style="cursor:pointer" title="Ver mês completo"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap">
      <span><b data-ponto-user="${r.seller_id}" style="cursor:pointer" title="Ver mês completo">${esc(r.name)}</b> ${r.role === 'driver' ? '<span class="chip" style="font-size:10px;padding:1px 8px;background:#e0f2fe;color:#0369a1">Motorista</span>' : r.role === 'staff' ? '<span class="chip" style="font-size:10px;padding:1px 8px">Funcionário</span>' : sectorTag(r.sector)}</span>
      ${canEdit ? `<button class="btn" data-lancar="${r.seller_id}">Lançar ponto</button>` : ''}
    </div></div>`;
  const renderDayLists = () => {
    const box = $('#pDay');
    if (!box || !metaDay) return;
    const q = norm($('#pSearch')?.value || '');
    const filtered = q ? allRows.filter((r) => norm(r.name).includes(q)) : allRows;
    const present = filtered.filter((r) => r.punch);
    const absent = filtered.filter((r) => !r.punch);
    box._rows = allRows;
    if (!filtered.length) {
      box.innerHTML = q
        ? `<div class="card empty">Nenhum nome encontrado para “${esc($('#pSearch').value)}”.</div>`
        : `<div class="card empty">Nenhuma vendedora vinculada a esta loja ainda.<br><span class="muted" style="font-size:12px">O admin geral cadastra em Equipe → Nova pessoa → Vendedora → Loja.</span></div>`;
      return;
    }
    box.innerHTML = `
      <p class="muted" style="font-size:13px">📅 <b>${esc(fmtDateBRWeek(currentDate))}</b> • ✅ Presentes: <b>${present.length}</b> • ⬜ Ausentes: <b>${absent.length}</b>${q ? ` • 🔍 filtro: “${esc($('#pSearch').value)}”` : ''}</p>
      ${(() => {
        if (!metaDay.is_holiday) return '';
        const hs = (metaDay.holidays && metaDay.holidays.length ? metaDay.holidays : (metaDay.holiday ? [metaDay.holiday] : []));
        const parts = hs.map((h) => `${esc(h.label)}${Number(h.store_id) ? ` (${esc(h.store_name || 'loja')})` : ' (Todas)'}`).join(' • ');
        return `<p class="muted" style="font-size:13px">🎉 Feriado (${parts}) — padrão 5h${metaDay.auto_holiday ? ' • <span style="color:var(--brand)">detectado automaticamente 🤖</span>' : ''}</p>`;
      })()}
      ${present.length ? compactListHTML(present, rowHTML, 8) : (q ? '' : '<div class="card empty">Ninguém presente neste dia.</div>')}
      ${absent.length ? `<h3 class="section-title" style="font-size:15px">Ausentes (${absent.length})</h3>
        ${compactListHTML(absent, absentHTML, 8)}` : ''}`;
    bindCompactList(box);
  };
  const loadDay = async () => {
    const date = $('#pDate').value || t;
    currentDate = date;
    const stid = $('#pStore')?.value || '';
    const box = $('#pDay');
    box.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      const d = await api(`/api/ponto/dia?date=${date}${stid ? `&store_id=${stid}` : ''}${pontoKind ? `&kind=${pontoKind}` : ''}`);
      allRows = d.rows || [];
      metaDay = d;
      renderDayLists();
      box.onclick = (e) => {
        if (e.target.closest('[data-more]')) return;
        const fx = e.target.closest('[data-fix]');
        if (fx) {
          const row = (box._rows || []).flatMap((x) => x.punch ? [x.punch] : []).find((p) => String(p.id) === String(fx.dataset.fix));
          if (row) modalFixPonto(row, loadDay);
          return;
        }
        const lc = e.target.closest('[data-lancar]');
        if (lc) {
          const row = (box._rows || []).find((x) => String(x.seller_id) === String(lc.dataset.lancar));
          if (row) modalManualPonto(row.seller_id, row.name, currentDate, loadDay);
          return;
        }
        const un = e.target.closest('[data-ponto-user]');
        const card = e.target.closest('[data-ponto-card]');
        const target = un || card;
        if (target) {
          const sid = Number(un ? un.dataset.pontoUser : card.dataset.pontoCard);
          if (sid) openPontoUserPopup(sid, String(currentDate).slice(0, 7));
        }
      };
    } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  };
  $('#pGo').onclick = loadDay;
  const pStoreEl = $('#pStore');
  if (pStoreEl) pStoreEl.onchange = loadDay;
  $('#pSearch').oninput = () => renderDayLists();
  $('#pDate').onchange = loadDay;
  await loadDay();
}
  // mês
async function tabPontoExtras(body, t) {
  const isAdmin = store.user?.role === 'admin';
  let companies = [], stores = [];
  try { companies = (await api('/api/companies')).companies || []; } catch {}
  try { stores = (await api('/api/stores')).stores || []; } catch {}
  let exCompany = '', exStore = '', exSort = 'saldo', exSearch = '';
  let fullR = null;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  body.innerHTML = `
    <div class="card">
      <div class="row" style="flex-wrap:nowrap;align-items:end">
        <div style="flex:1"><label>Mês</label><input type="month" id="pMonth" value="${t.slice(0, 7)}"></div>
        <button class="btn btn-primary" id="pMonthGo">Ver mês</button>
      </div>
      <div class="row" style="margin-top:10px">
        ${isAdmin ? `<div style="flex:1;min-width:140px"><label>Empresa</label><select id="exCompany" style="width:100%"><option value="">Todas</option>${companies.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}<option value="none">Sem empresa</option></select></div>` : ''}
        ${isAdmin ? `<div style="flex:1;min-width:140px"><label>Loja</label><select id="exStore" style="width:100%"><option value="">Todas</option>${stores.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>` : ''}
        <div style="flex:1;min-width:140px"><label>Ordem</label><select id="exSort" style="width:100%">
          <option value="saldo">Maior saldo</option>
          <option value="pending">Maior a pagar</option>
          <option value="az">A–Z</option>
        </select></div>
      </div>
      <div class="mini-pills" id="pMonthKind" style="margin-top:10px">
        <button data-k="" class="${!pontoKind ? 'on' : ''}">Todos</button>
        <button data-k="seller" class="${pontoKind === 'seller' ? 'on' : ''}">Vendedoras</button>
        <button data-k="staff" class="${pontoKind === 'staff' ? 'on' : ''}">Funcionários</button>
        <button data-k="driver" class="${pontoKind === 'driver' ? 'on' : ''}">Motoristas</button>
      </div>
      <div style="margin-top:10px"><input id="exSearch" placeholder="🔍 Buscar por nome…" autocomplete="off"></div>
      <div id="pMonthBody" style="margin-top:12px"><p class="muted">Carregando…</p></div>
    </div>`;
  $('#pMonthKind').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    pontoKind = b.dataset.k;
    $$('#pMonthKind button').forEach((x) => x.classList.toggle('on', x === b));
    loadMonth();
  };
  const exCompanyEl = $('#exCompany');
  if (exCompanyEl) exCompanyEl.onchange = () => { exCompany = exCompanyEl.value; loadMonth(); };
  const exStoreEl = $('#exStore');
  if (exStoreEl) exStoreEl.onchange = () => { exStore = exStoreEl.value; loadMonth(); };
  $('#exSort').onchange = (e) => { exSort = e.target.value; renderExtras(); };
  $('#exSearch').oninput = (e) => { exSearch = e.target.value; renderExtras(); };
  // lista visível: busca por nome + ordenação (tudo local, sem recarregar)
  const visibleRows = () => {
    let rows = ((fullR && fullR.rows) || []).slice();
    if (exSearch) { const q = norm(exSearch); rows = rows.filter((x) => norm(x.name).includes(q)); }
    if (exSort === 'az') rows.sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR'));
    else if (exSort === 'pending') rows.sort((a, b) => (b.pending_min || 0) - (a.pending_min || 0));
    return rows;
  };
  const renderExtras = () => {
    const box = $('#pMonthBody');
    if (!box || !fullR) return;
    const month = $('#pMonth').value || t.slice(0, 7);
    const vis = visibleRows();
    const msg = `*HORAS EXTRAS — ${month.slice(5, 7)}/${month.slice(0, 4)}*\n` +
      vis.map((x) => `• ${x.name}: ${x.extra_label}${x.paid_min > 0 ? ` (pago ${x.paid_label})` : ''}${x.pix_key ? ` • PIX ${x.pix_key}` : ''}`).join('\n');
    const waLink = (phone) => `https://wa.me/${phone ? phone.replace(/\D/g, '') : ''}?text=${encodeURIComponent(msg)}`;
    box.innerHTML = `
      ${vis.length ? compactListHTML(vis, (x, i) => `
        <div class="sale-card" data-extra-sid="${x.seller_id}" style="cursor:pointer;padding:10px 12px" title="Toque para ver o dia a dia">
        <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap">
          <span class="row" style="align-items:center;gap:8px;flex-wrap:nowrap"><b class="mono muted">#${i + 1}</b>
          <span class="ava sm">${x.avatar_url ? `<img src="${x.avatar_url}" alt="">` : esc((x.name || '?')[0].toUpperCase())}</span>
          <span><b title="Ver mês completo">${esc(x.name)}</b> ${x.role === 'staff' ? '<span class="chip" style="font-size:10px;padding:1px 8px">Funcionário</span>' : sectorTag(x.sector)}<br>
          <span class="muted" style="font-size:12px">${x.pix_key ? `<b class="mono">${esc(x.pix_key)}</b> <button class="btn" style="font-size:11px;padding:2px 8px" data-pix="${esc(x.pix_key)}">copiar</button>` : 'sem chave PIX'}</span></span></span>
          <span style="text-align:right"><b class="mono" style="font-size:17px">${x.extra_label}</b>${x.paid_min > 0 ? `<br><span class="muted" style="font-size:11px">Pago ${esc(x.paid_label)} • Restam ${esc(x.pending_label)}</span>` : ''}</span>
        </div>
        </div>`, exSearch ? vis.length : 8)
      : `<div class="card empty">${exSearch ? `Nenhum nome encontrado para “${esc(exSearch)}”.` : 'Sem registros neste mês.'}</div>`}
      ${vis.length ? `<p class="muted" style="font-size:12px;margin:8px 2px 0">👆 Toque num nome para ver o mês completo: datas, horários, folgas, feriados e faltas.</p>
      <label style="margin-top:14px">Número de destino (opcional, com DDI+DDD)</label>
      <input id="exPhone" inputmode="tel" placeholder="Ex: 5511999999999" value="${esc(localStorage.getItem('ec_wa_phone') || '')}">
      <div style="height:10px"></div>
      <a class="btn btn-green btn-big" id="exWa" href="${waLink('')}" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none">Enviar no WhatsApp</a>
      <div class="row" style="margin-top:8px">
        <button class="btn btn-big" id="copyExtra" style="flex:1">Copiar resumo</button>
        <button class="btn btn-big" id="printExtra" style="flex:1">🖨️ Imprimir / PDF</button>
      </div>
      <div style="margin-top:8px">
        <button class="btn btn-accent btn-big" id="docPonto" style="width:100%">🧾 Gerar documento p/ contador</button>
      </div>` : ''}`;
    bindCompactList(box);
    const exPhone = $('#exPhone');
    if (exPhone) exPhone.oninput = (e) => { localStorage.setItem('ec_wa_phone', e.target.value); $('#exWa').href = waLink(e.target.value); };
    const copyBtn = $('#copyExtra');
    if (copyBtn) copyBtn.onclick = async () => { await navigator.clipboard.writeText(msg).catch(() => {}); toast('Resumo copiado!'); };
    const printBtn = $('#printExtra');
    if (printBtn) printBtn.onclick = () => printExtrasPDF(month, { ...fullR, rows: vis });
    const docBtn = $('#docPonto');
    if (docBtn) docBtn.onclick = () => modalDocumentoPonto(month, fullR);
    // popup: clique no nome/ cartão abre o mês completo da pessoa (direto do banco)
    box.onclick = async (e) => {
      if (e.target.closest('[data-more]')) return;
      const px = e.target.closest('[data-pix]');
      if (px) { await navigator.clipboard.writeText(px.dataset.pix || '').catch(() => {}); toast('Chave PIX copiada!'); return; }
      const card = e.target.closest('[data-extra-sid]');
      if (!card) return;
      const sid = Number(card.dataset.extraSid);
      if (!sid) return;
      openPontoUserPopup(sid, month);
    };
  };
  const loadMonth = async () => {
    const month = $('#pMonth').value || t.slice(0, 7);
    const box = $('#pMonthBody');
    box.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      fullR = await api(`/api/ponto/resumo?month=${month}${pontoKind ? `&kind=${pontoKind}` : ''}${exStore ? `&store_id=${exStore}` : ''}${exCompany ? `&company_id=${exCompany}` : ''}`);
      renderExtras();
    } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  };
  $('#pMonthGo').onclick = loadMonth;
  await loadMonth();
}

// popup do usuário (aba PONTO): clique no nome abre todas as datas do mês —
// trabalhados, incompletos, folgas (dom), feriados, faltas e horários, tudo organizado.
// Popup simples, sem vazar informação (layout contido + rolagem interna).
async function openPontoUserPopup(sellerId, month) {
  try {
    toast('Buscando dados…');
    const det = await api(`/api/ponto/resumo?month=${month}${pontoKind ? `&kind=${pontoKind}` : ''}&seller_id=${Number(sellerId)}&detail=1`);
    const row = (det.rows || [])[0];
    if (!row) return toast('Usuário não encontrado no mês.', 'err');
    modalExtraDetail(month, row);
  } catch (err) { toast(err.message, 'err'); }
}

// auditoria de horas extras: mês completo da pessoa (lido na hora, direto do banco)
function modalExtraDetail(month, row) {
  const mm = month.slice(5, 7) + '/' + month.slice(0, 4);
  const list = (row.days_list && row.days_list.length ? row.days_list : (row.punches || [])).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const ava = row.avatar_url
    ? `<span class="ava" style="width:44px;height:44px;font-size:19px;flex:none"><img src="${row.avatar_url}" alt=""></span>`
    : `<span class="ava" style="width:44px;height:44px;font-size:19px;flex:none">${esc((row.name || '?')[0].toUpperCase())}</span>`;
  const statusMeta = {
    trabalhado: { label: 'Trabalhou', bg: '#dcfce7', fg: '#166534' },
    incompleto: { label: 'Incompleto', bg: '#fef3c7', fg: '#92400e' },
    falta: { label: 'Não trabalhou', bg: '#fee2e2', fg: '#991b1b' },
    troca: { label: 'Troca', bg: '#e0f2fe', fg: '#075985' },
    folga: { label: 'Folga', bg: '#f3f4f6', fg: '#374151' },
    feriado: { label: 'Feriado', bg: '#ede9fe', fg: '#5b21b6' },
    futuro: { label: '—', bg: '#f3f4f6', fg: '#9ca3af' },
    'outra-loja': { label: 'Outra loja', bg: '#f3f4f6', fg: '#6b7280' },
  };
  const dayRow = (d) => {
    const m = statusMeta[d.status] || statusMeta.trabalhado;
    const isFuture = d.status === 'futuro';
    const left = (() => {
      if (d.status === 'trabalhado' || d.status === 'incompleto' || d.status === 'outra-loja') {
        return `${esc(d.in_hhmm || '—')} → ${esc(d.out_hhmm || '—')} • trab. ${esc(d.worked_label || '—')} • padrão ${esc(d.std_label || '—')}`;
      }
      if (d.status === 'feriado') return `Feriado${d.holiday_label ? ` • ${esc(d.holiday_label)}` : ''} • padrão ${esc(d.std_label || '—')}`;
      if (d.status === 'folga') return `Folga • padrão ${esc(d.std_label || '—')}`;
      if (d.status === 'falta') return `Sem ponto • padrão ${esc(d.std_label || '—')}`;
      if (d.status === 'troca') return `🔄 Troca com ${fmtDayBR(d.swap_with)} • sem desconto`;
      return '';
    })();
    const extra = (d.extra_min > 0 && !isFuture) ? `+${esc(d.extra_label)}` : '—';
    return `
      <div style="border:1px solid var(--line);border-radius:14px;padding:9px 11px;margin-bottom:8px;background:#fff;max-width:100%;overflow:hidden">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div style="min-width:0;flex:1">
            <div style="font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(fmtDateBR(d.date))} • ${esc(weekdayShortBR(d.date))}</div>
            <div style="margin-top:3px"><span class="chip" style="font-size:10px;padding:1px 8px;background:${m.bg};color:${m.fg}">${m.label}</span>${d.is_holiday && d.status !== 'feriado' ? ` <span class="chip" style="font-size:10px;padding:1px 8px" title="${esc(d.holiday_label || 'Feriado')}">🎉</span>` : ''}${d.auto_closed ? ' <span class="chip" style="font-size:10px;padding:1px 8px" title="Saída lançada sozinha no fim do expediente">🤖</span>' : ''}${d.swapped ? ` <span class="chip" style="font-size:10px;padding:1px 8px;background:#e0f2fe;color:#075985" title="Troca com ${fmtDayBR(d.swap_with)}${d.provisional ? ' (provisória)' : ''}">🔄</span>` : ''}${d.punch_store ? ` <span class="muted" style="font-size:11px">${esc(d.punch_store)}</span>` : ''}</div>
            ${left && !isFuture ? `<div class="muted" style="font-size:12px;margin-top:3px;overflow-wrap:anywhere">${left}</div>` : ''}
          </div>
          <b class="mono" style="font-size:13px;flex:none">${extra}</b>
        </div>
      </div>`;
  };
  // agrupa por semana (seg-dom) p/ faixas de troca + Desfazer/Religar
  const groups = [];
  const seenWk = {};
  for (const d of list) {
    const wk = weekKeyJS(d.date);
    if (!seenWk[wk]) { seenWk[wk] = { week: wk, items: [] }; groups.push(seenWk[wk]); }
    seenWk[wk].items.push(d);
  }
  const weekBanner = (g) => {
    const ps = (row.pairs || []).filter((p) => p.week === g.week);
    const off = (row.swap_off || []).includes(g.week);
    if (!ps.length && !off) return '';
    let inner = '';
    if (ps.length) {
      inner = ps.map((p) => `🔄 Troca automática: <b>${fmtDayBR(p.a)} ↔ ${fmtDayBR(p.b)}</b>${p.provisional ? ' (provisória)' : ''}`).join('<br>');
      inner += `<br><button class="btn" style="font-size:11px;padding:2px 8px;margin-top:4px" data-swapoff="${g.week}">Desfazer troca</button>`;
    } else {
      inner = `Troca automática desligada nesta semana. <button class="btn" style="font-size:11px;padding:2px 8px;margin-top:4px" data-swapon="${g.week}">Religar</button>`;
    }
    return `<div style="border:1px solid #bae6fd;background:#f0f9ff;border-radius:12px;padding:8px 11px;margin-bottom:8px;font-size:12px">${inner}</div>`;
  };
  const nTrocas = (row.summary && row.summary.trocas) || row.trocas || 0;
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal" style="max-height:85vh;overflow:hidden;display:flex;flex-direction:column;max-width:520px;width:100%">
    <div style="flex:none;min-width:0">
      <div style="display:flex;align-items:center;justify-content:center;gap:10px">
        ${ava}
        <div style="min-width:0;text-align:center">
          <h3 style="margin:0;text-align:center;overflow:hidden;text-overflow:ellipsis">${esc(row.name)}</h3>
          <div class="muted" style="font-size:13px;text-align:center">${mm}</div>
        </div>
      </div>
      <p class="muted" style="font-size:13px;margin:8px 0 0;text-align:center">Extra: <b class="mono">${esc(row.extra_label)}</b> • Trab.: <b class="mono">${esc(row.worked_label || '0h 0min')}</b> em ${row.days || 0} dia(s)${row.paid_min > 0 ? ` • Pago ${esc(row.paid_label)}` : ''}${nTrocas ? ` • 🔄 ${nTrocas} troca(s)` : ''}</p>
    </div>
    <div id="xList" style="overflow-y:auto;margin-top:10px;padding-right:2px;min-height:0">${groups.length ? groups.map((g) => weekBanner(g) + g.items.map(dayRow).join('')).join('') : '<div class="card empty">Sem registros neste mês.</div>'}</div>
    <p class="muted" style="font-size:11px;flex:none;margin:8px 0 0">Padrão: seg–sex 10h, sáb 9h, dom 4h (trabalhado), folga = padrão normal do dia, feriado 5h. Extra = trabalhado − padrão. 🔄 = troca semanal automática 1–1 (sem desconto nem extra).</p>
    <button class="btn btn-ghost btn-big" id="cancel" style="flex:none">Fechar</button>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#xList').onclick = async (e) => {
    const off = e.target.closest('[data-swapoff]');
    const on = e.target.closest('[data-swapon]');
    const b = off || on;
    if (!b) return;
    try {
      await api('/api/ponto/swap-week', { method: 'POST', body: JSON.stringify({ seller_id: row.seller_id, week_start: off ? off.dataset.swapoff : on.dataset.swapon, mode: off ? 'off' : 'auto' }) });
      toast(off ? 'Troca desfeita!' : 'Troca religada!');
      openPontoUserPopup(row.seller_id, month);
    } catch (err) { toast(err.message, 'err'); }
  };
}

// baixa de horas extras: registra as horas pagas/compensadas no mês (HH:MM)
function modalPagarExtra(row, month, reload) {
  const pend = row.pending_min || 0;
  const def = `${String(Math.floor(pend / 60)).padStart(2, '0')}:${String(pend % 60).padStart(2, '0')}`;
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">Pagar horas — ${esc(row.name)}</h3>
    <p class="muted" style="font-size:13px">Extra no mês: <b class="mono">${esc(row.extra_label)}</b>${row.paid_min > 0 ? ` • Já pago: <b class="mono">${esc(row.paid_label)}</b>` : ''} • Restam: <b class="mono">${Math.floor(pend / 60)}h ${pend % 60}min</b>${row.pix_key ? `<br><b class="mono">${esc(row.pix_key)}</b> <button class="btn" style="font-size:11px;padding:2px 8px" type="button" id="pePixCopy">copiar</button>` : ''}</p>
    <form id="fPayExtra">
      <label>Horas pagas (HH:MM) *</label><input id="peVal" placeholder="00:00" value="${def}" inputmode="numeric" required>
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Confirmar pagamento</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  try { maskHHMM($('#peVal')); } catch {}
  $('#pePixCopy') && ($('#pePixCopy').onclick = async () => { await navigator.clipboard.writeText(row.pix_key || '').catch(() => {}); toast('Chave PIX copiada!'); });
  $('#fPayExtra').onsubmit = async (e) => {
    e.preventDefault();
    const m = String($('#peVal').value || '').match(/^(\d{1,2}):([0-5]\d)$/);
    if (!m) return toast('Horas inválidas (use HH:MM).', 'err');
    const mins = Number(m[1]) * 60 + Number(m[2]);
    if (mins <= 0 || mins > pend) return toast(`Informe de 00:01 até ${def}.`, 'err');
    try {
      await api('/api/ponto/extra-payouts', { method: 'POST', body: JSON.stringify({ seller_id: row.seller_id, month, minutes: mins }) });
      closeModal(); toast('Horas marcadas como pagas!'); if (reload) reload();
    } catch (err) { toast(err.message, 'err'); }
  };
}

// PDF simples de horas extras (totais por pessoa) via impressão do sistema
function printExtrasPDF(month, r) {
  const [y, m] = month.split('-');
  const rows = r.rows.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${x.role === 'driver' ? 'Motorista' : x.role === 'staff' ? 'Funcionário' : x.sector === 'presencial' ? 'Presencial' : 'Online'}</td><td>${esc(x.pix_key || '—')}</td><td style="text-align:right"><b>${x.extra_label}</b></td></tr>`).join('');
  const w = window.open('', '_blank');
  w.document.write(`<html><head><title>Horas Extras — ${m}/${y}</title><style>
    body{font-family:sans-serif;padding:40px;color:#111} h1{font-size:22px;margin:0} p{color:#555;font-size:13px}
    table{width:100%;border-collapse:collapse;margin-top:16px} th,td{border:1px solid #999;padding:8px;font-size:14px;text-align:left}
    .sign{margin-top:48px;display:flex;gap:40px} .sign div{flex:1;border-top:1px solid #111;padding-top:6px;font-size:13px;text-align:center}
    </style></head><body>
    <h1>Horas Extras — ${m}/${y}</h1><p>Gerado em ${new Date().toLocaleDateString('pt-BR')}</p>
    <table><thead><tr><th>#</th><th>Nome</th><th>Setor</th><th>PIX</th><th style="text-align:right">Extras</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5">Sem registros no mês.</td></tr>'}</tbody></table>
    <div class="sign"><div>Responsável</div><div>Conferência</div></div>
    <script>onload=()=>{print();}<\/script></body></html>`);
  w.document.close();
}

// Documento p/ contador (via "Gerar documento"): demonstrativo com extras, atrasos e saldo.
// Regra: minuto a minuto, sem tolerância — atraso abate do extra no saldo.
// Ordem alfabetica pt-BR p/ documentos (PDFs e planilhas). O painel continua no ranking por saldo.
function sortAZ(rows) {
  return (rows || []).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
}
// função/cargo p/ documentos (só aqui; no app continuam perfil e setor)
function funcaoOf(x) {
  return (x && x.job_title) || (x && x.role === 'driver' ? 'Motorista' : x && x.role === 'staff' ? 'Funcionário' : 'Vendedor');
}
// estilo padrao das planilhas p/ o contador (cabecalho, bordas, zebra, congelar topo, filtros)
function styleSheet(ws, opt) {
  const nCols = ws.columnCount;
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B3B2C' } };
  header.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  header.height = 30;
  const thin = { style: 'thin', color: { argb: 'FFB0B0B0' } };
  ws.eachRow((row, n) => {
    row.eachCell((cell) => {
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      if (n > 1 && n % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
    });
  });
  for (const c of ((opt || {}).numCols || [])) ws.getColumn(c + 1).numFmt = '#,##0';
  for (const c of ((opt || {}).rightCols || [])) ws.getColumn(c + 1).alignment = { vertical: 'middle', horizontal: 'right' };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: 'A1', to: `${ws.getColumn(nCols).letter}1` };
}
function saveBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Excel resumo (1 linha por pessoa) — planilha formatada p/ Excel/Sheets
// ctx: { scopeFile } — sufixo do nome do arquivo
async function baixarResumoXLSX(month, r, ctx) {
  try {
    if (!window.ExcelJS) return toast('Gerador de Excel ainda carregando. Tente de novo.', 'err');
    toast('Gerando Excel…');
    ctx = ctx || {};
    const wb = new window.ExcelJS.Workbook();
    wb.creator = 'SellDay';
    const ws = wb.addWorksheet(`Resumo ${month}`);
    const head = ['Competência', 'Nome', 'Função', 'Empresa', 'Dias', 'Extras (min)', 'Extras', 'Atrasos (min)', 'Atrasos', 'Saldo (min)', 'Saldo', 'Pago (min)', 'Pago', 'A pagar (min)', 'A pagar', 'PIX'];
    const widths = [12, 26, 16, 22, 8, 12, 12, 12, 12, 12, 12, 11, 12, 12, 12, 28];
    ws.columns = head.map((h, i) => ({ header: h, key: 'c' + i, width: widths[i] }));
    for (const x of sortAZ(r.rows)) {
      ws.addRow({
        c0: month, c1: x.name, c2: funcaoOf(x), c3: x.company_name || 'Sem empresa',
        c4: x.days || 0, c5: x.extra_min || 0, c6: x.extra_label || '',
        c7: Math.abs(x.late_min || 0), c8: x.late_label || '',
        c9: (x.balance_min ?? 0), c10: x.balance_label || '',
        c11: x.paid_min || 0, c12: x.paid_label || '',
        c13: x.pending_min || 0, c14: x.pending_label || '', c15: x.pix_key || '',
      });
    }
    styleSheet(ws, { numCols: [4, 5, 7, 9, 11, 13], rightCols: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] });
    const buf = await wb.xlsx.writeBuffer();
    saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `jornada-resumo-${month}-${(ctx.scopeFile || 'todas')}.xlsx`);
    toast('Excel resumo baixado!');
  } catch (e) { toast('Falha ao gerar Excel: ' + e.message, 'err'); }
}

// Excel analítico dia a dia (1 linha por pessoa/dia) — o que o contador lança na folha
// companyId: '' = todas, 'none' = sem empresa, id = uma empresa (só admin)
async function baixarAnaliticoXLSX(month, companyId, ctx) {
  try {
    if (!window.ExcelJS) return toast('Gerador de Excel ainda carregando. Tente de novo.', 'err');
    toast('Gerando Excel dia a dia…');
    ctx = ctx || {};
    const det = await api(`/api/ponto/resumo?month=${month}${pontoKind ? `&kind=${pontoKind}` : ''}${companyId ? `&company_id=${encodeURIComponent(companyId)}` : ''}&detail=1`);
    const wb = new window.ExcelJS.Workbook();
    wb.creator = 'SellDay';
    const ws = wb.addWorksheet(`Dia a dia ${month}`);
    const head = ['Competência', 'Nome', 'Função', 'Empresa', 'Data', 'Dia', 'Entrada', 'Saída', 'Trabalhado (min)', 'Trabalhado', 'Padrão (min)', 'Padrão', 'Extra (min)', 'Extra', 'Atraso (min)', 'Atraso', 'Saldo (min)', 'Saldo', 'Status', 'Feriado', 'Auto'];
    const widths = [12, 26, 16, 22, 12, 7, 9, 9, 14, 11, 11, 11, 11, 11, 11, 11, 11, 11, 12, 18, 8];
    ws.columns = head.map((h, i) => ({ header: h, key: 'c' + i, width: widths[i] }));
    const statusLabel = { trabalhado: 'Trabalhou', incompleto: 'Incompleto', falta: 'Ausente', folga: 'Ausente', troca: 'Troca', feriado: 'Feriado', futuro: 'Futuro', 'outra-loja': 'Outra loja' };
    for (const x of sortAZ(det.rows)) {
      const days = (x.days_list || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
      for (const d of days) {
        ws.addRow({
          c0: month, c1: x.name, c2: funcaoOf(x), c3: x.company_name || 'Sem empresa',
          c4: d.date ? fmtDateBR(d.date) : '', c5: weekdayShortBR(d.date || ''),
          c6: d.in_hhmm || '', c7: d.out_hhmm || '',
          c8: d.worked_min ?? null, c9: d.worked_label || '',
          c10: d.std_min ?? null, c11: d.std_label || '',
          c12: d.extra_min ?? null, c13: d.extra_label || '',
          c14: Math.abs(d.late_min || 0), c15: d.late_label || '',
          c16: d.balance_min ?? null, c17: d.balance_label || '',
          c18: statusLabel[d.status] || d.status || '',
          c19: d.holiday_label || '', c20: d.auto_closed ? 'sim' : 'não',
        });
      }
    }
    styleSheet(ws, { numCols: [8, 10, 12, 14, 16], rightCols: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] });
    const buf = await wb.xlsx.writeBuffer();
    saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `jornada-dia-a-dia-${month}-${(ctx.scopeFile || 'todas')}.xlsx`);
    toast('Excel dia a dia baixado!');
  } catch (e) { toast(e.message, 'err'); }
}

// (espelho via impressão removido; hoje o espelho baixa em PDF com jsPDF)

// Documento p/ contador: demonstrativo em PDF, espelho por pessoa e planilhas Excel.
// O painel de Extras continua como antes; o desconto de atraso aparece só aqui.
// Texto seguro p/ o PDF (fonte padrão não tem emoji nem alguns símbolos)
function pdfText(s) {
  return String(s ?? '')
    .replace(/[🧾⬇️🖨️👆🤖🎉⏱📌📅💛✅]/g, '')
    .replace(/−/g, '-').replace(/→/g, '->').replace(/•/g, '-').replace(/…/g, '...');
}
function pdfFileName(s) {
  return String(s || 'doc').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'doc';
}

// Demonstrativo mensal em PDF (arquivo p/ baixar e enviar ao contador)
// ctx: { scopeLabel, scopeFile } — empresa do cabeçalho e do nome do arquivo
function baixarDemonstrativoPDF(month, r, ctx) {
  try {
    if (!window.jspdf) return toast('Gerador de PDF ainda carregando. Tente de novo.', 'err');
    ctx = ctx || {};
    const scopeLabel = ctx.scopeLabel || 'Todas as empresas';
    const [y, m] = month.split('-');
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const W = 297;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
    doc.text(pdfText(`Demonstrativo mensal de jornada - ${m}/${y}`), 14, 15);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90);
    doc.text(pdfText('Horas extras e atrasos para conferencia da contabilidade'), 14, 21);
    doc.setFontSize(9);
    doc.text(pdfText(`Emitido em ${new Date().toLocaleString('pt-BR')} - ${(r.rows || []).length} pessoa(s) - ${scopeLabel} - Valores em horas:minutos - * = carga horaria especial`), 14, 26);
    doc.setTextColor(0);
    const tE = r.total_extra_label || '0h 0min';
    const tL = r.total_late_label || '0h 0min';
    const tB = r.total_balance_label || tE;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
    doc.text(pdfText(`Total extras: +${tE}   -   Total atrasos: -${tL}   -   Saldo do mes: ${tB}`), 14, 33);
    const head = [['', 'Nome', 'Função', 'Empresa', 'Dias',
      { content: 'Extras (+)', styles: { halign: 'right' } },
      { content: 'Atrasos (-)', styles: { halign: 'right' } },
      { content: 'Saldo', styles: { halign: 'right' } }]];
    const body = sortAZ(r.rows).map((x) => [
      '',
      pdfText(x.name + (x.custom_schedule ? ' *' : '')),
      pdfText(funcaoOf(x)),
      pdfText(x.company_name || 'Sem empresa'),
      String(x.days || 0),
      '+' + pdfText(x.extra_label),
      '-' + pdfText(x.late_label || '0h 0min'),
      pdfText(x.balance_label || x.extra_label),
    ]);
    doc.autoTable({
      head, body, startY: 37,
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 2 },
      headStyles: { fillColor: [11, 59, 44], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [243, 244, 246] },
      columnStyles: { 0: { halign: 'center', cellWidth: 10 }, 4: { halign: 'center' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right', fontStyle: 'bold' } },
      didDrawPage: (d) => {
        doc.setFontSize(8); doc.setTextColor(130);
        doc.text(`Pagina ${d.pageNumber}`, W - 14, 200, { align: 'right' });
        doc.setTextColor(0);
      },
    });
    let yy = doc.lastAutoTable.finalY + 8;
    doc.setFontSize(9);
    const metodo = doc.splitTextToSize(pdfText('Metodologia: jornada padrao seg-sex 10h (08:00-18:00), sab 9h (08:00-17:00), dom 4h (08:00-12:00), feriado 5h (08:00-13:00), salvo carga especial (*). Saldo do dia = trabalhado (saida - entrada) - padrao, minuto a minuto, sem tolerancia: atraso ou saida antecipada gera saldo negativo e abate dos extras no total do mes. Ex.: segunda 08:10-18:00 = 9h50 - 10h = -0h 10min. Dia incompleto (sem entrada ou sem saida) nao soma e deve ser corrigido. * = saida lancada sozinha no teto do expediente (ponto esquecido). Troca semanal automatica 1-para-1 (trabalhou descanso + faltou dia util na mesma semana): sem desconto nem extra. Documento simplificado para apuracao de horas (CNPJ sem validacao - nao substitui o espelho de ponto da Portaria MTP 671 para fins fiscais).'), W - 28);
    if (yy + metodo.length * 4.5 + 30 > 200) { doc.addPage('landscape'); yy = 15; }
    doc.text(metodo, 14, yy);
    yy += metodo.length * 4.5 + 14;
    doc.text(pdfText('Responsavel (empresa)'), 30, yy);
    doc.text(pdfText('Conferencia (contabilidade)'), W - 90, yy);
    doc.line(14, yy - 6, 120, yy - 6);
    doc.line(W - 120, yy - 6, W - 14, yy - 6);
    doc.save(`demonstrativo-jornada-${month}-${(ctx.scopeFile || 'todas')}.pdf`);
    toast('PDF baixado!');
  } catch (e) { toast('Falha ao gerar PDF: ' + e.message, 'err'); }
}

// Espelho individual em PDF (arquivo p/ baixar)
// monta o espelho de 1 pessoa e devolve o doc (sem salvar) — usado no PDF e no ZIP
function gerarEspelhoDoc(row, month, ctx) {
  if (!window.jspdf) throw new Error('Gerador de PDF ainda carregando. Tente de novo.');
  if (!row) throw new Error('Funcionario nao encontrado.');
  ctx = ctx || {};
  const company = row.company_name || 'Sem empresa';
  const cnpjLine = row.company_cnpj ? ` - CNPJ ${row.company_cnpj}` : '';
  const monthLabel = (() => {
    const mm = String(month || '').match(/^(\d{4})-(\d{2})$/);
    if (!mm) return String(month || '');
    const nomes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    return `${nomes[Number(mm[2]) - 1]} de ${mm[1]}`;
  })();
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const W = 297;
  // cabeçalho enxuto: título, nome e uma linha discreta com função/empresa
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text(pdfText(`HORAS EXTRAS — ${monthLabel}`), 14, 16);
  doc.setFontSize(12);
  doc.text(pdfText(row.name), 14, 23.5);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90);
  doc.text(pdfText(`${funcaoOf(row)} - ${company}${cnpjLine}${row.custom_schedule ? ' - * carga especial' : ''}`), 14, 28.5);
  doc.setTextColor(0);
  const statusLabel = { trabalhado: 'Trabalhou', incompleto: 'Incompleto', falta: 'Ausente', folga: 'Ausente', troca: 'Troca', feriado: 'Feriado', futuro: 'Futuro', 'outra-loja': 'Outra loja' };
  const days = (row.days_list || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  doc.autoTable({
    head: [['Data', 'Dia', 'Entrada', 'Saida', 'Trabalhado', 'Padrao',
      { content: 'Saldo', styles: { halign: 'right' } }, 'Status']],
    // dias futuros: só a data; o resto em branco (não foram trabalhados)
    body: days.map((d) => (d.status === 'futuro'
      ? [pdfText(fmtDateBR(d.date)), '', '', '', '', '', '', '']
      : [
        pdfText(fmtDateBR(d.date)), pdfText(weekdayShortBR(d.date)),
        pdfText(d.in_hhmm || '-'), pdfText(d.out_hhmm || '-'),
        pdfText(d.worked_label || '-'), pdfText(d.std_label || '-'),
        pdfText(d.balance_label || d.extra_label || '-'),
        pdfText((statusLabel[d.status] || d.status || '-') + (d.auto_closed ? ' *' : '') + (d.is_holiday && d.holiday_label ? ` (${d.holiday_label})` : '')),
      ])),
    startY: 33,
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.8 },
    headStyles: { fillColor: [11, 59, 44], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [243, 244, 246] },
    columnStyles: { 6: { halign: 'right', fontStyle: 'bold' } },
    didDrawPage: (d) => {
      doc.setFontSize(8); doc.setTextColor(130);
      doc.text(`Pagina ${d.pageNumber}`, W - 14, 200, { align: 'right' });
      doc.setTextColor(0);
    },
  });
  // resumo no final, no mesmo estilo do PDF de comissão
  const boxW = 118;
  const rowH = 7.2;
  const resumo = [
    ['Dias trabalhados', String(row.days || 0)],
    ['Extras', '+' + (row.extra_label || '0h 0min')],
    ['Atrasos', '-' + (row.late_label || '0h 0min')],
    ['Saldo do mes', row.balance_label || row.extra_label || '0h 0min'],
  ];
  let by = doc.lastAutoTable.finalY + 10;
  const boxH = resumo.length * rowH + 8;
  if (by + boxH + 26 > 196) { doc.addPage('landscape'); by = 16; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
  doc.text('RESUMO', 14, by);
  by += 4;
  doc.setDrawColor(150); doc.setLineWidth(0.2);
  doc.rect(14, by, boxW, boxH);
  doc.setFontSize(9.5);
  resumo.forEach(([label, value], i) => {
    const last = i === resumo.length - 1;
    const ly = by + 8 + i * rowH;
    if (last) doc.line(14, ly - 5, 14 + boxW, ly - 5);
    doc.setFont('helvetica', last ? 'bold' : 'normal');
    doc.text(pdfText(label), 18, ly);
    doc.text(pdfText(value), 14 + boxW - 4, ly, { align: 'right' });
  });
  // nota curta + emissão no rodapé (sem assinaturas)
  let fy = by + boxH + 9;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(120);
  const metodo = doc.splitTextToSize(pdfText('Saldo do dia = trabalhado - padrao, minuto a minuto, sem tolerancia (atraso abate do extra). * = saida lancada sozinha no teto do expediente. Troca semanal automatica 1-para-1: sem desconto nem extra. Documento simplificado (CNPJ sem validacao).'), W - 28);
  if (fy + metodo.length * 3.6 + 10 > 198) { doc.addPage('landscape'); fy = 16; }
  doc.text(metodo, 14, fy);
  fy += metodo.length * 3.6 + 5;
  doc.setFontSize(8);
  doc.text(pdfText(`Emitido em ${new Date().toLocaleString('pt-BR')} - SellDay`), 14, fy);
  doc.setTextColor(0);
  return doc;
}

// Espelho individual em PDF (arquivo p/ baixar)
async function baixarEspelhoPDF(sellerId, month, knownRow, ctx) {
  try {
    toast('Gerando espelho…');
    let row = knownRow;
    if (!row || !row.days_list) {
      const det = await api(`/api/ponto/resumo?month=${month}&seller_id=${Number(sellerId)}&detail=1`);
      row = (det.rows || [])[0];
    }
    const doc = gerarEspelhoDoc(row, month, ctx);
    if (!doc) return;
    doc.save(`espelho-${pdfFileName(row.name)}-${month}.pdf`);
    toast('PDF baixado!');
  } catch (e) { toast(e.message, 'err'); }
}

// Todos os espelhos em 1 ZIP (1 PDF por pessoa, ordem A-Z) — 1 unica consulta ao banco
async function baixarTodosEspelhosZIP(month, btn, companyId, ctx) {
  const old = btn ? btn.innerHTML : null;
  try {
    if (!window.jspdf) return toast('Gerador de PDF ainda carregando. Tente de novo.', 'err');
    if (!window.JSZip) return toast('Gerador de ZIP ainda carregando. Tente de novo.', 'err');
    if (btn) btn.disabled = true;
    toast('Buscando mês completo…');
    const det = await api(`/api/ponto/resumo?month=${month}${pontoKind ? `&kind=${pontoKind}` : ''}${companyId ? `&company_id=${encodeURIComponent(companyId)}` : ''}&detail=1`);
    const people = sortAZ(det.rows);
    if (!people.length) return toast('Sem registros neste mês.', 'err');
    const zip = new window.JSZip();
    let i = 0;
    for (const row of people) {
      i++;
      if (btn) btn.innerHTML = `Gerando ${i}/${people.length}…`;
      await new Promise((res) => setTimeout(res, 0)); // deixa a tela respirar
      zip.file(`espelho-${pdfFileName(row.name)}-${month}.pdf`, gerarEspelhoDoc(row, month, ctx).output('blob'));
    }
    if (btn) btn.innerHTML = 'Compactando…';
    const blob = await zip.generateAsync({ type: 'blob' });
    saveBlob(blob, `espelhos-${month}-${(ctx.scopeFile || 'todas')}.zip`);
    toast('ZIP baixado!');
  } catch (e) { toast(e.message, 'err'); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
}

async function modalDocumentoPonto(month, r) {
  const mm = month.slice(5, 7) + '/' + month.slice(0, 4);
  let companies = [];
  try { companies = (await api('/api/companies')).companies || []; } catch {}
  const isManager = store.user?.role === 'manager';
  // admin: Todas, uma empresa ou Sem empresa; gerente: sem filtro (regra da loja)
  let companyId = '';
  let scoped = r;
  const companyLabel = (c) => c.name + (c.cnpj ? ` • CNPJ ${c.cnpj}` : '');
  const scopeLabel = () => {
    if (companyId === 'none') return 'Sem empresa';
    if (companyId) {
      const c = companies.find((x) => String(x.id) === String(companyId));
      return c ? companyLabel(c) : 'Todas as empresas';
    }
    const names = [...new Set((scoped.rows || []).map((x) => x.company_name || ''))].filter(Boolean);
    if (names.length === 1) {
      const r0 = (scoped.rows || [])[0];
      return names[0] + (r0.company_cnpj ? ` • CNPJ ${r0.company_cnpj}` : '');
    }
    return 'Todas as empresas';
  };
  const scopeFile = () => {
    if (companyId === 'none') return 'sem-empresa';
    if (companyId) {
      const c = companies.find((x) => String(x.id) === String(companyId));
      return c ? pdfFileName(c.name) : 'todas';
    }
    const names = [...new Set((scoped.rows || []).map((x) => x.company_name || ''))].filter(Boolean);
    return names.length === 1 ? pdfFileName(names[0]) : 'todas';
  };
  const docCtx = () => ({ companyId, scopeLabel: scopeLabel(), scopeFile: scopeFile() });
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">Documento p/ contador — ${mm}</h3>
    ${(!isManager) ? `<label>Empresa</label><select id="docCompany" style="width:100%"><option value="">Todas as empresas</option>${companies.map((c) => `<option value="${c.id}">${esc(companyLabel(c))}</option>`).join('')}<option value="none">Sem empresa</option></select>` : ''}
    <p class="muted" style="font-size:13px" id="docTotals"></p>
    <button class="btn btn-accent btn-big" id="docPdf" style="width:100%">⬇️ Demonstrativo mensal (PDF)</button>
    <div style="height:8px"></div>
    <div class="row" style="flex-wrap:wrap">
      <button class="btn btn-big" id="docCsvR" style="flex:1">⬇️ Excel resumo</button>
      <button class="btn btn-big" id="docCsvA" style="flex:1">⬇️ Excel dia a dia</button>
    </div>
    <div style="height:8px"></div>
    <label>Espelho individual (PDF)</label>
    <div class="row" style="flex-wrap:wrap;align-items:end">
      <div style="flex:1;min-width:0"><select id="docSeller" style="width:100%;max-width:100%"></select></div>
      <button class="btn btn-big" id="docEspelho" style="flex:none">Baixar</button>
    </div>
    <div style="height:8px"></div>
    <button class="btn btn-big" id="docZip" style="width:100%">⬇️ Todos os espelhos (ZIP)</button>
    <div style="height:12px"></div>
    <button class="btn btn-ghost btn-big" id="cancel" style="width:100%">Fechar</button>
  </div></div>`;
  const paintTotals = () => {
    const box = $('#docTotals');
    if (box) box.innerHTML = `${esc(scopeLabel())}<br>Extras <b class="mono">+${esc(scoped.total_extra_label || '0h 0min')}</b> • Atrasos <b class="mono">−${esc(scoped.total_late_label || '0h 0min')}</b> • Saldo <b class="mono">${esc(scoped.total_balance_label || '')}</b><br>Atraso abate do extra (minuto a minuto, sem tolerância). Ex.: 08:10→18:00 = −0h 10min.`;
  };
  const wireButtons = () => {
    const sel = $('#docSeller');
    if (sel) sel.innerHTML = sortAZ(scoped.rows).map((x) => `<option value="${x.seller_id}">${esc(x.name)}</option>`).join('');
  };
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#docPdf').onclick = () => baixarDemonstrativoPDF(month, scoped, docCtx());
  $('#docCsvR').onclick = async () => { await baixarResumoXLSX(month, scoped, docCtx()); };
  $('#docCsvA').onclick = async () => { await baixarAnaliticoXLSX(month, companyId, docCtx()); };
  $('#docEspelho').onclick = async () => {
    const sid = Number($('#docSeller').value);
    if (sid) baixarEspelhoPDF(sid, month, null, docCtx());
  };
  $('#docZip').onclick = (e) => baixarTodosEspelhosZIP(month, e.currentTarget, companyId, docCtx());
  const ds = $('#docCompany');
  if (ds) ds.onchange = async () => {
    companyId = ds.value;
    try {
      scoped = await api(`/api/ponto/resumo?month=${month}${companyId ? `&company_id=${encodeURIComponent(companyId)}` : ''}`);
    } catch (e) { toast(e.message, 'err'); return; }
    paintTotals();
    wireButtons();
  };
  paintTotals();
  wireButtons();
}

// Escala de domingos: próximos 8 domingos, quem trabalha x quem folga
// (Escala A = semanas ímpares, B = pares). Ajuda a montar e conferir a escala.
async function tabPontoFolgas(body) {
  body.innerHTML = `<div class="card"><p class="muted">Carregando folgas…</p></div>`;
  try {
    const { people } = await api('/api/ponto/escalas');
    const list = people || [];
    const DOW = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    // blocos Seg..Sáb pela folga fixa; Domingo pela escala (off = sempre, A/B = alternado)
    const byDay = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
    const noFixed = [];
    for (const p of list) {
      let hasWeekly = false;
      if (p.dayoff_dow != null && byDay[p.dayoff_dow] !== undefined) { byDay[p.dayoff_dow].push(p); hasWeekly = true; }
      const sc = p.sunday_scale || 'off';
      if (sc === 'all') { if (!hasWeekly) noFixed.push(p); continue; }
      byDay[0].push({ ...p, alt: sc === 'off' ? '' : sc });
    }
    const nameGrid = (arr) => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px 12px;margin-top:6px">` +
      arr.map((p) => `<div style="font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}${p.alt ? ` <span class="chip" style="font-size:10px;padding:1px 8px" title="Domingo alternado (escala ${esc(p.alt)})">alt. ${esc(p.alt)}</span>` : ''}</div>`).join('') + `</div>`;
    const order = [1, 2, 3, 4, 5, 6, 0];
    const cards = order.map((d) => {
      const arr = byDay[d].slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR'));
      return `<div class="sale-card" style="padding:10px 12px">
        <div class="row" style="justify-content:space-between;align-items:center">
          <b style="font-size:15px">${DOW[d]}</b>
          <span class="mono" style="font-size:13px;font-weight:800">${arr.length} ${arr.length === 1 ? 'pessoa' : 'pessoas'}</span>
        </div>
        ${arr.length ? nameGrid(arr) : '<div class="muted" style="font-size:13px;margin-top:4px">Ninguém.</div>'}
      </div>`;
    }).join('');
    const noFixCard = noFixed.length ? `<div class="sale-card" style="padding:10px 12px">
      <div class="row" style="justify-content:space-between;align-items:center">
        <b style="font-size:15px">Sem folga fixa</b>
        <span class="mono" style="font-size:13px;font-weight:800">${noFixed.length} ${noFixed.length === 1 ? 'pessoa' : 'pessoas'}</span>
      </div>${nameGrid(noFixed)}</div>` : '';
    body.innerHTML = `
      <div class="card">
        <p class="muted" style="font-size:13px;margin-top:0">Folga semanal de cada pessoa. Configure em Equipe → Editar.</p>
        ${cards || '<div class="empty">Ninguém cadastrado.</div>'}${noFixCard}
      </div>`;
  } catch (e) { body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}

async function tabPontoFeriados(body) {
  const readOnly = store.user?.role === 'manager';
  let stores = [];
  if (!readOnly) {
    try { stores = (await api('/api/stores')).stores || []; } catch {}
  }
  body.innerHTML = `
    <div class="card">
      <p class="muted" style="font-size:13px;margin-top:0">🤖 Dias com saída geral ~13h são marcados <b>automaticamente</b> como feriado <b>da loja</b>.${readOnly ? '' : ' Abaixo dá para adicionar manual ou remover se marcar errado.'}</p>
      ${readOnly ? '' : `<form id="fHol">
        <div class="row" style="flex-wrap:nowrap;align-items:end">
          <div style="flex:1"><label>Data</label><input type="date" id="hDate" required></div>
          <div style="flex:1"><label>Loja</label><select id="hStore"><option value="0">Todas as lojas</option>${stores.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>
        </div>
        <label>Rótulo</label><input id="hLabel" placeholder="Ex: Natal" value="Feriado">
        <button class="btn btn-primary btn-big" type="submit" style="width:100%">Marcar feriado</button>
      </form>`}
      <div id="hList" style="margin-top:12px"></div>
    </div>`;
  const storeTagOf = (h) => Number(h.store_id) ? esc(h.store_name || 'Loja') : 'Todas';
  const loadHols = async () => {
    try {
      const { holidays } = await api('/api/ponto/feriados');
      $('#hList').innerHTML = holidays.length
        ? `<div>${compactListHTML(holidays, (h) => `<span class="chip" style="margin:0 6px 6px 0">${fmtDateBR(h.date)} • ${esc(h.label)} • ${storeTagOf(h)}${h.label === 'Feriado (auto)' ? ' 🤖' : ''}${readOnly ? '' : ` <button data-hdel="${h.date}" data-hstore="${Number(h.store_id) || 0}" style="border:none;background:none;cursor:pointer;font-weight:800" title="Remover">×</button>`}</span>`, 12)}</div>`
        : '<div class="empty">Nenhum feriado marcado.</div>';
      bindCompactList($('#hList'));
      if (readOnly) return;
      $('#hList').onclick = async (e) => {
        const b = e.target.closest('[data-hdel]');
        if (!b) return;
        if (!confirm('Remover este feriado?')) return;
        await api(`/api/ponto/feriados/${b.dataset.hdel}?store_id=${b.dataset.hstore}`, { method: 'DELETE' });
        toast('Feriado removido.'); loadHols();
      };
    } catch (e) { $('#hList').innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  };
  const fHol = $('#fHol');
  if (fHol) fHol.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/ponto/feriados', { method: 'POST', body: JSON.stringify({ date: $('#hDate').value, label: $('#hLabel').value || 'Feriado', store_id: Number($('#hStore').value) || 0 }) });
      toast('Feriado marcado!'); $('#hDate').value = ''; loadHols();
    } catch (err) { toast(err.message, 'err'); }
  };
  await loadHols();
}

// máscara HH:MM ao digitar (0755 vira 07:55 na hora)
function maskHHMM(input) {
  if (!input) return;
  input.addEventListener('input', () => {
    const d = input.value.replace(/\D/g, '').slice(0, 4);
    input.value = d.length > 2 ? d.slice(0, 2) + ':' + d.slice(2) : d;
  });
}
const hhmmToMin = (s) => {
  const parts = String(s || '').trim().split(':');
  if (parts.length !== 2) return null;
  const hh = Number(parts[0]), mm = Number(parts[1]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
};
// regra 13h: entrada só até 12:59; horário >=13h com saída vazia vira saída
// (para registrar a saída de quem esqueceu a entrada). Retorna {check_in, check_out} ou {error}.
function splitEntryExit(inStr, outStr) {
  const e = (inStr || '').trim(), s = (outStr || '').trim();
  const eMin = e ? hhmmToMin(e) : null;
  const sMin = s ? hhmmToMin(s) : null;
  if (e && eMin == null) return { error: 'Entrada inválida (use HH:MM).' };
  if (s && sMin == null) return { error: 'Saída inválida (use HH:MM).' };
  if (!e && !s) return { error: 'Informe ao menos a entrada ou a saída.' };
  if (e && eMin >= 13 * 60 && !s) return { check_in: null, check_out: e, moved: true };
  if (e && eMin >= 13 * 60 && s) return { error: 'Entrada só até 12:59 — após 13h é saída (deixe a entrada vazia).' };
  if (e && s && sMin <= eMin) return { error: 'Saída deve ser depois da entrada.' };
  return { check_in: e || null, check_out: s || null, moved: false };
}

function modalManualPonto(sellerId, sellerName, date, reload) {
  if (!canEditPonto()) return toast('Edição de horários bloqueada para a sua loja. Peça liberação ao admin (matriz).', 'err');
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">Lançar ponto — ${esc(sellerName)}</h3>
    <p class="muted" style="font-size:13px">📅 <b>${esc(fmtDateBRWeek(date))}</b> — horário de São Paulo (HH:MM). Entrada só até 12:59; após 13h é saída. Use quando o QR falhar.</p>
    <form id="fManual">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <label style="margin:12px 0 6px">Entrada (até 12:59)</label>
        <button class="btn" type="button" id="mAuto" style="font-size:12px;padding:6px 12px;flex:none" title="Preencher horário comercial do dia (08:00 → saída padrão)">🕒 Automático</button>
      </div>
      <input id="mIn" placeholder="08:00" inputmode="numeric">
      <label>Saída (vazio = só entrada)</label><input id="mOut" placeholder="18:00" inputmode="numeric">
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Salvar</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  maskHHMM($('#mIn')); maskHHMM($('#mOut'));
  // horário comercial do dia: entrada 08:00 + carga padrão
  // (seg–sex 10h, sáb 9h, dom 4h, folga = padrão normal do dia, feriado 5h ou carga especial da pessoa)
  $('#mAuto').onclick = async () => {
    const btn = $('#mAuto');
    const old = btn.textContent;
    btn.disabled = true; btn.textContent = '…';
    try {
      let sched = null, defaults = null;
      try { const r = await api(`/api/users/${sellerId}/schedule`); sched = r.schedule; defaults = r.defaults; } catch {}
      let isHol = false;
      try { const d = await api(`/api/ponto/dia?date=${date}`); isHol = !!d.is_holiday; } catch {}
      const def = defaults || { weekday: 600, saturday: 540, sunday: 240, holiday: 300 };
      const dow = new Date(date + 'T12:00:00').getDay();
      let std;
      if (isHol) std = Number(sched?.holiday_min) || def.holiday;
      else if (dow === 0) std = Number(sched?.sunday_min) || def.sunday;
      else if (dow === 6) std = Number(sched?.saturday_min) || def.saturday;
      else std = Number(sched?.weekday_min) || def.weekday;
      // folga trabalhada conta como dia normal: sugere o padrão normal do dia
      const out = `${String(Math.floor((8 * 60 + std) / 60)).padStart(2, '0')}:${String((8 * 60 + std) % 60).padStart(2, '0')}`;
      $('#mIn').value = '08:00';
      $('#mOut').value = out;
      toast(`Horário comercial aplicado: 08:00 → ${out}.`);
    } finally { btn.disabled = false; btn.textContent = old; }
  };
  $('#fManual').onsubmit = async (e) => {
    e.preventDefault();
    const t = splitEntryExit($('#mIn').value, $('#mOut').value);
    if (t.error) return toast(t.error, 'err');
    try {
      await api('/api/ponto/manual', { method: 'POST', body: JSON.stringify({ seller_id: sellerId, date, check_in_hhmm: t.check_in, check_out_hhmm: t.check_out }) });
      closeModal(); toast(t.moved ? 'Registrado como saída (após 13h é saída).' : 'Ponto lançado!'); if (reload) reload();
    } catch (err) { toast(err.message, 'err'); }
  };
}

function modalFixPonto(p, reload) {
  if (!canEditPonto()) return toast('Edição de horários bloqueada para a sua loja. Peça liberação ao admin (matriz).', 'err');
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">Corrigir ponto #${p.id}</h3>
    <p class="muted" style="font-size:13px">📅 <b>${esc(fmtDateBRWeek(p.date))}</b> — horário de São Paulo (HH:MM). Entrada só até 12:59; após 13h é saída. Apague a saída para deixar pendente.</p>
    <form id="fFix">
      <label>Entrada (até 12:59)</label><input id="fxIn" placeholder="08:00" value="${esc(p.in_hhmm || '')}">
      <label>Saída (vazio = pendente)</label><input id="fxOut" placeholder="18:00" value="${esc(p.out_hhmm || '')}">
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Salvar</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
      <button class="btn btn-ghost btn-big" type="button" id="delPunch" style="color:var(--danger,#c00)">🗑️ Zerar dia (excluir ponto)</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  maskHHMM($('#fxIn')); maskHHMM($('#fxOut'));
  const delPunchBtn = $('#delPunch');
  if (delPunchBtn) delPunchBtn.onclick = async () => {
    const dia = (() => { try { return fmtDateBRWeek(p.date); } catch { return p.date || ''; } })();
    if (!confirm(`Zerar o dia ${dia} (ponto #${p.id})?\n\nO registro é excluído e a pessoa volta para Ausentes. OK = Zerar`)) return;
    try {
      await api(`/api/ponto/${p.id}`, { method: 'DELETE' });
      closeModal(); toast('Dia zerado (ponto excluído)!'); if (reload) reload();
    } catch (err) { toast(err.message, 'err'); }
  };
  $('#fFix').onsubmit = async (e) => {
    e.preventDefault();
    const t = splitEntryExit($('#fxIn').value, $('#fxOut').value);
    if (t.error) return toast(t.error, 'err');
    try {
      await api(`/api/ponto/${p.id}`, { method: 'PUT', body: JSON.stringify({ check_in_hhmm: t.check_in, check_out_hhmm: t.check_out }) });
      closeModal(); toast(t.moved ? 'Registrado como saída (após 13h é saída).' : 'Ponto corrigido!'); if (reload) reload();
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- COMISSÕES (admin): conta a pagar + baixas ----------
async function viewComissoes(app) {
  const t = todayISO();
  app.innerHTML = `
    <a href="#/admin" class="muted" style="font-size:13px">← Voltar</a>
    <h2 style="margin:6px 0">Comissões 💰</h2>
    <p class="muted" style="font-size:13px;margin:0 0 10px">Online: R$ 25,00 / R$ 12,50 • Presencial: R$ 35,00 / R$ 17,50 • ⭐ modelo especial: valor exclusivo.</p>
    <div class="mini-pills" id="commTabs" style="margin:0 0 10px">
      <button data-tab="comm" class="on">Comissões</button>
      <button data-tab="canc">Descontos</button>
    </div>
    <div class="card">
      <div class="row" style="align-items:end">
        <div style="flex:2;min-width:0"><label>Vendedora</label><select id="commSellerF" style="width:100%"><option value="">Todas as vendedoras</option></select></div>
        <div style="flex:1;min-width:130px"><label>Mês</label><div class="row" style="flex-wrap:nowrap;gap:6px;align-items:center"><input type="month" id="cMonth" value="${t.slice(0, 7)}" style="flex:1;min-width:0"><button class="btn btn-primary" id="cGo">Ver</button></div></div>
      </div>
      <div class="row" style="margin-top:10px;flex-wrap:nowrap;align-items:end">
        <div style="flex:1;min-width:0"><label>Loja</label><select id="commStoreF" style="width:100%"><option value="">Todas as lojas</option></select></div>
        <div style="flex:1;min-width:0"><label>Setor da vendedora</label><select id="commSectorS" style="width:100%"><option value="">Todos</option><option value="online">Online</option><option value="presencial">Presencial</option></select></div>
        <div style="flex:none"><label>&nbsp;</label><button class="btn btn-primary" id="commGo">Filtrar</button></div>
      </div>
      <div style="margin-top:10px"><label>Buscar</label><input id="commQ" placeholder="Vendedora, cliente, produto, PIX…"></div>
    </div>
    <div id="tabComm" style="margin-top:12px"><div class="card"><div id="cBody"><p class="muted">Carregando…</p></div></div></div>
    <div id="tabCanc" style="display:none;margin-top:12px">
      <div class="card" style="text-align:center;padding:20px 12px">
        <b style="font-size:15px">Desconto de comissão</b>
        <p class="muted" style="font-size:12px;margin:4px 0 12px">Desconta a comissão sem cancelar a venda. Para tirar a venda do ranking, use “Cancelar venda” em Vendas.</p>
        <div id="cancAlert"></div>
        <button class="btn btn-primary btn-big" id="discAdd">Gerar desconto</button>
      </div>
      <h3 class="section-title">Descontos lançados no mês</h3>
      <div class="card"><div id="discBody"><p class="muted">Carregando…</p></div></div>
      <h3 class="section-title">Vendas canceladas (histórico)</h3>
      <div class="card">
        <div class="row" style="align-items:end;gap:8px;flex-wrap:nowrap">
          <div style="flex:1;min-width:0"><label style="margin-top:0">Mês da venda</label><input type="month" id="cancMonth" style="width:100%"></div>
          <button class="btn" id="cancMonthGo">Ver</button>
          <button class="btn btn-ghost" id="cancAll" title="Mostrar todos os meses">Todos</button>
        </div>
        <div id="cancBody" style="margin-top:10px"><p class="muted">Carregando…</p></div>
      </div>
    </div>
    <div class="foot">Desenvolvido pela Wisionarium</div>`;
  let commSector = '';
  let commStore = store.user?.role === 'manager' ? String(store.user.store_id || '') : '';
  let commTab = 'comm';
  let commQ = '';
  let commStoreF = '';
  let commSeller = '';
  let cancMonth = '';
  let cacheSummary = null;
  let cacheDiscounts = [];
  let cacheCanceled = [];
  let cacheAllDiscs = [];
  const commNorm = (s) => normSearch(s);
  const matchStore = (storeName) => !commStoreF || commNorm(storeName || '') === commNorm(commStoreF) || String(storeName || '') === String(commStoreF);
  const matchSeller = (sellerId) => !commSeller || String(sellerId) === String(commSeller);
  const showTab = (tab) => {
    commTab = tab;
    $$('#commTabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
    $('#tabComm').style.display = tab === 'comm' ? '' : 'none';
    $('#tabCanc').style.display = tab === 'canc' ? '' : 'none';
  };
  $('#commTabs').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    showTab(b.dataset.tab);
  };
  const applyCommFilter = () => {
    renderCommRows();
    renderDiscs();
    renderCancs();
  };
  $('#commGo').onclick = () => {
    commQ = $('#commQ').value.trim();
    commStoreF = $('#commStoreF').value || '';
    commSeller = $('#commSellerF').value || '';
    applyCommFilter();
  };
  $('#cancMonthGo').onclick = () => { cancMonth = $('#cancMonth').value || ''; renderCancs(); };
  $('#cancMonth').onchange = () => { cancMonth = $('#cancMonth').value || ''; renderCancs(); };
  $('#cancAll').onclick = () => { cancMonth = ''; $('#cancMonth').value = ''; renderCancs(); };
  let commDeb = null;
  $('#commQ').oninput = () => { clearTimeout(commDeb); commDeb = setTimeout(() => { commQ = $('#commQ').value.trim(); applyCommFilter(); }, 400); };
  $('#commStoreF').onchange = () => { commStoreF = $('#commStoreF').value || ''; applyCommFilter(); };
  $('#commSellerF').onchange = () => { commSeller = $('#commSellerF').value || ''; applyCommFilter(); };
  $('#commSectorS').onchange = () => { commSector = $('#commSectorS').value || ''; load(); };
  const loadStoreFilter = async () => {
    const sel = $('#commStoreF');
    if (!sel) return;
    if (store.user?.role === 'manager') {
      sel.innerHTML = `<option value="">Minha loja</option>`;
      sel.disabled = true;
      return;
    }
    try {
      const { stores } = await api('/api/stores');
      const names = [...new Set((stores || []).map((s) => s.name))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
      sel.innerHTML = `<option value="">Todas as lojas</option>` + names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    } catch { /* mantém só "Todas as lojas" */ }
  };
  const syncSellerFilter = () => {
    const sel = $('#commSellerF');
    if (!sel || !cacheSummary) return;
    const keep = commSeller || sel.value || '';
    const opts = [...(cacheSummary.s.rows || [])]
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'))
      .map((r) => `<option value="${r.seller_id}">${esc(r.name)}</option>`).join('');
    sel.innerHTML = `<option value="">Todas as vendedoras</option>` + opts;
    sel.value = keep;
    commSeller = sel.value || '';
  };
  const load = async () => {
    const month = $('#cMonth').value || t.slice(0, 7);
    const box = $('#cBody');
    box.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      const s = await api(`/api/commissions/summary?month=${month}${commSector ? `&sector=${commSector}` : ''}${commStore ? `&store_id=${commStore}` : ''}`);
      const totDisc = s.total_disc_cents ?? s.rows.reduce((a, r) => a + (Number(r.disc_cents) || 0), 0);
      const totNet = s.total_net_cents ?? (Number(s.total_month_cents || 0) - totDisc);
      const totDiscTxt = (Number(totDisc) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      const totNetTxt = (Math.max(0, Number(totNet)) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      cacheSummary = { s, month, totDisc, totDiscTxt, totNet, totNetTxt };
      syncSellerFilter();
      renderCommRows();
      await loadDiscs(month);
      await loadCancs(month);
    } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  };
  const renderCommRows = () => {
    if (!cacheSummary) return;
    const { s, month, totDisc, totDiscTxt, totNet, totNetTxt } = cacheSummary;
    const box = $('#cBody');
    if (!box) return;
    const q = commNorm(commQ);
    const rows = (s.rows || []).filter((r) => {
      if (!matchSeller(r.seller_id)) return false;
      if (!matchStore(r.store_name)) return false;
      if (!q) return true;
      return commNorm(r.name).includes(q) || commNorm(r.pix_key).includes(q) || commNorm(r.store_name).includes(q);
    });
    box.innerHTML = `
        <p class="muted" style="font-size:13px">Bruto: <b class="mono">${fmtBRL(s.total_month_cents)}</b> • Descontos: <b class="mono">-${totDiscTxt}</b> • Líquido: <b class="mono">${totNetTxt}</b>${(q || commStoreF || commSeller) && rows.length !== (s.rows || []).length ? ` • filtro: <b>${rows.length}</b> de <b>${(s.rows || []).length}</b>` : ''}</p>
        ${rows.length ? compactListHTML(rows, (r) => {
          const qtd = fmtV(r.sales_credit ?? r.sales_count ?? 0);
          const dq = Number(r.disc_qty) || 0;
          const dc = Number(r.disc_cents) || 0;
          const net = r.net_cents != null ? Number(r.net_cents) : Math.max(0, Number(r.month_cents || 0) - dc);
          return `
          <div class="sale-card" style="padding:10px 12px"><div class="row" style="justify-content:space-between;align-items:flex-start">
            <span><b>${esc(r.name)}</b> ${sectorTag(r.sector)}${r.store_name ? ` ${storeTag(r.store_name)}` : ''}${r.active ? '' : ' <span class="muted" style="font-size:12px">(inativa)</span>'}</span>
            <span style="text-align:right;flex:none;margin-left:8px"><span class="mono" style="font-size:13px;font-weight:800">${fmtBRL(net)}</span><br><button class="btn" style="font-size:11px;padding:2px 8px;margin-top:4px" data-pdfsel="${r.seller_id}">📄 PDF</button><br><button class="btn" style="font-size:11px;padding:2px 8px;margin-top:4px" data-disc="${r.seller_id}">desconto de comissão</button></span>
          </div>
          <div class="muted" style="font-size:12px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${qtd} vendas${dq > 0 ? ` • ${fmtV(dq)} desc. (-${fmtBRL(dc)})` : ''} • ${r.pix_key ? `<b class="mono">${esc(r.pix_key)}</b> <button class="btn" style="font-size:11px;padding:2px 8px" data-pix="${esc(r.pix_key)}">copiar</button>` : 'sem chave PIX'}</div>
          ${dq > 0 || Number(r.month_cents || 0) > 0 ? `<div class="muted" style="font-size:11px;margin-top:2px">Bruto ${fmtBRL(r.month_cents)}${dq > 0 ? ` • Desconto -${fmtBRL(dc)}` : ''}</div>` : ''}
          </div>`;
        }, 8) : '<div class="card empty">Nenhuma vendedora encontrada para essa busca.</div>'}
        <div class="row" style="gap:8px;margin-top:10px"><button class="btn btn-big" id="copyComm" style="flex:1">Copiar resumo</button><button class="btn btn-big btn-primary" id="pdfComm" style="flex:1">Baixar PDF comissão</button></div>`;
    bindCompactList(box);
    $('#copyComm').onclick = async () => {
      const msg = `*COMISSÕES — ${month}*\nBruto: ${(s.total_month_cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} • Descontos: -${totDiscTxt} • Líquido: ${totNetTxt}\n` +
        s.rows.map((r) => {
          const dq2 = Number(r.disc_qty) || 0;
          const dc2 = Number(r.disc_cents) || 0;
          const net2 = r.net_cents != null ? Number(r.net_cents) : Math.max(0, Number(r.month_cents || 0) - dc2);
          return `• ${r.name} - vendas ${fmtV(r.sales_credit ?? r.sales_count ?? 0)} - desc ${fmtV(dq2)} (-${(dc2 / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}) - comissão ${(r.month_cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} - receber ${(net2 / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`;
        }).join('\n');
      await navigator.clipboard.writeText(msg).catch(() => {});
      toast('Resumo copiado!');
    };
    $('#pdfComm').onclick = () => openCommissionsPDF(s.rows, month, s.total_month_cents, totDisc, totNet);
    $$('#cBody [data-pix]').forEach((b) => (b.onclick = async (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      await navigator.clipboard.writeText(b.dataset.pix || '').catch(() => {});
      toast('Chave PIX copiada!');
    }));
    $$('#cBody [data-pdfsel]').forEach((b) => (b.onclick = (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      const row = (s.rows || []).find((x) => String(x.seller_id) === String(b.dataset.pdfsel));
      if (row) openSellerCommissionPDF(row, month);
    }));
    $$('#cBody [data-disc]').forEach((b) => (b.onclick = (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      modalDiscount(null, s.rows, month, Number(b.dataset.disc), load);
    }));
  };
  const loadDiscs = async (month) => {
    const el = $('#discBody');
    if (!el) return;
    el.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      const { discounts } = await api(`/api/commissions/discounts?month=${month}`);
      cacheDiscounts = discounts || [];
      renderDiscs();
    } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  };
  // mês em que o cancelamento foi lançado (usado no aviso de "aguardando desconto")
  const inCancelMonth = (c, month) => {
    const cat = String(c.canceled_at || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(cat)) return cat === month;
    return String(c.sale_date || '').slice(0, 7) === month;
  };
  // mês da venda cancelada (usado no filtro do histórico)
  const inSaleMonth = (c, month) => String(c.sale_date || '').slice(0, 7) === month;
  const renderDiscs = () => {
    const el = $('#discBody');
    if (!el) return;
    const month = $('#cMonth').value || t.slice(0, 7);
    const q = commNorm(commQ);
    const list = (cacheDiscounts || []).filter((d) => {
      if (!matchSeller(d.seller_id)) return false;
      if (!matchStore(d.store_name)) return false;
      if (!q) return true;
      return commNorm(d.seller_name).includes(q) || commNorm(d.customer_name).includes(q) || commNorm(d.product).includes(q) || commNorm(d.note).includes(q);
    });
    const byCanc = {};
    for (const d of cacheAllDiscs || []) {
      if (!d.canceled_sale_id) continue;
      (byCanc[d.canceled_sale_id] = byCanc[d.canceled_sale_id] || []).push(d);
    }
    const pend = (cacheCanceled || []).filter((c) => !c.archived && !(byCanc[c.id] || []).length && inCancelMonth(c, month));
    const alertBox = $('#cancAlert');
    if (alertBox) {
      alertBox.innerHTML = pend.length
        ? `<p class="muted" style="font-size:12px;margin:0 0 10px"><b>${pend.length}</b> cancelada(s) aguardando desconto (ver abaixo).</p>`
        : '';
    }
    el.innerHTML = list.length ? list.map((d) => `
          <div class="row" style="justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding:8px 0">
            <div><b>${esc(d.seller_name)}</b> <span class="muted" style="font-size:12px">${fmtV(d.qty)} desc. • ref ${esc(d.month_ref || '—')}${d.note ? ` • ${esc(d.note)}` : ''}</span>
            ${(d.customer_name || d.product) ? `<div class="muted" style="font-size:12px">🧾 ${esc(d.customer_name || '—')} • ${esc(d.product || '—')}${d.sale_date ? ` • vendida ${fmtDateBR(d.sale_date)}` : ''}${d.canceled_at ? ` • cancelada ${fmtDateBR(String(d.canceled_at).slice(0, 10))}` : ''}</div>` : ''}</div>
            <div class="row" style="align-items:center;gap:6px"><b class="mono">-${fmtBRL(d.amount_cents)}</b>
              <button class="btn" data-dedit="${d.id}">Editar</button>
              <button class="btn btn-ghost" data-ddel="${d.id}">🗑️</button>
            </div>
          </div>`).join('') : '<div class="empty">Nenhum desconto lançado neste mês.</div>';
    const addBtn = $('#discAdd');
    if (addBtn) addBtn.onclick = () => modalDiscount(null, null, month, null, async () => { await load(); });
    $$('#discBody [data-dedit]').forEach((b) => (b.onclick = async () => {
      try {
        const cur = (cacheDiscounts || []).find((x) => String(x.id) === String(b.dataset.dedit));
        modalDiscount(cur, null, month, cur?.seller_id, async () => { await load(); });
      } catch (err) { toast(err.message, 'err'); }
    }));
    $$('#discBody [data-ddel]').forEach((b) => (b.onclick = async () => {
      if (!confirm('Excluir este desconto? O líquido volta a subir.')) return;
      try { await api(`/api/commissions/discounts/${b.dataset.ddel}`, { method: 'DELETE' }); toast('Excluído!'); await load(); }
      catch (err) { toast(err.message, 'err'); }
    }));
  };
  // histórico de vendas canceladas (auditoria) + atalho p/ lançar desconto vinculado
  const loadCancs = async (month) => {
    const el = $('#cancBody');
    if (!el) return;
    el.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      const [{ canceled }, { discounts: allDiscs }] = await Promise.all([
        api('/api/sales/canceled'),
        api('/api/commissions/discounts').catch(() => ({ discounts: [] })),
      ]);
      cacheCanceled = canceled || [];
      cacheAllDiscs = allDiscs || [];
      renderCancs();
    } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  };
  const renderCancs = () => {
    const el = $('#cancBody');
    if (!el) return;
    const month = $('#cMonth').value || t.slice(0, 7);
    const q = commNorm(commQ);
    const byCanc = {};
    for (const d of cacheAllDiscs || []) {
      if (!d.canceled_sale_id) continue;
      (byCanc[d.canceled_sale_id] = byCanc[d.canceled_sale_id] || []).push(d);
    }
    const list = (cacheCanceled || []).filter((c) => {
      if (cancMonth && !inSaleMonth(c, cancMonth)) return false;
      if (commSeller && !(c.participants || []).some((p) => String(p.seller_id) === String(commSeller))) return false;
      if (!q) return true;
      const parts = (c.participants || []).map((p) => p.seller_name).join(' ');
      return commNorm(c.customer_name).includes(q) || commNorm(c.product).includes(q) || commNorm(parts).includes(q);
    });
    const vazio = (cacheCanceled || []).length
      ? (commQ ? 'Nada encontrado para essa busca.' : (cancMonth ? 'Nenhuma venda cancelada neste mês.' : 'Nenhuma venda cancelada.'))
      : 'Nenhuma venda cancelada.';
    el.innerHTML = list.length ? compactListHTML(list, (c) => {
      const parts = (c.participants || []).map((p) => esc(p.seller_name)).join(', ');
      // arquivadas (90+ dias) são só leitura: sem vínculo de desconto nem ações
      const linkedDiscs = c.archived ? [] : (byCanc[c.id] || []);
      const status = c.archived
        ? `<span class="chip" style="font-size:10px" title="Registro com mais de 90 dias (somente leitura)">arquivada</span>`
        : linkedDiscs.length
          ? `<span class="chip wa">descontado</span>`
          : `<span class="chip lime">sem desconto lançado</span>`;
      return `<div class="sale-card" style="padding:10px 12px">
        <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap"><b>${esc(c.customer_name)}</b>${status}</div>
        <div class="muted" style="font-size:12.5px;margin-top:2px">🧾 ${esc(c.product)} • ${esc(c.color)} • ${esc(normalizeChannel(c.channel))}</div>
        <div class="muted" style="font-size:12px;margin-top:2px">Vendida ${fmtDateBR(c.sale_date)} • Cancelada ${c.canceled_at ? fmtDateBR(String(c.canceled_at).slice(0, 10)) : '—'} • 👥 ${parts}${c.reason ? ` • ${esc(c.reason)}` : ''}${c.note ? ` • ${esc(c.note)}` : ''}</div>
        ${c.archived ? '' : `<div class="row" style="margin-top:6px;gap:8px">${linkedDiscs.length ? '' : `<button class="btn" style="font-size:12px;padding:6px 10px" data-claunch="${c.id}">Lançar desconto</button>`}<button class="btn btn-ghost" style="font-size:12px;padding:6px 10px" data-cdel="${c.id}" title="Excluir registro em definitivo">🗑️</button></div>`}
      </div>`;
    }, 6) : `<div class="card empty">${vazio}</div>`;
    bindCompactList(el);
    $$('#cancBody [data-claunch]').forEach((b) => (b.onclick = (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      const canc = (cacheCanceled || []).find((x) => String(x.id) === String(b.dataset.claunch) && !x.archived);
      if (!canc) return;
      const firstSeller = (canc.participants || [])[0];
      modalDiscount(null, null, month, firstSeller ? firstSeller.seller_id : null, async () => { await load(); }, canc);
    }));
    $$('#cancBody [data-cdel]').forEach((b) => (b.onclick = async (e) => {
      if (e && e.stopPropagation) e.stopPropagation();
      if (!confirm('Excluir este registro de cancelada EM DEFINITIVO?\n\nSome do histórico e da aba Canc. da vendedora.')) return;
      try { await api(`/api/sales/canceled/${b.dataset.cdel}`, { method: 'DELETE' }); toast('Registro excluído!'); await load(); }
      catch (err) { toast(err.message, 'err'); }
    }));
  };
  $('#cGo').onclick = load;
  await loadStoreFilter();
  await load();
}

// PDF individual: vendas do mês + resumo de comissão de uma pessoa
async function openSellerCommissionPDF(row, month) {
  const monthLabel = (() => {
    const m = String(month || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return String(month || '');
    const nomes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    return `${nomes[Number(m[2]) - 1]} de ${m[1]}`;
  })();
  const brl = (c) => ((Number(c) || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const win = window.open('', '_blank');
  if (!win) { toast('Permita pop-up para baixar o PDF.', 'err'); return; }
  win.document.write('<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Gerando…</title></head><body style="font-family:Arial,sans-serif;padding:24px">Gerando PDF…</body></html>');
  win.document.close();
  try {
    const [{ sales }, { discounts }] = await Promise.all([
      api(`/api/commissions/sales?month=${month}&seller_id=${row.seller_id}`),
      api(`/api/commissions/discounts?month=${month}&seller_id=${row.seller_id}`).catch(() => ({ discounts: [] })),
    ]);
    // o endpoint já entrega cada venda com o valor exato da comissão (amount_cents), em ordem de data
    const list = sales || [];
    const creditOf = (s) => Number(s.amount_cents || 0);
    const totalCredits = list.reduce((a, s) => a + creditOf(s), 0);
    const gross = Number(row.month_cents) || 0;
    const discCents = Number(row.disc_cents) || 0;
    const net = row.net_cents != null ? Number(row.net_cents) : Math.max(0, gross - discCents);
    const paid = Number(row.paid_month_cents) || 0;
    const toReceive = Math.max(0, net - paid);
    const discQty = Number(row.disc_qty) || 0;
    const saleRows = list.map((s) => `<tr>
      <td style="white-space:nowrap">${esc(fmtDateBR(s.sale_date))}</td>
      <td>${esc(s.customer_name || '—')}${s.is_bonus ? ' ⭐' : ''}</td>
      <td>${esc(s.product || '—')}</td>
      <td>${esc(s.color || '—')}</td>
      <td>${esc(normalizeChannel(s.channel))}</td>
      <td style="text-align:right;white-space:nowrap">${esc(brl(creditOf(s)))}</td>
    </tr>`).join('');
    const discRows = (discounts || []).map((d) => {
      const dt = String(d.canceled_at || d.sale_date || d.created_at || '').slice(0, 10);
      return `<tr>
        <td style="white-space:nowrap">${dt ? esc(fmtDateBR(dt)) : '—'}</td>
        <td>${esc(d.customer_name || '—')}</td>
        <td>${esc(d.product || '—')}</td>
        <td style="text-align:center">${esc(fmtV(d.qty))}</td>
        <td style="text-align:right;white-space:nowrap">-${esc(brl(d.amount_cents))}</td>
      </tr>`;
    }).join('');
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comissão — ${esc(row.name)} — ${esc(monthLabel)}</title>
    <style>
      body{font-family:Arial,Helvetica,sans-serif;color:#111;padding:26px;max-width:820px;margin:0 auto}
      h1{font-size:18px;margin:0}
      h2{font-size:12px;margin:22px 0 8px;text-transform:uppercase;letter-spacing:.05em;color:#333}
      .sub{font-size:13px;margin-top:8px;line-height:1.6}
      table{width:100%;border-collapse:collapse;font-size:11px}
      th,td{border:1px solid #999;padding:6px 7px}
      th{background:#f0f0f0;text-align:left}
      tfoot td{font-weight:700}
      .box{border:1px solid #999;padding:12px;margin-top:6px;font-size:12px}
      .box .l{display:flex;justify-content:space-between;gap:12px;padding:3px 0}
      .box .tot{border-top:1px solid #999;margin-top:6px;padding-top:8px;font-weight:700;font-size:13px}
      .foot{margin-top:20px;font-size:10px;color:#666}
    </style></head><body>
    <h1>COMISSÃO INDIVIDUAL — ${esc(monthLabel)}</h1>
    <div class="sub"><b>${esc(row.name)}</b> • ${esc(row.store_name || 'Sede')} • ${row.sector === 'presencial' ? 'Presencial' : 'Online'}<br>PIX: ${row.pix_key ? `<b>${esc(row.pix_key)}</b>` : 'não cadastrado'}</div>
    <h2>Vendas do mês</h2>
    <table><thead><tr><th>Data</th><th>Cliente</th><th>Produto</th><th>Cor</th><th>Canal</th><th style="text-align:right">Comissão</th></tr></thead>
    <tbody>${saleRows || '<tr><td colspan="6">Nenhuma venda registrada no mês.</td></tr>'}</tbody>
    <tfoot><tr><td colspan="5">${list.length} venda(s)</td><td style="text-align:right">${esc(brl(totalCredits))}</td></tr></tfoot></table>
    <h2>Resumo</h2>
    <div class="box">
      <div class="l"><span>Comissão bruta do mês</span><b>${esc(brl(gross))}</b></div>
      ${discQty > 0 ? `<div class="l"><span>Descontos (${esc(fmtV(discQty))})</span><b>-${esc(brl(discCents))}</b></div>` : ''}
      <div class="l"><span>Líquido do mês</span><b>${esc(brl(net))}</b></div>
      <div class="l"><span>Já pago no mês</span><b>${esc(brl(paid))}</b></div>
      <div class="l tot"><span>A receber do mês</span><b>${esc(brl(toReceive))}</b></div>
    </div>
    ${(discounts || []).length ? `<h2>Descontos lançados</h2><table><thead><tr><th>Data</th><th>Cliente</th><th>Produto</th><th style="text-align:center">Qtd</th><th style="text-align:right">Valor</th></tr></thead><tbody>${discRows}</tbody></table>` : ''}
    <div class="foot">Emitido em ${esc(new Date().toLocaleString('pt-BR'))} • SellDay</div>
    <script>window.onload=()=>setTimeout(()=>window.print(),350)<\/script></body></html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  } catch (e) {
    try { win.close(); } catch {}
    toast(e.message, 'err');
  }
}

function openCommissionsPDF(rows, month, totalCents, totDisc, totNet) {
  const monthLabel = (() => {
    const m = String(month || '').match(/^(\d{4})-(\d{2})$/);
    if (!m) return String(month || '');
    const nomes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    return `${nomes[Number(m[2]) - 1]} de ${m[1]}`;
  })();
  const brl = (c) => ((Number(c) || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const totalTxt = brl(totalCents);
  const discTxt = brl(totDisc ?? (rows || []).reduce((a, r) => a + (Number(r.disc_cents) || 0), 0));
  const netTxt = brl(Math.max(0, Number(totNet ?? ((Number(totalCents) || 0) - (Number(totDisc) || 0)))));
  const trs = (rows || []).map((r) => {
    const qtd = fmtV(r.sales_credit ?? r.sales_count ?? 0);
    const dq = Number(r.disc_qty) || 0;
    const dc = Number(r.disc_cents) || 0;
    const net = r.net_cents != null ? Number(r.net_cents) : Math.max(0, Number(r.month_cents || 0) - dc);
    const canc = dq > 0 ? `${fmtV(dq)} (-${brl(dc)})` : '0';
    return `<tr><td>${esc(r.name)}</td><td>${esc(r.store_name || '—')}</td><td style="text-align:center">${esc(qtd)}</td><td>${esc(r.pix_key || '—')}</td><td style="text-align:center">${esc(canc)}</td><td style="text-align:right">${esc(brl(r.month_cents))}</td><td style="text-align:right;font-weight:700">${esc(brl(net))}</td></tr>`;
  }).join('');
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comissões — ${esc(monthLabel)}</title>
  <style>body{font-family:Arial,Helvetica,sans-serif;color:#111;padding:24px}h1{font-size:18px;margin:0}p.total{margin:6px 0 14px;font-size:13px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #999;padding:7px}th{background:#f0f0f0;text-align:left}tfoot td{font-weight:700}</style></head><body>
  <h1>COMISSÕES — ${esc(monthLabel)}</h1><p class="total">Bruto: ${esc(totalTxt)} • Descontos: -${esc(discTxt)} • Líquido: ${esc(netTxt)}</p>
  <table><thead><tr><th>Vendedor</th><th>Loja</th><th style="text-align:center">Vendas</th><th>Chave PIX</th><th style="text-align:center">Descontos</th><th style="text-align:right">Comissão</th><th style="text-align:right">Valor a receber</th></tr></thead>
  <tbody>${trs || '<tr><td colspan="7">Sem comissões neste mês.</td></tr>'}</tbody>
  <tfoot><tr><td colspan="5">Total</td><td style="text-align:right">${esc(totalTxt)}</td><td style="text-align:right">${esc(netTxt)}</td></tr></tfoot></table>
  <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`;
  const w = window.open('', '_blank');
  if (!w) { toast('Permita pop-up para baixar o PDF.', 'err'); return; }
  w.document.write(html);
  w.document.close();
}

function discBasePreview(seller) {
  if (!seller) return 2500;
  const isMain = !seller.store_name || seller.store_name === 'Sede';
  if (!isMain) return 2500;
  return (seller.sector || 'online') === 'presencial' ? 3500 : 2500;
}
function discPreviewCents(qty, base) {
  const q = Number(String(qty ?? '').replace(',', '.'));
  if (!Number.isFinite(q) || q <= 0) return 0;
  const ip = Math.floor(q);
  const fr = q - ip;
  let t = ip * base;
  if (fr >= 0.75) t += base;
  else if (fr >= 0.25) t += Math.round(base / 2);
  return t;
}
function modalDiscount(cur, sellers, monthDisc, presetSellerId, reload, presetCanc) {
  const list = Array.isArray(sellers) && sellers.length ? sellers : null;
  const selOpts = list
    ? list.map((s) => `<option value="${s.seller_id}" ${String(presetSellerId ?? cur?.seller_id ?? presetCanc?.participants?.[0]?.seller_id ?? '') === String(s.seller_id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')
    : `<option value="${esc(String(presetSellerId ?? cur?.seller_id ?? presetCanc?.participants?.[0]?.seller_id ?? ''))}">${esc(cur?.seller_name || presetCanc?.participants?.[0]?.seller_name || 'Vendedora')}</option>`;
  const needSellerList = !list;
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">${cur ? 'Editar desconto de comissão' : 'Desconto de comissão'}</h3>
    <p class="muted" style="font-size:13px">Desconta da comissão sem cancelar a venda. Qtd aceita 0,5 (dividida). Valor calculado sozinho.</p>
    <form id="fDisc">
      <label>Vendedora *</label><select id="dSeller" ${cur ? 'disabled' : ''}>${selOpts}</select>
      <label>Nome do cliente</label><input id="dCustomer" maxlength="120" placeholder="Nome do cliente" value="${esc(cur?.customer_name || presetCanc?.customer_name || '')}">
      <label>Produto/modelo</label><input id="dProduct" maxlength="120" placeholder="Ex: bike aro 29" value="${esc(cur?.product || presetCanc?.product || '')}">
      <input id="dMonthDisc" type="hidden" value="${esc(cur?.month_disc || monthDisc || todayISO().slice(0, 7))}">
      <label>Mês da venda (ref. p/ registro)</label><input id="dMonthRef" type="month" value="${esc(cur?.month_ref || (presetCanc?.sale_date || '').slice(0, 7) || '')}" ${presetCanc ? 'disabled' : ''}>
      <label>Qtd a descontar *</label><input id="dQty" inputmode="decimal" required placeholder="Ex: 2,5" value="${esc(cur ? String(cur.qty).replace('.', ',') : (presetCanc ? String((presetCanc.participants || []).find((p) => String(p.seller_id) === String(presetSellerId ?? presetCanc?.participants?.[0]?.seller_id))?.credit ?? presetCanc?.participants?.[0]?.credit ?? '').replace('.', ',') : ''))}">
      <p class="muted" style="font-size:12px;margin:4px 0" id="dPrev"></p>
      <label><span style="font-weight:normal;font-size:12px"><input type="checkbox" id="dManual" style="width:auto"> editar valor manual</span></label>
      <label>Valor a descontar (R$) *</label><input id="dVal" inputmode="decimal" placeholder="Calculado sozinho" value="${esc(cur ? (Number(cur.amount_cents) / 100).toFixed(2).replace('.', ',') : '')}">
      <label>Motivo/obs</label><input id="dNote" maxlength="140" placeholder="Ex: cliente desistiu bike mês 4" value="${esc(cur?.note || '')}">
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Salvar desconto</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Voltar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  const sellerById = (id) => (list || []).find((x) => String(x.seller_id) === String(id));
  const refreshPrev = () => {
    const q = $('#dQty').value;
    const manual = $('#dManual').checked;
    const s = sellerById($('#dSeller').value);
    const base = discBasePreview(s || { sector: 'online', store_name: 'Sede' });
    const auto = discPreviewCents(q, base) / 100;
    $('#dPrev').textContent = `Valor calculado: ${auto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} (base ${base === 3500 ? 'presencial R$35/R$17,50' : 'R$25/R$12,50'})`;
    if (!manual) $('#dVal').value = auto ? auto.toFixed(2).replace('.', ',') : '';
    $('#dVal').disabled = !manual;
  };
  $('#dQty').oninput = refreshPrev;
  $('#dSeller').onchange = refreshPrev;
  $('#dManual').onchange = refreshPrev;
  refreshPrev();
  if (needSellerList) {
    api('/api/commissions/summary?month=' + encodeURIComponent(cur?.month_disc || monthDisc || todayISO().slice(0, 7))).then((s) => {
      const el = $('#dSeller');
      if (!el || !s.rows) return;
      el.innerHTML = s.rows.map((x) => `<option value="${x.seller_id}" ${String(presetSellerId ?? cur?.seller_id ?? '') === String(x.seller_id) ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
      refreshPrev();
    }).catch(() => {});
  }
  $('#fDisc').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const seller_id = Number($('#dSeller').value);
      const month_disc = $('#dMonthDisc').value;
      const month_ref = $('#dMonthRef').value || '';
      const manual = $('#dManual').checked;
      const valStr = String($('#dVal').value || '').trim().replace(',', '.');
      const body = { seller_id, month_disc, month_ref, qty: String($('#dQty').value).replace(',', '.'), note: $('#dNote').value, customer_name: $('#dCustomer')?.value || '', product: $('#dProduct')?.value || '' };
      // aberto pelo histórico de vendas canceladas: mantém o vínculo automático
      if (!cur && presetCanc) body.canceled_sale_id = Number(presetCanc.id);
      if (manual && valStr !== '') body.amount_cents = Math.round(Number(valStr) * 100);
      if (cur) await api(`/api/commissions/discounts/${cur.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await api('/api/commissions/discounts', { method: 'POST', body: JSON.stringify(body) });
      closeModal(); toast('Desconto salvo!'); if (reload) reload();
    } catch (err) { toast(err.message, 'err'); }
  };
}

function modalPagar(row, month, reload) {
  const maxReais = (row.pending_cents / 100).toFixed(2);
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">Pagar — ${esc(row.name)}</h3>
    <p class="muted" style="font-size:13px">Pendente total: <b class="mono">${fmtBRL(row.pending_cents)}</b>${row.pix_key ? `<br><b class="mono">${esc(row.pix_key)}</b> <button class="btn" style="font-size:11px;padding:2px 8px" type="button" id="payPixCopy">copiar</button>` : '<br><span style="font-size:12px">Sem chave PIX cadastrada.</span>'}</p>
    <form id="fPay">
      <label>Valor (R$) *</label><input id="payVal" type="number" min="0.01" step="0.01" max="${maxReais}" value="${maxReais}" required>
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Confirmar pagamento</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#payPixCopy') && ($('#payPixCopy').onclick = async () => { await navigator.clipboard.writeText(row.pix_key || '').catch(() => {}); toast('Chave PIX copiada!'); });
  $('#fPay').onsubmit = async (e) => {
    e.preventDefault();
    const cents = Math.round(Number($('#payVal').value) * 100);
    if (!confirm(`Confirmar pagamento de ${(cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} para ${row.name}?`)) return;
    try {
      await api('/api/commissions/payouts', { method: 'POST', body: JSON.stringify({ seller_id: row.seller_id, amount_cents: cents, month }) });
      closeModal(); toast('Pagamento registrado!'); if (reload) reload();
    } catch (err) { toast(err.message, 'err'); }
  };
}

async function viewSellerDetail(app, id) {
  const m = monthRange(0), pm = monthRange(-1);
  app.innerHTML = `<div class="card"><p class="muted">Carregando…</p></div>`;
  const d = await api(`/api/stats/seller/${id}?from=${m.from}&to=${m.to}&cfrom=${pm.from}&cto=${pm.to}`);
  const max = Math.max(0.1, ...d.daily.map((x) => x.sales));
  app.innerHTML = `
    <a href="#/admin" class="muted" style="font-size:13px">← Voltar</a>
    <h2 style="margin:6px 0;display:flex;align-items:center;gap:10px"><span class="ava" style="width:48px;height:48px;font-size:20px;flex:none">${d.seller.avatar_url ? `<img src="${d.seller.avatar_url}" alt="">` : esc((d.seller.name || '?')[0].toUpperCase())}</span><span>${esc(d.seller.name)} ${sectorTag(d.seller.sector)} ${storeTag(d.seller.store_name)}</span></h2>
    ${kpiCardsDetail(d.current, d.seller)}
    ${(d.byStore || []).length > 1 ? `
    <div class="card" style="margin-top:12px">
      <b>Por loja (mês)</b>
      <table><tbody>
        ${(d.byStore || []).map((b) => `<tr><td>${storeTag(b.store_name)}</td><td class="mono"><b>${fmtV(b.sales)}</b> vendas</td><td class="mono">${b.records} registro(s)</td></tr>`).join('')}
      </tbody></table>
    </div>` : ''}
    <div class="card" style="margin-top:12px">
      <b>Comparação com mês anterior</b>
      <table><thead><tr><th></th><th>Atual</th><th>Anterior</th><th>Δ</th></tr></thead><tbody>
        <tr><td>Vendas</td><td class="mono">${fmtV(d.current.salesCredit)}</td><td class="mono">${fmtV(d.compare.salesCredit)}</td><td class="${(d.deltas.sales ?? 0) >= 0 ? 'delta-up' : 'delta-down'}">${d.deltas.sales == null ? '—' : (d.deltas.sales >= 0 ? '↑ ' : '↓ ') + fmtPct(Math.abs(d.deltas.sales)).replace('%', '') + '%'}</td></tr>
        ${(d.seller.sector || 'online') === 'presencial' ? '' : `
        <tr><td>Chamadas</td><td class="mono">${fmtInt(d.current.calls)}</td><td class="mono">${fmtInt(d.compare.calls)}</td><td>${d.deltas.calls == null ? '—' : fmtPct(d.deltas.calls)}</td></tr>
        <tr><td>Conversão</td><td class="mono">${fmtPct(d.current.conversion)}</td><td class="mono">${fmtPct(d.compare.conversion)}</td><td>${d.deltas.conversion == null ? '—' : fmtPct(d.deltas.conversion)}</td></tr>`}
      </tbody></table>
    </div>
    <div class="section-head" style="flex-wrap:wrap;gap:8px">
      <h3 class="section-title">Histórico de vendas</h3>
      <span class="chip cancel-count" title="Cancelamentos do mês em que a vendedora participou">${d.canceledCount || 0} cancelamento${(d.canceledCount || 0) === 1 ? '' : 's'} no mês</span>
    </div>
    <div id="sellerHistory">${(d.history || []).length ? compactListHTML(d.history, (x) => sellerHistoryCard(x, d.seller.id), 8) : '<div class="card empty">Nenhuma venda neste mês.</div>'}</div>
    <h3 class="section-title">Evolução diária (vendas)</h3>
    <div class="card">${d.daily.length ? d.daily.map((x) => `<div class="bar-row"><span>${fmtDateBR(x.date).slice(0, 5)}</span><div class="bar"><div style="width:${(x.sales / max) * 100}%"></div></div><b class="mono">${fmtV(x.sales)}</b></div>`).join('') : '<div class="empty">Sem vendas no período.</div>'}</div>
  `;
  bindCompactList($('#sellerHistory'));
}

let reportSector = '';
let reportStore = '';
let reportMode = 'dia';

function downloadTrafficCSV(reportData) {
  const { from, to, sales } = reportData;
  const header = ['Data', 'ID', 'Cliente', 'Produto', 'Cor', 'Canal', 'Origem do Tráfego', 'Loja', 'Participantes', 'Crédito', 'Bônus'];
  const rows = sales.map((s) => [
    fmtDateBR(s.sale_date),
    s.id,
    s.customer_name,
    s.product,
    s.color,
    s.channel,
    s.traffic_source === 'anuncios' ? 'Anúncios' : 'Orgânico',
    s.store_name || 'Sede',
    (s.participants || []).map((p) => `${p.seller_name} (${p.credit})`).join(' + '),
    (s.participants || []).reduce((a, p) => a + Number(p.credit || 0), 0).toFixed(1),
    s.is_bonus ? 'Sim' : 'Não'
  ]);
  const csvContent = '\uFEFF' + [header, ...rows].map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  saveBlob(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }), `relatorio-trafego-${from}-a-${to}.csv`);
  toast('CSV de tráfego baixado com sucesso!');
}

async function downloadTrafficExcel(reportData) {
  if (!window.ExcelJS) return toast('Gerador de Excel carregando. Aguarde um instante.', 'err');
  toast('Gerando planilha Excel…');
  try {
    const { from, to, summary, sales } = reportData;
    const wb = new window.ExcelJS.Workbook();
    wb.creator = 'SellDay';

    const ws = wb.addWorksheet('Vendas Detalhadas');
    const head = ['Data', 'ID', 'Cliente', 'Produto', 'Cor', 'Canal', 'Origem do Tráfego', 'Loja', 'Participantes', 'Crédito', 'Bônus'];
    const widths = [14, 8, 26, 20, 14, 14, 20, 16, 28, 10, 10];
    ws.columns = head.map((h, i) => ({ header: h, key: 'c' + i, width: widths[i] }));

    for (const s of sales) {
      const isAnuncio = (s.traffic_source || 'organico') === 'anuncios';
      const row = ws.addRow({
        c0: fmtDateBR(s.sale_date),
        c1: s.id,
        c2: s.customer_name,
        c3: s.product,
        c4: s.color,
        c5: s.channel,
        c6: isAnuncio ? 'Anúncios' : 'Orgânico',
        c7: s.store_name || 'Sede',
        c8: (s.participants || []).map((p) => `${p.seller_name} (${p.credit})`).join(', '),
        c9: (s.participants || []).reduce((a, p) => a + Number(p.credit || 0), 0),
        c10: s.is_bonus ? 'Sim' : 'Não'
      });
      const trafficCell = row.getCell(7);
      trafficCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isAnuncio ? 'FFDDF4FF' : 'FFE8F8ED' }
      };
      trafficCell.font = { bold: true, color: { argb: isAnuncio ? 'FF0284C7' : 'FF16A34A' } };
    }
    styleSheet(ws, { numCols: [1, 9], rightCols: [1, 9] });

    const wsResumo = wb.addWorksheet('Resumo Indicadores');
    wsResumo.columns = [
      { header: 'Indicador', key: 'm', width: 28 },
      { header: 'Valor', key: 'v', width: 18 },
      { header: 'Detalhes', key: 'o', width: 36 }
    ];
    wsResumo.addRow({ m: 'Período', v: `${fmtDateBR(from)} até ${fmtDateBR(to)}`, o: '' });
    wsResumo.addRow({ m: 'Total de Vendas', v: summary.totalSales, o: `${summary.totalCredit} créditos totais` });
    wsResumo.addRow({ m: 'Vendas Orgânico', v: summary.organicoCount, o: `${summary.organicoPercent}% do total` });
    wsResumo.addRow({ m: '  - Orgânico WhatsApp', v: summary.organicoByChannel.WhatsApp, o: '' });
    wsResumo.addRow({ m: '  - Orgânico CRM', v: summary.organicoByChannel.CRM, o: '' });
    wsResumo.addRow({ m: '  - Orgânico Presencial', v: summary.organicoByChannel.Presencial, o: '' });
    wsResumo.addRow({ m: 'Vendas Anúncios', v: summary.anunciosCount, o: `${summary.anunciosPercent}% do total` });
    wsResumo.addRow({ m: '  - Anúncios WhatsApp', v: summary.anunciosByChannel.WhatsApp, o: '' });
    wsResumo.addRow({ m: '  - Anúncios CRM', v: summary.anunciosByChannel.CRM, o: '' });
    wsResumo.addRow({ m: '  - Anúncios Presencial', v: summary.anunciosByChannel.Presencial, o: '' });
    styleSheet(wsResumo, { rightCols: [1] });

    const buf = await wb.xlsx.writeBuffer();
    saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `relatorio-trafego-${from}-a-${to}.xlsx`);
    toast('Excel de tráfego baixado com sucesso!');
  } catch (e) {
    toast('Falha ao gerar Excel: ' + e.message, 'err');
  }
}

function downloadTrafficXML(reportData) {
  const { from, to, summary, sales } = reportData;
  const escXml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += `<relatorio_trafego periodo_de="${escXml(from)}" periodo_ate="${escXml(to)}" gerado_em="${new Date().toISOString()}">\n`;
  xml += '  <resumo>\n';
  xml += `    <total_vendas>${summary.totalSales}</total_vendas>\n`;
  xml += `    <total_creditos>${summary.totalCredit}</total_creditos>\n`;
  xml += '    <organico>\n';
  xml += `      <quantidade>${summary.organicoCount}</quantidade>\n`;
  xml += `      <porcentagem>${summary.organicoPercent}%</porcentagem>\n`;
  xml += '      <canais>\n';
  xml += `        <whatsapp>${summary.organicoByChannel.WhatsApp}</whatsapp>\n`;
  xml += `        <crm>${summary.organicoByChannel.CRM}</crm>\n`;
  xml += `        <presencial>${summary.organicoByChannel.Presencial}</presencial>\n`;
  xml += '      </canais>\n';
  xml += '    </organico>\n';
  xml += '    <anuncios>\n';
  xml += `      <quantidade>${summary.anunciosCount}</quantidade>\n`;
  xml += `      <porcentagem>${summary.anunciosPercent}%</porcentagem>\n`;
  xml += '      <canais>\n';
  xml += `        <whatsapp>${summary.anunciosByChannel.WhatsApp}</whatsapp>\n`;
  xml += `        <crm>${summary.anunciosByChannel.CRM}</crm>\n`;
  xml += `        <presencial>${summary.anunciosByChannel.Presencial}</presencial>\n`;
  xml += '      </canais>\n';
  xml += '    </anuncios>\n';
  xml += '  </resumo>\n';
  xml += '  <vendas>\n';
  for (const s of sales) {
    xml += '    <venda>\n';
    xml += `      <id>${s.id}</id>\n`;
    xml += `      <data>${escXml(s.sale_date)}</data>\n`;
    xml += `      <cliente>${escXml(s.customer_name)}</cliente>\n`;
    xml += `      <produto>${escXml(s.product)}</produto>\n`;
    xml += `      <cor>${escXml(s.color)}</cor>\n`;
    xml += `      <canal>${escXml(s.channel)}</canal>\n`;
    xml += `      <origem_trafego>${escXml(s.traffic_source || 'organico')}</origem_trafego>\n`;
    xml += `      <loja>${escXml(s.store_name || 'Sede')}</loja>\n`;
    xml += `      <participantes>${escXml((s.participants || []).map((p) => `${p.seller_name} (${p.credit})`).join(', '))}</participantes>\n`;
    xml += `      <credito_total>${(s.participants || []).reduce((a, p) => a + Number(p.credit || 0), 0)}</credito_total>\n`;
    xml += `      <is_bonus>${s.is_bonus ? 1 : 0}</is_bonus>\n`;
    xml += '    </venda>\n';
  }
  xml += '  </vendas>\n';
  xml += '</relatorio_trafego>';
  saveBlob(new Blob([xml], { type: 'application/xml;charset=utf-8;' }), `relatorio-trafego-${from}-a-${to}.xml`);
  toast('XML de tráfego baixado com sucesso!');
}

async function viewReport(app) {
  const t = todayISO();
  const mk = t.slice(0, 7);
  const isManager = store.user?.role === 'manager';
  if (isManager) reportStore = String(store.user.store_id || '');
  let stores = [];
  try { stores = (await api('/api/stores')).stores; } catch {}
  app.innerHTML = `<h2 style="margin:4px 0">Relatório</h2><div class="card">
    <div class="mini-pills" id="repMode" style="margin-bottom:10px">
      <button data-m="dia" class="${reportMode === 'dia' ? 'on' : ''}">Dia</button>
      <button data-m="mes" class="${reportMode === 'mes' ? 'on' : ''}">Mês</button>
      <button data-m="trafego" class="${reportMode === 'trafego' ? 'on' : ''}">Tráfego</button>
    </div>
    <div class="row" style="margin:10px 0;flex-wrap:wrap;gap:8px">
      <div id="repDateWrap" style="flex:1;min-width:140px;display:${reportMode === 'dia' ? 'block' : 'none'}"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Data:</span><input type="date" id="rDate" value="${t}" max="${t}" style="width:100%"></div>
      <div id="repMonthWrap" style="flex:1;min-width:140px;display:${reportMode === 'mes' ? 'block' : 'none'}"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Mês:</span><input type="month" id="rMonth" value="${mk}" max="${mk}" style="width:100%"></div>
      
      <div id="repTrafficWrap" style="flex:2;min-width:280px;display:${reportMode === 'trafego' ? 'flex' : 'none'};gap:8px;flex-wrap:wrap">
        <div style="flex:1;min-width:130px"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">De:</span><input type="date" id="rtFrom" value="${mk}-01" style="width:100%"></div>
        <div style="flex:1;min-width:130px"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Até:</span><input type="date" id="rtTo" value="${t}" style="width:100%"></div>
        <div style="flex:1;min-width:140px"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Origem:</span><select id="rtSource" style="width:100%"><option value="">Todas (Orgânico + Anúncios)</option><option value="organico">🌱 Orgânico</option><option value="anuncios">📢 Anúncios</option></select></div>
        <div style="flex:1;min-width:130px"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Canal:</span><select id="rtChannel" style="width:100%"><option value="">Todos os canais</option><option value="WhatsApp">WhatsApp</option><option value="CRM">CRM</option><option value="Online">Online</option><option value="Presencial">Presencial</option></select></div>
      </div>

      ${isManager ? '' : `<div id="repStoreWrap" style="flex:1;min-width:130px"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Empresa:</span><select id="rStore" style="width:100%"><option value="">Todas</option>${stores.map((s) => `<option value="${s.id}" ${String(reportStore) === String(s.id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>`}
      <div id="repSectorWrap" style="flex:1;min-width:130px;display:${reportMode === 'trafego' ? 'none' : 'block'}"><span class="muted" style="font-size:12px;display:block;margin:0 0 4px 2px">Online / Presencial:</span><select id="rSector" style="width:100%"><option value="">Todos</option><option value="online" ${reportSector === 'online' ? 'selected' : ''}>Online</option><option value="presencial" ${reportSector === 'presencial' ? 'selected' : ''}>Presencial</option></select></div>
    </div>
    <div style="height:10px"></div><button class="btn btn-primary" id="rGo">Gerar</button></div><div id="rBody" style="margin-top:12px"></div>`;

  const syncSectorPills = () => {
    let branch = false;
    if (isManager) branch = (store.user.store_name || 'Sede') !== 'Sede';
    else if (reportStore) {
      const s = stores.find((x) => String(x.id) === String(reportStore));
      branch = !!s && s.name !== 'Sede';
    }
    if (branch && reportSector) {
      reportSector = '';
      const rs = $('#rSector');
      if (rs) rs.value = '';
    }
    const el = $('#repSectorWrap');
    if (el) el.style.display = (branch || reportMode === 'trafego') ? 'none' : '';
  };

  const repStoreEl = $('#rStore');
  if (repStoreEl) repStoreEl.onchange = () => {
    reportStore = repStoreEl.value;
    syncSectorPills();
    load();
  };
  const repSectorEl = $('#rSector');
  if (repSectorEl) repSectorEl.onchange = () => {
    reportSector = repSectorEl.value;
    load();
  };
  syncSectorPills();

  $('#repMode').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    reportMode = b.dataset.m;
    $$('#repMode button').forEach((x) => x.classList.toggle('on', x === b));
    $('#repDateWrap').style.display = reportMode === 'dia' ? 'block' : 'none';
    $('#repMonthWrap').style.display = reportMode === 'mes' ? 'block' : 'none';
    $('#repTrafficWrap').style.display = reportMode === 'trafego' ? 'flex' : 'none';
    syncSectorPills();
    load();
  };

  const loadTraffic = async () => {
    const fromVal = $('#rtFrom')?.value || `${mk}-01`;
    const toVal = $('#rtTo')?.value || t;
    const srcVal = $('#rtSource')?.value || '';
    const chVal = $('#rtChannel')?.value || '';
    const qs = new URLSearchParams({
      from: fromVal,
      to: toVal,
      ...(reportStore ? { store_id: reportStore } : {}),
      ...(srcVal ? { traffic_source: srcVal } : {}),
      ...(chVal ? { channel: chVal } : {})
    });

    const reportData = await api(`/api/report/traffic?${qs}`);
    const { summary, sales, store } = reportData;
    const periodLabel = `${fmtDateBR(fromVal)} a ${fmtDateBR(toVal)}`;

    const saleLineTxt = (s) => {
      const parts = (s.participants || []).map((p) => `${p.seller_name} (${p.credit})`).join(' + ');
      return `• ${fmtDateBR(s.sale_date)}: ${s.customer_name} — ${s.product} (${s.color}) [${s.channel}] [${s.traffic_source === 'anuncios' ? 'ANÚNCIOS' : 'ORGÂNICO'}]${s.store_name && s.store_name !== 'Sede' ? ` (${s.store_name})` : ''}${parts ? ' — ' + parts : ''}`;
    };

    const msg =
      `*RELATÓRIO DE TRÁFEGO${store ? ` [${store.toUpperCase()}]` : ''} - ${periodLabel}*\n\n` +
      `🎯 *Total de Vendas:* ${fmtInt(summary.totalSales)} (${fmtV(summary.totalCredit)} créditos)\n` +
      `🌱 *Orgânico:* ${fmtInt(summary.organicoCount)} vendas (${summary.organicoPercent}%)\n` +
      `   WhatsApp: ${summary.organicoByChannel.WhatsApp} | CRM: ${summary.organicoByChannel.CRM} | Presencial: ${summary.organicoByChannel.Presencial}\n` +
      `📢 *Anúncios:* ${fmtInt(summary.anunciosCount)} vendas (${summary.anunciosPercent}%)\n` +
      `   WhatsApp: ${summary.anunciosByChannel.WhatsApp} | CRM: ${summary.anunciosByChannel.CRM} | Presencial: ${summary.anunciosByChannel.Presencial}\n\n` +
      (sales.length ? `*DETALHAMENTO (${sales.length} vendas):*\n${sales.map(saleLineTxt).join('\n')}` : `_Nenhuma venda registrada no período._`);

    $('#rBody').innerHTML = `
      <div class="card">
        <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap">
          <div>
            <h3 style="margin:0">Relatório de Tráfego</h3>
            <p class="muted" style="margin:2px 0 0;font-size:13px">Período: ${periodLabel}${store ? ` • Loja: ${esc(store)}` : ''}</p>
          </div>
        </div>

        <div class="row" style="gap:10px;margin:14px 0;flex-wrap:wrap">
          <div class="card" style="flex:1;min-width:140px;text-align:center;padding:12px;background:#f8fafc">
            <span class="muted" style="font-size:11px;font-weight:700">TOTAL DE VENDAS</span>
            <div style="font-size:26px;font-weight:800;margin:4px 0 2px">${fmtInt(summary.totalSales)}</div>
            <span class="muted" style="font-size:11px">${fmtV(summary.totalCredit)} créditos</span>
          </div>
          <div class="card" style="flex:1;min-width:160px;text-align:center;padding:12px;background:#f0fdf4;border:1px solid #bbf7d0">
            <span style="font-size:11px;font-weight:700;color:#16a34a">🌱 ORGÂNICO</span>
            <div style="font-size:26px;font-weight:800;color:#16a34a;margin:4px 0 2px">${fmtInt(summary.organicoCount)} <span style="font-size:14px;font-weight:600">(${summary.organicoPercent}%)</span></div>
            <span class="muted" style="font-size:11px">WA: ${summary.organicoByChannel.WhatsApp} • CRM: ${summary.organicoByChannel.CRM} • Pres: ${summary.organicoByChannel.Presencial}</span>
          </div>
          <div class="card" style="flex:1;min-width:160px;text-align:center;padding:12px;background:#f0f9ff;border:1px solid #bae6fd">
            <span style="font-size:11px;font-weight:700;color:#0284c7">📢 ANÚNCIOS</span>
            <div style="font-size:26px;font-weight:800;color:#0284c7;margin:4px 0 2px">${fmtInt(summary.anunciosCount)} <span style="font-size:14px;font-weight:600">(${summary.anunciosPercent}%)</span></div>
            <span class="muted" style="font-size:11px">WA: ${summary.anunciosByChannel.WhatsApp} • CRM: ${summary.anunciosByChannel.CRM} • Pres: ${summary.anunciosByChannel.Presencial}</span>
          </div>
        </div>

        <div style="margin:16px 0 12px">
          <span class="muted" style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.5px">Exportar Relatório</span>
          <div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap">
            <button class="btn btn-big" id="tBtnCsv" style="flex:1;min-width:130px">📥 Baixar CSV</button>
            <button class="btn btn-big" id="tBtnXlsx" style="flex:1;min-width:130px">📊 Baixar Excel (.xlsx)</button>
            <button class="btn btn-big" id="tBtnXml" style="flex:1;min-width:130px">📑 Baixar XML</button>
            <button class="btn btn-big" id="tBtnCopy" style="flex:1;min-width:130px">📋 Copiar Texto</button>
          </div>
        </div>

        <button class="btn btn-ghost btn-big" id="tPrevBtn" style="margin-top:4px">Ver resumo em texto formatado</button>
        <pre id="tMsgPrev" style="display:none;white-space:pre-wrap;font-size:13px;background:#f6f7f9;border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:8px;font-family:inherit"></pre>

        <div style="margin-top:20px">
          <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px">
            <h4 style="margin:0">Vendas do Período (${sales.length})</h4>
            <span class="muted" style="font-size:12px">Clique em Editar para alterar origem ou dados</span>
          </div>
          ${sales.length ? compactListHTML(sales, (s) => saleCard(s, `<button class="btn btn-ghost" style="font-size:12px;padding:5px 10px" data-edit-traffic="${s.id}">Editar</button>`), 10) : '<div class="empty">Nenhuma venda encontrada para os filtros selecionados.</div>'}
        </div>
      </div>
    `;

    bindCompactList($('#rBody'));

    $('#tBtnCsv').onclick = () => downloadTrafficCSV(reportData);
    $('#tBtnXlsx').onclick = () => downloadTrafficExcel(reportData);
    $('#tBtnXml').onclick = () => downloadTrafficXML(reportData);
    $('#tBtnCopy').onclick = async () => {
      await navigator.clipboard.writeText(msg).catch(() => {});
      toast('Relatório copiado para a área de transferência!');
    };
    $('#tPrevBtn').onclick = () => {
      const p = $('#tMsgPrev');
      const show = p.style.display === 'none';
      p.style.display = show ? 'block' : 'none';
      if (show) p.textContent = msg;
      $('#tPrevBtn').textContent = show ? 'Ocultar resumo em texto' : 'Ver resumo em texto formatado';
    };

    $$('#rBody [data-edit-traffic]').forEach((b) => (b.onclick = async () => {
      const sale = sales.find((x) => String(x.id) === String(b.dataset.editTraffic));
      if (!sale) return;
      try {
        const [{ sellers }, { stores }] = await Promise.all([api('/api/sellers'), api('/api/stores')]);
        modalEditSale(sale, sellers, stores, loadTraffic);
      } catch (e) { toast(e.message, 'err'); }
    }));
  };

  const load = async () => {
    if (reportMode === 'trafego') {
      return loadTraffic();
    }
    const isMonth = reportMode === 'mes';
    const monthVal = $('#rMonth')?.value || mk;
    const date = $('#rDate')?.value || t;
    const periodLabel = isMonth ? monthVal.slice(5, 7) + '/' + monthVal.slice(0, 4) : fmtDateBR(date);
    const { summary, details, sector, store } = await api(isMonth
      ? `/api/report/monthly?month=${monthVal}${reportSector ? `&sector=${reportSector}` : ''}${reportStore ? `&store_id=${reportStore}` : ''}`
      : `/api/report/daily?date=${date}${reportSector ? `&sector=${reportSector}` : ''}${reportStore ? `&store_id=${reportStore}` : ''}`);
    const saleLine = (s) => `• ${fmtV(s.credit)} ${s.product}${s.partners.length ? ' + ' + s.partners.join(', ') : ''}`;
    const sectorTitle = `${sector && sector !== 'all' ? ` (${sectorLabel(sector).toUpperCase()})` : ''}${store ? ` [${store.toUpperCase()}]` : ''}`;
    const title = isMonth ? 'RELATÓRIO MENSAL' : 'RELATÓRIO COMERCIAL';
    const showCallsHead = sector !== 'presencial';
    const callsLine = (d) => ((d.sector || 'online') === 'presencial' ? '' : ` - Chamadas ${fmtInt(d.calls)}`);
    const msg =
      `*${title}${sectorTitle} - ${periodLabel}*\n\n${showCallsHead ? `Chamadas: ${fmtInt(summary.calls)}\n` : ''}Vendas: ${fmtV(summary.salesCredit ?? summary.records)}\nOnline: ${fmtV(summary.online ?? 0)} | Presencial: ${fmtV(summary.presencial ?? 0)}` +
      details.map((d) => `\n\n*${d.name.toUpperCase()}${d.active ? '' : ' (INATIVA)'} - Vendas: ${fmtV(d.credit)}${callsLine(d)}*` + (d.sales.length ? `\n${d.sales.map(saleLine).join('\n')}` : '')).join('');
    const waLink = (phone) => `https://wa.me/${phone ? phone.replace(/\D/g, '') : ''}?text=${encodeURIComponent(msg)}`;
    $('#rBody').innerHTML = `
      <div class="card">
        <h3 style="margin:0">Relatório ${isMonth ? 'mensal' : 'comercial'}</h3>
        <p class="muted">${isMonth ? 'Mês' : 'Data'}: ${periodLabel} • ordem alfabética</p>
        ${kpiCards(summary, '', true)}
        ${compactListHTML(details, (d) => `
          <div class="sale-card" style="padding:10px 12px">
            <div class="row" style="justify-content:space-between;align-items:center">
              <span><b>${esc(d.name)}</b> ${sectorTag(d.sector)}${d.active ? '' : ' <span class="muted" style="font-size:12px">(inativa)</span>'}</span>
              <span class="muted" style="font-size:13px">${fmtV(d.credit)} vendas${(d.sector || 'online') === 'presencial' ? '' : ` • ${fmtInt(d.calls)} chamadas`}</span>
            </div>
            ${d.sales.length ? `<div style="margin-top:4px;font-size:13px">${d.sales.map((s) => { const ch = normalizeChannel(s.channel); const chCls = ch === 'Presencial' ? 'ch-pres' : ch === 'CRM' ? 'ch-crm' : 'ch-wa'; return `<div>• ${fmtV(s.credit)} ${esc(s.product)}${s.partners.length ? ' + ' + esc(s.partners.join(', ')) : ''} <b class="${chCls}">${esc(ch)}</b>${s.store_name && s.store_name !== (d.store_name || 'Sede') ? ` ${storeTag(s.store_name)}` : ''}</div>`; }).join('')}</div>` : `<div class="muted" style="font-size:13px;margin-top:4px">${isMonth ? 'Sem vendas neste mês.' : 'Sem vendas neste dia.'}</div>`}
          </div>`, 5)}
        <label style="margin-top:14px">Número de destino (opcional, com DDI+DDD)</label>
        <input id="waPhone" inputmode="tel" placeholder="Ex: 5511999999999" value="${esc(localStorage.getItem('ec_wa_phone') || '')}">
        <div style="height:10px"></div>
        <a class="btn btn-green btn-big" id="waBtn" href="${waLink('')}" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none">Enviar relatório no WhatsApp</a>
        <button class="btn btn-big" id="copyBtn" style="margin-top:8px">Copiar mensagem</button>
        <button class="btn btn-ghost btn-big" id="prevBtn" style="margin-top:8px">Ver mensagem antes de enviar</button>
        <pre id="msgPrev" style="display:none;white-space:pre-wrap;font-size:13px;background:#f6f7f9;border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:8px;font-family:inherit"></pre>
      </div>`;
    bindCompactList($('#rBody'));
    $('#waPhone').oninput = (e) => { localStorage.setItem('ec_wa_phone', e.target.value); $('#waBtn').href = waLink(e.target.value); };
    $('#copyBtn').onclick = async () => { await navigator.clipboard.writeText(msg).catch(() => {}); toast('Mensagem copiada!'); };
    $('#prevBtn').onclick = () => {
      const p = $('#msgPrev');
      const show = p.style.display === 'none';
      p.style.display = show ? 'block' : 'none';
      if (show) p.textContent = msg;
      $('#prevBtn').textContent = show ? 'Ocultar mensagem' : 'Ver mensagem antes de enviar';
    };
  };

  $('#rGo').onclick = load;
  $('#rDate').onchange = () => { if (reportMode === 'dia') load(); };
  $('#rMonth').onchange = () => { if (reportMode === 'mes') load(); };
  await load();
}

async function viewTeam(app) {
  app.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center"><h2>Equipe</h2><button class="btn btn-primary" id="add">+ Nova pessoa</button></div>
  <div class="row" style="flex-wrap:nowrap;align-items:center;gap:8px;margin:10px 0">
    <div style="flex:1;min-width:0"><input id="teamSearch" placeholder="Buscar nome, e-mail ou função…" autocomplete="off"></div>
    <button class="btn" id="teamFilterBtn" title="Filtros" style="flex:none;font-size:18px;line-height:1;padding:10px 14px">☰<span id="teamFilterCount" class="chip lime" style="display:none;font-size:10px;padding:0 7px;margin-left:6px;vertical-align:2px">0</span></button>
  </div>
  <div id="teamFilters" style="display:none"><div class="card">
    <div class="row" style="flex-wrap:wrap">
      <div style="flex:1;min-width:140px"><label>Perfil</label><select id="fRole"><option value="">Todos</option><option value="seller">Vendedora</option><option value="manager">Gerente</option><option value="staff">Funcionário</option><option value="driver">Motorista</option></select></div>
      <div style="flex:1;min-width:140px"><label>Loja</label><select id="fStore"><option value="">Todas</option></select></div>
      <div style="flex:1;min-width:140px"><label>Status</label><select id="fActive"><option value="">Todas</option><option value="1">Ativa</option><option value="0">Inativa</option></select></div>
    </div>
    <div class="row" style="flex-wrap:wrap">
      <div style="flex:1;min-width:140px"><label>Empresa</label><select id="fCompany"><option value="">Todas</option></select></div>
      <div style="flex:1;min-width:140px"><label>Folga</label><select id="fDayoff"><option value="">Todas</option><option value="yes">Com folga</option><option value="no">Sem folga</option></select></div>
      <div style="flex:1;min-width:140px"><label>Domingos</label><select id="fScale"><option value="">Todos</option><option value="off">Folga sempre</option><option value="A">Escala A</option><option value="B">Escala B</option><option value="all">Todos os domingos</option></select></div>
    </div>
    <div style="height:8px"></div>
    <button class="btn btn-ghost" id="fClear">Limpar filtros</button>
  </div></div>
  <div id="teamBody"><div class="card"><p class="muted">Carregando…</p></div></div><div id="storePermsBox" style="margin-top:16px"></div><div id="companiesBox" style="margin-top:16px"></div>`;
  let teamPeople = [];
  let teamQ = '';
  let teamF = { role: '', store: '', active: '', company: '', dayoff: '', scale: '' };
  const scaleTag = (s) => {
    const parts = [];
    if (s.dayoff_dow != null && s.dayoff_dow !== '') parts.push(`Folga ${DOWS_PT_SHORT[Number(s.dayoff_dow)] || ''}`);
    const sc = s.sunday_scale || 'off';
    if (sc === 'A' || sc === 'B') parts.push(`Dom ${sc}`);
    else if (sc === 'all') parts.push('Dom todos');
    return parts.length ? `<br><span class="chip" style="font-size:10px;padding:1px 8px" title="Folga semanal e escala de domingos">${esc(parts.join(' • '))}</span>` : '';
  };
  const teamRow = (s) => {
    const roleChip = s.role === 'driver' ? ' <span class="chip" style="font-size:10px;padding:1px 8px;background:#e0f2fe;color:#0369a1">Motorista</span>' : s.role === 'staff' ? ' <span class="chip" style="font-size:10px;padding:1px 8px">Funcionário</span>' : s.role === 'manager' ? ' <span class="chip" style="font-size:10px;padding:1px 8px">Gerente</span>' : '';
    return `<tr><td><div class="row" style="align-items:center;gap:8px;flex-wrap:nowrap"><span class="ava sm">${s.avatar_url ? `<img src="${s.avatar_url}" alt="">` : esc((s.name || '?')[0].toUpperCase())}</span><span><b>${esc(s.name)}</b>${roleChip}<br><span class="muted" style="font-size:12px">${esc(s.email)}</span></span></div></td>
    <td>${storeTag(s.store_name)}${scaleTag(s)}</td>
    <td>${s.active ? '✅ Ativa' : '⏸️ Inativa'}</td>
    <td><button class="btn" data-edit="${s.id}">Editar</button></td></tr>`;
  };
  const teamHead = '<table><thead><tr><th>Nome</th><th>Loja</th><th>Status</th><th>Ações</th></tr></thead><tbody>';
  const renderTeam = () => {
    const q = normSearch(teamQ.trim());
    const filtered = teamPeople.filter((u) => matchTeam(u, q, teamF));
    const activeN = Object.values(teamF).filter(Boolean).length;
    const badge = $('#teamFilterCount');
    if (badge) { badge.style.display = activeN ? '' : 'none'; badge.textContent = activeN; }
    const teamRest = filtered.slice(8);
    const countLine = filtered.length !== teamPeople.length ? `<p class="muted" style="font-size:12px;margin:0 2px 6px">${filtered.length} de ${teamPeople.length}</p>` : '';
    $('#teamBody').innerHTML = filtered.length ? `${countLine}<div class="card" style="padding:0;overflow:hidden">
      ${teamHead}${filtered.slice(0, 8).map(teamRow).join('')}</tbody></table>
      ${teamRest.length ? `<div data-rest style="display:none"><table><tbody>${teamRest.map(teamRow).join('')}</tbody></table></div>
      <div style="padding:10px"><button class="btn btn-ghost btn-big" data-more>Ver mais (${teamRest.length})</button></div>` : ''}
      </div>` : (teamPeople.length ? '<div class="card empty">Ninguém encontrado. Ajuste a busca ou limpe os filtros.</div>' : '<div class="card empty">Ninguém cadastrado.</div>');
    bindCompactList($('#teamBody'));
    $$('#teamBody [data-edit]').forEach((b) => (b.onclick = () => modalUser(teamPeople.find((u) => String(u.id) === String(b.dataset.edit)), load)));
  };
  const load = async () => {
    try {
      const [{ users }, co] = await Promise.all([api('/api/users'), api('/api/companies').catch(() => ({ companies: [] }))]);
      teamPeople = users.filter((u) => u.role !== 'admin')
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
      const stores = [...new Set(teamPeople.map((u) => u.store_name || 'Sede'))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
      $('#fStore').innerHTML = `<option value="">Todas</option>` + stores.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
      $('#fCompany').innerHTML = `<option value="">Todas</option>` + (co.companies || []).map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('') + `<option value="none">Sem empresa</option>`;
      renderTeam();
    } catch (e) {
      $('#teamBody').innerHTML = `<div class="card"><p><b>Não foi possível carregar a equipe.</b></p><p class="muted">${esc(e.message)}</p><button class="btn btn-primary" id="retry">Tentar novamente</button></div>`;
      $('#retry').onclick = load;
    }
  };
  $('#add').onclick = () => modalUser(null, load);
  $('#teamSearch').oninput = (e) => { teamQ = e.target.value; renderTeam(); };
  $('#teamFilterBtn').onclick = () => {
    const t = $('#teamFilters');
    t.style.display = t.style.display === 'none' ? '' : 'none';
  };
  for (const [id, key] of [['fRole', 'role'], ['fStore', 'store'], ['fActive', 'active'], ['fCompany', 'company'], ['fDayoff', 'dayoff'], ['fScale', 'scale']]) {
    $('#' + id).onchange = (e) => { teamF[key] = e.target.value; renderTeam(); };
  }
  $('#fClear').onclick = () => {
    teamQ = ''; $('#teamSearch').value = '';
    teamF = { role: '', store: '', active: '', company: '', dayoff: '', scale: '' };
    for (const id of ['fRole', 'fStore', 'fActive', 'fCompany', 'fDayoff', 'fScale']) $('#' + id).value = '';
    renderTeam();
  };
  await load();
  await loadStorePerms();
  await loadCompanies();
  await loadPhrases();
}

// Lojas filiais: permissões (só admin). Hoje: editar horários de entrada/saída
// no Ponto (lançar/corrigir/zerar) — sempre só da própria loja. Desligado = a
// filial só visualiza; o admin (matriz) sempre pode.
async function loadStorePerms() {
  const box = $('#storePermsBox');
  if (!box) return;
  box.innerHTML = `<h3 class="section-title">Lojas filiais (permissões)</h3><div class="card"><p class="muted">Carregando…</p></div>`;
  const render = (stores) => {
    const branches = (stores || []).filter((s) => !s.is_main && s.active);
    box.innerHTML = `<h3 class="section-title">Lojas filiais (permissões)</h3>
      <div class="card">
        <p class="muted" style="font-size:13px;margin-top:0">Ligue para a filial poder <b>lançar e corrigir os horários de entrada/saída</b> no Ponto (só das pessoas da própria loja). Desligado = a filial só visualiza. O admin (matriz) sempre pode editar.</p>
        ${branches.length ? branches.map((s, i) => `
        <div class="row" style="justify-content:space-between;align-items:center;gap:10px;${i ? 'border-top:1px solid var(--line);' : ''}padding:10px 0">
          <div style="flex:1;min-width:0"><b>${esc(s.name)}</b><br>
            <span class="muted" style="font-size:12px">${s.perms?.edit_ponto ? '✅ Pode editar horários do ponto' : '🔒 Bloqueada — só visualiza o ponto'}</span>
          </div>
          <button class="btn ${s.perms?.edit_ponto ? 'btn-ghost' : 'btn-primary'}" data-sp-toggle="${s.id}" data-on="${s.perms?.edit_ponto ? 1 : 0}" style="flex:none">${s.perms?.edit_ponto ? 'Desligar' : 'Ligar permissão'}</button>
        </div>`).join('') : '<div class="empty">Nenhuma loja filial cadastrada (a matriz não entra nesta lista).</div>'}
      </div>`;
  };
  const refresh = async () => {
    const { stores } = await api('/api/store-perms');
    render(stores);
  };
  box.onclick = async (e) => {
    const b = e.target.closest('[data-sp-toggle]');
    if (!b) return;
    const on = b.dataset.on === '1';
    b.disabled = true;
    try {
      await api(`/api/store-perms/${b.dataset.spToggle}`, { method: 'PUT', body: JSON.stringify({ perm: 'edit_ponto', allowed: !on }) });
      toast(!on ? 'Filial liberada para editar horários do ponto!' : 'Filial agora só visualiza o ponto.');
      await refresh();
    } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  };
  try { await refresh(); }
  catch (e) { box.innerHTML = `<h3 class="section-title">Lojas filiais (permissões)</h3><div class="card empty">${esc(e.message)}</div>`; }
}

// Empresas (cadastro manual p/ documentos) — fim da tela de Equipe, só admin.
// Começa vazio (white-label); nada é criado sozinho.
async function loadCompanies() {
  const box = $('#companiesBox');
  if (!box) return;
  box.innerHTML = `<h3 class="section-title">Empresas (razão social + CNPJ)</h3><div class="card"><p class="muted">Carregando…</p></div>`;
  try {
    const { companies } = await api('/api/companies');
    box.innerHTML = `<h3 class="section-title">Empresas (razão social + CNPJ)</h3>
      <div class="card">
        <button class="btn btn-primary btn-big" id="coAdd" style="width:100%">+ Nova empresa</button>
        <div style="height:8px"></div>
        ${(companies || []).length ? (companies || []).map((c, i) => `
        <div style="${i ? 'border-top:1px solid var(--line);' : ''}padding:10px 0">
          <b>${esc(c.name)}</b>${c.cnpj ? ` <span class="mono" style="font-size:12px">${esc(c.cnpj)}</span>` : ''}<br>
          <span class="muted" style="font-size:12px">${c.people ? `${c.people} pessoa(s) vinculada(s)` : 'sem gente vinculada'}</span>
          <div class="row" style="margin-top:6px">
            <button class="btn" data-coedit="${c.id}">Editar</button>
            <button class="btn btn-ghost" data-codel="${c.id}" title="Excluir empresa">🗑️</button>
          </div>
        </div>`).join('') : '<div class="empty">Nenhuma empresa. Toque em + Nova empresa.</div>'}
      </div>`;
    $('#coAdd').onclick = () => modalCompany(null, loadCompanies);
    const byId = Object.fromEntries((companies || []).map((c) => [c.id, c]));
    box.onclick = async (e) => {
      const be = e.target.closest('[data-coedit]');
      if (be) { modalCompany(byId[be.dataset.coedit], loadCompanies); return; }
      const bd = e.target.closest('[data-codel]');
      if (bd) {
        const c = byId[bd.dataset.codel];
        if (!c) return;
        if (!confirm(`Excluir ${c.name}?\n\nSó é possível sem gente vinculada.`)) return;
        try { await api(`/api/companies/${c.id}`, { method: 'DELETE' }); toast('Empresa excluída!'); loadCompanies(); }
        catch (err) { toast(err.message, 'err'); }
        return;
      }
    };
  } catch (e) { box.innerHTML = `<h3 class="section-title">Empresas</h3><div class="card empty">${esc(e.message)}</div>`; }
}

// Nova/editar empresa (razão social + CNPJ, sem validação de dígito)
function modalCompany(c, reload) {
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0">${c ? 'Editar empresa' : 'Nova empresa'}</h3>
    <form id="fCompanyForm">
      <label>Razão social *</label><input id="cName" maxlength="80" required placeholder="Ex: Sua Empresa LTDA" value="${esc(c?.name || '')}">
      <label>CNPJ (sem validação)</label><input id="cCnpj" maxlength="20" inputmode="numeric" placeholder="Ex: 12.345.678/0001-90" value="${esc(c?.cnpj || '')}">
      <div style="height:12px"></div>
      <button class="btn btn-accent btn-big" type="submit">Salvar</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };
  $('#fCompanyForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const body = JSON.stringify({ name: $('#cName').value, cnpj: $('#cCnpj').value });
      if (c) await api(`/api/companies/${c.id}`, { method: 'PUT', body });
      else await api('/api/companies', { method: 'POST', body });
      closeModal(); toast('Empresa salva!'); if (reload) reload();
    } catch (err) { toast(err.message, 'err'); }
  };
}

async function loadPhrases() {
  const app = $('#app');
  const box = document.createElement('div');
  box.id = 'phrasesBox';
  box.innerHTML = `<h3 class="section-title">Frases motivacionais</h3><div class="card"><p class="muted">Carregando…</p></div>`;
  app.appendChild(box);
  const render = async () => {
    try {
      const { phrases } = await api('/api/phrases');
      $('#phrasesBox').innerHTML = `
        <h3 class="section-title">Frases motivacionais</h3>
        <div class="card">
          <form id="fPhrase" class="row" style="flex-wrap:nowrap">
            <input id="pText" placeholder="Nova frase do dia…" style="flex:1">
            <button class="btn btn-primary" type="submit">Adicionar</button>
          </form>
          <div style="margin-top:10px">${phrases.length ? phrases.map((p) => `
            <div class="row" style="align-items:center;justify-content:space-between;border-top:1px solid var(--line);padding:10px 0">
              <div style="flex:1;font-size:14px;${p.active ? '' : 'opacity:.5;text-decoration:line-through'}">${esc(p.text)}</div>
              <button class="btn" data-ptoggle="${p.id}">${p.active ? 'Pausar' : 'Ativar'}</button>
              <button class="btn btn-ghost" data-pdel="${p.id}">🗑️</button>
            </div>`).join('') : '<div class="empty">Nenhuma frase cadastrada.</div>'}</div>
          <p class="muted" style="font-size:12px">Uma frase ativa é sorteada por dia para as vendedoras.</p>
        </div>`;
      $('#fPhrase').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api('/api/phrases', { method: 'POST', body: JSON.stringify({ text: $('#pText').value }) });
          toast('Frase adicionada!'); render();
        } catch (err) { toast(err.message, 'err'); }
      };
      $$('#phrasesBox [data-ptoggle]').forEach((b) => (b.onclick = async () => {
        const cur = phrases.find((x) => String(x.id) === String(b.dataset.ptoggle));
        await api(`/api/phrases/${cur.id}`, { method: 'PATCH', body: JSON.stringify({ active: !cur.active }) });
        render();
      }));
      $$('#phrasesBox [data-pdel]').forEach((b) => (b.onclick = async () => {
        if (!confirm('Excluir esta frase?')) return;
        await api(`/api/phrases/${b.dataset.pdel}`, { method: 'DELETE' });
        render();
      }));
    } catch (e) {
      $('#phrasesBox').innerHTML = `<h3 class="section-title">Frases motivacionais</h3><div class="card empty">${esc(e.message)}</div>`;
    }
  };
  render();
}

// Excluir pessoa: confirmação via modal visual (evita bloqueio de popups e confirm do navegador)
// e oferece opções claras caso haja histórico atrelado à pessoa.
function modalDeleteUser(person, reload) {
  if (!person) return;
  const label = person.name || 'esta pessoa';
  $('#modalRoot').innerHTML = `
  <div class="modal-bg anim-up" id="mbg"><div class="modal">
    <h3 style="margin:0;color:var(--danger,#c00)">🗑️ Excluir pessoa</h3>
    <p style="font-size:14px;margin:12px 0">Tem certeza que deseja excluir <b>${esc(label)}</b> em definitivo?</p>
    <p class="muted" style="font-size:12px;margin:0 0 16px">Se houver histórico de vendas, pontos ou comissões, o sistema informará os detalhes antes de apagar.</p>
    <button class="btn btn-primary btn-big" id="btnConfirmDel" style="background:var(--danger,#c00);border-color:var(--danger,#c00);color:#fff">Sim, excluir</button>
    <div style="height:8px"></div>
    <button class="btn btn-ghost btn-big" id="btnCancelDel">Cancelar</button>
  </div></div>`;
  $('#btnCancelDel').onclick = closeModal;
  $('#mbg').onclick = (e) => { if (e.target.id === 'mbg') closeModal(); };

  $('#btnConfirmDel').onclick = async () => {
    $('#btnConfirmDel').disabled = true;
    $('#btnConfirmDel').textContent = 'Excluindo…';
    try {
      await api(`/api/users/${person.id}`, { method: 'DELETE' });
      closeModal();
      toast('Pessoa excluída com sucesso!');
      if (reload) reload();
    } catch (e) {
      const msg = e.message || 'Erro ao excluir.';
      if (/histórico/i.test(msg)) {
        $('#modalRoot').innerHTML = `
        <div class="modal-bg anim-up" id="mbg"><div class="modal">
          <h3 style="margin:0;color:var(--danger,#c00)">⚠️ Histórico encontrado</h3>
          <p style="font-size:13px;margin:12px 0;line-height:1.4">${esc(msg)}</p>
          <p class="muted" style="font-size:12px;margin:0 0 16px">
            <b>Excluir mesmo assim:</b> apaga do banco os pontos, metas, participações e comissões da pessoa.<br>
            <b>Apenas desativar:</b> impede o acesso ao app, mas preserva todo o histórico intacto.
          </p>
          <button class="btn btn-primary btn-big" id="btnForceDel" style="background:var(--danger,#c00);border-color:var(--danger,#c00);color:#fff">🗑️ Excluir mesmo assim (apagar do banco)</button>
          <div style="height:8px"></div>
          <button class="btn btn-big" id="btnDeact" style="border-radius:10px;background:#fff;border:1px solid #ccc">⏸️ Apenas desativar (manter histórico)</button>
          <div style="height:8px"></div>
          <button class="btn btn-ghost btn-big" id="btnCancelDel2">Voltar / Cancelar</button>
        </div></div>`;
        $('#btnCancelDel2').onclick = closeModal;
        $('#mbg').onclick = (ev) => { if (ev.target.id === 'mbg') closeModal(); };
        $('#btnForceDel').onclick = async () => {
          $('#btnForceDel').disabled = true;
          $('#btnForceDel').textContent = 'Excluindo…';
          try {
            await api(`/api/users/${person.id}?force=1`, { method: 'DELETE' });
            closeModal();
            toast('Excluída definitivamente do banco de dados!');
            if (reload) reload();
          } catch (e2) {
            closeModal();
            toast(e2.message || 'Erro ao excluir.', 'err');
          }
        };
        $('#btnDeact').onclick = async () => {
          $('#btnDeact').disabled = true;
          $('#btnDeact').textContent = 'Desativando…';
          try {
            await api(`/api/users/${person.id}/status`, { method: 'PATCH', body: JSON.stringify({ active: false }) });
            closeModal();
            toast('Desativada com sucesso (histórico mantido).');
            if (reload) reload();
          } catch (e3) {
            closeModal();
            toast(e3.message || 'Erro ao desativar.', 'err');
          }
        };
      } else {
        closeModal();
        toast(msg, 'err');
      }
    }
  };
}

async function modalUser(u, reload) {
  let stores = [];
  let companies = [];
  try { stores = (await api('/api/stores')).stores; } catch {}
  try { companies = (await api('/api/companies')).companies || []; } catch {}
  const isSeller = !u || u.role === 'seller';
  $('#modalRoot').innerHTML = `
  <div class="modal-bg" id="mbg"><div class="modal">
    <h3 style="margin:0">${u ? (u.role === 'manager' ? 'Editar gerente' : u.role === 'staff' ? 'Editar funcionário' : u.role === 'driver' ? 'Editar motorista' : 'Editar vendedora') : 'Nova pessoa'}</h3>
    <form id="fUser">
      <label>Nome *</label><input id="uName" required value="${esc(u?.name || '')}">
      <label>E-mail *</label><input id="uEmail" type="email" required value="${esc(u?.email || '')}">
      <label>${u ? 'Nova senha (opcional)' : 'Senha *'}</label><div style="position:relative"><input id="uPass" type="password" ${u ? '' : 'required'} placeholder="mín. 4 caracteres" style="padding-right:46px;width:100%;box-sizing:border-box"><button type="button" id="uPassEye" title="Mostrar/ocultar senha" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:transparent;cursor:pointer;font-size:18px;line-height:1;padding:6px">👁️</button></div>
      <div class="row" style="margin-top:6px"><button type="button" id="uGenPass" class="btn" style="font-size:12px;padding:6px 10px">🎲 Gerar temporária</button><button type="button" id="uCopyPass" class="btn btn-ghost" style="font-size:12px;padding:6px 10px">📋 Copiar</button></div>
      ${u ? '<p class="muted" style="font-size:12px">Por segurança a senha atual fica escondida e não pode ser recuperada (é salva criptografada). Deixe em branco para manter, ou gere/digite uma nova e use o 👁️ para conferir antes de salvar. Avise a funcionária da nova senha.</p>' : ''}
      <label>Perfil *</label>
      <select id="uRole"><option value="seller" ${isSeller ? 'selected' : ''}>Vendedora</option><option value="manager" ${u?.role === 'manager' ? 'selected' : ''}>Gerente de loja</option><option value="staff" ${u?.role === 'staff' ? 'selected' : ''}>Funcionário (só ponto)</option><option value="driver" ${u?.role === 'driver' ? 'selected' : ''}>Motorista (viagens / flexível)</option></select>
      <div id="sellerFields" style="display:${isSeller ? 'block' : 'none'}">
        <label>Setor *</label>
        <select id="uSector"><option value="online" ${(u?.sector || 'online') === 'online' ? 'selected' : ''}>Online</option><option value="presencial" ${u?.sector === 'presencial' ? 'selected' : ''}>Presencial</option></select>
      </div>
      <label>Loja *</label>
      <select id="uStore">${stores.map((s) => `<option value="${s.id}" ${Number(u?.store_id) === Number(s.id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      <label>Empresa (p/ documentos)</label>
      <select id="uCompany"><option value="">Sem empresa</option>${companies.map((c) => `<option value="${c.id}" ${Number(u?.company_id) === Number(c.id) ? 'selected' : ''}>${esc(c.name)}${c.cnpj ? ` • ${esc(c.cnpj)}` : ''}</option>`).join('')}</select>
      ${companies.length ? '' : '<p class="muted" style="font-size:12px">Cadastre em Equipe → Empresas.</p>'}
      <div id="jobFields" style="display:${!u || u.role === 'seller' || u.role === 'staff' || u.role === 'driver' ? 'block' : 'none'}">
        <label>Função p/ documento (ex: Vendedor, Mecânico)</label>
        <input id="uJob" maxlength="60" placeholder="Vazio = Vendedor / Funcionário" value="${esc(u?.job_title || '')}">
      </div>
      <div class="row" style="flex-wrap:nowrap">
        <div style="flex:1"><label>Folga semanal</label><select id="uDayoff">
          ${[['', 'Nenhuma'], [1, 'Segunda'], [2, 'Terça'], [3, 'Quarta'], [4, 'Quinta'], [5, 'Sexta'], [6, 'Sábado'], [0, 'Domingo']].map(([v, l]) => `<option value="${v}" ${String(u?.dayoff_dow ?? '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}
        </select></div>
        <div style="flex:1"><label>Domingos</label><select id="uScale">
          <option value="off" ${(u?.sunday_scale || 'off') === 'off' ? 'selected' : ''}>Folga sempre</option>
          <option value="A" ${u?.sunday_scale === 'A' ? 'selected' : ''}>Escala A (ímpares)</option>
          <option value="B" ${u?.sunday_scale === 'B' ? 'selected' : ''}>Escala B (pares)</option>
          <option value="all" ${u?.sunday_scale === 'all' ? 'selected' : ''}>Todos</option>
        </select></div>
      </div>
      <p class="muted" style="font-size:12px" id="scaleHint"></p>
      <p class="muted" id="mgrHint" style="font-size:12px;${u?.role === 'manager' ? '' : 'display:none'}">Gerente enxerga e gerencia apenas a própria loja.</p>
      <p class="muted" id="staffHint" style="font-size:12px;${u?.role === 'staff' ? '' : 'display:none'}">Funcionário só bate ponto e vê os próprios horários.</p>
      <p class="muted" id="driverHint" style="font-size:12px;${u?.role === 'driver' ? '' : 'display:none'}">Motorista bate ponto com horários flexíveis de viagem e sem fechamento automático à meia-noite.</p>
      <div id="schedFields" style="display:${!u || u.role === 'seller' || u.role === 'staff' || u.role === 'driver' ? 'block' : 'none'}">
        <h4 class="section-title" style="font-size:14px">Carga horária especial (opcional)</h4>
        <p class="muted" style="font-size:12px">Vazio = padrão (seg–sex 10h • sáb 9h • dom 4h • feriado 5h). Ex: quem faz 8h–17h seg–sex = 09:00. Sair mais cedo nunca gera hora negativa.</p>
        <div class="row" style="flex-wrap:nowrap">
          <div style="flex:1"><label>Seg–sex</label><input id="uStdW" placeholder="10:00" inputmode="numeric"></div>
          <div style="flex:1"><label>Sábado</label><input id="uStdSa" placeholder="09:00" inputmode="numeric"></div>
        </div>
        <div class="row" style="flex-wrap:nowrap">
          <div style="flex:1"><label>Domingo</label><input id="uStdSu" placeholder="04:00" inputmode="numeric"></div>
          <div style="flex:1"><label>Feriado</label><input id="uStdH" placeholder="05:00" inputmode="numeric"></div>
        </div>
      </div>
      <div style="height:12px"></div>
      <button class="btn btn-primary btn-big" type="submit">Salvar</button>
      <button class="btn btn-ghost btn-big" type="button" id="cancel">Cancelar</button>
      ${u ? '<button class="btn btn-ghost btn-big" type="button" id="delUser" style="color:var(--danger,#c00)">🗑️ Excluir pessoa</button>' : ''}
    </form>
  </div></div>`;
  $('#cancel').onclick = closeModal;
  const delBtn = $('#delUser');
  if (delBtn) delBtn.onclick = () => {
    modalDeleteUser(u, reload);
  };
  const eyeBtn = $('#uPassEye');
  if (eyeBtn) eyeBtn.onclick = () => {
    const inp = $('#uPass');
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    eyeBtn.textContent = show ? '🙈' : '👁️';
    inp.focus();
  };
  const genBtn = $('#uGenPass');
  if (genBtn) genBtn.onclick = () => {
    const inp = $('#uPass');
    if (!inp) return;
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let pw = '';
    const rnd = window.crypto && window.crypto.getRandomValues ? window.crypto.getRandomValues(new Uint32Array(6)) : [0, 0, 0, 0, 0, 0].map(() => Math.floor(Math.random() * 4294967296));
    for (let i = 0; i < 6; i++) pw += chars[Number(rnd[i]) % chars.length];
    inp.value = pw;
    inp.type = 'text';
    if (eyeBtn) eyeBtn.textContent = '🙈';
    inp.focus();
  };
  const copyBtn = $('#uCopyPass');
  if (copyBtn) copyBtn.onclick = async () => {
    const inp = $('#uPass');
    const v = inp ? inp.value : '';
    if (!v) { toast('Nada para copiar.', 'err'); return; }
    try { await navigator.clipboard.writeText(v); toast('Senha copiada!'); }
    catch { try { inp.focus(); inp.select(); document.execCommand('copy'); toast('Senha copiada!'); } catch { toast('Não foi possível copiar.', 'err'); } }
  };
  $('#uRole').onchange = () => {
    const role = $('#uRole').value;
    $('#sellerFields').style.display = role === 'seller' ? 'block' : 'none';
    $('#mgrHint').style.display = role === 'manager' ? 'block' : 'none';
    $('#staffHint').style.display = role === 'staff' ? 'block' : 'none';
    $('#driverHint').style.display = role === 'driver' ? 'block' : 'none';
    $('#jobFields').style.display = (role === 'seller' || role === 'staff' || role === 'driver') ? 'block' : 'none';
    $('#schedFields').style.display = (role === 'seller' || role === 'staff' || role === 'driver') ? 'block' : 'none';
  };
  // prévia da escala de domingos (ajuda a escolher A/B)
  const paintScaleHint = () => {
    const el = $('#scaleHint');
    if (!el) return;
    const sc = $('#uScale').value;
    if (sc === 'off') { el.textContent = 'Domingos: sempre folga.'; return; }
    if (sc === 'all') { el.textContent = 'Domingos: trabalha todos (padrão 4h).'; return; }
    const out = [];
    const dt = new Date();
    dt.setHours(12, 0, 0, 0);
    while (out.length < 4) {
      dt.setDate(dt.getDate() + 1);
      if (dt.getDay() !== 0) continue;
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      if (sundayWorked(iso, sc)) out.push(`${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`);
    }
    el.textContent = `Próximos domingos (${sc === 'A' ? 'semanas ímpares' : 'pares'}): ${out.join(', ')}.`;
  };
  $('#uScale').onchange = paintScaleHint;
  paintScaleHint();
  // helpers carga horária (HH:MM <-> minutos)
  const minToHHMM = (m) => (m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  const hhmmToMin = (s) => {
    s = String(s || '').trim();
    if (!s) return null;
    const m = s.match(/^(\d{1,2}):([0-5]\d)$/);
    if (!m) return { error: true };
    const t = Number(m[1]) * 60 + Number(m[2]);
    if (t < 60 || t > 1440) return { error: true };
    return t;
  };
  ['uStdW', 'uStdSa', 'uStdSu', 'uStdH'].forEach((id) => { try { maskHHMM($('#' + id)); } catch {} });
  // carrega carga atual (só edição)
  if (u) {
    api(`/api/users/${u.id}/schedule`).then((r) => {
      const s = r.schedule || {};
      if ($('#uStdW')) $('#uStdW').value = minToHHMM(s.weekday_min);
      if ($('#uStdSa')) $('#uStdSa').value = minToHHMM(s.saturday_min);
      if ($('#uStdSu')) $('#uStdSu').value = minToHHMM(s.sunday_min);
      if ($('#uStdH')) $('#uStdH').value = minToHHMM(s.holiday_min);
    }).catch(() => {});
  }
  $('#fUser').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const role = $('#uRole').value;
      const payload = {
        name: $('#uName').value.trim(), email: $('#uEmail').value.trim(), role,
        sector: role === 'seller' ? $('#uSector').value : 'online',
        store_id: Number($('#uStore').value),
        company_id: $('#uCompany').value === '' ? null : Number($('#uCompany').value),
        ...((role === 'seller' || role === 'staff' || role === 'driver') ? { job_title: $('#uJob').value.trim() } : {}),
        dayoff_dow: $('#uDayoff').value === '' ? null : Number($('#uDayoff').value),
        sunday_scale: $('#uScale').value,
        ...( $('#uPass').value ? { password: $('#uPass').value } : {}),
      };
      let uid = u?.id;
      if (u) await api(`/api/users/${u.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else {
        const created = await api('/api/users', { method: 'POST', body: JSON.stringify({ ...payload, password: $('#uPass').value }) });
        uid = created.user.id;
      }
      // carga horária especial (só quem bate ponto)
      if ((role === 'seller' || role === 'staff' || role === 'driver') && uid) {
        const sched = {
          weekday_min: hhmmToMin($('#uStdW').value),
          saturday_min: hhmmToMin($('#uStdSa').value),
          sunday_min: hhmmToMin($('#uStdSu').value),
          holiday_min: hhmmToMin($('#uStdH').value),
        };
        if (Object.values(sched).some((v) => v && v.error)) throw new Error('Carga horária inválida (use HH:MM entre 01:00 e 24:00, ou deixe vazio).');
        await api(`/api/users/${uid}/schedule`, { method: 'PUT', body: JSON.stringify(sched) });
      }
      closeModal(); toast('Salvo com sucesso!'); reload();
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- SPLASH (só na abertura do app) ----------
(function splash() {
  const el = document.getElementById('splash');
  if (!el) return;
  // quebra o logo em letras p/ efeito de queda
  try {
    const logo = document.getElementById('splashLogo');
    let i = 0;
    logo.querySelectorAll('.s-sell, .s-day').forEach((part) => {
      const cls = part.className;
      const frag = document.createDocumentFragment();
      [...part.textContent].forEach((ch) => {
        const s = document.createElement('span');
        s.className = 'lt ' + cls;
        s.style.setProperty('--d', (i++ * 0.06).toFixed(2) + 's');
        s.textContent = ch;
        frag.appendChild(s);
      });
      part.replaceWith(frag);
    });
  } catch { /* mantém logo estático */ }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const exit = () => {
    if (reduce) { el.remove(); return; }
    el.classList.add('leaving');
    setTimeout(() => el.classList.add('expand'), 280);
    setTimeout(() => el.classList.add('done'), 950);
    setTimeout(() => el.remove(), 1400);
  };
  setTimeout(exit, 3000);
})();

// ---------- pull-to-refresh (todos os perfis, só no topo) ----------
// Gesto intencional: exige scroll no topo + arrasto vertical p/ baixo com
// limiar mínimo e resistência, p/ não disparar em qualquer toque na tela.
(function initPullToRefresh() {
  const START_PX = 12;    // arrasto mínimo p/ começar a mostrar o símbolo
  const TRIGGER_PX = 85;  // distância (com resistência) p/ soltar e atualizar
  const MAX_PX = 140;     // trava visual do quanto o símbolo desce
  const DAMPING = 0.42;   // resistência: puxa menos do que o dedo anda
  let tracking = false, pulling = false, refreshing = false;
  let startY = 0, startX = 0, dist = 0, wasReady = false;
  const ptr = () => $('#ptr');
  const allowed = () => {
    const u = store.user;
    if (!u) return false;
    const h = location.hash || '';
    if (!h.startsWith('#/vendedora') && !h.startsWith('#/funcionario') && !h.startsWith('#/admin')) return false;
    if (refreshing) return false;
    if ($('#modalRoot') && $('#modalRoot').firstChild) return false;
    if (document.querySelector('.modal-bg')) return false;
    return true;
  };
  const paint = () => {
    const el = ptr();
    if (!el) return;
    const p = Math.min(1, dist / TRIGGER_PX);
    el.classList.add('show');
    el.classList.remove('settle');
    el.style.transform = `translateX(-50%) translateY(${Math.min(dist, MAX_PX) - 90}px)`;
    el.style.setProperty('--ptr-s', (0.45 + 0.55 * p).toFixed(3));
    el.style.setProperty('--ptr-o', p.toFixed(3));
    el.style.setProperty('--ptr-r', Math.round(p * 180) + 'deg');
    const ready = dist >= TRIGGER_PX;
    el.classList.toggle('ready', ready);
    if (ready && !wasReady && navigator.vibrate) { try { navigator.vibrate(10); } catch {} }
    wasReady = ready;
  };
  const hide = () => {
    const el = ptr();
    if (!el) return;
    el.classList.add('settle');
    el.classList.remove('ready');
    el.style.transform = 'translateX(-50%) translateY(-90px)';
    el.style.setProperty('--ptr-s', '0.45');
    el.style.setProperty('--ptr-o', '0');
    setTimeout(() => { if (!refreshing) el.classList.remove('show', 'settle'); }, 230);
  };
  document.addEventListener('touchstart', (e) => {
    if (!allowed() || window.scrollY > 0) { tracking = false; return; }
    const t = e.touches[0];
    tracking = true; pulling = false; dist = 0; wasReady = false;
    startY = t.clientY; startX = t.clientX;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!tracking || refreshing || !allowed()) return;
    const t = e.touches[0];
    const dy = t.clientY - startY;
    const dx = t.clientX - startX;
    if (!pulling) {
      if (dy < START_PX) return;
      if (window.scrollY > 0) { tracking = false; return; }
      if (Math.abs(dx) > Math.abs(dy) * 0.7) { tracking = false; return; }
      const tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) { tracking = false; return; }
      pulling = true;
    }
    if (dy <= 0) { dist = 0; paint(); return; }
    dist = Math.min(MAX_PX, (dy - START_PX) * DAMPING);
    paint();
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = async () => {
    if (!tracking) return;
    tracking = false;
    if (!pulling) return;
    pulling = false;
    const el = ptr();
    if (dist >= TRIGGER_PX && allowed()) {
      refreshing = true;
      if (el) {
        el.classList.add('show', 'loading', 'ready');
        el.style.transform = 'translateX(-50%) translateY(0px)';
        el.style.setProperty('--ptr-s', '1');
        el.style.setProperty('--ptr-o', '1');
      }
      if (navigator.vibrate) { try { navigator.vibrate(15); } catch {} }
      try { await route(); }
      catch (err) { try { toast(err.message, 'err'); } catch {} }
      finally {
        refreshing = false;
        dist = 0; wasReady = false;
        if (el) {
          el.classList.remove('loading', 'ready');
          hide();
        }
        try { window.scrollTo({ top: 0 }); } catch {}
      }
    } else {
      dist = 0; wasReady = false;
      hide();
    }
  };
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', () => { tracking = false; pulling = false; dist = 0; hide(); }, { passive: true });
})();

// ---------- PWA: auto-atualiza ao abrir/voltar (iPhone guarda o app suspenso) ----------
let bootVersion = null;
let alreadyReloaded = false;
async function fetchAppVersion() {
  try {
    const r = await fetch('/version.json?ts=' + Date.now(), { cache: 'no-store' });
    const j = await r.json();
    return j.version ?? null;
  } catch { return null; }
}
function maybeReload() {
  if (alreadyReloaded) return;
  alreadyReloaded = true;
  location.reload();
}
async function checkAppUpdate() {
  const v = await fetchAppVersion();
  if (v == null) return;
  if (bootVersion == null) { bootVersion = v; return; }
  if (v !== bootVersion) maybeReload();
}
fetchAppVersion().then((v) => { bootVersion = v; });
if ('serviceWorker' in navigator) {
  // som personalizado quando o push chega com o app aberto
  navigator.serviceWorker.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'sellday-push-sound') {
      try { const a = new Audio('/sfx/love-alarm-notification.mp3'); a.play().catch(() => {}); } catch {}
    }
  });
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js')
    .then((reg) => {
      reg.update().catch(() => {});
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (nw) nw.addEventListener('statechange', () => {
          if (nw.state === 'activated' && navigator.serviceWorker.controller) maybeReload();
        });
      });
    }).catch(() => {}));
  navigator.serviceWorker.addEventListener('controllerchange', () => maybeReload());
  const refreshSW = () => { try { navigator.serviceWorker.getRegistration().then((r) => r && r.update().catch(() => {})); } catch {} };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshSW(); checkAppUpdate(); } });
  window.addEventListener('pageshow', (e) => { if (e.persisted) checkAppUpdate(); else refreshSW(); });
  window.addEventListener('focus', () => checkAppUpdate());
  setInterval(checkAppUpdate, 15 * 60 * 1000);
}
// ---------- boot ----------
(async function boot() {
  if (store.token) {
    try {
      const { user } = await api('/api/me');
      store.user = user;
    } catch { store.token = null; store.user = null; }
  }
  refreshTheme();
  if (!location.hash) go(!store.user ? '#/login' : store.user.role === 'seller' ? '#/vendedora' : (store.user.role === 'staff' || store.user.role === 'driver') ? '#/funcionario' : '#/admin');
  route();
})();
