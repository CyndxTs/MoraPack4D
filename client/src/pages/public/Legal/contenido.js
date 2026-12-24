// Textos de las páginas legales. Cada bloque es un párrafo (texto), una lista, una tabla o unos plazos destacados.
const privacidad = {
  titulo: "Política de privacidad",
  entrada: "Qué datos personales guarda MoraPack4D, para qué los usa y cómo puedes cambiarlos o borrarlos.",
  resumen: [
    ["Solo lo necesario", "Tu nombre, correo, país y los pedidos que registras."],
    ["Sin publicidad", "No vendemos ni compartimos tus datos con terceros para anuncios."],
    ["Tú decides", "Editas tus datos o eliminas tu cuenta desde Mi cuenta."],
  ],
  secciones: [
    ["quienes-somos", "Quiénes somos", ["MoraPack4D es un sistema académico de planificación de envíos de paquetes por vía aérea, desarrollado por el Grupo 4D."]],
    ["datos", "Datos que guardamos", [
      { tabla: { cabecera: ["Dato", "Qué incluye", "Para qué"], filas: [
        ["Tu cuenta", "Nombres, apellidos, correo electrónico y país", "Identificarte y mostrarte las horas de tu zona"],
        ["Tu contraseña", "Solo su hash BCrypt, nunca en texto plano", "Comprobar que eres tú al ingresar"],
        ["Ingreso con Google", "Correo, nombres y apellidos verificados por Google", "Ingresar sin contraseña"],
        ["Tus pedidos", "Destino, cantidad, fechas y ruta", "Planificar y mostrar tus envíos"],
        ["Tus sesiones", "Fecha de inicio y el navegador o dispositivo", "Mantener tu sesión y poder cerrarla en otros equipos"],
      ] } },
      "Si ingresas con Google, nunca recibimos tu contraseña de Google.",
    ]],
    ["uso", "Para qué los usamos", [
      { lista: ["Identificarte y mantener tu sesión.", "Enviarte códigos de verificación por correo.", "Gestionar tus envíos y mostrarte su estado.", "Operar la planificación de rutas."] },
      "No vendemos ni compartimos tus datos con terceros para publicidad.",
    ]],
    ["proveedores", "Proveedores", [
      "Usamos servicios de terceros para operar. Cada uno trata los datos solo para prestar su servicio.",
      { tabla: { cabecera: ["Proveedor", "Qué hace"], filas: [["Google", "Inicio de sesión"], ["Brevo", "Envío de correos con códigos"], ["Render", "Alojamiento del sistema"], ["TiDB Cloud", "Base de datos"]] } },
    ]],
    ["conservacion", "Cuánto los conservamos", [
      { plazos: [["10 minutos", "Códigos de verificación"], ["12 horas", "Sesiones iniciadas"], ["7 días", "Para reactivar una cuenta eliminada"]] },
      "Los datos de tu cuenta se conservan mientras la cuenta exista. Si la eliminas y no la reactivas a tiempo, borramos tu nombre, tu correo y tu contraseña. Tus pedidos quedan como historial, sin tus datos personales.",
    ]],
    ["demo", "Si usas la demo", [
      "Tu navegador guarda un código que identifica tu demo. Con él registramos los roles que usaste, la fecha de ingreso y el navegador.",
      "Los pedidos y eventos de la demo se borran cuando queda sin uso. Ese registro de ingreso se conserva.",
    ]],
    ["derechos", "Tus derechos", [
      "Desde Mi cuenta puedes ver y actualizar tus datos, y también eliminar tu cuenta.",
      "Para otras consultas sobre tus datos, escribe al equipo del proyecto desde el correo con el que te registraste.",
    ]],
  ],
};

const terminos = {
  titulo: "Términos y condiciones",
  entrada: "Las reglas para usar MoraPack4D: tu cuenta, tus pedidos y lo que puedes esperar del servicio.",
  resumen: [
    ["Proyecto académico", "El servicio se ofrece con fines demostrativos y sin garantías."],
    ["Puedes cancelar", "Hasta poco antes del primer vuelo de tu pedido."],
    ["Puedes irte", "Eliminas tu cuenta cuando quieras, con 7 días para arrepentirte."],
  ],
  secciones: [
    ["alcance", "Alcance", ["MoraPack4D es un proyecto académico. El servicio se ofrece \"tal cual\", con fines demostrativos, sin garantías de disponibilidad ni de exactitud de los planes de envío."]],
    ["cuentas", "Tu cuenta", [
      { lista: ["Debes proporcionar datos verdaderos y mantener en reserva tu contraseña.", "Las cuentas nuevas son de tipo cliente. Solo un administrador puede asignar otros roles."] },
      "Podemos deshabilitar cuentas que hagan un uso indebido del sistema. Los pedidos que ya estaban en curso se entregan.",
    ]],
    ["pedidos", "Pedidos y cancelaciones", [
      "Los pedidos se planifican automáticamente y su ruta puede cambiar hasta que despegan.",
      { tabla: { cabecera: ["Momento del pedido", "¿Se puede cancelar?"], filas: [
        ["Planificando su ruta", "Sí"],
        ["Con ruta y lejos del despegue", "Sí, hasta el límite vigente (de una a seis horas antes de su primer vuelo)"],
        ["Preparándose para el despegue o en vuelo", "No"],
      ] } },
      "Una simulación de entrega es solo una estimación: no envía ni cambia tus pedidos.",
    ]],
    ["eliminar", "Eliminar tu cuenta", [
      "Puedes eliminarla desde Mi cuenta. Desde ese momento no podrás hacer pedidos nuevos y tendrás 7 días para reactivarla.",
      "Pasado ese plazo, y cuando lleguen tus pedidos en curso, la eliminación es definitiva.",
    ]],
    ["demo", "Cuentas demo", ["Las cuentas demo son públicas y sirven para probar el sistema. Los pedidos que hagas en ellas no se envían y sus datos se borran cuando la demo queda sin uso."]],
    ["uso-aceptable", "Uso aceptable", [
      "Al usar el sistema te comprometes a no:",
      { lista: ["Intentar acceder a datos de otros usuarios.", "Vulnerar la seguridad del sistema.", "Sobrecargarlo de forma deliberada."] },
    ]],
    ["cambios", "Cambios en estos términos", ["Podemos actualizar estos términos. La fecha de la última actualización figura al inicio de esta página."]],
  ],
};

const armar = (doc) => {
  const secciones = doc.secciones.map(([id, titulo, bloques]) => ({ id, titulo, bloques }));
  return { ...doc, secciones, ids: secciones.map((s) => s.id) };
};

export const CONTENIDO = { privacidad: armar(privacidad), terminos: armar(terminos) };
