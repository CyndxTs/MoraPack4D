/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ParametrosDTO.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;
import java.util.ArrayList;
import java.util.List;

@Data
public class ParametrosDTO implements DTO {
    private Integer maxDiasEntregaIntracontinental;
    private Integer maxDiasEntregaIntercontinental;
    private Double maxHorasRecojo;
    private Double minHorasEstancia;
    private Double maxHorasEstancia;
    private Double probabilidadReplanificacion;
    private List<String> codOrigenes = new ArrayList<>();

    @JsonProperty("dMin")
    private Double dMin;

    @JsonProperty("iMax")
    private Integer iMax;

    private Integer eleMin;
    private Integer eleMax;

    @JsonProperty("kMin")
    private Integer kMin;

    @JsonProperty("kMax")
    private Integer kMax;

    @JsonProperty("nMax")
    private Integer nMax;

    @JsonProperty("tMax")
    private Integer tMax;

    private Double factorDeUmbralDeAberracion;
    private Double factorDeUtilizacionTemporal;
    private Double factorDeDesviacionEspacial;
    private Double factorDeDisposicionOperacional;
    private Double factorDeLejania;

    // Automatización y sistema (solo los usa el server; la simulación los ignora)
    private Boolean replanificacionAutomatica;
    private Boolean replanificarAlRegistrarPedido;
    private Boolean replanificarAlRegistrarEvento;
    private Integer minutosEsperaReplanificacion;
    private Integer minutosUmbralReplanificacion;
    private Boolean purgaAutomatica;
    private Integer minutosEsperaPurga;
    private Boolean verificarSalud;
    private Integer maxSimulacionesUsuario;
    private Integer maxImportacionesUsuario;
    private Integer maxExportacionesUsuario;

    // Reglas del servicio
    private java.math.BigDecimal precioProducto;
    private Integer maxPedidosEnCursoCliente;
    private Integer maxProductosPedido;
    private Integer horasLimiteCancelacion;

    // Alertas, conservación, acceso y demo
    private Integer diasConservacion;
    private Integer alertaAlmacenAmarillo;
    private Integer alertaAlmacenRojo;
    private Integer alertaVueloAmarillo;
    private Integer alertaVueloRojo;
    private Integer maxFallosSesion;
    private Integer minutosBloqueoSesion;
    private Boolean demoActiva;
    private Integer maxDemos;
    private Integer horasBorrarDemo;
    private Integer maxPedidosDemo;
    private Integer maxEventosDemo;
}
