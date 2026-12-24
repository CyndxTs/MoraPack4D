import React, { useEffect, useRef } from "react";
import { trazoAvion } from "./avion";
import "./fondoEstelas.scss";

/**
 * Fondo de toda la portada: el cielo del globo continúa hacia abajo. Rutas curvas que cruzan la página detrás del
 * contenido, cada una con un avión y su estela, y estrellas tenues. Las rutas viven en coordenadas de la página y se
 * mueven con algo de profundidad al hacer scroll, así en cada sección hay vuelos distintos.
 * Un solo canvas fijo; solo dibuja lo visible, se detiene con la pestaña oculta y queda quieto con "reducir movimiento".
 */
const CIELO = "120, 198, 255";
const AMBAR = "255, 181, 71";
const SEPARACION = 215; // una ruta nueva cada tantos píxeles de página
const PUNTOS = 72;
const CALMA = "h1, h2, h3, p, dl, ol, ul, table, .hero__acciones"; // cerca de los textos las estelas se atenúan
const MARGEN_CALMA = 46;

// Pseudoaleatorio estable: las mismas rutas en cada visita
const azar = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function crearRuta(i, ancho, alto) {
  const alDerecho = i % 2 === 0;
  const lejos = 0.55 + azar(i) * 0.45; // 1 = primer plano
  const y = i * SEPARACION + azar(i + 40) * 160;
  const caida = (azar(i + 80) - 0.5) * 420;
  const curva = -(140 + azar(i + 120) * 260);
  const m = 160;
  const [x0, x1] = alDerecho ? [-m, ancho + m] : [ancho + m, -m];
  const c1 = { x: x0 + (x1 - x0) * 0.3, y: y + curva };
  const c2 = { x: x0 + (x1 - x0) * 0.7, y: y + caida + curva * 0.8 };
  const pts = [];
  for (let k = 0; k <= PUNTOS; k++) {
    const t = k / PUNTOS, s = 1 - t;
    pts.push({
      x: s * s * s * x0 + 3 * s * s * t * c1.x + 3 * s * t * t * c2.x + t * t * t * x1,
      y: s * s * s * y + 3 * s * s * t * c1.y + 3 * s * t * t * c2.y + t * t * t * (y + caida),
    });
  }
  const ys = pts.map((p) => p.y);
  return { pts, lejos, min: Math.min(...ys), max: Math.max(...ys), color: i % 3 === 1 ? CIELO : AMBAR, duracion: 15000 + azar(i + 200) * 13000, desfase: azar(i + 240), alto };
}

export default function FondoEstelas({ intensidad = 1 }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return undefined;
    const quieto = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const avion = trazoAvion();
    let ancho = 0, alto = 0, rutas = [], estrellas = [], textos = [], cuadro = 0;

    const medir = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      ancho = window.innerWidth; alto = window.innerHeight;
      canvas.width = ancho * dpr; canvas.height = alto * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pagina = Math.max(alto, canvas.parentElement?.offsetHeight ?? alto);
      rutas = Array.from({ length: Math.ceil(pagina / SEPARACION) + 2 }, (_, i) => crearRuta(i, ancho, alto));
      textos = [...(canvas.parentElement?.querySelectorAll(CALMA) ?? [])].map((el) => {
        const c = el.getBoundingClientRect();
        return { x0: c.left, x1: c.right, y0: c.top + window.scrollY, y1: c.bottom + window.scrollY };
      });
      estrellas = Array.from({ length: Math.round((ancho * alto) / 11000) }, (_, i) => ({ x: azar(i + 500) * ancho, y: azar(i + 900) * alto, r: 0.5 + azar(i + 1300) * 0.9, a: 0.12 + azar(i + 1700) * 0.3, v: 0.03 + azar(i + 2100) * 0.09 }));
    };

    // 1 lejos de los textos, casi 0 encima de ellos
    const visibilidad = (x, yPagina) => {
      let v = 1;
      for (const c of textos) {
        const dx = Math.max(c.x0 - x, 0, x - c.x1), dy = Math.max(c.y0 - yPagina, 0, yPagina - c.y1);
        if (dx < MARGEN_CALMA && dy < MARGEN_CALMA) v = Math.min(v, Math.hypot(dx, dy) / MARGEN_CALMA);
      }
      return 0.1 + 0.9 * v;
    };

    const dibujar = (ahora) => {
      const scroll = window.scrollY;
      ctx.clearRect(0, 0, ancho, alto);
      ctx.fillStyle = "#BFD6FF";
      estrellas.forEach((e, i) => {
        const y = (((e.y - scroll * e.v) % alto) + alto) % alto;
        ctx.globalAlpha = intensidad * e.a * (quieto ? 1 : 0.72 + 0.28 * Math.sin(ahora / 1400 + i));
        ctx.beginPath(); ctx.arc(e.x, y, e.r, 0, 6.283); ctx.fill();
      });
      ctx.globalAlpha = 1;
      rutas.forEach((r) => {
        const dy = -scroll * (0.82 + 0.18 * r.lejos);
        if (r.max + dy < -60 || r.min + dy > alto + 60) return;
        const fuerza = intensidad * r.lejos;
        // Ruta: línea punteada muy tenue
        ctx.lineWidth = 1; ctx.setLineDash([3, 9]); ctx.strokeStyle = `rgba(${r.color}, ${0.16 * fuerza})`;
        ctx.beginPath(); r.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y + dy) : ctx.moveTo(p.x, p.y + dy))); ctx.stroke();
        ctx.setLineDash([]);
        // Avión y estela
        const avance = ((quieto ? r.desfase * r.duracion : ahora) / r.duracion + r.desfase) % 1;
        const f = avance * PUNTOS, k = Math.min(PUNTOS - 1, Math.floor(f)), u = f - k;
        const a = r.pts[k], b = r.pts[k + 1];
        const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u + dy;
        const largo = 20;
        ctx.lineCap = "round";
        for (let j = 0; j < largo; j++) {
          const i1 = k - j, i0 = i1 - 1;
          if (i1 < 0) break;
          const p1 = j === 0 ? { x, y } : { x: r.pts[i1 + 1].x, y: r.pts[i1 + 1].y + dy };
          const p0 = { x: r.pts[Math.max(0, i0 + 1)].x, y: r.pts[Math.max(0, i0 + 1)].y + dy };
          const v = 1 - (j + u) / (largo + 1);
          ctx.strokeStyle = `rgba(${r.color}, ${0.62 * v * v * fuerza * visibilidad(p1.x, p1.y + scroll)})`;
          ctx.lineWidth = 0.6 + 1.7 * v * r.lejos;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        }
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        const tam = 0.6 + 0.5 * r.lejos;
        ctx.scale(tam, tam);
        ctx.fillStyle = `rgba(${r.color}, ${0.9 * fuerza * visibilidad(x, y + scroll)})`;
        ctx.fill(avion);
        ctx.restore();
      });
    };

    const bucle = (t) => { dibujar(t); cuadro = requestAnimationFrame(bucle); };
    const arrancar = () => { cancelAnimationFrame(cuadro); if (quieto) dibujar(0); else if (!document.hidden) cuadro = requestAnimationFrame(bucle); };
    const alMedir = () => { medir(); if (quieto) dibujar(0); };
    const alScroll = () => dibujar(0);

    medir();
    arrancar();
    const observador = new ResizeObserver(alMedir);
    if (canvas.parentElement) observador.observe(canvas.parentElement);
    window.addEventListener("resize", alMedir);
    document.addEventListener("visibilitychange", arrancar);
    if (quieto) window.addEventListener("scroll", alScroll, { passive: true });
    return () => {
      cancelAnimationFrame(cuadro);
      observador.disconnect();
      window.removeEventListener("resize", alMedir);
      document.removeEventListener("visibilitychange", arrancar);
      window.removeEventListener("scroll", alScroll);
    };
  }, [intensidad]);

  return <canvas ref={ref} className="fondo-estelas" aria-hidden="true" />;
}
