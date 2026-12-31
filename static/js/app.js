/* =====================================================
   WANDERLOG – Travel Tracker  |  app.js
   Django REST API Edition
   =====================================================
   Features:
   • Full CRUD via Django REST API (/api/trips/)
   • Ticket card viewer with Bus / Train / Flight SVG icons
   • Interactive calendar with trip-day highlights
   • Discord webhook reminders (server-side proxy)
   • Live countdown timers on tickets
   • Search & filter
   • Trip statistics dashboard
   • Confetti celebration on trip add
   • Export / Import via API
   • Toast notifications
   ===================================================== */

const API = '/api';

// ─── STATE ──────────────────────────────────────────────
let trips = [];
let webhookURL = '';
let calMonth = new Date().getMonth();
let calYear = new Date().getFullYear();
let countdownInterval = null;

// ─── CSRF ───────────────────────────────────────────────
function getCookie(name) {
  const v = document.cookie.match('(^|;)\\s*' + name + '\\s*=\\s*([^;]+)');
  return v ? v.pop() : '';
}
function csrfHeaders() {
  return {
    'Content-Type': 'application/json',
    'X-CSRFToken': getCookie('csrftoken'),
  };
}

// ─── SVG ICONS ──────────────────────────────────────────
const ICONS = {
  bus: `<svg class="transport-icon" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="12" y="8" width="40" height="40" rx="8" fill="currentColor" opacity="0.15"/>
    <rect x="16" y="12" width="32" height="28" rx="6" stroke="currentColor" stroke-width="2.5" fill="none"/>
    <rect x="20" y="16" width="10" height="10" rx="2" stroke="currentColor" stroke-width="2" fill="currentColor" opacity="0.1"/>
    <rect x="34" y="16" width="10" height="10" rx="2" stroke="currentColor" stroke-width="2" fill="currentColor" opacity="0.1"/>
    <line x1="16" y1="30" x2="48" y2="30" stroke="currentColor" stroke-width="2"/>
    <circle cx="24" cy="44" r="4" stroke="currentColor" stroke-width="2.5" fill="currentColor" opacity="0.2"/>
    <circle cx="40" cy="44" r="4" stroke="currentColor" stroke-width="2.5" fill="currentColor" opacity="0.2"/>
    <rect x="18" y="34" width="6" height="4" rx="1" fill="currentColor" opacity="0.5"/>
    <rect x="40" y="34" width="6" height="4" rx="1" fill="currentColor" opacity="0.5"/>
    <line x1="32" y1="12" x2="32" y2="28" stroke="currentColor" stroke-width="2" opacity="0.3"/>
  </svg>`,
  train: `<svg class="transport-icon" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="16" y="6" width="32" height="38" rx="8" stroke="currentColor" stroke-width="2.5" fill="currentColor" opacity="0.08"/>
    <rect x="20" y="14" width="24" height="10" rx="3" stroke="currentColor" stroke-width="2" fill="currentColor" opacity="0.12"/>
    <circle cx="24" cy="36" r="3" stroke="currentColor" stroke-width="2.5" fill="currentColor" opacity="0.2"/>
    <circle cx="40" cy="36" r="3" stroke="currentColor" stroke-width="2.5" fill="currentColor" opacity="0.2"/>
    <line x1="20" y1="28" x2="44" y2="28" stroke="currentColor" stroke-width="2" opacity="0.4"/>
    <line x1="22" y1="44" x2="16" y2="54" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="42" y1="44" x2="48" y2="54" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="14" y1="54" x2="50" y2="54" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
    <rect x="28" y="8" width="8" height="4" rx="2" fill="currentColor" opacity="0.5"/>
  </svg>`,
  flight: `<svg class="transport-icon" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M32 6 L36 22 L54 28 L54 32 L36 28 L36 44 L42 48 L42 51 L32 48 L22 51 L22 48 L28 44 L28 28 L10 32 L10 28 L28 22 Z" fill="currentColor" opacity="0.15" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
  </svg>`
};

const TYPE_EMOJI = { bus: '🚌', train: '🚆', flight: '✈️' };

// ─── API HELPERS ────────────────────────────────────────
async function apiGet(path) {
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(`GET ${path} → ${res.status}`);
  return res.json();
}
async function apiPost(path, body) {
  const res = await fetch(API + path, {
    method: 'POST', headers: csrfHeaders(), body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(JSON.stringify(err));
  }
  return res.json();
}
async function apiPut(path, body) {
  const res = await fetch(API + path, {
    method: 'PUT', headers: csrfHeaders(), body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`PUT ${path} → ${res.status}`);
  return res.json();
}
async function apiDelete(path) {
  const res = await fetch(API + path, {
    method: 'DELETE', headers: csrfHeaders()
  });
  if (!res.ok) throw new Error(`DELETE ${path} → ${res.status}`);
}

// ─── INIT ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  // Loading screen
  setTimeout(() => {
    const loader = document.getElementById('loader');
    if (loader) loader.classList.add('hidden');
  }, 1400);

  // Animated background particles
  initParticles();

  // Nav buttons
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section));
  });

  // Calendar arrows
  document.getElementById('cal-prev').addEventListener('click', () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); });
  document.getElementById('cal-next').addEventListener('click', () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); });

  // Load data from API
  try {
    trips = await apiGet('/trips/');
    const whData = await apiGet('/webhook/');
    webhookURL = whData.url || '';
    if (webhookURL) document.getElementById('webhook-url').value = webhookURL;
  } catch (e) {
    console.error('Failed to load data:', e);
  }

  // Render
  renderTickets();
  renderCalendar();
  renderReminders();
  startCountdowns();

  // Animate ticket cards on load
  setTimeout(() => {
    document.querySelectorAll('.ticket-card').forEach((card, i) => {
      card.style.animationDelay = `${i * 0.08}s`;
      card.classList.add('animate-in');
    });
  }, 100);

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); switchSection('add'); }
    }
    if (e.key === 'Escape') {
      const sidebar = document.getElementById('sidebar');
      const overlay = document.getElementById('mobile-overlay');
      if (sidebar) sidebar.classList.remove('open');
      if (overlay) overlay.classList.remove('open');
    }
  });
});

// ─── PARTICLES BACKGROUND ───────────────────────────────
function initParticles() {
  const container = document.getElementById('bg-particles');
  if (!container) return;
  const colors = ['#6c63ff', '#3b8cf8', '#2ec48a', '#e8553e'];
  for (let i = 0; i < 20; i++) {
    const p = document.createElement('div');
    p.className = 'bg-particle';
    const size = 80 + Math.random() * 200;
    p.style.width = size + 'px';
    p.style.height = size + 'px';
    p.style.left = Math.random() * 100 + '%';
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDuration = (15 + Math.random() * 25) + 's';
    p.style.animationDelay = Math.random() * 20 + 's';
    container.appendChild(p);
  }
}

// ─── MOBILE MENU ────────────────────────────────────────
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('mobile-overlay');
  sidebar.classList.toggle('open');
  overlay.classList.toggle('open');
}

// ─── SECTION SWITCHING ──────────────────────────────────
function switchSection(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const sec = document.getElementById('sec-' + id);
  if (sec) sec.classList.add('active');
  const btn = document.querySelector(`.nav-btn[data-section="${id}"]`);
  if (btn) btn.classList.add('active');

  if (id === 'calendar') renderCalendar();
  if (id === 'reminders') renderReminders();
  if (id === 'tickets') {
    renderTickets();
    setTimeout(() => {
      document.querySelectorAll('.ticket-card').forEach((card, i) => {
        card.style.animationDelay = `${i * 0.08}s`;
        card.classList.add('animate-in');
      });
    }, 50);
  }
}

// ─── FORMAT HELPERS ─────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}
function fmtDuration(depISO, arrISO) {
  if (!depISO || !arrISO) return '';
  const ms = new Date(arrISO) - new Date(depISO);
  if (ms <= 0) return '';
  const hrs = Math.floor(ms / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}
function getCountdown(depISO) {
  const ms = new Date(depISO) - new Date();
  if (ms <= 0) return { text: 'Departed', urgent: false, past: true };
  const days = Math.floor(ms / 86400000);
  const hrs = Math.floor((ms % 86400000) / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  let text = '';
  if (days > 0) text = `${days}d ${hrs}h ${mins}m`;
  else if (hrs > 0) text = `${hrs}h ${mins}m ${secs}s`;
  else text = `${mins}m ${secs}s`;
  return { text, urgent: days === 0 && hrs < 6, past: false };
}

// ─── RENDER TICKETS ─────────────────────────────────────
function renderTickets() {
  const list = document.getElementById('ticket-list');
  const empty = document.getElementById('tickets-empty');

  // Sort by departure date
  const sorted = [...trips].sort((a, b) => new Date(a.dep) - new Date(b.dep));
  const now = new Date();
  const upcoming = sorted.filter(t => new Date(t.dep) >= now);
  const past = sorted.filter(t => new Date(t.dep) < now);

  if (trips.length === 0) {
    list.innerHTML = '';
    empty.style.display = '';
    updateTripCount();
    return;
  }
  empty.style.display = 'none';

  let html = '';

  // Stats bar
  html += renderStatsBar();

  // Search & filter bar
  html += `
  <div class="filter-bar">
    <div class="search-box">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <input type="text" id="search-input" placeholder="Search trips..." oninput="filterTickets()" />
    </div>
    <div class="filter-btns">
      <button class="filter-btn active" data-filter="all" onclick="setFilter('all')">All</button>
      <button class="filter-btn" data-filter="bus" onclick="setFilter('bus')"><span class="filter-dot bus"></span>Bus</button>
      <button class="filter-btn" data-filter="train" onclick="setFilter('train')"><span class="filter-dot train"></span>Train</button>
      <button class="filter-btn" data-filter="flight" onclick="setFilter('flight')"><span class="filter-dot flight"></span>Flight</button>
    </div>
  </div>`;

  if (upcoming.length > 0) {
    html += `<div class="section-divider"><span>Upcoming</span></div>`;
    upcoming.forEach(t => { html += ticketCardHTML(t); });
  }
  if (past.length > 0) {
    html += `<div class="section-divider past"><span>Past Trips</span></div>`;
    past.forEach(t => { html += ticketCardHTML(t, true); });
  }

  list.innerHTML = html;
  updateTripCount();
}

function ticketCardHTML(t, isPast = false) {
  const duration = fmtDuration(t.dep, t.arr);
  const countdown = getCountdown(t.dep);
  const passengers = (t.pax || '').split(',').map(p => p.trim()).filter(Boolean);
  const paxHTML = passengers.map(p => {
    const parts = p.split(':');
    const name = parts[0]?.trim() || p;
    const seat = parts[1]?.trim() || '';
    return `<div class="passenger-row">
      <span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px;opacity:0.5"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>${esc(name)}</span>
      ${seat ? `<span class="seat-badge">${esc(seat)}</span>` : ''}
    </div>`;
  }).join('');

  return `
  <div class="ticket-card ${isPast ? 'past-trip' : ''}" data-id="${t.id}" data-type="${t.type}">
    <div class="ticket-header ${t.type}">
      <div class="ticket-route">
        <div>
          <div class="route-city">${esc(t.from || '—')}</div>
          <div class="route-station">${esc(t.fromSt || '')}</div>
        </div>
        <div class="route-connector-area">
          ${ICONS[t.type] || ''}
          <div class="ticket-connector">
            <span class="connector-line"></span>
            <span class="connector-duration">${duration || '—'}</span>
            <span class="connector-line"></span>
          </div>
        </div>
        <div class="route-time-block">
          <div class="route-city">${esc(t.to || '—')}</div>
          <div class="route-station">${esc(t.toSt || '')}</div>
        </div>
      </div>
      <div class="header-times">
        <div class="dep-arr-block">
          <span class="time-label">DEP</span>
          <span class="time-val">${fmtTime(t.dep)}</span>
          <span class="time-date">${fmtDate(t.dep)}</span>
        </div>
        ${t.arr ? `<div class="dep-arr-block">
          <span class="time-label">ARR</span>
          <span class="time-val">${fmtTime(t.arr)}</span>
          <span class="time-date">${fmtDate(t.arr)}</span>
        </div>` : ''}
      </div>
      ${!isPast ? `<div class="countdown-badge ${countdown.urgent ? 'urgent' : ''}" data-dep="${t.dep}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        <span class="countdown-text">${countdown.text}</span>
      </div>` : `<div class="past-badge">Completed</div>`}
    </div>

    <div class="notch">
      <div class="notch-dot"></div>
      <hr class="notch-dash" />
      <div class="notch-dot"></div>
    </div>

    <div class="ticket-body">
      <div class="ticket-body-top">
        <div>
          <div class="ticket-operator">${esc(t.operator || 'Unknown Operator')}</div>
          <div class="ticket-class">${esc(t.coachClass || '')}</div>
        </div>
        <div class="ticket-type-badge ${t.type}">
          ${TYPE_EMOJI[t.type] || ''} ${t.type ? t.type.charAt(0).toUpperCase() + t.type.slice(1) : ''}
        </div>
      </div>

      ${passengers.length > 0 ? `
      <div class="pax-section">
        <div class="pax-header">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
          Passengers (${passengers.length})
        </div>
        <div class="passengers">${paxHTML}</div>
      </div>` : ''}

      <div class="ticket-meta">
        ${t.ticket ? `<div class="meta-item"><span>Ticket #</span><strong>${esc(t.ticket)}</strong></div>` : ''}
        ${t.pnr ? `<div class="meta-item"><span>PNR</span><strong>${esc(t.pnr)}</strong></div>` : ''}
        ${t.fare ? `<div class="meta-item"><span>Fare</span><strong>₹${Number(t.fare).toLocaleString('en-IN')}</strong></div>` : ''}
      </div>

      ${t.fare ? `<div class="ticket-fare">₹${Number(t.fare).toLocaleString('en-IN')}</div>` : ''}
    </div>

    <div class="ticket-actions">
      <button class="action-btn edit-btn" onclick="editTrip(${t.id})" title="Edit">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
      </button>
      <button class="action-btn share-btn" onclick="shareTrip(${t.id})" title="Share">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
      </button>
      <button class="action-btn delete-btn" onclick="deleteTrip(${t.id})" title="Delete">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
      </button>
    </div>
  </div>`;
}

// ─── STATS BAR ──────────────────────────────────────────
function renderStatsBar() {
  const now = new Date();
  const upcoming = trips.filter(t => new Date(t.dep) >= now);
  const totalFare = trips.reduce((s, t) => s + (parseFloat(t.fare) || 0), 0);
  const busCount = trips.filter(t => t.type === 'bus').length;
  const trainCount = trips.filter(t => t.type === 'train').length;
  const flightCount = trips.filter(t => t.type === 'flight').length;

  const nextTrip = upcoming.sort((a, b) => new Date(a.dep) - new Date(b.dep))[0];
  let nextTripText = 'No upcoming trips';
  if (nextTrip) {
    const cd = getCountdown(nextTrip.dep);
    nextTripText = `${nextTrip.from} → ${nextTrip.to} in ${cd.text}`;
  }

  return `
  <div class="stats-bar">
    <div class="stat-card glow">
      <div class="stat-icon">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s-8-4.5-8-11.8A8 8 0 0112 2a8 8 0 018 8.2c0 7.3-8 11.8-8 11.8z"/><circle cx="12" cy="10" r="3"/></svg>
      </div>
      <div class="stat-info">
        <span class="stat-number">${trips.length}</span>
        <span class="stat-label">Total Trips</span>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon upcoming">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      </div>
      <div class="stat-info">
        <span class="stat-number">${upcoming.length}</span>
        <span class="stat-label">Upcoming</span>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon fare">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>
      </div>
      <div class="stat-info">
        <span class="stat-number">₹${totalFare.toLocaleString('en-IN')}</span>
        <span class="stat-label">Total Spent</span>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon modes">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13" rx="2"/><polygon points="23 7 16 12 16 2"/></svg>
      </div>
      <div class="stat-info">
        <div class="mode-counts">
          <span class="mode-tag bus">${busCount} Bus</span>
          <span class="mode-tag train">${trainCount} Train</span>
          <span class="mode-tag flight">${flightCount} Flight</span>
        </div>
        <span class="stat-label">By Mode</span>
      </div>
    </div>
  </div>
  ${nextTrip ? `<div class="next-trip-banner">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10"/></svg>
    <span>Next up: <strong>${esc(nextTripText)}</strong></span>
  </div>` : ''}`;
}

// ─── FILTER & SEARCH ────────────────────────────────────
let activeFilter = 'all';

function setFilter(type) {
  activeFilter = type;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  const btn = document.querySelector(`.filter-btn[data-filter="${type}"]`);
  if (btn) btn.classList.add('active');
  filterTickets();
}

function filterTickets() {
  const q = (document.getElementById('search-input')?.value || '').toLowerCase();
  document.querySelectorAll('.ticket-card').forEach(card => {
    const type = card.dataset.type;
    const text = card.textContent.toLowerCase();
    const matchType = activeFilter === 'all' || type === activeFilter;
    const matchSearch = !q || text.includes(q);
    card.style.display = (matchType && matchSearch) ? '' : 'none';
  });
}

// ─── ADD TRIP (API) ─────────────────────────────────────
async function addTrip(e) {
  e.preventDefault();
  const notesEl = document.getElementById('f-notes');
  const depVal = document.getElementById('f-dep').value;
  const arrVal = document.getElementById('f-arr').value;

  const tripData = {
    type: document.getElementById('f-type').value,
    operator: document.getElementById('f-operator').value.trim(),
    from: document.getElementById('f-from').value.trim(),
    fromSt: document.getElementById('f-from-st').value.trim(),
    to: document.getElementById('f-to').value.trim(),
    toSt: document.getElementById('f-to-st').value.trim(),
    dep: depVal ? new Date(depVal).toISOString() : null,
    arr: arrVal ? new Date(arrVal).toISOString() : null,
    coachClass: document.getElementById('f-class').value.trim(),
    pax: document.getElementById('f-pax').value.trim(),
    ticket: document.getElementById('f-ticket').value.trim(),
    pnr: document.getElementById('f-pnr').value.trim(),
    fare: document.getElementById('f-fare').value.trim() || null,
    notes: notesEl ? notesEl.value.trim() : '',
  };

  if (!tripData.from || !tripData.to || !tripData.dep) {
    toast('Please fill in From, To and Departure', 'error');
    return;
  }

  try {
    // Check if we're editing (editingId is set)
    let newTrip;
    if (window._editingTripId) {
      newTrip = await apiPut(`/trips/${window._editingTripId}/`, tripData);
      window._editingTripId = null;
      // Update in local array
      const idx = trips.findIndex(t => t.id === newTrip.id);
      if (idx >= 0) trips[idx] = newTrip; else trips.push(newTrip);
      toast('Trip updated successfully! ✅');
    } else {
      newTrip = await apiPost('/trips/', tripData);
      trips.push(newTrip);
      toast('Trip added successfully! 🎉');
      launchConfetti();
    }

    clearForm();
    switchSection('tickets');
  } catch (err) {
    console.error('Add/Update trip error:', err);
    toast('Error saving trip: ' + err.message, 'error');
  }
}

function clearForm() {
  ['f-type', 'f-operator', 'f-from', 'f-from-st', 'f-to', 'f-to-st', 'f-dep', 'f-arr', 'f-class', 'f-pax', 'f-ticket', 'f-pnr', 'f-fare', 'f-notes']
    .forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = el.tagName === 'SELECT' ? el.options[0].value : '';
    });
  window._editingTripId = null;
  // Reset button text
  const btn = document.getElementById('btn-add-trip');
  if (btn) btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg> Add trip`;
}

// ─── EDIT TRIP ──────────────────────────────────────────
function editTrip(id) {
  const t = trips.find(x => x.id === id);
  if (!t) return;

  // Store the editing ID for PUT instead of POST
  window._editingTripId = id;

  // Fill form
  document.getElementById('f-type').value = t.type || 'bus';
  document.getElementById('f-operator').value = t.operator || '';
  document.getElementById('f-from').value = t.from || '';
  document.getElementById('f-from-st').value = t.fromSt || '';
  document.getElementById('f-to').value = t.to || '';
  document.getElementById('f-to-st').value = t.toSt || '';
  // Convert ISO back to datetime-local format
  if (t.dep) document.getElementById('f-dep').value = toLocalInput(t.dep);
  if (t.arr) document.getElementById('f-arr').value = toLocalInput(t.arr);
  document.getElementById('f-class').value = t.coachClass || '';
  document.getElementById('f-pax').value = t.pax || '';
  document.getElementById('f-ticket').value = t.ticket || '';
  document.getElementById('f-pnr').value = t.pnr || '';
  document.getElementById('f-fare').value = t.fare || '';
  const notesField = document.getElementById('f-notes');
  if (notesField) notesField.value = t.notes || '';

  // Change button text
  const btn = document.getElementById('btn-add-trip');
  if (btn) btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg> Update trip`;

  switchSection('add');
  toast('Editing trip – make changes and submit');
}

// ─── DELETE TRIP (API) ──────────────────────────────────
async function deleteTrip(id) {
  const card = document.querySelector(`.ticket-card[data-id="${id}"]`);
  if (card) card.classList.add('removing');

  try {
    await apiDelete(`/trips/${id}/`);
    trips = trips.filter(t => t.id !== id);
    setTimeout(() => {
      renderTickets();
      renderCalendar();
      renderReminders();
      toast('Trip deleted');
    }, 350);
  } catch (err) {
    if (card) card.classList.remove('removing');
    toast('Error deleting trip', 'error');
  }
}

// ─── SHARE TRIP ─────────────────────────────────────────
function shareTrip(id) {
  const t = trips.find(x => x.id === id);
  if (!t) return;
  const text = `🗺️ ${t.from} → ${t.to}\n${TYPE_EMOJI[t.type]} ${t.operator || ''}\n📅 ${fmtDate(t.dep)} at ${fmtTime(t.dep)}\n${t.fare ? '💰 ₹' + Number(t.fare).toLocaleString('en-IN') : ''}`;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => toast('Trip details copied to clipboard! 📋'));
  } else {
    toast('Copy not supported in this browser');
  }
}

// ─── CALENDAR ───────────────────────────────────────────
function renderCalendar() {
  const title = document.getElementById('cal-title');
  const grid = document.getElementById('cal-grid');
  const detail = document.getElementById('cal-detail');

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  title.textContent = `${monthNames[calMonth]} ${calYear}`;

  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const today = new Date();

  let html = '';

  for (let i = 0; i < firstDay; i++) {
    html += `<div class="cal-cell"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayTrips = trips.filter(t => {
      const td = new Date(t.dep);
      return td.getFullYear() === calYear && td.getMonth() === calMonth && td.getDate() === d;
    });

    const isToday = today.getFullYear() === calYear && today.getMonth() === calMonth && today.getDate() === d;
    const classes = ['cal-cell', 'this-month'];
    if (isToday) classes.push('today');
    if (dayTrips.length > 0) classes.push('has-trip');

    const pips = dayTrips.map(t => `<span class="trip-pip ${t.type}"></span>`).join('');

    html += `<div class="${classes.join(' ')}" ${dayTrips.length > 0 ? `onclick="showCalDetail('${dateStr}')"` : ''}>
      <span class="cal-day-num">${d}</span>
      <div class="pip-row">${pips}</div>
    </div>`;
  }

  grid.innerHTML = html;
  detail.style.display = 'none';
}

function showCalDetail(dateStr) {
  const detail = document.getElementById('cal-detail');
  const [y, m, d] = dateStr.split('-').map(Number);
  const dayTrips = trips.filter(t => {
    const td = new Date(t.dep);
    return td.getFullYear() === y && td.getMonth() === m - 1 && td.getDate() === d;
  });

  if (dayTrips.length === 0) { detail.style.display = 'none'; return; }

  const dateLabel = new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  let html = `<div class="detail-title">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
    ${dateLabel}
  </div>`;

  dayTrips.forEach(t => {
    html += `<div class="cal-trip-item ${t.type}">
      <div class="cal-trip-icon">${TYPE_EMOJI[t.type]}</div>
      <div class="cal-trip-info">
        <strong>${esc(t.from)} → ${esc(t.to)}</strong>
        <span>${esc(t.operator || '')} ${t.coachClass ? '• ' + esc(t.coachClass) : ''}</span>
        <span>${fmtTime(t.dep)} ${t.arr ? '– ' + fmtTime(t.arr) : ''}</span>
      </div>
    </div>`;
  });

  detail.innerHTML = html;
  detail.style.display = '';
  detail.classList.add('animate-in');
}

// ─── REMINDERS (Discord via server proxy) ───────────────
async function saveWebhook() {
  const url = document.getElementById('webhook-url').value.trim();
  try {
    const res = await apiPost('/webhook/', { url });
    webhookURL = res.url || '';
    toast(webhookURL ? 'Webhook saved ✅' : 'Webhook cleared');
    renderReminders();
  } catch (err) {
    toast('Error saving webhook', 'error');
  }
}

function renderReminders() {
  const list = document.getElementById('reminder-list');
  if (trips.length === 0) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">🔔</div><p>Add trips to see reminders here.</p></div>`;
    return;
  }

  const sorted = [...trips].sort((a, b) => new Date(a.dep) - new Date(b.dep));
  let html = '';
  sorted.forEach(t => {
    const cd = getCountdown(t.dep);
    html += `
    <div class="reminder-card">
      <div class="reminder-type-dot ${t.type}">${TYPE_EMOJI[t.type]}</div>
      <div class="reminder-info">
        <div class="reminder-title">${esc(t.from)} → ${esc(t.to)}</div>
        <div class="reminder-sub">${fmtDate(t.dep)} · ${fmtTime(t.dep)} ${cd.past ? '' : '· ' + cd.text + ' left'}</div>
      </div>
      <button class="discord-btn" onclick="sendDiscord(${t.id}, this)" ${!webhookURL ? 'disabled title="Save webhook first"' : ''}>
        <svg width="16" height="16" viewBox="0 0 71 55" fill="currentColor"><path d="M60.1 4.9A58.5 58.5 0 0045.4.2a.2.2 0 00-.2.1 40.8 40.8 0 00-1.8 3.7 54 54 0 00-16.2 0A37.4 37.4 0 0025.4.3a.2.2 0 00-.2-.1A58.4 58.4 0 0010.5 5 59.7 59.7 0 00.4 40.6a.2.2 0 00.1.2 58.8 58.8 0 0017.7 9 .2.2 0 00.3-.1 42 42 0 003.6-5.9.2.2 0 00-.1-.3 38.8 38.8 0 01-5.5-2.6.2.2 0 01 0-.4c.4-.3.7-.6 1.1-.8a.2.2 0 01.2 0 42 42 0 0035.6 0 .2.2 0 01.2 0c.4.3.8.6 1.1.9a.2.2 0 010 .3 36.4 36.4 0 01-5.5 2.6.2.2 0 00-.1.3 47.2 47.2 0 003.6 5.9.2.2 0 00.3.1A58.6 58.6 0 0070 40.8a.2.2 0 00.1-.2A59.5 59.5 0 0060.1 5zM23.7 33.4c-3.2 0-5.8-2.9-5.8-6.5s2.5-6.5 5.8-6.5c3.3 0 5.9 3 5.8 6.5 0 3.6-2.6 6.5-5.8 6.5zm21.4 0c-3.2 0-5.8-2.9-5.8-6.5s2.5-6.5 5.8-6.5c3.3 0 5.9 3 5.8 6.5 0 3.6-2.5 6.5-5.8 6.5z"/></svg>
        Send to Discord
      </button>
    </div>`;
  });
  list.innerHTML = html;
}

async function sendDiscord(id, btn) {
  if (!webhookURL) { toast('Set a webhook URL first', 'error'); return; }

  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> Sending...`;

  try {
    const res = await apiPost('/discord/send/', { trip_id: id });
    btn.classList.add('sent');
    btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Sent!`;
    toast('Reminder sent to Discord! 🎉');
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 71 55" fill="currentColor"><path d="M60.1 4.9A58.5 58.5 0 0045.4.2a.2.2 0 00-.2.1 40.8 40.8 0 00-1.8 3.7 54 54 0 00-16.2 0A37.4 37.4 0 0025.4.3a.2.2 0 00-.2-.1A58.4 58.4 0 0010.5 5 59.7 59.7 0 00.4 40.6a.2.2 0 00.1.2 58.8 58.8 0 0017.7 9 .2.2 0 00.3-.1 42 42 0 003.6-5.9.2.2 0 00-.1-.3 38.8 38.8 0 01-5.5-2.6.2.2 0 01 0-.4c.4-.3.7-.6 1.1-.8a.2.2 0 01.2 0 42 42 0 0035.6 0 .2.2 0 01.2 0c.4.3.8.6 1.1.9a.2.2 0 010 .3 36.4 36.4 0 01-5.5 2.6.2.2 0 00-.1.3 47.2 47.2 0 003.6 5.9.2.2 0 00.3.1A58.6 58.6 0 0070 40.8a.2.2 0 00.1-.2A59.5 59.5 0 0060.1 5zM23.7 33.4c-3.2 0-5.8-2.9-5.8-6.5s2.5-6.5 5.8-6.5c3.3 0 5.9 3 5.8 6.5 0 3.6-2.6 6.5-5.8 6.5zm21.4 0c-3.2 0-5.8-2.9-5.8-6.5s2.5-6.5 5.8-6.5c3.3 0 5.9 3 5.8 6.5 0 3.6-2.5 6.5-5.8 6.5z"/></svg> Retry`;
    toast('Failed to send: ' + err.message, 'error');
  }
}

// ─── COUNTDOWN TIMERS ───────────────────────────────────
function startCountdowns() {
  if (countdownInterval) clearInterval(countdownInterval);
  countdownInterval = setInterval(() => {
    document.querySelectorAll('.countdown-badge').forEach(badge => {
      const dep = badge.dataset.dep;
      if (!dep) return;
      const cd = getCountdown(dep);
      const textEl = badge.querySelector('.countdown-text');
      if (textEl) textEl.textContent = cd.text;
      badge.classList.toggle('urgent', cd.urgent);
      if (cd.past) badge.classList.add('past');
    });
  }, 1000);
}

// ─── TRIP COUNT ─────────────────────────────────────────
function updateTripCount() {
  const now = new Date();
  const upcoming = trips.filter(t => new Date(t.dep) >= now).length;
  const el = document.getElementById('trip-count');
  if (el) el.textContent = `${upcoming} trip${upcoming !== 1 ? 's' : ''} upcoming`;
}

// ─── TOAST ──────────────────────────────────────────────
function toast(msg, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show' + (type === 'error' ? ' error' : '');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.className = 'toast', 3000);
}

// ─── CONFETTI ───────────────────────────────────────────
function launchConfetti() {
  const colors = ['#6c63ff', '#e8553e', '#3b8cf8', '#2ec48a', '#ffd166', '#ef476f'];
  const container = document.body;
  for (let i = 0; i < 60; i++) {
    const confetti = document.createElement('div');
    confetti.className = 'confetti';
    confetti.style.left = Math.random() * 100 + 'vw';
    confetti.style.background = colors[Math.floor(Math.random() * colors.length)];
    confetti.style.animationDelay = Math.random() * 0.5 + 's';
    confetti.style.animationDuration = (1.5 + Math.random() * 1.5) + 's';
    confetti.style.width = (6 + Math.random() * 6) + 'px';
    confetti.style.height = (6 + Math.random() * 6) + 'px';
    container.appendChild(confetti);
    setTimeout(() => confetti.remove(), 3500);
  }
}

// ─── EXPORT / IMPORT (via API) ──────────────────────────
async function exportTrips() {
  if (trips.length === 0) { toast('No trips to export', 'error'); return; }
  try {
    const data = await apiGet('/trips/export/');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wanderlog-trips-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Trips exported successfully! 📁');
  } catch (err) {
    toast('Export failed', 'error');
  }
}

async function importTrips(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const imported = JSON.parse(ev.target.result);
      if (!Array.isArray(imported)) throw new Error('Invalid format');
      const res = await apiPost('/trips/import/', { trips: imported });
      // Reload trips from API
      trips = await apiGet('/trips/');
      renderTickets();
      renderCalendar();
      renderReminders();
      toast(`Imported ${res.imported} trip${res.imported !== 1 ? 's' : ''} successfully! 🎉`);
      launchConfetti();
    } catch (err) {
      toast('Import failed: ' + err.message, 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

// ─── HELPERS ────────────────────────────────────────────
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
}
function toLocalInput(iso) {
  const d = new Date(iso);
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
