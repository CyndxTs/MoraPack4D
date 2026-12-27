/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       HistorialClienteService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.model.dto.*;
import com.pucp.dp1.grupo4d.morapack.model.entity.LoteEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.PedidoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.VueloEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoPedido;
import com.pucp.dp1.grupo4d.morapack.service.model.PedidoService;
import com.pucp.dp1.grupo4d.morapack.service.reporte.FilaCliente;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Lo que ya pasó con los pedidos de un cliente: sus fechas, su recorrido real y sus métricas.
 * El recorrido sale del detalle de la operación (lotes, rutas y vuelos) mientras exista y, cuando la limpieza ya lo borró,
 * de PEDIDO_TRAMO.
 */
@Service
public class HistorialClienteService {
    private final PedidoService pedidoService;
    private final JdbcTemplate jdbc;

    public HistorialClienteService(PedidoService pedidoService, JdbcTemplate jdbc) {
        this.pedidoService = pedidoService;
        this.jdbc = jdbc;
    }

    // Un vuelo del recorrido de un lote
    public record Tramo(String lote, int cantidad, String vuelo, int capacidad, String origen, String destino, LocalDateTime salida, LocalDateTime llegada) {}

    public record Ficha(String vista, FilaCliente fila, List<Tramo> tramos) {}

    // 'codigos' null = todos. Solo devuelve pedidos del cliente, así que un código ajeno se ignora.
    @Transactional(readOnly = true)
    public List<Ficha> fichas(String codCliente, String espacio, Collection<String> codigos, boolean conRecorrido) {
        LocalDateTime ahora = LocalDateTime.now();
        List<Ficha> fichas = new ArrayList<>();
        for (PedidoEntity p : pedidoService.deCliente(codCliente, espacio)) {
            if (codigos != null && !codigos.contains(p.getCodigo())) continue;
            fichas.add(this.fichaDe(p, ahora, conRecorrido));
        }
        return fichas;
    }

    private Ficha fichaDe(PedidoEntity p, LocalDateTime ahora, boolean conRecorrido) {
        String vista = pedidoService.vistaDeCliente(p, ahora);
        boolean atendido = p.getEstado() == EstadoPedido.ACTIVO && Boolean.TRUE.equals(p.getFueAtendido());
        LocalDateTime salida = null, entrega = null;
        if (atendido) {
            for (LoteEntity lote : pedidoService.lotesVigentes(p)) {
                if (lote.getRuta() == null) continue;
                if (salida == null || lote.getRuta().getFechaHoraSalida().isBefore(salida)) salida = lote.getRuta().getFechaHoraSalida();
                if (entrega == null || lote.getRuta().getFechaHoraLlegada().isAfter(entrega)) entrega = lote.getRuta().getFechaHoraLlegada();
            }
            if (salida == null) { salida = p.getFechaHoraSalida(); entrega = p.getFechaHoraLlegada(); } // el detalle ya se borró
            if (salida == null) { salida = p.getFechaHoraGeneracion(); entrega = p.getFechaHoraGeneracion(); } // entrega directa en una sede
        }
        List<Tramo> tramos = (conRecorrido && atendido) ? this.tramosDe(p) : List.of();
        FilaCliente fila = new FilaCliente(p.getCodigo(), p.getDestino().getCodigo(), p.getDestino().getCiudad(), p.getCantidadSolicitada(), p.getFechaHoraGeneracion(),
                p.getFechaHoraExpiracion(), salida, entrega, "ENTREGADOS".equals(vista), estadoDe(p, vista, salida, ahora), motivoDe(p), rutasDe(tramos));
        return new Ficha(vista, fila, tramos);
    }

    private static String estadoDe(PedidoEntity p, String vista, LocalDateTime salida, LocalDateTime ahora) {
        if (p.getEstado() == EstadoPedido.CANCELADO) return "Cancelado";
        if (p.getEstado() == EstadoPedido.CANCELADO_POR_ERROR) return "No atendido";
        if ("ENTREGADOS".equals(vista)) return "Entregado";
        if (salida == null) return "Planificando ruta";
        return salida.isAfter(ahora) ? "Por despegar" : "En curso";
    }

    private static String motivoDe(PedidoEntity p) {
        if (p.getEstado() == EstadoPedido.CANCELADO) return "Cancelado por el cliente o por la empresa";
        if (p.getEstado() == EstadoPedido.CANCELADO_POR_ERROR) return "No se encontró una ruta dentro del plazo";
        return null;
    }

    private List<Tramo> tramosDe(PedidoEntity p) {
        List<Tramo> tramos = new ArrayList<>();
        for (LoteEntity lote : pedidoService.lotesVigentes(p)) {
            if (lote.getRuta() == null) continue;
            for (VueloEntity v : lote.getRuta().getVuelos()) {
                tramos.add(new Tramo(lote.getCodigo(), lote.getTamanio(), v.getCodigo(), v.getCapacidad(), v.getPlan().getOrigen().getCodigo(), v.getPlan().getDestino().getCodigo(),
                        v.getFechaHoraSalida(), v.getFechaHoraLlegada()));
            }
        }
        if (!tramos.isEmpty()) return tramos;
        return jdbc.query("SELECT `cod_lote`, `cantidad`, `cod_vuelo`, `capacidad_vuelo`, `cod_origen`, `cod_destino`, `fh_salida`, `fh_llegada` FROM `PEDIDO_TRAMO` WHERE `id_pedido` = ? ORDER BY `cod_lote`, `fh_salida`",
                (rs, i) -> new Tramo(rs.getString(1), rs.getInt(2), rs.getString(3), rs.getInt(4), rs.getString(5), rs.getString(6),
                        rs.getObject(7, LocalDateTime.class), rs.getObject(8, LocalDateTime.class)), p.getId());
    }

    // "SPIM › SKBO · 5 u." por lote
    public static List<String> rutasDe(List<Tramo> tramos) {
        Map<String, List<Tramo>> porLote = new LinkedHashMap<>();
        tramos.forEach(t -> porLote.computeIfAbsent(t.lote(), k -> new ArrayList<>()).add(t));
        List<String> rutas = new ArrayList<>();
        for (List<Tramo> lote : porLote.values()) {
            lote.sort(Comparator.comparing(Tramo::salida));
            StringBuilder camino = new StringBuilder(lote.getFirst().origen());
            lote.forEach(t -> camino.append(" › ").append(t.destino()));
            rutas.add(String.format("%s · %d u.", camino, lote.getFirst().cantidad()));
        }
        return rutas;
    }

    // Agrega a la solución los pedidos ya entregados, con los vuelos y las horas que de verdad tuvieron
    public static void agregarRecorridos(SolucionDTO solucion, String codCliente, List<Ficha> entregados) {
        Map<String, VueloDTO> vuelos = new HashMap<>();
        solucion.getVuelosEnTransito().forEach(v -> vuelos.put(v.getCodigo(), v));
        for (Ficha ficha : entregados) {
            FilaCliente f = ficha.fila();
            Map<String, LotePorRutaDTO> lotes = new LinkedHashMap<>();
            for (Tramo t : ficha.tramos()) {
                String salida = G4DUtility.Convertor.toDisplayString(t.salida());
                // Los códigos de vuelos borrados se pueden volver a usar: mismo código con otra hora es otro vuelo
                String codigo = t.vuelo();
                while (vuelos.containsKey(codigo) && !salida.equals(vuelos.get(codigo).getFechaHoraSalida())) codigo += "*";
                VueloDTO vuelo = vuelos.get(codigo);
                if (vuelo == null) {
                    vuelo = new VueloDTO();
                    vuelo.setCodigo(codigo);
                    vuelo.setFechaHoraSalida(salida);
                    vuelo.setFechaHoraLlegada(G4DUtility.Convertor.toDisplayString(t.llegada()));
                    vuelo.setCodOrigen(t.origen());
                    vuelo.setCodDestino(t.destino());
                    vuelo.setCapacidadMaxima(t.capacidad());
                    vuelo.setCapacidadOcupada(0);
                    vuelos.put(codigo, vuelo);
                    solucion.getVuelosEnTransito().add(vuelo);
                }
                vuelo.setCapacidadOcupada(vuelo.getCapacidadOcupada() + t.cantidad());
                lotes.computeIfAbsent(t.lote(), k -> {
                    LoteDTO lote = new LoteDTO();
                    lote.setCodigo(t.lote());
                    lote.setTamanio(t.cantidad());
                    lote.setEstado("ENTREGADO");
                    LotePorRutaDTO lpr = new LotePorRutaDTO();
                    lpr.setLote(lote);
                    return lpr;
                }).getCodVuelos().add(codigo);
            }
            SegmentacionDTO segmentacion = new SegmentacionDTO();
            segmentacion.setCodigo("REAL-" + f.codigo());
            segmentacion.setFechaHoraAplicacion(G4DUtility.Convertor.toDisplayString(f.registrado()));
            segmentacion.setLotesPorRuta(new ArrayList<>(lotes.values()));
            PedidoDTO pedido = new PedidoDTO();
            pedido.setCodigo(f.codigo());
            pedido.setCodCliente(codCliente);
            pedido.setCantidadSolicitada(f.cantidad());
            pedido.setFueAtendido(true);
            pedido.setEstado("ACTIVO");
            pedido.setFechaHoraGeneracion(G4DUtility.Convertor.toDisplayString(f.registrado()));
            pedido.setFechaHoraExpiracion(f.plazo() != null ? G4DUtility.Convertor.toDisplayString(f.plazo()) : null);
            pedido.setCodDestino(f.codDestino());
            pedido.setCiudadDestino(f.ciudadDestino());
            pedido.setSegmentacionVigente(segmentacion);
            solucion.getPedidosAtendidos().add(pedido);
        }
    }

    // Filas del reporte de una simulación: 'reales' son los que ya se habían entregado (el resto es un estimado)
    public static List<FilaCliente> filasDe(SolucionDTO solucion, Set<String> reales, Map<String, String> ciudades) {
        Map<String, VueloDTO> vuelos = new HashMap<>();
        solucion.getVuelosEnTransito().forEach(v -> vuelos.put(v.getCodigo(), v));
        List<FilaCliente> filas = new ArrayList<>();
        for (PedidoDTO p : solucion.getPedidosAtendidos()) {
            List<Tramo> tramos = new ArrayList<>();
            SegmentacionDTO s = p.getSegmentacionVigente();
            if (s != null && s.getLotesPorRuta() != null) {
                for (LotePorRutaDTO lpr : s.getLotesPorRuta()) {
                    if (lpr.getLote() == null || lpr.getCodVuelos() == null) continue;
                    for (String cod : lpr.getCodVuelos()) {
                        VueloDTO v = vuelos.get(cod);
                        if (v != null) tramos.add(new Tramo(lpr.getLote().getCodigo(), lpr.getLote().getTamanio(), cod, 0, v.getCodOrigen(), v.getCodDestino(),
                                G4DUtility.Convertor.toDateTime(v.getFechaHoraSalida()), G4DUtility.Convertor.toDateTime(v.getFechaHoraLlegada())));
                    }
                }
            }
            LocalDateTime salida = tramos.stream().map(Tramo::salida).min(Comparator.naturalOrder()).orElse(null);
            LocalDateTime entrega = tramos.stream().map(Tramo::llegada).max(Comparator.naturalOrder()).orElse(null);
            filas.add(new FilaCliente(p.getCodigo(), p.getCodDestino(), ciudades.getOrDefault(p.getCodDestino(), ""), p.getCantidadSolicitada(), fecha(p.getFechaHoraGeneracion()),
                    fecha(p.getFechaHoraExpiracion()), salida, entrega, entrega != null, reales.contains(p.getCodigo()) ? "Real" : "Estimado", null, rutasDe(tramos)));
        }
        for (PedidoNoAtendidoDTO n : solucion.getPedidosNoAtendidos()) {
            filas.add(new FilaCliente(n.getCodigo(), n.getCodDestino(), ciudades.getOrDefault(n.getCodDestino(), ""), n.getCantidadSolicitada() != null ? n.getCantidadSolicitada() : 0,
                    fecha(n.getFechaHoraGeneracion()), null, null, null, false, "Sin ruta", "No se encontró una ruta dentro del plazo", List.of()));
        }
        return filas;
    }

    private static LocalDateTime fecha(String s) {
        return (s == null || s.isBlank() || "-".equals(s)) ? null : G4DUtility.Convertor.toDateTime(s);
    }
}
