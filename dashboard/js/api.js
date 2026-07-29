import { AUDIT_API } from './config.js';

function qs(params) {
  const p = new URLSearchParams();
  Object.keys(params || {}).forEach((k) => {
    const v = params[k];
    if (v !== undefined && v !== null && v !== '') p.append(k, v);
  });
  const s = p.toString();
  return s ? '?' + s : '';
}

export async function listAudits(filters) {
  const r = await fetch(AUDIT_API + qs(filters));
  if (!r.ok) throw new Error('No se pudo cargar la lista de auditorías.');
  return r.json(); // { items, total, page, pageSize }
}

export async function getAudit(id) {
  const r = await fetch(AUDIT_API + '/' + encodeURIComponent(id));
  if (!r.ok) throw new Error('No se pudo cargar el detalle.');
  return r.json();
}
