import React from "react";

// El mismo avión de los mapas (assets/icons/planeMora.svg), con la nariz hacia la derecha
const D = "M16.63,105.75c0.01-4.03,2.3-7.97,6.03-12.38L1.09,79.73c-1.36-0.59-1.33-1.42-0.54-2.4l4.57-3.9 c0.83-0.51,1.71-0.73,2.66-0.47l26.62,4.5l22.18-24.02L4.8,18.41c-1.31-0.77-1.42-1.64-0.07-2.65l7.47-5.96l67.5,18.97L99.64,7.45 c6.69-5.79,13.19-8.38,18.18-7.15c2.75,0.68,3.72,1.5,4.57,4.08c1.65,5.06-0.91,11.86-6.96,18.86L94.11,43.18l18.97,67.5 l-5.96,7.47c-1.01,1.34-1.88,1.23-2.65-0.07L69.43,66.31L45.41,88.48l4.5,26.62c0.26,0.94,0.05,1.82-0.47,2.66l-3.9,4.57 c-0.97,0.79-1.81,0.82-2.4-0.54l-13.64-21.57c-4.43,3.74-8.37,6.03-12.42,6.03C16.71,106.24,16.63,106.11,16.63,105.75 L16.63,105.75z";

// Path2D centrado en (0, 0), de unos 18 px
export function trazoAvion() {
  const p = new Path2D();
  const e = 18 / 122.88;
  p.addPath(new Path2D(D), new DOMMatrix().rotate(45).scale(e).translate(-61.44, -61.44));
  return p;
}

export function Avion({ size = 22, className }) {
  return (
    <svg className={className} viewBox="0 0 122.88 122.88" width={size} height={size} aria-hidden="true">
      <path d={D} fill="currentColor" transform="rotate(45 61.44 61.44)" />
    </svg>
  );
}
