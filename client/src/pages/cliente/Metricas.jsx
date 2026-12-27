import React from "react";
import { textoDuracion, textoPorcentaje } from "./calculoMetricas";

const fmt = (n) => Number(n).toLocaleString("es-PE");

// Métricas de un grupo de pedidos: todos los del cliente, o los de su simulación
export default function Metricas({ datos, etiqueta }) {
  const m = datos;
  const casillas = [
    ["Pedidos", m ? fmt(m.pedidos) : "—", m ? `${fmt(m.productos)} ${m.productos === 1 ? "producto" : "productos"}` : ""],
    ["A tiempo", m?.entregados ? textoPorcentaje(m.aTiempo / m.entregados) : "—", m ? (m.entregados ? `${fmt(m.aTiempo)} de ${fmt(m.entregados)} entregados` : "Sin entregas aún") : ""],
    ["Entrega promedio", textoDuracion(m?.horasPromedio), "desde el registro"],
    ["Plazo utilizado", textoPorcentaje(m?.plazoUtilizado), "del tiempo máximo"],
  ];
  return (
    <dl className="metricas" aria-label={etiqueta}>
      {casillas.map(([titulo, valor, nota]) => (
        <div key={titulo}><dt>{titulo}</dt><dd><strong>{valor}</strong><small>{nota}</small></dd></div>
      ))}
    </dl>
  );
}
