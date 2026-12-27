import { API_BASE } from "../config";

// GET /api/health (público). No pasa por axios: no lleva token ni dispara el modal de login.
// Un solo intento, con su propio timeout. Los 3 intentos y cuándo se hace los maneja servidor/estado.js.
// Devuelve { ok, verificarSalud } y nunca lanza (verificarSalud = undefined si el server no respondió).
export async function consultarSalud(timeoutMs) {
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), timeoutMs);
  try {
    const r = await fetch(`${API_BASE}/health`, { signal: control.signal, cache: "no-store" });
    let data = null;
    try { data = await r.json(); } catch { /* sin cuerpo o la página de espera de Render */ }
    return { ok: r.ok && data?.bd === "ACTIVA", verificarSalud: data?.verificarSalud };
  } catch {
    return { ok: false, verificarSalud: undefined };
  } finally {
    clearTimeout(t);
  }
}
