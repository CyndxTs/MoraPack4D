# 📦 MoraPack4D

**Planificador y visualizador logístico de tráfico aéreo.**

Sistema web que optimiza el traslado de productos a nivel global. Divide cada pedido en **lotes**, que pueden separarse o reagruparse en puntos intermedios, y los asigna a rutas de forma adaptativa según los plazos de entrega y las capacidades de vuelos y aeropuertos en cada momento.

---

## ✨ Qué hace

- 🧭 **Planificación de rutas:** calcula con una metaheurística GVNS la ruta de cada pedido, desde una sede hasta su destino, respetando plazos de entrega y capacidades.
- 🔁 **Replanificación automática o manual:** reorganiza los envíos afectados cuando un vuelo se cancela, se reprograma o cambia de capacidad. Automática: al registrar pedidos y/o eventos (espera configurable) o cada N minutos.
- 🗺️ **Trackeo en vivo 2D:** muestra vuelos, sedes y pedidos en un mapa que se actualiza en tiempo real.
- 📥 **Importación de datos:** carga aeropuertos, planes de vuelo, pedidos y eventos de simulación desde archivos `.txt` (200 MB cada uno), con la opción **Omitir errores** (salta las líneas con error y guarda el resto). Si dos importaciones chocan en la BD (deadlock), el lote se reintenta solo.
- 🗃️ **Gestión con deshabilitar:** países, aeropuertos, planes, eventos y usuarios no se borran: se deshabilitan (dejan de listarse y su identificador queda libre para un registro nuevo). No se puede deshabilitar lo que la operación está usando.
- 📄 **Exportación de reportes:** genera reportes en PDF y TXT, y los puede enviar por correo.
- 🧾 **Panel de tareas:** importaciones, simulaciones, recargas y acciones (deshabilitar, cancelar, realizar pedido) en un panel global "Tareas en curso" con su avance, que sigue al usuario aunque cierre sesión.
- 🔐 **Autenticación:** sesión con **JWT**, registro por **correo** con código de verificación de 6 dígitos e inicio de sesión con **Google**.

---

## 🧪 Probar la aplicación

| 🔗 | Servicio | URL |
|---|---|---|
| 🖥️ | **Web** | https://cdx-morapack4d.onrender.com/ |
| ⚙️ | **API** | https://cdx-morapack4d-server.onrender.com/ |

### Usuarios de prueba

Todos usan la contraseña `12345678`.

| Rol | Correo | Qué puede hacer |
|---|---|---|
| 🛡️ Administrador | `administrador@g4d.com` | Gestiona usuarios, países, aeropuertos y sedes, y los parámetros del sistema y del algoritmo. |
| 🛠️ Trabajador | `trabajador@g4d.com` | Opera la planificación: operación en vivo, simulación, pedidos, planes de vuelo y eventos. |
| 🧳 Cliente | `cliente@g4d.com` | Registra pedidos y sigue sus envíos en curso y entregados. |

### Probar la simulación

En el servidor están cargados los pedidos del archivo `PedidosCandy_vSM-hard.txt`, que está en `archive/pedidos/simulacion/`.

1. Inicia sesión como **trabajador**.
2. Entra a **Simulación** y configura la simulación semanal. Se recomienda:

| Campo | Valor |
|---|---|
| Fecha y hora de inicio | `02/12/2025` a las `00:00` |
| Multiplicador temporal | `180` |
| Resto de opciones | Las que vienen por defecto |

3. Ejecútala y mira cómo los vuelos se dibujan en el mapa. A ese ritmo, la semana simulada dura aproximadamente 1 hora.

---

## 🧰 Stack

| Capa | Tecnologías |
|---|---|
| ⚙️ **Back** | Java 21, Spring Boot 3.5, Spring Data JPA, Spring Security, JWT, WebSocket/STOMP, OpenPDF, Maven |
| 🎨 **Front** | React 18, Vite 7, React Router 7, Axios, Leaflet, three.js, Recharts, STOMP.js, SASS |
| 🗃️ **Base de datos** | MySQL · TiDB Cloud |
| ✉️ **Correo** | Brevo |
| ☁️ **Despliegue** | Render |

### 🏗️ Arquitectura

```mermaid
flowchart LR
    U(["🧑 Navegador"]):::user --> C["🖥️ Client React"]:::front
    C -->|"REST + JWT"| S["⚙️ Server Spring Boot"]:::back
    S -->|"WebSocket STOMP<br/>solución en vivo y avance de tareas"| C
    S -->|"tareas programadas<br/>replanificación y purga"| S
    S -->|"JPA"| D[("🗃️ MySQL / TiDB")]:::db
    S -->|"valida token"| G["🔑 Google"]:::auth
    S -->|"códigos y reportes"| M["✉️ Brevo"]:::auth

    classDef user fill:#fef3c7,stroke:#d97706,color:#78350f,stroke-width:2px
    classDef front fill:#dbeafe,stroke:#2563eb,color:#1e3a8a,stroke-width:2px
    classDef back fill:#ede9fe,stroke:#7c3aed,color:#4c1d95,stroke-width:2px
    classDef db fill:#fee2e2,stroke:#dc2626,color:#7f1d1d,stroke-width:2px
    classDef auth fill:#dcfce7,stroke:#16a34a,color:#14532d,stroke-width:2px
```

### 🗄️ Modelo de datos

El DDL completo está en [`server/src/main/resources/db/seed/01_ddl.sql`](./server/src/main/resources/db/seed/01_ddl.sql).

```mermaid
erDiagram
    CONTINENTE ||--o{ PAIS : tiene
    PAIS ||--o{ AEROPUERTO : ubica
    PAIS ||--o{ USUARIO : pertenece
    USUARIO ||--o{ SESION : abre

    USUARIO ||--o{ PEDIDO : registra
    AEROPUERTO ||--o{ PEDIDO : "destino de"
    PEDIDO ||--o{ SEGMENTACION : divide
    SEGMENTACION ||--o{ LOTE : genera
    RUTA ||--o{ LOTE : transporta
    LOTE ||--o{ REGISTRO : "pasa por"
    AEROPUERTO ||--o{ REGISTRO : almacena

    RUTA ||--o{ RUTA_POR_VUELO : "se compone de"
    VUELO ||--o{ RUTA_POR_VUELO : "forma parte"
    PLAN ||--o{ VUELO : "instancia diaria"
    PLAN ||--o{ EVENTO : afecta
```

| Grupo | Tablas | Para qué sirven |
|---|---|---|
| 🌎 Ubicación | `continente`, `pais`, `aeropuerto` | El aeropuerto con `es_sede = 1` es un origen; los demás son destinos. |
| 👤 Accesos | `usuario`, `sesion`, `verificacion_correo` | Cuentas por rol, sesiones por dispositivo y códigos de 6 dígitos. |
| 📦 Pedidos | `pedido`, `segmentacion`, `lote` | Un pedido se divide en lotes y cada lote viaja por una ruta. |
| ✈️ Vuelos | `plan`, `vuelo`, `ruta`, `ruta_por_vuelo` | El plan es la plantilla diaria, el vuelo su instancia y la ruta es la secuencia de vuelos. |
| 🏬 Almacenes | `registro` | Ingreso y egreso de lotes en cada aeropuerto. |
| ⚠️ Cambios | `evento` | Cancelación, reprogramación o reajuste de capacidad de un vuelo. |
| 🎛️ Configuración | `parametros` | Fila única: automatización, límites por usuario, reglas del servicio (plazos, precio) y el algoritmo. |

---

## 📁 Estructura del repositorio

```
MoraPack4D/
├── client/                      Web en React + Vite
│   ├── public/                  Estáticos (íconos, mapas base)
│   └── src/
│       ├── api/                 Llamadas REST al server
│       ├── auth/                Sesión, login, registro y guardas por rol
│       ├── components/          Piezas comunes: tablas, modales, globo, tarjetas
│       ├── pages/               Pantallas de cliente, trabajador, administrador y la landing
│       ├── paginacion/          Tablas paginadas desde el server con búsqueda en BD
│       ├── realtime/            Cliente STOMP y seguimiento de importaciones y exportaciones
│       ├── scenario/            Mapa, barra de herramientas y lógica de operación y simulación
│       └── tareas/              Panel global "Tareas en curso"
├── server/                      API en Spring Boot
│   └── src/main/
│       ├── java/.../morapack/   Controladores, servicios, entidades, repositorios y el GVNS
│       └── resources/db/seed/   DDL y datos iniciales del seed
└── archive/                     Archivos de prueba para importar
    ├── aeropuertos/
    ├── pedidos/
    └── planes/
```

---

## 🔐 Variables de entorno

### ⚙️ Server (`server/.env`, a partir de `server/.env.example`)

| Variable | Descripción |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `dev` = MySQL local, `tidb` = TiDB Cloud. |
| `SERVER_PORT` | Puerto del back (8080 por defecto). |
| `SHOW_SQL` | `true` para ver las consultas SQL en consola. |
| `CORS_ORIGINS` | Dominios del front permitidos, separados por coma. |
| `LOCAL_DB_HOST`, `LOCAL_DB_PORT`, `LOCAL_DB_NAME`, `LOCAL_DB_USER`, `LOCAL_DB_PASSWORD` | Conexión a MySQL local. |
| `TIDB_DB_HOST`, `TIDB_DB_PORT`, `TIDB_DB_NAME`, `TIDB_DB_USER`, `TIDB_DB_PASSWORD` | Conexión a TiDB Cloud. |
| `BREVO_API_KEY`, `MAIL_REMITENTE`, `MAIL_REMITENTE_NOMBRE` | Envío de correos. Sin la key, el código se imprime en consola. |
| `GOOGLE_CLIENT_ID` | El mismo Client ID que usa el front. |
| `JWT_SECRET` | Clave para firmar los tokens. |
| `DB_POOL_SIZE`, `HILOS_IMPORTACION`, `HILOS_SIMULACION` | Opcionales: conexiones a la BD (12) y tareas en paralelo en todo el server (5 y 6). |

### 🖥️ Client (`client/.env.local`, a partir de `client/.env.example`)

| Variable | Descripción |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Client ID de Google. |
| `VITE_API_URL` | Vacía en desarrollo (Vite redirige `/api` y `/ws` a `localhost:8080`). Para otro server, su dominio. |

---

## 📜 Scripts

| Comando | Dónde | Qué hace |
|---|---|---|
| `./mvnw clean compile` o `.\mvnw.cmd clean compile` | `server/` | Compila el server desde cero. |
| `./seed.sh` o `.\seed.ps1` | `server/` | Borra las tablas, las recrea y carga continentes, países, usuarios de prueba y parámetros. |
| `./mvnw spring-boot:run` o `.\mvnw.cmd spring-boot:run` | `server/` | Levanta la API en `localhost:8080`. |
| `npm install` | `client/` | Instala las dependencias del front. |
| `npm run dev` | `client/` | Servidor de desarrollo de Vite en `localhost:5173`. |
| `npm run build` | `client/` | Genera el build de producción. |
| `npm run preview` | `client/` | Sirve el build en local. |
