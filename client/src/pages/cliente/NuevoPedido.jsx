import React, { useEffect, useMemo, useState } from "react";
import { BotonServidor } from "../../servidor/Servidor";
import { Campo, Modal, Selector } from "../../components/Gestion/Gestion";
import { registrarMiPedido } from "../../api/cliente";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { cargarAeropuertos, cargarCondiciones, refrescarPedidosEnCurso } from "./datosCliente";
import { avisarError, conTarea } from "../../tareas/bus";
import { useClock } from "../../scenario/useClock";
import { formatFecha } from "../../utils/fechas";
import { zonaCorta } from "../../utils/zona";
import "./cliente.scss";

// Nuevo pedido del cliente: destino + cantidad. La fecha es "ahora" y el origen lo elige MoraPack.
export default function NuevoPedido() {
  const [aeropuertos, setAeropuertos] = useState([]);
  const [condiciones, setCondiciones] = useState(null);
  const [destino, setDestino] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState(null);
  const { usuario, codigoDemo } = useAuth();
  const enBaja = !!usuario?.enBaja;
  const enviando = enBaja;
  const ahora = useClock(React.useCallback(() => Date.now(), []), true, 1000);

  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let vivo = true;
    Promise.all([cargarAeropuertos(), cargarCondiciones()])
      .then(([a, c]) => { if (vivo) { setAeropuertos(a); setCondiciones(c); } })
      .catch((e) => { if (vivo) avisarError("No se pudieron cargar los destinos", e, () => setIntento((n) => n + 1)); });
    return () => { vivo = false; };
  }, [intento]);

  const maxPaquetes = condiciones?.maxPaquetes ?? 999;
  const opciones = useMemo(() => aeropuertos.map((a) => ({
    value: a.codigo,
    label: `${a.ciudad}, ${a.pais}`,
    detalle: a.abierto === false ? `${a.codigo} · cerrado` : a.esSede ? `${a.codigo} · sede` : a.codigo,
  })), [aeropuertos]);

  const elegido = aeropuertos.find((a) => a.codigo === destino);
  const n = Number(cantidad);
  const cantidadValida = Number.isInteger(n) && n >= 1 && n <= maxPaquetes;

  // Instante máximo de entrega: el mayor plazo (mismo continente o entre continentes) desde ahora
  const maxDias = condiciones ? Math.max(condiciones.maxDiasEntregaIntracontinental ?? 0, condiciones.maxDiasEntregaIntercontinental ?? 0) : null;
  const maxEntregaMs = maxDias != null ? ahora + maxDias * 86400000 : null;
  const precio = Number(condiciones?.precioProducto ?? 0);
  const total = cantidadValida ? precio * n : 0;
  const usd = (v) => `${v.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;

  const enviar = (e) => {
    e.preventDefault();
    if (!destino) return setError("Elige el destino.");
    if (!cantidadValida) return setError(`La cantidad debe estar entre 1 y ${maxPaquetes} productos.`);
    setError(null);
    setConfirmar(true);
  };

  // Al confirmar: el formulario se limpia y el registro corre como tarea del panel ("Realizando pedido")
  const realizar = () => {
    const d = destino, cant = n;
    setConfirmar(false);
    setDestino("");
    setCantidad("");
    conTarea({ titulo: "Realizando pedido", detalle: "Se está realizando el pedido.", tituloOk: "Pedido realizado", tituloError: "No se pudo realizar el pedido", fallo: "El pedido no se realizó", despues: () => refrescarPedidosEnCurso().catch(() => {}) },
      () => registrarMiPedido(d, cant))
      .catch(() => {});
  };

  const paso = (d) => setCantidad((c) => String(Math.min(maxPaquetes, Math.max(1, (Number(c) || 0) + d))));

  return (
    <div className="gestion-scroll">
      <div className="nuevo-pedido">
        <header className="nuevo-pedido__cabecera">
          <h1>Nuevo pedido</h1>
          <p>Dinos a dónde va y cuántos productos son. MoraPack elige la sede de salida y la ruta más rápida.</p>
        </header>
        {enBaja && <p className="mis-pedidos__nota nuevo-pedido__nota">Tu cuenta está en proceso de baja y no puede hacer pedidos nuevos. <Link to="/cliente/cuenta">Ver mi cuenta</Link></p>}
        {codigoDemo && <p className="mis-pedidos__nota nuevo-pedido__nota">Estás en la demo: este pedido no se enviará de verdad.</p>}

        <form className="nuevo-pedido__cuerpo" onSubmit={enviar} noValidate>
          <section className="tarjeta nuevo-pedido__form">
            <Campo req label="Destino" ancho="completo">
              <Selector opciones={opciones} value={destino} onChange={setDestino} placeholder="Busca la ciudad o el país" disabled={enviando} />
            </Campo>
            <Campo label="Instante de generación" hint={`Se registra al confirmar (${zonaCorta()}).`}>
              <input value={formatFecha(ahora)} readOnly />
            </Campo>
            <Campo label="Instante máximo de entrega" hint={maxDias != null ? `Hasta ${maxDias} ${maxDias === 1 ? "día" : "días"} después.` : undefined}>
              <input value={maxEntregaMs != null ? formatFecha(maxEntregaMs) : "—"} readOnly />
            </Campo>
            <Campo req label="Cantidad de productos" hint={`Entre 1 y ${maxPaquetes}.`} ancho="completo">
              <div className="contador">
                <button type="button" onClick={() => paso(-1)} disabled={enviando || n <= 1} aria-label="Uno menos">−</button>
                <input inputMode="numeric" value={cantidad} placeholder="0" disabled={enviando}
                  onChange={(e) => /^\d{0,3}$/.test(e.target.value) && setCantidad(e.target.value)} />
                <button type="button" onClick={() => paso(1)} disabled={enviando || n >= maxPaquetes} aria-label="Uno más">+</button>
              </div>
            </Campo>
            {error && <p className="modal2__error" role="alert">{error}</p>}
            <div className="nuevo-pedido__acciones">
              <BotonServidor type="submit" className="boton boton--primario" disabled={enBaja || !destino || !cantidadValida}>Confirmar pedido</BotonServidor>
            </div>
          </section>

          <aside className="tarjeta nuevo-pedido__resumen" aria-live="polite">
            <span className="nuevo-pedido__etiqueta">Resumen</span>
            <div className="nuevo-pedido__ruta">
              <div>
                <small>Sale de</small>
                <strong>{elegido?.esSede ? elegido.ciudad : "Sede más conveniente"}</strong>
              </div>
              <span className="nuevo-pedido__flecha" aria-hidden="true" />
              <div>
                <small>Llega a</small>
                <strong>{elegido ? elegido.ciudad : "—"}</strong>
              </div>
            </div>
            <div className="nuevo-pedido__dato"><small>Precio por producto</small><strong>{usd(precio)}</strong></div>
            <div className="nuevo-pedido__dato"><small>Productos</small><strong>{cantidadValida ? n : "—"}</strong></div>
            <div className="nuevo-pedido__dato"><small>Total</small><strong>{cantidadValida ? usd(total) : "—"}</strong></div>
            <div className="nuevo-pedido__dato"><small>Entrega máxima</small><strong>{maxEntregaMs != null ? formatFecha(maxEntregaMs) : "—"}</strong></div>
          </aside>
        </form>
      </div>
      {confirmar && (
        <Modal titulo="Confirmar pedido" ancho="angosto" onCerrar={() => setConfirmar(false)}
          pie={<>
            <button type="button" className="boton boton--fantasma" onClick={() => setConfirmar(false)}>Cancelar</button>
            <BotonServidor type="button" className="boton boton--primario" onClick={realizar}>Realizar pedido</BotonServidor>
          </>}>
          <dl className="diff">
            <div className="diff__fila"><dt>Destino</dt><dd>{elegido ? `${elegido.ciudad}, ${elegido.pais}` : destino}</dd></div>
            <div className="diff__fila"><dt>Productos</dt><dd>{n}</dd></div>
            <div className="diff__fila"><dt>Precio unitario</dt><dd>{usd(precio)}</dd></div>
            <div className="diff__fila"><dt>Total</dt><dd><strong>{usd(total)}</strong></dd></div>
            <div className="diff__fila"><dt>Entrega máxima</dt><dd>{maxEntregaMs != null ? formatFecha(maxEntregaMs) : "—"}</dd></div>
          </dl>
          <p className="modal2__texto">El pago se coordina aparte: al confirmar, el pedido se registra y MoraPack planifica su ruta.</p>
        </Modal>
      )}
    </div>
  );
}
