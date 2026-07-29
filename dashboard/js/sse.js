import { AUDIT_API } from './config.js';

/**
 * Envuelve EventSource con reconexión explícita: el navegador ya reintenta
 * solo, pero si el stream queda en CLOSED (algunos proxies/errores lo hacen),
 * lo reabrimos nosotros con backoff creciente hasta un tope de 10s.
 */
export function connectAuditStream({ onEvent, onStatus }) {
  let source;
  let attempt = 0;
  let stopped = false;

  const backoffMs = () => Math.min(10000, 1000 * 2 ** attempt);

  function open() {
    if (stopped) return;
    onStatus?.('connecting');
    source = new EventSource(AUDIT_API + '/events/stream');

    source.onopen = () => {
      attempt = 0;
      onStatus?.('open');
    };

    source.onmessage = (ev) => {
      try {
        onEvent?.(JSON.parse(ev.data));
      } catch {
        // mensaje no-JSON, se ignora
      }
    };

    source.onerror = () => {
      onStatus?.('error');
      if (source.readyState === EventSource.CLOSED) {
        source.close();
        attempt += 1;
        setTimeout(open, backoffMs());
      }
    };
  }

  open();

  return {
    close() {
      stopped = true;
      source?.close();
    },
  };
}
