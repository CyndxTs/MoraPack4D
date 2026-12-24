/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ClientePortalService.java
 [**/

package com.pucp.dp1.grupo4d.morapack.service;

import com.pucp.dp1.grupo4d.morapack.service.model.EventoAeropuertoService;
import com.pucp.dp1.grupo4d.morapack.security.SesionActual;
import com.pucp.dp1.grupo4d.morapack.model.dto.AeropuertoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.DTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.PedidoDTO;
import com.pucp.dp1.grupo4d.morapack.model.dto.payload.SolutionPayload;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ClientOrderRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.request.ListRequest;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.ListResponse;
import com.pucp.dp1.grupo4d.morapack.model.entity.AeropuertoEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.ParametrosEntity;
import com.pucp.dp1.grupo4d.morapack.model.entity.PedidoEntity;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.model.exception.G4DException;
import com.pucp.dp1.grupo4d.morapack.service.model.AeropuertoService;
import com.pucp.dp1.grupo4d.morapack.service.model.ParametrosService;
import com.pucp.dp1.grupo4d.morapack.service.model.PedidoService;
import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import org.springframework.stereotype.Service;
import java.time.LocalDateTime;
import java.util.*;

// Lo que ve y hace un cliente: sus pedidos de operación, crear uno nuevo y cancelar los suyos
@Service
public class ClientePortalService {

    private final PedidoService pedidoService;
    private final AeropuertoService aeropuertoService;
    private final ParametrosService parametrosService;
    private final G4DService g4dService;
    private final ProcesosService procesosService;
    private final EventoAeropuertoService eventoAeropuertoService;
    private final com.pucp.dp1.grupo4d.morapack.service.model.UsuarioService usuarioService;

    public ClientePortalService(ProcesosService procesosService, EventoAeropuertoService eventoAeropuertoService, PedidoService pedidoService, AeropuertoService aeropuertoService, ParametrosService parametrosService, G4DService g4dService,
                                com.pucp.dp1.grupo4d.morapack.service.model.UsuarioService usuarioService) {
        this.procesosService = procesosService;
        this.eventoAeropuertoService = eventoAeropuertoService;
        this.usuarioService = usuarioService;
        this.pedidoService = pedidoService;
        this.aeropuertoService = aeropuertoService;
        this.parametrosService = parametrosService;
        this.g4dService = g4dService;
    }

    // Catálogo mínimo de aeropuertos (sin almacenes ni registros)
    public ListResponse aeropuertos() {
        List<DTO> dtos = new ArrayList<>();
        for (AeropuertoEntity a : aeropuertoService.findAll()) {
            AeropuertoDTO dto = new AeropuertoDTO();
            dto.setCodigo(a.getCodigo());
            dto.setCiudad(a.getCiudad());
            dto.setPais(a.getNombrePais());
            dto.setContinente(a.getNombreContinente());
            dto.setAlias(a.getAlias());
            dto.setHusoHorario(a.getHusoHorario());
            dto.setCapacidad(a.getCapacidad());
            dto.setLatitud(a.getLatitudDEC());
            dto.setLongitud(a.getLongitudDEC());
            dto.setEsSede(a.getEsSede());
            dtos.add(dto);
        }
        eventoAeropuertoService.completar(dtos, SesionActual.espacio());
        dtos.sort(Comparator.comparing(d -> ((AeropuertoDTO) d).getCiudad()));
        return new ListResponse(true, "Aeropuertos listados correctamente!", dtos);
    }

    // Plazos de entrega vigentes (para explicarle al cliente cuándo llega su pedido)
    public Map<String, Object> condiciones() {
        ParametrosEntity p = parametrosService.vigentes();
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("maxDiasEntregaIntracontinental", p != null ? p.getMaxDiasEntregaIntracontinental() : 2);
        r.put("maxDiasEntregaIntercontinental", p != null ? p.getMaxDiasEntregaIntercontinental() : 3);
        r.put("maxHorasRecojo", p != null ? p.getMaxHorasRecojo() : 2.0);
        r.put("maxPaquetes", p != null ? p.getMaxProductosPedido() : 999);
        r.put("horasLimiteCancelacion", p != null ? p.getHorasLimiteCancelacion() : 1);
        r.put("precioProducto", p != null ? p.getPrecioProducto() : new java.math.BigDecimal("69.67"));
        r.put("alertaAlmacenAmarillo", p != null ? p.getAlertaAlmacenAmarillo() : 50);
        r.put("alertaAlmacenRojo", p != null ? p.getAlertaAlmacenRojo() : 85);
        r.put("alertaVueloAmarillo", p != null ? p.getAlertaVueloAmarillo() : 50);
        r.put("alertaVueloRojo", p != null ? p.getAlertaVueloRojo() : 85);
        r.put("maxPedidosEnCurso", p != null ? p.getMaxPedidosEnCursoCliente() : 5);
        return r;
    }

    public SolutionPayload operacion(String codCliente) {
        return g4dService.obtenerOperacionDeCliente(codCliente);
    }

    public ListResponse pedidos(String codCliente, ListRequest request) {
        return pedidoService.listarDeCliente(codCliente, request, SesionActual.espacio());
    }

    public GenericResponse registrar(String codCliente, ClientOrderRequest request) {
        if (request == null || G4DUtility.Convertor.toAdmissible(request.getCodDestino()) == null) {
            throw new G4DException("Elige el destino del pedido.");
        }
        String espacio = SesionActual.espacio();
        ParametrosEntity parametros = parametrosService.vigentes();
        int maxEnCurso = (parametros != null && parametros.getMaxPedidosEnCursoCliente() != null) ? parametros.getMaxPedidosEnCursoCliente() : 5;
        var cliente = usuarioService.findByCodigo(codCliente).orElseThrow(() -> new G4DException("Tu cuenta no existe."));
        if (Boolean.TRUE.equals(cliente.getEnBaja())) throw new G4DException("Tu cuenta está en proceso de baja: reactívala para hacer pedidos nuevos.");
        if (pedidoService.contarEnCursoDeCliente(espacio, cliente.getId()) >= maxEnCurso) {
            throw new G4DException(String.format("Ya tienes %d pedidos en curso, el máximo permitido. Podrás hacer otro cuando llegue alguno.", maxEnCurso));
        }
        PedidoDTO dto = new PedidoDTO();
        dto.setTipoEscenario(TipoEscenario.OPERACION.toString());
        dto.setCodCliente(codCliente);
        dto.setCodDestino(request.getCodDestino().trim().toUpperCase());
        dto.setCantidadSolicitada(request.getCantidadSolicitada());
        dto.setFechaHoraGeneracion(G4DUtility.Convertor.toSqlString(LocalDateTime.now()));
        PedidoEntity pedido = pedidoService.importar(G4DUtility.Generator.getUniqueString("CLI"), dto, espacio);
        boolean entregado = Boolean.TRUE.equals(pedido.getFueAtendido());
        if (!entregado) g4dService.programarReplanificacion(false, espacio);
        GenericResponse response = new GenericResponse(true, entregado
                ? String.format("Pedido %s registrado y entregado en la sede de %s.", pedido.getCodigo(), pedido.getDestino().getCiudad())
                : String.format("Pedido %s registrado. Te avisaremos su ruta en cuanto se planifique.", pedido.getCodigo()));
        response.setToken(pedido.getCodigo());
        return response;
    }

    public GenericResponse cancelar(String codCliente, String codigo) {
        return procesosService.cancelarPedidoDeCliente(codigo, codCliente);
    }
}
