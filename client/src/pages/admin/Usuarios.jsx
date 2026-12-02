import React, { useMemo, useState } from "react";
import {
  BarraFiltros, Campo, Confirmacion, ConfirmarDeshabilitar, Etiqueta, IconoMas, Modal, PaginaGestion, Paginador, Segmentado, Selector, Tabla,
} from "../../components/Gestion/Gestion";
import { cambiarEstadoUsuario, cambiarRolUsuario, crearUsuario, filtrarUsuariosPagina, usePaises } from "../../api/catalogos";
import { conTarea } from "../../tareas/bus";
import { useTablaServidor } from "../../paginacion/useTablaServidor";
import { invalidarPaginado } from "../../paginacion/usePaginado";
import { useAuth } from "../../auth/AuthContext";
import { ETIQUETA_ROL, ROLES } from "../../auth/session";
import { useNotify } from "../../notifications/NotificationContext";

const VACIOS = { tipoUsuario: "", estado: "", pais: "" };
const TONO_ROL = { ADMINISTRADOR: "ambar", TRABAJADOR: "info", CLIENTE: "neutro" };
const ESTADO = { ONLINE: ["ok", "En línea"], OFFLINE: ["neutro", "Desconectado"], DISABLED: ["alerta", "Deshabilitado"] };
const PREFIJO = { CLIENTE: "0000001", TRABAJADOR: "TRA0001", ADMINISTRADOR: "ADM0001" };

// Acción confirmada que corre como tarea del panel (el modal se cierra al confirmar)
export function ejecutarComoTarea(titulo, fn, alTerminar) {
  conTarea({ titulo }, fn).then(() => alTerminar?.()).catch(() => {});
}

export default function Usuarios() {
  const notify = useNotify();
  const { usuario: yo } = useAuth();
  const [borrador, setBorrador] = useState(VACIOS);
  const [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(null); // "crear" | { rol } | { deshabilitar }

  const tabla = useTablaServidor({
    recurso: "usuarios",
    etiqueta: "usuarios",
    filtrosIniciales: VACIOS,
    cargar: ({ texto, tipoUsuario, estado, pais }, pag, tam) => filtrarUsuariosPagina({ correo: texto || null, tipoUsuario: tipoUsuario || null, estado: estado || null, pais: pais.trim() || null }, pag, tam),
    onError: (e) => notify("danger", e.message),
  });
  const aplicados = tabla.filtros;
  const aplicar = (f = borrador) => { tabla.setFiltros(f); setBorrador(f); setPanel(false); };
  const activos = [];
  if (aplicados.tipoUsuario) activos.push({ clave: "tipoUsuario", texto: ETIQUETA_ROL[aplicados.tipoUsuario] });
  if (aplicados.estado) activos.push({ clave: "estado", texto: ESTADO[aplicados.estado][1] });
  if (aplicados.pais.trim()) activos.push({ clave: "pais", texto: `País ${aplicados.pais.trim()}` });

  const esYo = (u) => u.codigo === yo?.codigo;
  const columnas = [
    { label: "Código", key: "codigo", render: (u) => <span className="codigo">{u.codigo}</span> },
    { label: "Nombre", key: "nombres", render: (u) => <>{u.nombres} {u.apellidos ?? ""}{esYo(u) && <span className="tenue"> (tú)</span>}</> },
    { label: "Correo", key: "correo" },
    { label: "País", key: "pais" },
    { label: "Rol", key: "tipoUsuario", render: (u) => <Etiqueta tono={TONO_ROL[u.tipoUsuario]}>{ETIQUETA_ROL[u.tipoUsuario]}</Etiqueta> },
    { label: "Estado", key: "estado", render: (u) => { const [t, l] = ESTADO[u.estado] ?? ["neutro", u.estado]; return <Etiqueta tono={t}>{l}</Etiqueta>; } },
    { label: "Acceso", key: "acceso", render: (u) => <span className="tenue">{u.tieneContrasenia ? "Contraseña" : "Solo Google"}</span> },
    {
      label: "", key: "acciones", alinear: "derecha",
      render: (u) => (esYo(u) ? null : (
        <>
          <button type="button" className="accion-tabla" onClick={() => setModal({ rol: u })}>Cambiar rol</button>
          <button type="button" className="accion-tabla accion-tabla--peligro" onClick={() => setModal({ deshabilitar: u })}>Deshabilitar</button>
        </>
      )),
    },
  ];

  const alTerminar = () => invalidarPaginado("usuarios");

  return (
    <PaginaGestion
      titulo="Usuarios"
      descripcion="Los clientes se registran solos. Aquí se crean trabajadores y administradores, y se cambian roles. Al cambiar de rol, el usuario recibe el siguiente código libre de su nuevo rol."
      acciones={<button type="button" className="boton boton--primario" onClick={() => setModal("crear")}><IconoMas /> Crear usuario</button>}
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
        resumen={tabla.total != null && !tabla.cargando ? `${tabla.total} ${tabla.total === 1 ? "usuario" : "usuarios"}` : null}
      >
        <Campo label="Rol">
          <select value={borrador.tipoUsuario} onChange={(e) => setBorrador({ ...borrador, tipoUsuario: e.target.value })}>
            <option value="">Todos</option><option value={ROLES.CLIENTE}>Clientes</option><option value={ROLES.TRABAJADOR}>Trabajadores</option><option value={ROLES.ADMINISTRADOR}>Administradores</option>
          </select>
        </Campo>
        <Campo label="Estado">
          <select value={borrador.estado} onChange={(e) => setBorrador({ ...borrador, estado: e.target.value })}>
            <option value="">Todos</option><option value="ONLINE">En línea</option><option value="OFFLINE">Desconectado</option>
          </select>
        </Campo>
        <Campo label="País"><input value={borrador.pais} onChange={(e) => setBorrador({ ...borrador, pais: e.target.value })} placeholder="Contiene" /></Campo>
      </BarraFiltros>

      <Tabla columnas={columnas} filas={tabla.filas} cargando={tabla.cargando} vacio="No hay usuarios con estos filtros." />
      <Paginador pagina={tabla.pagina} total={tabla.totalPaginas} hayMas={tabla.hayMas} onCambiar={tabla.setPagina} />

      {modal === "crear" && <CrearUsuario onCerrar={() => setModal(null)} onListo={() => { setModal(null); alTerminar(); }} />}
      {modal?.rol && <CambiarRol usuario={modal.rol} onCerrar={() => setModal(null)} onConfirmar={(rol) => {
        const u = modal.rol;
        setModal(null);
        ejecutarComoTarea(`Cambiando el rol de ${u.nombres}`, () => cambiarRolUsuario(u.codigo, rol), alTerminar);
      }} />}
      {modal?.deshabilitar && (
        <ConfirmarDeshabilitar
          titulo={`Deshabilitar a ${modal.deshabilitar.nombres}`}
          descripcion={`${modal.deshabilitar.correo} no podrá iniciar sesión, se cerrarán sus sesiones y dejará de aparecer en la lista. No se puede deshacer; su correo podrá usarse en una cuenta nueva. No se permite si tiene pedidos en curso o tareas en proceso.`}
          cambios={[{ campo: "Estado", antes: ESTADO[modal.deshabilitar.estado]?.[1] ?? modal.deshabilitar.estado, despues: "Deshabilitado" }]}
          onCerrar={() => setModal(null)}
          onConfirmar={() => {
            const u = modal.deshabilitar;
            setModal(null);
            ejecutarComoTarea(`Deshabilitando a ${u.nombres}`, () => cambiarEstadoUsuario(u.codigo, "DISABLED"), alTerminar);
          }} />
      )}
    </PaginaGestion>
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
        <button type="button" className="boton boton--primario" disabled={rol === usuario.tipoUsuario} onClick={() => setConfirmar(true)}>Continuar</button>
      </>}>
      <Segmentado nombre="Rol" value={rol} onChange={setRol}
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
  const opciones = useMemo(() => [...paises].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((p) => ({ value: p.nombre, label: p.nombre, detalle: p.continente })), [paises]);

  const crear = async () => {
    if (!f.nombres.trim() || !f.correo.trim() || !f.pais) return setError("Completa nombres, correo y país.");
    if (f.contrasenia.length < 8) return setError("La contraseña inicial debe tener al menos 8 caracteres.");
    if (f.contrasenia !== f.confirmacion) return setError("Las contraseñas no coinciden.");
    setEnviando(true);
    setError(null);
    try {
      const r = await crearUsuario(f);
      notify("success", r.mensaje);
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
        <button type="button" className="boton boton--primario" onClick={crear} disabled={enviando}>{enviando ? "Creando..." : "Crear usuario"}</button>
      </>}>
      <Segmentado nombre="Rol" value={f.rol} onChange={set("rol")}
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
