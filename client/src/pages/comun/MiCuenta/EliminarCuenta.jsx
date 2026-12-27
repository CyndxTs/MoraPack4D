import React, { useState } from "react";
import { BotonServidor } from "../../../servidor/Servidor";
import * as api from "../../../api/auth";
import { Campo } from "../../../auth/modal/Campo";
import CodigoInput from "../../../auth/modal/CodigoInput";
import { useNotify } from "../../../notifications/NotificationContext";
import { fechaServerALocal } from "../../../utils/fechas";

// Eliminar la cuenta de cliente: se confirma con la contraseña (o un código si solo usa Google) y hay 7 días para arrepentirse
export default function EliminarCuenta({ cuenta, onCambio }) {
  const notify = useNotify();
  const [abierto, setAbierto] = useState(false);
  const [contrasenia, setContrasenia] = useState("");
  const [codigo, setCodigo] = useState("");
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const conContrasenia = cuenta.tieneContrasenia !== false;

  const ejecutar = async (fn) => {
    setEnviando(true);
    setError(null);
    try { await fn(); } catch (e) { setError(e.message); } finally { setEnviando(false); }
  };
  const terminar = (r) => {
    setAbierto(false); setContrasenia(""); setCodigo(""); setCodigoEnviado(false);
    onCambio(r.usuario);
    notify("success", r.usuario?.fechaHoraEliminacion ? "Eliminación programada" : "Cuenta reactivada", r.mensaje);
  };
  const pedirCodigo = () => ejecutar(async () => { await api.pedirCodigoDeEliminacion(); setCodigoEnviado(true); });
  const eliminar = (e) => { e.preventDefault(); ejecutar(async () => terminar(await api.eliminarMiCuenta(conContrasenia ? { contrasenia } : { codigo }))); };
  const reactivar = () => ejecutar(async () => terminar(await api.reactivarMiCuenta()));

  if (cuenta.fechaHoraEliminacion) {
    return (
      <section className="mi-cuenta__tarjeta mi-cuenta__eliminar">
        <h2>Tu cuenta se eliminará el {fechaServerALocal(cuenta.fechaHoraEliminacion)}</h2>
        <p>Mientras tanto puedes ver tus envíos, pero no hacer pedidos nuevos. Si reactivas la cuenta, todo vuelve a como estaba.</p>
        {error && <p className="auth-msg auth-msg--error" role="alert">{error}</p>}
        <BotonServidor type="button" className="auth-primario" onClick={reactivar} disabled={enviando}>{enviando ? "Reactivando..." : "Reactivar mi cuenta"}</BotonServidor>
      </section>
    );
  }
  return (
    <section className="mi-cuenta__tarjeta mi-cuenta__eliminar">
      <h2>Eliminar mi cuenta</h2>
      <p>Tienes 7 días para reactivarla. Después se borran tus datos personales. Tus pedidos en curso se entregan con normalidad.</p>
      {!abierto ? (
        <BotonServidor type="button" className="boton boton--peligro" onClick={() => setAbierto(true)}>Eliminar mi cuenta</BotonServidor>
      ) : (
        <form onSubmit={eliminar} noValidate>
          {conContrasenia ? (
            <Campo req label="Confirma con tu contraseña" type="password" value={contrasenia} onChange={setContrasenia} autoComplete="current-password" autoFocus disabled={enviando} />
          ) : codigoEnviado ? (
            <>
              <p className="mi-cuenta__nota">Te enviamos un código de 6 dígitos a {cuenta.correo}.</p>
              <CodigoInput value={codigo} onChange={setCodigo} disabled={enviando} />
            </>
          ) : (
            <p className="mi-cuenta__nota">Tu cuenta usa Google. Te enviaremos un código a {cuenta.correo} para confirmar que eres tú.</p>
          )}
          {error && <p className="auth-msg auth-msg--error" role="alert">{error}</p>}
          <div className="mi-cuenta__acciones">
            <button type="button" className="boton boton--fantasma" onClick={() => { setAbierto(false); setError(null); }} disabled={enviando}>Volver</button>
            {!conContrasenia && !codigoEnviado
              ? <BotonServidor type="button" className="boton boton--primario" onClick={pedirCodigo} disabled={enviando}>{enviando ? "Enviando..." : "Enviar código"}</BotonServidor>
              : <BotonServidor type="submit" className="boton boton--peligro" disabled={enviando || (conContrasenia ? !contrasenia : codigo.length !== 6)}>{enviando ? "Eliminando..." : "Eliminar mi cuenta"}</BotonServidor>}
          </div>
        </form>
      )}
    </section>
  );
}
