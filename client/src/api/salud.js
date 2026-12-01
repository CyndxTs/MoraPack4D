import { API_BASE } from "../config";

// GET /api/health (público). No pasa por axios: no lleva token ni dispara el modal de login.
// Devuelve { ok, bd, verificarSalud } y nunca lanza: un error de red o un timeout es { ok: false }.
export async function consultarSalud(timeoutMs = 90000) {
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), timeoutMs);
  try {
    const r = await fetch(`${API_BASE}/health`, { signal: control.signal, cache: "no-store" });
    let data = null;
    try { data = await r.json(); } catch { /* sin cuerpo */ }
    return { ok: r.ok && data?.bd === "ACTIVA", bd: data?.bd ?? null, verificarSalud: data?.verificarSalud };
  } catch {
    return { ok: false, bd: null, verificarSalud: undefined };
  } finally {
    clearTimeout(t);
  }
}
