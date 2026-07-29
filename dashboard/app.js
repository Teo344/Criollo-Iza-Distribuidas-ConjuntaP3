'use strict';

// Base de la API de auditoría. Same-origin a través del Ingress: /api/audit.
// Configurable con window.AUDIT_API si se sirve en otro origen.
const API = (typeof window !== 'undefined' && window.AUDIT_API) || '/api/audit';

const state = {
  events: new Map(), // id -> evento
  filters: { entity: '', action: '', user: '' },
  es: null,
};

const $ = (sel) => document.querySelector(sel);
const rowsEl = $('#rows');
const emptyEl = $('#empty');
const connEl = $('#conn');
const counterEl = $('#counter');

// ── Utilidades de render ──
function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString('es-VE', { hour12: false });
}

function summary(evt) {
  const d = evt.data || {};
  if (d.name) return d.name;
  if (d.invoiceNumber) return `Factura ${d.invoiceNumber}` + (d.total != null ? ` · $${d.total}` : '');
  if (d.email) return d.email;
  if (d.after && d.after.name) return d.after.name;
  if (d.amount != null) return `$${d.amount} ${d.status || ''}`.trim();
  if (d.id) return d.id;
  return '—';
}

function passesFilter(evt) {
  const f = state.filters;
  if (f.entity && evt.entity !== f.entity) return false;
  if (f.action && evt.action !== f.action) return false;
  if (f.user) {
    const u = (evt.userEmail || '').toLowerCase();
    if (!u.includes(f.user.toLowerCase())) return false;
  }
  return true;
}

function rowHtml(evt) {
  return `
    <td class="muted">#${evt.id}</td>
    <td><span class="pill ${evt.entity}">${evt.entity}</span></td>
    <td class="act-${evt.action}">${evt.action}</td>
    <td>${evt.userEmail ? evt.userEmail : '<span class="muted">anónimo</span>'}</td>
    <td class="muted">${fmtDate(evt.timestamp)}</td>
    <td>${escapeHtml(summary(evt))}</td>
  `;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function render() {
  const list = Array.from(state.events.values())
    .filter(passesFilter)
    .sort((a, b) => b.id - a.id)
    .slice(0, 200);

  rowsEl.innerHTML = '';
  for (const evt of list) {
    const tr = document.createElement('tr');
    tr.innerHTML = rowHtml(evt);
    tr.addEventListener('click', () => openDetail(evt));
    rowsEl.appendChild(tr);
  }
  emptyEl.style.display = list.length ? 'none' : 'block';
  counterEl.textContent = `${state.events.size} eventos`;
}

function addEvent(evt, flash) {
  const isNew = !state.events.has(evt.id);
  state.events.set(evt.id, evt);
  render();
  if (flash && isNew && passesFilter(evt)) {
    const firstRow = rowsEl.querySelector('tr');
    if (firstRow) { firstRow.classList.add('flash'); }
  }
}

// ── Detalle (modal con JSON completo) ──
async function openDetail(evt) {
  let full = evt;
  try {
    const r = await fetch(`${API}/${evt.id}`);
    if (r.ok) full = await r.json();
  } catch (_) { /* usa el que ya tenemos */ }
  $('#modal-title').textContent = `#${full.id} · ${full.entity}.${full.action}`;
  $('#modal-json').textContent = JSON.stringify(full, null, 2);
  $('#modal').classList.remove('hidden');
}

$('#modal-close').addEventListener('click', () => $('#modal').classList.add('hidden'));
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); });

// ── Carga inicial (historial) ──
async function loadInitial() {
  try {
    const r = await fetch(`${API}?pageSize=100`);
    if (!r.ok) return;
    const data = await r.json();
    (data.items || []).forEach((evt) => state.events.set(evt.id, evt));
    render();
  } catch (err) {
    console.warn('No se pudo cargar el historial inicial:', err.message);
  }
}

// ── Stream SSE con reconexión automática ──
function connectSSE() {
  if (state.es) { state.es.close(); }
  const es = new EventSource(`${API}/stream`);
  state.es = es;

  es.addEventListener('open', () => setConn(true));
  es.addEventListener('ready', () => setConn(true));

  es.addEventListener('audit', (e) => {
    try {
      const evt = JSON.parse(e.data);
      addEvent(evt, true);
    } catch (_) { /* ignora */ }
  });

  es.addEventListener('error', () => {
    setConn(false);
    // EventSource reintenta solo; forzamos un reintento controlado si se cierra.
    if (es.readyState === EventSource.CLOSED) {
      setTimeout(connectSSE, 3000);
    }
  });
}

function setConn(ok) {
  connEl.textContent = ok ? 'En vivo' : 'Reconectando…';
  connEl.className = 'badge ' + (ok ? 'badge-on' : 'badge-off');
}

// ── Filtros ──
$('#btn-apply').addEventListener('click', () => {
  state.filters = {
    entity: $('#f-entity').value,
    action: $('#f-action').value,
    user: $('#f-user').value.trim(),
  };
  render();
});
$('#btn-clear').addEventListener('click', () => {
  $('#f-entity').value = ''; $('#f-action').value = ''; $('#f-user').value = '';
  state.filters = { entity: '', action: '', user: '' };
  render();
});

// ── Arranque ──
loadInitial().then(connectSSE);
