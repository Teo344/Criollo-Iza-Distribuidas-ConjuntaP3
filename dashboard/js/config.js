// Por defecto usa rutas relativas: el Ingress expone el dashboard y la API de
// auditoría bajo el mismo host (conjunta3p.espe.edu.ec), así que no hace falta
// codificar un host absoluto. window.CAVA_AUDIT_API permite overridearlo en dev.
export const AUDIT_API =
  (typeof window !== 'undefined' && window.CAVA_AUDIT_API) || '/api/audit';
