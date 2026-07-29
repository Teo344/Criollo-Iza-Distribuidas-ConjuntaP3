import { listAudits } from './api.js';
import { connectAuditStream } from './sse.js';

const state = {
  filters: { entity: '', action: '', userId: '' },
  page: 1,
  pageSize: 20,
  total: 0,
  items: [],
  pending: [], // eventos SSE que llegaron mientras no estamos en la página 1
};

const $list = document.getElementById('list');
const $loading = document.getElementById('loading');
const $pagination = document.getElementById('pagination');
const $statusDot = document.getElementById('statusDot');
const $statusText = document.getElementById('statusText');
const $banner = document.getElementById('newEventsBanner');
const $modalBackdrop = document.getElementById('modalBackdrop');
const $modalBody = document.getElementById('modalBody');
const $modalTitle = document.getElementById('modalTitle');

const ACTION_LABEL = { create: 'Crear', update: 'Actualizar', delete: 'Eliminar' };

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'medium' });
}

function rowEl(item) {
  const row = document.createElement('div');
  row.className = 'row';
  row.innerHTML = `
    <span class="time">${fmtDate(item.timestamp || item.createdAt)}</span>
    <span class="entity-pill">${item.entity}</span>
    <span><span class="badge ${item.action}">${ACTION_LABEL[item.action] || item.action}</span></span>
    <span class="user">${item.userEmail || item.userId || '—'}</span>
  `;
  row.addEventListener('click', () => openModal(item));
  return row;
}

function renderList() {
  $list.querySelectorAll('.row:not(.head)').forEach((el) => el.remove());
  $loading?.remove();

  if (state.items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No hay auditorías con estos filtros.';
    $list.appendChild(empty);
    return;
  }
  state.items.forEach((item) => $list.appendChild(rowEl(item)));
}

function renderPagination() {
  $pagination.innerHTML = '';
  const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
  if (totalPages <= 1) return;

  const prev = document.createElement('button');
  prev.className = 'btn btn-secondary';
  prev.textContent = '← Anterior';
  prev.disabled = state.page <= 1;
  prev.addEventListener('click', () => { state.page -= 1; fetchAndRender(); });

  const label = document.createElement('span');
  label.textContent = `Página ${state.page} de ${totalPages}`;
  label.style.alignSelf = 'center';
  label.style.color = 'var(--muted)';
  label.style.fontSize = '13px';

  const next = document.createElement('button');
  next.className = 'btn btn-secondary';
  next.textContent = 'Siguiente →';
  next.disabled = state.page >= totalPages;
  next.addEventListener('click', () => { state.page += 1; fetchAndRender(); });

  $pagination.append(prev, label, next);
}

async function fetchAndRender() {
  try {
    const out = await listAudits({ ...state.filters, page: state.page, pageSize: state.pageSize });
    state.items = out.items;
    state.total = out.total;
    state.pending = [];
    $banner.classList.remove('show');
    renderList();
    renderPagination();
  } catch (err) {
    $list.innerHTML = `<div class="row head"><span>Fecha</span><span>Entidad</span><span>Acción</span><span>Usuario</span></div>`;
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = err.message;
    $list.appendChild(empty);
  }
}

function matchesFilters(event) {
  const f = state.filters;
  if (f.entity && event.entity !== f.entity) return false;
  if (f.action && event.action !== f.action) return false;
  if (f.userId && event.userId !== f.userId) return false;
  return true;
}

function openModal(item) {
  $modalTitle.textContent = `${item.entity} · ${ACTION_LABEL[item.action] || item.action}`;
  const meta = `
    <dl class="kv">
      <dt>Entidad</dt><dd>${item.entity}</dd>
      <dt>Acción</dt><dd>${item.action}</dd>
      <dt>Usuario</dt><dd>${item.userEmail || '—'} ${item.userId ? `(${item.userId})` : ''}</dd>
      <dt>Fecha</dt><dd>${fmtDate(item.timestamp || item.createdAt)}</dd>
    </dl>
  `;
  $modalBody.innerHTML = meta + `<pre>${JSON.stringify(item.data, null, 2)}</pre>`;
  $modalBackdrop.classList.add('show');
}

document.getElementById('modalClose').addEventListener('click', () => {
  $modalBackdrop.classList.remove('show');
});
$modalBackdrop.addEventListener('click', (e) => {
  if (e.target === $modalBackdrop) $modalBackdrop.classList.remove('show');
});

document.getElementById('filtersForm').addEventListener('submit', (e) => {
  e.preventDefault();
  state.filters = {
    entity: document.getElementById('entity').value,
    action: document.getElementById('action').value,
    userId: document.getElementById('userId').value.trim(),
  };
  state.page = 1;
  fetchAndRender();
});

document.getElementById('clearFilters').addEventListener('click', () => {
  document.getElementById('filtersForm').reset();
  state.filters = { entity: '', action: '', userId: '' };
  state.page = 1;
  fetchAndRender();
});

$banner.addEventListener('click', () => {
  state.page = 1;
  fetchAndRender();
});

function setStatus(status) {
  $statusDot.className = 'dot ' + status;
  $statusText.textContent = { connecting: 'conectando…', open: 'en vivo', error: 'reconectando…' }[status] || status;
}

connectAuditStream({
  onStatus: setStatus,
  onEvent: (event) => {
    if (!matchesFilters(event)) return;
    if (state.page !== 1) {
      state.pending.push(event);
      $banner.classList.add('show');
      return;
    }
    state.items.unshift(event);
    state.items = state.items.slice(0, state.pageSize);
    state.total += 1;
    renderList();
  },
});

fetchAndRender();
