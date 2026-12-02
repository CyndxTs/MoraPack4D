import { API_BASE } from "../config";

// GET /api/health (público). No pasa por axios: no lleva token ni dispara el modal de login.
// Devuelve { ok, bd, verificarSalud } y nunca lanza.
// Cada intento tiene su propio timeout (un deploy en curso puede dejar la petición colgada sin respuesta);
// se reintenta hasta 'totalMs' (Render puede tardar en despertar) y luego se da por caído.
const INTENTO_MS = 12000;
const TOTAL_MS = 60000;
const PAUSA_MS = 3000;

async function intentar() {
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), INTENTO_MS);
  try {
    const r = await fetch(`${API_BASE}/health`, { signal: control.signal, cache: "no-store" });
    let data = null;
    try { data = await r.json(); } catch { /* sin cuerpo */ }
    return { ok: r.ok && data?.bd === "ACTIVA", bd: data?.bd ?? null, verificarSalud: data?.verificarSalud, respondio: true };
  } catch {
    return { ok: false, bd: null, verificarSalud: undefined, respondio: false };
  } finally {
    clearTimeout(t);
  }
}

export async function consultarSalud(totalMs = TOTAL_MS) {
  const fin = Date.now() + totalMs;
  let ultimo = { ok: false, bd: null, verificarSalud: undefined };
  while (Date.now() < fin) {
    ultimo = await intentar();
    if (ultimo.ok) return ultimo;
    if (Date.now() + PAUSA_MS >= fin) break;
    await new Promise((res) => setTimeout(res, PAUSA_MS));
  }
  return ultimo;
}
