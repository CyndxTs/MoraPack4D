import React, { useState } from "react";
import { BotonServidor } from "../servidor/Servidor";
import { BarraFiltros, Campo, Confirmacion, Etiqueta, IconoMas, Paginador, Segmentado, Tabla } from "../components/Gestion/Gestion";
import { anularEventoAeropuerto, buscarEventosAeropuertoPagina } from "../api/catalogos";
import { useTablaServidor } from "../paginacion/useTablaServidor";
import { conTarea, olvidarProceso } from "../tareas/bus";
import { fechaServerALocal } from "../utils/fechas";
import { zonaCorta } from "../utils/zona";
import RegistrarEventoAeropuerto, { conAeropuertoActualizando, refrescarEventosAeropuerto } from "./RegistrarEventoAeropuerto";
import { ESTADOS_EVENTO, TIPOS_AEROPUERTO } from "./tipos";

const ESCENARIOS = [{ value: "", label: "Todos" }, { value: "OPERACION", label: "Operación" }, { value: "SIMULACION", label: "Simulación" }];
const ESTADOS = [{ value: "", label: "Todos" }, ...["PROGRAMADO", "EN_PROCESO", "APLICADO"].map((e) => ({ value: e, label: ESTADOS_EVENTO[e][1] }))];

// Anular un evento que aún no se aplica (también desde la fila de su aeropuerto)
export function anularEventoDeAeropuerto(codigo, codAeropuerto, tipo) {
  const sujeto = `${TIPOS_AEROPUERTO[tipo]?.sujeto ?? "El evento"} de ${codAeropuerto}`;
  const anular = () => conTarea({ titulo: "Anulando evento de aeropuerto", detalle: `Se está anulando ${sujeto.replace(/^./, (c) => c.toLowerCase())}.`, tituloOk: "Evento de aeropuerto anulado", detalleOk: `${sujeto} se anuló correctamente.`, tituloError: "No se pudo anular el evento", fallo: `${sujeto} no se anuló`, despues: () => { olvidarProceso(`evento-aeropuerto:${codigo}`); refrescarEventosAeropuerto(); } }, () => anularEventoAeropuerto(codigo));
  conAeropuertoActualizando(codAeropuerto, tipo, anular).catch(() => {});
}

// Sección "Eventos" de la pantalla Aeropuertos (solo el administrador): cierres, reaperturas y cambios de sede.
export default function EventosAeropuerto({ soloOperacion = false, soloLectura = false }) {
  const inicial = { filtro: soloOperacion ? "OPERACION" : "", tipo: "", estado: "" };
  const [borrador, setBorrador] = useState(inicial);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "registrar" | { anular }
  const tabla = useTablaServidor({ recurso: "eventos-aeropuerto", etiqueta: "eventos de aeropuerto", filtrosIniciales: inicial, cargar: buscarEventosAeropuertoPagina });
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };
  const activos = [
    !soloOperacion && tabla.filtros.filtro && { clave: "filtro", texto: tabla.filtros.filtro === "OPERACION" ? "Operación" : "Simulación" },
    tabla.filtros.tipo && { clave: "tipo", texto: TIPOS_AEROPUERTO[tabla.filtros.tipo].texto },
    tabla.filtros.estado && { clave: "estado", texto: ESTADOS_EVENTO[tabla.filtros.estado][1] },
  ].filter(Boolean);
  const porAplicar = (ev) => ev.estado === "PROGRAMADO" || ev.estado === "EN_PROCESO";

  const columnas = [
    { label: "Código", key: "codigo", render: (ev) => <span className="codigo">{ev.codigo}</span> },
    { label: "Aeropuerto", key: "codAeropuerto", render: (ev) => `${ev.codAeropuerto} · ${ev.ciudad}` },
    { label: "Tipo", key: "tipo", render: (ev) => { const t = TIPOS_AEROPUERTO[ev.tipo]; return <Etiqueta tono={t?.tono}>{t?.texto ?? ev.tipo}</Etiqueta>; } },
    ...(soloOperacion ? [] : [{ label: "Escenario", key: "tipoEscenario", render: (ev) => <Etiqueta tono={ev.tipoEscenario === "OPERACION" ? "ambar" : "neutro"}>{ev.tipoEscenario === "OPERACION" ? "Operación" : "Simulación"}</Etiqueta> }]),
    { label: `Desde (${zonaCorta()})`, key: "fechaHoraInicio", render: (ev) => fechaServerALocal(ev.fechaHoraInicio) },
    { label: "Estado", key: "estado", render: (ev) => { const [t, l] = ESTADOS_EVENTO[ev.estado] ?? ["neutro", ev.estado]; return <span className="estado-baja"><Etiqueta tono={t}>{l}</Etiqueta>{ev.detalle && <small>{ev.detalle}</small>}</span>; } },
    { label: "Aplicado", key: "fechaHoraAplicacion", render: (ev) => (ev.fechaHoraAplicacion ? fechaServerALocal(ev.fechaHoraAplicacion) : <span className="tenue">—</span>) },
    { label: "Registrado por", key: "codUsuario", render: (ev) => ev.codUsuario ?? <span className="tenue">—</span> },
    ...(soloLectura ? [] : [{
      label: "", key: "acciones", alinear: "derecha",
      render: (ev) => (porAplicar(ev) ? <BotonServidor type="button" className="accion-tabla" onClick={() => setModal({ anular: ev })}>{ev.estado === "EN_PROCESO" ? "Deshacer" : "Anular"}</BotonServidor> : null),
    }]),
  ];
  const nombre = (ev) => `${TIPOS_AEROPUERTO[ev.tipo]?.texto ?? ev.tipo} de ${ev.codAeropuerto}`;

  return (
    <section className="gestion__seccion" aria-labelledby="eventos-aeropuerto">
      <header>
        <div>
          <h2 id="eventos-aeropuerto">Eventos</h2>
          <p>Cierres, reaperturas y cambios de sede. Uno en proceso se aplica cuando terminan los envíos que ya estaban aceptados.</p>
        </div>
        {!soloLectura && <BotonServidor type="button" className="boton boton--primario" onClick={() => setModal("registrar")}><IconoMas /> Registrar evento</BotonServidor>}
      </header>
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar aeropuerto, ciudad o código"
        abierto={panel} onAlternar={() => { setBorrador(tabla.filtros); setPanel((v) => !v); }}
        activos={activos} onQuitar={(k) => aplicar({ ...tabla.filtros, [k]: inicial[k] })} onLimpiar={() => aplicar(inicial)} onAplicar={() => aplicar()}
      >
        {!soloOperacion && (
          <Campo label="Escenario" ancho="seg"><Segmentado nombre="Escenario" opciones={ESCENARIOS} value={borrador.filtro} onChange={(v) => setBorrador({ ...borrador, filtro: v })} /></Campo>
        )}
        <Campo label="Estado" ancho="seg"><Segmentado nombre="Estado" opciones={ESTADOS} value={borrador.estado} onChange={(v) => setBorrador({ ...borrador, estado: v })} /></Campo>
        <Campo label="Tipo de evento">
          <select value={borrador.tipo} onChange={(ev) => setBorrador({ ...borrador, tipo: ev.target.value })}>
            <option value="">Todos</option>{Object.entries(TIPOS_AEROPUERTO).map(([k, t]) => <option key={k} value={k}>{t.texto}</option>)}
          </select>
        </Campo>
      </BarraFiltros>
      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} vacio="No hay eventos de aeropuerto con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "registrar" && <RegistrarEventoAeropuerto soloOperacion={soloOperacion} onCerrar={() => setModal(null)} />}
      {modal?.anular && (
        <Confirmacion titulo={`Anular: ${nombre(modal.anular).toLowerCase()}`} accion="Anular evento" peligro
          mensaje="El evento aún no se aplica: al anularlo, el aeropuerto sigue como está."
          onCerrar={() => setModal(null)} onConfirmar={() => { const ev = modal.anular; setModal(null); anularEventoDeAeropuerto(ev.codigo, ev.codAeropuerto, ev.tipo); }} />
      )}
    </section>
  );
}
