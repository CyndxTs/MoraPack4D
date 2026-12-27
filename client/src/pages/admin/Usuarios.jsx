import React, { useMemo, useState } from "react";
import { BotonServidor } from "../../servidor/Servidor";
import {
  BarraFiltros, BotonRecargar, Campo, Confirmacion, ConfirmarBaja, Etiqueta, IconoMas, Modal, PaginaGestion, Paginador, Segmentado, Selector, Tabla,
} from "../../components/Gestion/Gestion";
import { cambiarEstadoUsuario, cambiarRolUsuario, crearUsuario, filtrarUsuariosPagina, listarDemosPagina, usePaises } from "../../api/catalogos";
import { conTarea, olvidarProceso, revisarProcesos, avisarError } from "../../tareas/bus";
import { useTareas } from "../../tareas/TareasContext";
import { usePaginado } from "../../paginacion/usePaginado";
import { esSoloLectura } from "../../auth/demo";
import { fechaServerALocal } from "../../utils/fechas";
import { useTablaServidor } from "../../paginacion/useTablaServidor";
import { invalidarPaginado } from "../../paginacion/usePaginado";
import { useAuth } from "../../auth/AuthContext";
import { ETIQUETA_ROL, ROLES } from "../../auth/session";
import { useNotify } from "../../notifications/NotificationContext";

const VACIOS = { tipoUsuario: "", estado: "", pais: "" };
const TONO_ROL = { ADMINISTRADOR: "ambar", TRABAJADOR: "info", CLIENTE: "neutro" };
const ESTADO = { ONLINE: ["ok", "En línea"], OFFLINE: ["neutro", "Desconectado"], DISABLED: ["alerta", "Deshabilitado"] };
const FILTRO_ROL = [{ value: "", label: "Todos" }, { value: ROLES.CLIENTE, label: "Clientes" }, { value: ROLES.TRABAJADOR, label: "Trabajadores" }, { value: ROLES.ADMINISTRADOR, label: "Administradores" }];
const FILTRO_ESTADO = [{ value: "", label: "Todos" }, { value: "ONLINE", label: "En línea" }, { value: "OFFLINE", label: "Desconectados" }, { value: "DISABLED", label: "Deshabilitados" }];
const PREFIJO = { CLIENTE: "0000001", TRABAJADOR: "TRA0001", ADMINISTRADOR: "ADM0001" };

// Acción confirmada que corre como tarea del panel (el modal se cierra al confirmar)
export function ejecutarComoTarea(textos, fn, alTerminar) {
  conTarea({ ...textos, despues: () => alTerminar?.() }, fn).catch(() => {});
}

export default function Usuarios() {
  const { usuario: yo } = useAuth();
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "crear" | { rol } | { deshabilitar }
  const { procesos } = useTareas();
  const soloLectura = esSoloLectura(yo);
  const faltaDe = (u) => procesos.find((x) => x.clave === `usuario:${u.codigo}`)?.detalle;

  const tabla = useTablaServidor({
    recurso: "usuarios",
    etiqueta: "usuarios",
    filtrosIniciales: VACIOS,
    cargar: ({ texto, tipoUsuario, estado, pais }, pag, tam) => filtrarUsuariosPagina({ correo: texto || null, tipoUsuario: tipoUsuario || null, estado: estado || null, pais: pais.trim() || null }, pag, tam),
  });
  const aplicados = tabla.filtros;
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };
  const activos = [];
  if (aplicados.tipoUsuario) activos.push({ clave: "tipoUsuario", texto: ETIQUETA_ROL[aplicados.tipoUsuario] });
  if (aplicados.estado) activos.push({ clave: "estado", texto: ESTADO[aplicados.estado][1] });
  if (aplicados.pais.trim()) activos.push({ clave: "pais", texto: `País ${aplicados.pais.trim()}` });

  const esYo = (u) => u.codigo === yo?.codigo;
  const alTerminar = () => { invalidarPaginado("usuarios"); revisarProcesos(); };
  const habilitar = (u) => ejecutarComoTarea({ titulo: "Habilitando usuario", detalle: `Se está habilitando la cuenta de ${u.nombres}.`, tituloOk: "Usuario habilitado", tituloError: "No se pudo habilitar al usuario", fallo: `La cuenta de ${u.nombres} no se habilitó` }, () => cambiarEstadoUsuario(u.codigo, "OFFLINE"), () => { olvidarProceso(`usuario:${u.codigo}`); alTerminar(); });
  const columnas = [
    { label: "Código", key: "codigo", render: (u) => <span className="codigo">{u.codigo}</span> },
    { label: "Nombre", key: "nombres", render: (u) => <>{u.nombres} {u.apellidos ?? ""}{esYo(u) && <span className="tenue"> (tú)</span>}</> },
    { label: "Correo", key: "correo" },
    { label: "País", key: "pais" },
    { label: "Rol", key: "tipoUsuario", render: (u) => <Etiqueta tono={TONO_ROL[u.tipoUsuario]}>{ETIQUETA_ROL[u.tipoUsuario]}</Etiqueta> },
    { label: "Estado", key: "estado", render: (u) => {
      if (u.fechaHoraEliminacion) return <span className="estado-baja"><Etiqueta tono="aviso">Por eliminarse</Etiqueta><small>La pidió el cliente: {fechaServerALocal(u.fechaHoraEliminacion)}</small></span>;
      if (u.enBaja) return <span className="estado-baja"><Etiqueta tono="aviso">En proceso de baja</Etiqueta>{faltaDe(u) && <small>{faltaDe(u)}</small>}</span>;
      const [t, l] = ESTADO[u.estado] ?? ["neutro", u.estado];
      return <Etiqueta tono={t}>{l}</Etiqueta>;
    } },
    { label: "Acceso", key: "acceso", render: (u) => <span className="tenue">{u.tieneContrasenia ? "Contraseña" : "Solo Google"}</span> },
    ...(soloLectura ? [] : [{
      label: "", key: "acciones", alinear: "derecha",
      render: (u) => {
        if (esYo(u) || u.fechaHoraEliminacion) return null;
        if (u.esDemo) return <span className="tenue">Cuenta demo</span>;
        if (u.enBaja || u.estado === "DISABLED") return <BotonServidor type="button" className="accion-tabla" onClick={() => habilitar(u)}>{u.enBaja ? "Deshacer" : "Habilitar"}</BotonServidor>;
        return (
          <>
            <BotonServidor type="button" className="accion-tabla" onClick={() => setModal({ rol: u })}>Cambiar rol</BotonServidor>
            <BotonServidor type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ deshabilitar: u })}>Deshabilitar</BotonServidor>
          </>
        );
      },
    }]),
  ];


  return (
    <PaginaGestion
      titulo="Usuarios"
      descripcion="Los clientes se registran solos. Aquí se crean trabajadores y administradores, y se cambian roles. Al cambiar de rol, el usuario recibe el siguiente código libre de su nuevo rol."
      acciones={soloLectura ? null : <BotonServidor type="button" className="boton boton--primario" onClick={() => setModal("crear")}><IconoMas /> Crear usuario</BotonServidor>}
    >
      <BarraFiltros
        onRecargar={tabla.recargar} recargando={tabla.recargando}
        busqueda={tabla.texto} onBusqueda={tabla.cambiarTexto} onBuscar={tabla.aplicarTexto} onLimpiarBusqueda={tabla.limpiarTexto}
        placeholder="Buscar por correo"
        abierto={panel}
        onAlternar={() => { setBorrador(aplicados); setPanel((v) => !v); }}
        activos={activos}
        onQuitar={(k) => aplicar({ ...aplicados, [k]: VACIOS[k] })}
        onLimpiar={() => aplicar(VACIOS)}
        onAplicar={() => aplicar()}
      >
        <Campo label="Rol" ancho="seg"><Segmentado nombre="Rol" opciones={FILTRO_ROL} value={borrador.tipoUsuario} onChange={(v) => setBorrador({ ...borrador, tipoUsuario: v })} /></Campo>
        <Campo label="Estado" ancho="seg"><Segmentado nombre="Estado" opciones={FILTRO_ESTADO} value={borrador.estado} onChange={(v) => setBorrador({ ...borrador, estado: v })} /></Campo>
        <Campo label="País"><input value={borrador.pais} onChange={(e) => setBorrador({ ...borrador, pais: e.target.value })} placeholder="Contiene" /></Campo>
      </BarraFiltros>

      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} vacio="No hay usuarios con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "crear" && <CrearUsuario onCerrar={() => setModal(null)} onListo={() => { setModal(null); alTerminar(); }} />}
      {modal?.rol && <CambiarRol usuario={modal.rol} onCerrar={() => setModal(null)} onConfirmar={(rol) => {
        const u = modal.rol;
        setModal(null);
        ejecutarComoTarea({ titulo: "Cambiando rol de usuario", detalle: `Se está cambiando el rol de ${u.nombres}.`, tituloOk: "Rol de usuario cambiado", detalleOk: `El rol de ${u.nombres} se cambió a ${ETIQUETA_ROL[rol].toLowerCase()}.`, tituloError: "No se pudo cambiar el rol", fallo: `El rol de ${u.nombres} no se cambió` }, () => cambiarRolUsuario(u.codigo, rol), alTerminar);
      }} />}
      {modal?.deshabilitar && (
        <ConfirmarBaja accion="Deshabilitar"
          titulo={`Deshabilitar a ${modal.deshabilitar.nombres}`}
          descripcion={`${modal.deshabilitar.correo} ${modal.deshabilitar.tipoUsuario === ROLES.CLIENTE ? "no podrá hacer pedidos nuevos desde ahora. Cuando lleguen los que tiene en curso, la cuenta queda deshabilitada y se cierran sus sesiones" : "no podrá iniciar tareas nuevas desde ahora. Cuando terminen las que tiene en proceso, la cuenta queda deshabilitada y se cierran sus sesiones"}. Puedes deshacerlo o habilitarla otra vez cuando quieras.`}
          cambios={[{ campo: "Estado", antes: ESTADO[modal.deshabilitar.estado]?.[1] ?? modal.deshabilitar.estado, despues: "Deshabilitado" }]}
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const u = modal.deshabilitar;
            setModal(null);
            ejecutarComoTarea({ titulo: "Deshabilitando usuario", detalle: `Se está deshabilitando la cuenta de ${u.nombres}.`, tituloOk: "Baja del usuario registrada", tituloError: "No se pudo deshabilitar al usuario", fallo: `La cuenta de ${u.nombres} no se deshabilitó` }, () => cambiarEstadoUsuario(u.codigo, "DISABLED"), alTerminar);
          }} />
      )}

      <Demos />
    </PaginaGestion>
  );
}

// Demos abiertas y su rastro: queda una línea por demo aunque sus datos ya se hayan borrado
function Demos() {
  const tabla = usePaginado({ recurso: "demos", filtros: {}, cargarBloque: listarDemosPagina, onError: (e) => avisarError("No se pudo cargar la tabla", e, () => tabla.recargar()) });
  const columnas = [
    { label: "Código", key: "codigo", render: (d) => <span className="codigo">{d.codigo}</span> },
    { label: "Roles usados", key: "roles", render: (d) => (d.roles ?? "").split(",").map((r) => ETIQUETA_ROL[r] ?? r).join(", ") },
    { label: "Navegador", key: "dispositivo", render: (d) => d.dispositivo ?? <span className="tenue">—</span> },
    { label: "Primer ingreso", key: "fechaHoraInicio", render: (d) => fechaServerALocal(d.fechaHoraInicio) },
    { label: "Último ingreso", key: "fechaHoraUltimoAcceso", render: (d) => fechaServerALocal(d.fechaHoraUltimoAcceso) },
    { label: "Estado", key: "enUso", render: (d) => (d.fechaHoraEliminacion ? <span className="estado-baja"><Etiqueta tono="neutro">Borrada</Etiqueta><small>{fechaServerALocal(d.fechaHoraEliminacion)}</small></span>
      : d.enUso ? <Etiqueta tono="ok">En uso</Etiqueta> : <span className="estado-baja"><Etiqueta tono="aviso">Sin uso</Etiqueta><small>Desde {fechaServerALocal(d.fechaHoraLiberacion)}</small></span>) },
  ];
  return (
    <section className="gestion__seccion" aria-labelledby="demos">
      <header>
        <div>
          <h2 id="demos">Demos</h2>
          <p>Una por navegador. Sus pedidos y eventos se borran cuando nadie la usa por el tiempo fijado en Parámetros.</p>
        </div>
        <BotonRecargar onClick={tabla.recargar} cargando={tabla.cargando} etiqueta="Recargar demos" />
      </header>
      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} vacio="Nadie ha entrado a la demo todavía." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />
    </section>
  );
}

function CambiarRol({ usuario, onCerrar, onConfirmar }) {
  const [rol, setRol] = useState(usuario.tipoUsuario);
  const [confirmar, setConfirmar] = useState(false);
  if (confirmar) {
    return (
      <Confirmacion
        titulo={`Cambiar el rol de ${usuario.nombres}`}
        mensaje={`${usuario.correo} pasará de ${ETIQUETA_ROL[usuario.tipoUsuario]} a ${ETIQUETA_ROL[rol]}. Su código ${usuario.codigo} se reemplaza por el siguiente libre del nuevo rol (formato ${PREFIJO[rol]}). Sus sesiones abiertas reciben el nuevo rol en unos segundos.${usuario.tipoUsuario === ROLES.CLIENTE ? " No se permite si tiene pedidos en curso." : ""}`}
        accion="Cambiar rol" peligro={usuario.tipoUsuario === ROLES.ADMINISTRADOR}
        onConfirmar={() => onConfirmar(rol)} onCerrar={onCerrar} />
    );
  }
  return (
    <Modal titulo={`Rol de ${usuario.nombres}`} descripcion={`${usuario.correo} · ${usuario.codigo}`} onCerrar={onCerrar} ancho="angosto"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--primario" disabled={rol === usuario.tipoUsuario} onClick={() => setConfirmar(true)}>Continuar</BotonServidor>
      </>}>
      <Segmentado completo nombre="Rol" value={rol} onChange={setRol}
        opciones={[{ value: ROLES.CLIENTE, label: "Cliente" }, { value: ROLES.TRABAJADOR, label: "Trabajador" }, { value: ROLES.ADMINISTRADOR, label: "Administrador" }]} />
      <p className="modal2__texto">
        {rol === ROLES.CLIENTE && "Envía pedidos y sigue sus envíos."}
        {rol === ROLES.TRABAJADOR && "Opera la red: operación en tiempo real, simulaciones, pedidos, planes y eventos."}
        {rol === ROLES.ADMINISTRADOR && "Administra el sistema: parámetros, países, aeropuertos, sedes y usuarios."}
      </p>
    </Modal>
  );
}

function CrearUsuario({ onCerrar, onListo }) {
  const notify = useNotify();
  const { datos: paises } = usePaises();
  const [f, setF] = useState({ nombres: "", apellidos: "", correo: "", pais: null, rol: ROLES.TRABAJADOR, contrasenia: "", confirmacion: "" });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const opciones = useMemo(() => paises.filter((p) => !p.estado || p.estado === "ACTIVO").sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((p) => ({ value: p.nombre, label: p.nombre, detalle: p.continente })), [paises]);

  const crear = async () => {
    if (!f.nombres.trim() || !f.correo.trim() || !f.pais) return setError("Completa nombres, correo y país.");
    if (f.contrasenia.length < 8) return setError("La contraseña inicial debe tener al menos 8 caracteres.");
    if (f.contrasenia !== f.confirmacion) return setError("Las contraseñas no coinciden.");
    setEnviando(true);
    setError(null);
    try {
      const r = await crearUsuario(f);
      notify("success", "Usuario creado", r.mensaje);
      onListo();
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Crear usuario" descripcion="El usuario podrá cambiar su contraseña en Mi cuenta o con “¿Olvidaste tu contraseña?”." onCerrar={onCerrar} bloqueado={enviando} ancho="ancho"
      pie={<>
        <button type="button" className="boton boton--fantasma" onClick={onCerrar} disabled={enviando}>Cancelar</button>
        <BotonServidor type="button" className="boton boton--primario" onClick={crear} disabled={enviando}>{enviando ? "Creando..." : "Crear usuario"}</BotonServidor>
      </>}>
      <Segmentado completo nombre="Rol" value={f.rol} onChange={set("rol")}
        opciones={[{ value: ROLES.TRABAJADOR, label: "Trabajador" }, { value: ROLES.ADMINISTRADOR, label: "Administrador" }, { value: ROLES.CLIENTE, label: "Cliente" }]} />
      <div className="campos">
        <Campo req label="Nombres"><input value={f.nombres} onChange={set("nombres")} autoComplete="off" /></Campo>
        <Campo opc label="Apellidos"><input value={f.apellidos} onChange={set("apellidos")} autoComplete="off" /></Campo>
        <Campo req label="Correo"><input type="email" value={f.correo} onChange={set("correo")} autoComplete="off" /></Campo>
        <Campo req label="País"><Selector opciones={opciones} value={f.pais} onChange={set("pais")} placeholder="Busca el país" /></Campo>
        <Campo req label="Contraseña inicial" hint="Mínimo 8 caracteres"><input type="password" value={f.contrasenia} onChange={set("contrasenia")} autoComplete="new-password" /></Campo>
        <Campo req label="Repite la contraseña"><input type="password" value={f.confirmacion} onChange={set("confirmacion")} autoComplete="new-password" /></Campo>
      </div>
      <p className="modal2__nota">Recibirá el siguiente código libre de su rol ({PREFIJO[f.rol].replace(/1$/, "…")}).</p>
      {error && <p className="modal2__error" role="alert">{error}</p>}
    </Modal>
  );
}
