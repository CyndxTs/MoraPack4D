/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ContextService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import com.pucp.dp1.grupo4d.morapack.adapter.*;
import com.pucp.dp1.grupo4d.morapack.algorithm.Problematica;
import com.pucp.dp1.grupo4d.morapack.algorithm.Solucion;
import com.pucp.dp1.grupo4d.morapack.mapper.ParametrosMapper;
import com.pucp.dp1.grupo4d.morapack.model.algorithm.*;
import com.pucp.dp1.grupo4d.morapack.model.dto.ParametrosDTO;
import com.pucp.dp1.grupo4d.morapack.model.entity.*;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoPedido;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.service.model.*;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import com.pucp.dp1.grupo4d.morapack.service.reporte.FilaReporte;
import com.pucp.dp1.grupo4d.morapack.service.reporte.ReportePdfService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

@Service
public class ContextService {
    private final VueloAdapter vueloAdapter;
    private final VueloService vueloService;
    private final RutaAdapter rutaAdapter;
    private final RutaService rutaService;
    private final PedidoAdapter pedidoAdapter;
    private final PedidoService pedidoService;
    private final SegmentacionAdapter segmentacionAdapter;
    private final SegmentacionService segmentacionService;
    private final LoteService loteService;
    private final LoteAdapter loteAdapter;
    private final AeropuertoAdapter aeropuertoAdapter;
    private final AeropuertoService aeropuertoService;
    private final RegistroAdapter registroAdapter;
    private final RegistroService registroService;
    private final PlanService planService;
    private final PlanAdapter planAdapter;
    private final UsuarioAdapter usuarioAdapter;
    private final UsuarioService usuarioService;
    private final ParametrosMapper parametrosMapper;
    private final ReportePdfService reportePdfService;
    private final EventoService eventoService;
    private final EventoAdapter eventoAdapter;
    private final EventoAeropuertoService eventoAeropuertoService;

    public ContextService(VueloAdapter vueloAdapter, VueloService vueloService, RutaAdapter rutaAdapter, RutaService rutaService,
                          PedidoAdapter pedidoAdapter, PedidoService pedidoService, SegmentacionAdapter segmentacionAdapter, SegmentacionService segmentacionService,
                          LoteService loteService, LoteAdapter loteAdapter, AeropuertoAdapter aeropuertoAdapter, AeropuertoService aeropuertoService,
                          RegistroAdapter registroAdapter, RegistroService registroService, PlanService planService, PlanAdapter planAdapter, UsuarioAdapter usuarioAdapter, UsuarioService usuarioService, ParametrosMapper parametrosMapper, ReportePdfService reportePdfService,
                          EventoService eventoService, EventoAdapter eventoAdapter, EventoAeropuertoService eventoAeropuertoService) {
        this.vueloAdapter = vueloAdapter;
        this.vueloService = vueloService;
        this.rutaAdapter = rutaAdapter;
        this.rutaService = rutaService;
        this.pedidoAdapter = pedidoAdapter;
        this.pedidoService = pedidoService;
        this.segmentacionAdapter = segmentacionAdapter;
        this.segmentacionService = segmentacionService;
        this.loteService = loteService;
        this.loteAdapter = loteAdapter;
        this.aeropuertoAdapter = aeropuertoAdapter;
        this.aeropuertoService = aeropuertoService;
        this.registroAdapter = registroAdapter;
        this.registroService = registroService;
        this.planService = planService;
        this.planAdapter = planAdapter;
        this.usuarioAdapter = usuarioAdapter;
        this.usuarioService = usuarioService;
        this.parametrosMapper = parametrosMapper;
        this.reportePdfService = reportePdfService;
        this.eventoService = eventoService;
        this.eventoAdapter = eventoAdapter;
        this.eventoAeropuertoService = eventoAeropuertoService;
    }

    // finDeSimulacion: solo simulación. Al iniciarla se toma una foto fija de aeropuertos, planes (con sus eventos de
    // simulación) y pedidos de todo su rango; lo que se registre después en la BD ya no le afecta.
    @Transactional
    public Problematica getUpdatedProblematic(String idTransaccion, String espacio, Problematica problematica, boolean esSimulacion, ParametrosDTO parametros,
                                              LocalDateTime inicioDePlanificacion, LocalDateTime finDePlanificacion, LocalDateTime umbralDeReplanificacion,
                                              LocalDateTime instanteDeProcesamiento, TipoEscenario tipoEscenario, LocalDateTime finDeSimulacion) {
        // En simulación la problemática vive en RAM entre bloques; en operación se reconstruye desde BD cada vez
        boolean esNueva = !esSimulacion || problematica == null;
        if(esNueva) {
            problematica = new Problematica();
            parametrosMapper.toAlgorithm(problematica, parametros);
        }
        // El id se fija antes de cargar: los pools de los adapters se indexan por transacción
        problematica.idTransaccion = idTransaccion;
        problematica.espacio = espacio;
        // El escenario y la ventana se fijan ANTES de cargar (los eventos de los planes se filtran por escenario)
        problematica.inicioDePlanificacion = inicioDePlanificacion;
        problematica.finDePlanificacion = finDePlanificacion;
        problematica.umbralDeReplanificacion = umbralDeReplanificacion;
        problematica.instanteDeProcesamiento = instanteDeProcesamiento;
        problematica.tipoEscenario = tipoEscenario.toString().toUpperCase();
        if(esNueva) {
            long t0 = System.currentTimeMillis();
            problematica.cargarAeropuertos(aeropuertoService, aeropuertoAdapter, registroService, registroAdapter, eventoAeropuertoService.estados(espacio, tipoEscenario));
            long t1 = System.currentTimeMillis();
            problematica.cargarPlanes(planService, planAdapter, eventoService, eventoAdapter);
            System.out.printf("[~] CATÁLOGO CARGADO EN %d ms (aeropuertos %d ms, planes %d ms)%n", System.currentTimeMillis() - t0, t1 - t0, System.currentTimeMillis() - t1);
        }
        if(esSimulacion) {
            if(esNueva) {
                LocalDateTime fin = (finDeSimulacion == null || finDeSimulacion.getYear() > 9000) ? inicioDePlanificacion.plusYears(1) : finDeSimulacion;
                problematica.cargarFotoDePedidos(pedidoService, pedidoAdapter, inicioDePlanificacion, fin);
                // Lo planificado en simulación nunca se guarda en BD. Se suelta el pool de pedidos del adapter para que
                // los desalojados puedan liberarse de la RAM.
                pedidoAdapter.liberarPool(problematica.idTransaccion);
            }
            problematica.aplicarCambiosDeSede(umbralDeReplanificacion);
            problematica.liberarPedidosDeLaFoto();
        } else {
            problematica.cargarClientes(usuarioService, usuarioAdapter);
            problematica.cargarPedidos(pedidoService, pedidoAdapter);
            problematica.cargarVuelos(vueloService, vueloAdapter);
            problematica.cargarRutas(rutaService, rutaAdapter);
        }
        return problematica;
    }

    @Transactional
    public void importSolution(String idTransaccion, Solucion solucion) {
        this.importSolution(idTransaccion, solucion, null);
    }

    // Guarda la solución de OPERACION (soft delete: registros no vigentes y segmentaciones sustituidas se conservan).
    // Los pedidos no atendidos cuyo plazo máximo ya venció pasan a CANCELADO_POR_ERROR.
    @Transactional
    public void importSolution(String idTransaccion, Solucion solucion, Problematica problematica) {
        if (solucion == null || solucion.getPedidosAtendidos() == null) {
            return;
        }
        System.out.println(">> Guardando solución en bd..");
        // Vuelos
        for (Vuelo vuelo : solucion.getVuelosEnTransito()) {
            VueloEntity vueloEntity = vueloAdapter.toEntity(idTransaccion, vuelo);
            if (vueloEntity != null) {
                vueloService.save(vueloEntity);
                System.out.println("[*] VUELO: " + vueloEntity.getCodigo());
            }
        }
        // Rutas & RutasPorVuelos
        for (Ruta ruta : solucion.getRutasEnOperacion()) {
            RutaEntity rutaEntity = rutaAdapter.toEntity(idTransaccion, ruta);
            if (rutaEntity != null) {
                for (Vuelo vuelo : ruta.getVuelos()) {
                    VueloEntity vueloEntity = vueloAdapter.toEntity(idTransaccion, vuelo);
                    if (vueloEntity != null) {
                        rutaEntity.getVuelos().remove(vueloEntity);
                        rutaEntity.getVuelos().add(vueloEntity);
                    }
                }
                rutaEntity.getVuelos().sort(Comparator.comparing(VueloEntity::getFechaHoraSalida));
                rutaService.save(rutaEntity);
                System.out.println("[*] RUTA: " + rutaEntity.getCodigo() + " {'" + rutaEntity.getVuelos().size() + "' vuelos!}");
            }
        }
        // Pedidos & Segmentaciones & Lotes
        for (Pedido pedido : solucion.getPedidosAtendidos()) {
            PedidoEntity pedidoEntity = pedidoAdapter.toEntity(idTransaccion, pedido, TipoEscenario.OPERACION.toString().toUpperCase(), (problematica != null) ? problematica.espacio : Espacio.REAL);
            if(pedidoEntity != null) {
                pedidoService.save(pedidoEntity);
                System.out.println("[*] PEDIDO: " + pedidoEntity.getCodigo());
                for(Segmentacion segmentacion : pedido.getSegmentaciones()) {
                    SegmentacionEntity segmentacionEntity = segmentacionAdapter.toEntity(idTransaccion, segmentacion);
                    if(segmentacionEntity != null) {
                        segmentacionEntity.setPedido(pedidoEntity);
                        segmentacionService.save(segmentacionEntity);
                        System.out.println("[*] SEGMENTACION: " + segmentacion.getCodigo());
                        for(Map.Entry<Ruta, Lote> entry : segmentacion.getLotesPorRuta().entrySet()) {
                            RutaEntity rutaEntity = rutaAdapter.toEntity(idTransaccion, entry.getKey());
                            if(rutaEntity != null) {
                                LoteEntity loteEntity = loteAdapter.toEntity(idTransaccion, entry.getValue());
                                loteEntity.setRuta(rutaEntity);
                                loteEntity.setSegmentacion(segmentacionEntity);
                                loteService.save(loteEntity);
                                System.out.println("[*] LOTE: " + loteEntity.getCodigo());
                            }
                        }
                    }
                }
            }
        }
        // Aeropuertos && Registros && Lotes
        for(Aeropuerto aeropuerto : solucion.getAeropuertosTransitados()) {
            AeropuertoEntity aeropuertoEntity = aeropuertoAdapter.toEntity(idTransaccion, aeropuerto);
            if(aeropuertoEntity != null) {
                aeropuertoService.save(aeropuertoEntity);
                System.out.println("[*] AEROPUERTO: " + aeropuertoEntity.getCodigo());
                for(Registro registro : aeropuerto.getRegistros()) {
                    RegistroEntity registroEntity = registroAdapter.toEntity(idTransaccion, registro);
                    if(registroEntity.getLote().getId() != null) {
                        registroEntity.setAeropuerto(aeropuertoEntity);
                        registroService.save(registroEntity);
                        System.out.println("[*] REGISTRO: " + registroEntity.getCodigo());
                    }
                }
            }
        }
        // Al final, para que no lo pise el guardado de registros de los aeropuertos
        this.cancelarPedidosVencidos(solucion, problematica);
        System.out.println("[~] SOLUCIÓN ALMACENADA!");
    }

    private void cancelarPedidosVencidos(Solucion solucion, Problematica problematica) {
        if (problematica != null && problematica.umbralDeReplanificacion != null) {
            long plazoMaximoEnMinutos = 1440L * Math.max(problematica.maxDiasDeEntregaIntracontinental, problematica.maxDiasDeEntregaIntercontinental);
            for (Pedido pedido : solucion.getPedidosNoAtendidos().keySet()) {
                if (!pedido.getFechaHoraGeneracion().plusMinutes(plazoMaximoEnMinutos).isBefore(problematica.umbralDeReplanificacion)) continue;
                PedidoEntity pedidoEntity = pedidoService.findByUniqueAttributes(pedido.getCodigo(), TipoEscenario.OPERACION.toString(), problematica.espacio).orElse(null);
                if (pedidoEntity == null || pedidoEntity.getEstado() != EstadoPedido.ACTIVO) continue;
                pedidoEntity.setEstado(EstadoPedido.CANCELADO_POR_ERROR);
                pedidoEntity.setFechaHoraCancelacion(java.time.LocalDateTime.now());
                for (SegmentacionEntity segmentacionEntity : pedidoEntity.getSegmentaciones()) {
                    for (LoteEntity loteEntity : segmentacionEntity.getLotes()) {
                        loteEntity.getRegistros().forEach(r -> r.setSigueVigente(false));
                    }
                }
                pedidoService.save(pedidoEntity);
                System.out.printf("[*] PEDIDO CANCELADO POR ERROR (plazo vencido): %s%n", pedidoEntity.getCodigo());
            }
        }
    }

    // Archivo parcial con las filas del PDF de los pedidos ya desalojados (junto al parcial .txt)
    public static String rutaParcialPdf(String rutaParcialTxt) {
        return rutaParcialTxt == null ? null : rutaParcialTxt.replaceAll("\\.txt$", "") + ".tsv";
    }

    // Reporte PDF: pedidos desalojados (parcial) + pedidos atendidos en RAM + pedidos sin atender
    public void exportSolutionAsPdf(Solucion solucion, String rutaArchivo, String rutaParcialTxt, String titulo, String idTransaccion, Integer husoHorario) throws java.io.IOException {
        List<FilaReporte> filas = new ArrayList<>();
        String rutaTsv = rutaParcialPdf(rutaParcialTxt);
        if (rutaTsv != null && java.nio.file.Files.exists(java.nio.file.Paths.get(rutaTsv))) {
            for (String linea : java.nio.file.Files.readAllLines(java.nio.file.Paths.get(rutaTsv), java.nio.charset.StandardCharsets.UTF_8)) {
                FilaReporte fila = FilaReporte.deTsv(linea);
                if (fila != null) filas.add(fila);
            }
        }
        List<ReportePdfService.NoAtendido> noAtendidos = new ArrayList<>();
        int vuelos = 0, rutas = 0;
        Double fitness = null, ut = null, de = null, dop = null;
        if (solucion != null) {
            List<Pedido> atendidos = new ArrayList<>(solucion.getPedidosAtendidos());
            atendidos.sort(Comparator.comparing(Pedido::getFechaHoraGeneracion));
            atendidos.forEach(p -> filas.add(FilaReporte.de(p)));
            solucion.getPedidosNoAtendidos().forEach((p, motivo) -> noAtendidos.add(new ReportePdfService.NoAtendido(
                    p.getCodigo(), p.getCliente() != null ? p.getCliente().getCodigo() : "-",
                    p.getDestino() != null ? p.getDestino().getCodigo() + " " + p.getDestino().getCiudad() : "-",
                    p.getCantidadSolicitada() != null ? p.getCantidadSolicitada() : 0, p.getFechaHoraGeneracion(), motivo)));
            vuelos = solucion.getVuelosEnTransito().size();
            rutas = solucion.getRutasEnOperacion().size();
            fitness = solucion.getFitness();
            ut = solucion.getRatioPromedioDeUtilizacionTemporal();
            de = solucion.getRatioPromedioDeDesviacionEspacial();
            dop = solucion.getRatioPromedioDeDisposicionOperacional();
        }
        reportePdfService.generar(java.nio.file.Paths.get(rutaArchivo),
                new ReportePdfService.Resumen(titulo, idTransaccion, husoHorario, fitness, ut, de, dop, vuelos, rutas), filas, noAtendidos);
    }

    // Lock para el Printer (estático): varias simulaciones pueden exportar a la vez
    private static final Object PRINTER_LOCK = new Object();

    public void exportSolutionAsTxt(Solucion solucion, String rutaArchivo) {
        this.exportSolutionAsTxt(solucion, rutaArchivo, null, 0);
    }

    // Exporta la solución final. Si hay un archivo parcial (pedidos ya desalojados de la RAM durante la simulación),
    // se incluye primero y la numeración de los pedidos actuales continúa a partir de 'cantidadDesalojada'.
    public void exportSolutionAsTxt(Solucion solucion, String rutaArchivo, String rutaParcial, int cantidadDesalojada) {
      synchronized (PRINTER_LOCK) {
        if(solucion == null) {
            System.out.println("[*] NO EXISTE SOLUCION");
            return;
        }
        // Declaración & inicialización de variables
        int dimLinea = 181;
        // Inicialización de archivo
        G4DUtility.Printer.open(rutaArchivo);
        // Impresion de reporte
        G4DUtility.Printer.fill_line('=', dimLinea);
        G4DUtility.Printer.print_centered("FITNESS DE LA SOLUCIÓN", dimLinea);
        G4DUtility.Printer.print_centered(
                String.format("%.2f",
                        solucion.getFitness()
                ), dimLinea);
        G4DUtility.Printer.println();
        G4DUtility.Printer.print_centered(
                String.format("%s%35s%39s",
                        "UTILIZACION TEMPORAL",
                        "DESVIACION ESPACIAL",
                        "DISPOSICION OPERACIONAL"
                ), dimLinea);
        G4DUtility.Printer.print_centered(
                String.format("%s%35s%37s",
                        String.format("%.2f%%", 100*solucion.getRatioPromedioDeUtilizacionTemporal()),
                        String.format("%.2f%%", 100*solucion.getRatioPromedioDeDesviacionEspacial()),
                        String.format("%.2f%%", 100*solucion.getRatioPromedioDeDisposicionOperacional())
                ), dimLinea);
        G4DUtility.Printer.fill_line('=', dimLinea);
        List<Pedido> sol_pedidos = solucion.getPedidosAtendidos();
        sol_pedidos.sort(Comparator.comparing(Pedido::getFechaHoraGeneracion));
        int cantPedidos = sol_pedidos.size();
        if (rutaParcial != null) {
            try {
                java.nio.file.Path parcial = java.nio.file.Paths.get(rutaParcial);
                if (java.nio.file.Files.exists(parcial)) {
                    for (String linea : java.nio.file.Files.readAllLines(parcial, java.nio.charset.Charset.defaultCharset())) {
                        G4DUtility.Printer.println(linea);
                    }
                }
            } catch (java.io.IOException e) {
                G4DUtility.Logger.logf_warn("[WARNING] No se pudo leer el reporte parcial '%s'.%n", rutaParcial);
            }
        }
        for (int posPedido = 0; posPedido < cantPedidos; posPedido++) {
            this.imprimirPedido(sol_pedidos.get(posPedido), cantidadDesalojada + posPedido, dimLinea);
        }
        G4DUtility.Printer.flush();
        G4DUtility.Printer.close();
      }
    }

    // Agrega al reporte parcial los pedidos que se desalojan de la RAM (numerados desde 'numeroInicial')
    public void exportarPedidosDesalojados(List<Pedido> pedidos, String rutaParcial, int numeroInicial) {
        if (pedidos == null || pedidos.isEmpty()) return;
        int dimLinea = 181;
        synchronized (PRINTER_LOCK) {
            G4DUtility.Printer.openAppend(rutaParcial);
            List<Pedido> ordenados = new ArrayList<>(pedidos);
            ordenados.sort(Comparator.comparing(Pedido::getFechaHoraGeneracion));
            for (int i = 0; i < ordenados.size(); i++) {
                this.imprimirPedido(ordenados.get(i), numeroInicial + i, dimLinea);
            }
            G4DUtility.Printer.flush();
            G4DUtility.Printer.close();
            // Las mismas filas para el PDF final
            try {
                List<String> lineas = new ArrayList<>();
                ordenados.forEach(p -> lineas.add(FilaReporte.de(p).aTsv()));
                java.nio.file.Files.write(java.nio.file.Paths.get(rutaParcialPdf(rutaParcial)), lineas, java.nio.charset.StandardCharsets.UTF_8,
                        java.nio.file.StandardOpenOption.CREATE, java.nio.file.StandardOpenOption.APPEND);
            } catch (java.io.IOException e) {
                G4DUtility.Logger.logf_warn("[WARNING] No se pudo escribir el parcial del PDF '%s'.%n", rutaParcial);
            }
        }
    }

    // Bloque de un pedido en el reporte txt (mismo formato de siempre)
    private void imprimirPedido(Pedido pedido, int posPedido, int dimLinea) {
        double ped_duracionActivaTotal = 0.0;
        double ped_duracionPasivaTotal = 0.0;
        double ped_tiempoOptimizado = 0.0;
        LocalDateTime ped_fechaHoraGeneracion = pedido.getFechaHoraGeneracion();
        LocalDateTime ped_fechaHoraExpiracion = pedido.getFechaHoraExpiracion();
        Cliente ped_cli = pedido.getCliente();
        Aeropuerto ped_aDest = pedido.getDestino();
        G4DUtility.Printer.print_centered(
                String.format(
                        "PEDIDO #%d",
                        posPedido + 1
                ), dimLinea);
        G4DUtility.Printer.fill_line('-', dimLinea, 4);
        G4DUtility.Printer.printf(
                "%4s%-50s%8s%-32s%27s%28s%30s%n",
                " ",
                "CLIENTE",
                " ",
                "DESTINO",
                "CANT. PRODUCTOS MPE",
                "INSTANTE DE REGISTRO",
                "INSTANTE DE EXPIRACION"
        );
        G4DUtility.Printer.printf(
                "%4s%-50s%8s%-32s%19s%34s%29s%n",
                " ",
                ped_cli,
                " ",
                ped_aDest,
                String.format("%03d", pedido.getCantidadSolicitada()),
                G4DUtility.Convertor.toDisplayString(ped_fechaHoraGeneracion),
                G4DUtility.Convertor.toDisplayString(ped_fechaHoraExpiracion)
        );
        G4DUtility.Printer.println();
        G4DUtility.Printer.print_centered(">> RUTAS PLANIFICADAS PARA EL PEDIDO <<", dimLinea);
        G4DUtility.Printer.println();
        G4DUtility.Printer.fill_line('*', dimLinea, 8);
        List<Ruta> ped_rutas = new ArrayList<>(pedido.obtenerSegementacionVigente().getLotesPorRuta().keySet());
        ped_rutas.sort(Comparator.comparing(Ruta::getFechaHoraSalida));
        int cantRutas = ped_rutas.size();
        for (int posRuta = 0; posRuta < cantRutas; posRuta++) {
            Ruta ruta = ped_rutas.get(posRuta);
            int rut_numProdAsignados = pedido.obtenerCantidadDeProductosEnRuta(ruta);
            double rut_duracionActivaTotalInd = ruta.obtenerDuracionActivaTotal();
            double rut_duracionActivaTotalLot = rut_duracionActivaTotalInd*rut_numProdAsignados;
            double rut_duracionPasivaTotalInd = ruta.obtenerDuracionPasivaTotal(ped_fechaHoraGeneracion);
            double rut_duracionPasivaTotalLot = rut_duracionPasivaTotalInd*rut_numProdAsignados;
            double rut_tiempoOptimizadoInd = G4DUtility.Calculator.getElapsedHours(ruta.getFechaHoraLlegada(), ped_fechaHoraExpiracion);
            double rut_tiempoOptimizadoLot = rut_tiempoOptimizadoInd*rut_numProdAsignados;
            Aeropuerto rut_aOrig = ruta.getOrigen();
            G4DUtility.Printer.printf("%10s RUTA #%s | ORIGEN: %-30s | TIPO DE ENVIO: %s | INSTANTE DE ENTREGA: %s | CANTIDAD ASIGNADA DE PRODUCTOS: %3d%n",
                    ">>",
                    String.format("%03d", posRuta + 1),
                    rut_aOrig,
                    ruta.getTipo(),
                    G4DUtility.Convertor.toDisplayString(ruta.getFechaHoraLlegada()),
                    rut_numProdAsignados
            );
            G4DUtility.Printer.println();
            G4DUtility.Printer.printf(
                    "%39s%4s%-32s%54s%3s%s%n",
                    "INSTANTE DE SALIDA",
                    " ",
                    "ORIGEN",
                    "INSTANTE DE LLEGADA",
                    " ",
                    "DESTINO"
            );
            List<Vuelo> vuelos = ruta.getVuelos();
            for (Vuelo vuelo : vuelos) {
                G4DUtility.Printer.print_centered(
                        String.format("[%s]    %-32s            > > > > > >            [%s]    %-32s",
                                G4DUtility.Convertor.toDisplayString(vuelo.getFechaHoraSalida()),
                                vuelo.getPlan().getOrigen(),
                                G4DUtility.Convertor.toDisplayString(vuelo.getFechaHoraLlegada()),
                                vuelo.getPlan().getDestino()
                        ), dimLinea);
            }
            G4DUtility.Printer.fill_line('.', dimLinea, 8);
            G4DUtility.Printer.printf("%27s%22s%16s%n", "Resumen de la ruta:","INDIVIDUAL","LOTE");
            G4DUtility.Printer.printf("%8s%-30s%11s%20s%n", " ", ">> Duración 'Activa':", G4DUtility.Convertor.toDisplayString(rut_duracionActivaTotalInd), G4DUtility.Convertor.toDisplayString(rut_duracionActivaTotalLot));
            G4DUtility.Printer.printf("%8s%-30s%11s%20s%n", " ", ">> Duración 'Pasiva':", G4DUtility.Convertor.toDisplayString(rut_duracionPasivaTotalInd), G4DUtility.Convertor.toDisplayString(rut_duracionPasivaTotalLot));
            G4DUtility.Printer.printf("%8s%-30s%11s%20s%n", " ", ">> Tiempo optimizado:", G4DUtility.Convertor.toDisplayString(rut_tiempoOptimizadoInd), G4DUtility.Convertor.toDisplayString(rut_tiempoOptimizadoLot));
            if (posRuta != cantRutas - 1) {
                G4DUtility.Printer.fill_line('*', dimLinea, 8);
            }
            ped_duracionActivaTotal += rut_duracionActivaTotalLot;
            ped_duracionPasivaTotal += rut_duracionPasivaTotalLot;
            ped_tiempoOptimizado += rut_tiempoOptimizadoLot;
        }
        G4DUtility.Printer.fill_line('-', dimLinea, 4);
        G4DUtility.Printer.printf("%23s%23s%n", "Resumen del pedido:","TOTAL");
        G4DUtility.Printer.printf("%4s%-30s%15s%n", " ", ">> Duración 'Activa':", G4DUtility.Convertor.toDisplayString(ped_duracionActivaTotal));
        G4DUtility.Printer.printf("%4s%-30s%15s%n", " ", ">> Duración 'Pasiva':", G4DUtility.Convertor.toDisplayString(ped_duracionPasivaTotal));
        G4DUtility.Printer.printf("%4s%-30s%15s%n", " ", ">> Tiempo optimizado:", G4DUtility.Convertor.toDisplayString(ped_tiempoOptimizado));
        G4DUtility.Printer.fill_line('=', dimLinea);
    }
}
