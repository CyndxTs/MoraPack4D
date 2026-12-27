import React, { useCallback, useEffect, useRef, useState } from "react";
import { BotonServidor } from "../../servidor/Servidor";
import { Modal, Segmentado } from "../../components/Gestion/Gestion";
import { enviarReporte, pedirReporte } from "../../api/cliente";
import { useAuth } from "../../auth/AuthContext";
import { conTarea } from "../../tareas/bus";
import "../../components/Reporte/reporte.scss";

const FORMATOS = [{ value: "pdf", label: "PDF" }, { value: "txt", label: "Texto (.txt)" }];
const NOMBRE = { PEDIDOS: "MoraPack-pedidos", SIMULACION: "MoraPack-simulacion" };

// Genera el reporte (PDF) como actividad del panel y, al estar listo, llama 'onListo({ pedido, archivo })'
export function useReporteCliente(onListo) {
  const [generando, setGenerando] = useState(false);
  const listo = useRef(onListo);
  listo.current = onListo;
  const generar = useCallback(async (pedido) => {
    setGenerando(true);
    const cual = pedido.origen === "SIMULACION" ? "la simulación" : "tus pedidos";
    try {
      const archivo = await conTarea({
        titulo: `Generando reporte de ${cual}`, detalle: `Se está generando el reporte de ${cual}.`, tituloOk: `Reporte de ${cual} generado`, detalleOk: "Reporte generado.",
        tituloError: "No se pudo generar el reporte", fallo: "El reporte no se generó", reintentar: () => generar(pedido), tipo: "exportacion",
      }, () => pedirReporte(pedido));
      listo.current({ pedido, archivo });
    } catch { /* el error queda en el panel */ } finally { setGenerando(false); }
  }, []);
  return { generar, generando };
}

function descargarArchivo(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Vista previa de un reporte del cliente, para descargarlo o enviarlo al correo de su cuenta (las demos solo descargan).
 *  - pedido: { origen: PEDIDOS | SIMULACION, codigos }; inicial: el PDF ya generado
 *  - formatos: permite cambiar entre PDF y TXT (solo la simulación)
 */
export default function ReporteCliente({ titulo, descripcion, pedido, inicial, formatos = false, onCerrar }) {
  const { usuario, codigoDemo } = useAuth();
  const [formato, setFormato] = useState("pdf");
  const [pdfUrl, setPdfUrl] = useState(null);
  const [txt, setTxt] = useState(null); // { blob, texto }
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(new Blob([inicial], { type: "application/pdf" }));
    setPdfUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [inicial]);

  const verTexto = useCallback(() => {
    setError(null);
    pedirReporte({ ...pedido, formato: "txt" }).then(async (blob) => setTxt({ blob, texto: await blob.text() })).catch((e) => setError(e.message));
  }, [pedido]);
  const cambiar = (f) => { setFormato(f); if (f === "txt" && !txt) verTexto(); };

  const nombre = `${NOMBRE[pedido.origen]}.${formato}`;
  const descargar = () => descargarArchivo(formato === "pdf" ? inicial : txt.blob, nombre);
  const enviar = async () => {
    setEnviando(true);
    try {
      await conTarea({
        titulo: "Enviando reporte al correo", detalle: `Se está enviando el reporte a ${usuario.correo}.`, tituloOk: "Reporte enviado al correo", detalleOk: `El reporte se envió a ${usuario.correo}.`,
        tituloError: "No se pudo enviar el reporte", fallo: "El reporte no se envió",
      }, () => enviarReporte({ ...pedido, formato }));
    } catch { /* el error queda en el panel */ } finally { setEnviando(false); }
  };

  return (
    <Modal titulo={titulo} descripcion={descripcion} onCerrar={onCerrar} ancho="reporte"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar}>Cerrar</button>
        {!codigoDemo && <BotonServidor type="button" className="boton boton--fantasma" onClick={enviar} disabled={enviando} title={`Se envía a ${usuario?.correo}`}>{enviando ? "Enviando..." : "Enviar a mi correo"}</BotonServidor>}
        <button type="button" className="boton boton--primario" onClick={descargar} disabled={formato === "txt" && !txt}>Descargar {formato === "pdf" ? "PDF" : "TXT"}</button>
      </>}>
      <div className="reporte__barra">
        {formatos ? <Segmentado nombre="Formato del reporte" opciones={FORMATOS} value={formato} onChange={cambiar} /> : <span />}
        <span className="reporte__archivo" title={nombre}>{nombre}</span>
      </div>
      <div className="reporte__vista">
        {formato === "pdf"
          ? pdfUrl && <iframe title="Vista previa del PDF" src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`} />
          : error ? <p className="reporte__error" role="alert">{error}</p>
            : txt ? <pre>{txt.texto}</pre>
              : <div className="reporte__cargando">Cargando el reporte de texto...</div>}
      </div>
    </Modal>
  );
}
