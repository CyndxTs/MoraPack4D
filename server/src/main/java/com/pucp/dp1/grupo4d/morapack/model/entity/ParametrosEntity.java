/**
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ParametrosEntity.java
 **/

package com.pucp.dp1.grupo4d.morapack.model.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Entity
@Table(name = "PARAMETROS")
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class ParametrosEntity {
    @Id
    private Integer id = 1;

    @Column(name = "max_dias_entrega_intracontinental", nullable = false)
    private Integer maxDiasEntregaIntracontinental = 2;

    @Column(name = "max_dias_entrega_intercontinental", nullable = false)
    private Integer maxDiasEntregaIntercontinental = 3;

    @Column(name = "max_horas_recojo", nullable = false)
    private Double maxHorasRecojo = 2.0;

    @Column(name = "max_horas_estancia", nullable = false)
    private Double maxHorasEstancia = 12.0;

    @Column(name = "min_horas_estancia", nullable = false)
    private Double minHorasEstancia = 1.0;

    @Column(name = "prob_replanificacion", nullable = false)
    private Double probabilidadReplanificacion = 0.350;

    @Column(name = "d_min", nullable = false)
    private Double dMin = 0.015;

    @Column(name = "i_max", nullable = false)
    private Integer iMax = 2;

    @Column(name = "ele_min", nullable = false)
    private Integer eleMin = 1;

    @Column(name = "ele_max", nullable = false)
    private Integer eleMax = 3;

    @Column(name = "k_min", nullable = false)
    private Integer kMin = 3;

    @Column(name = "k_max", nullable = false)
    private Integer kMax = 5;

    @Column(name = "n_max", nullable = false)
    private Integer nMax = 5;

    @Column(name = "t_max", nullable = false)
    private Integer tMax = 15;

    @Column(name = "f_ua", nullable = false)
    private Double factorDeUmbralDeAberracion = 1.015;

    @Column(name = "f_ut", nullable = false)
    private Double factorDeUtilizacionTemporal = 5000.0;

    @Column(name = "f_de", nullable = false)
    private Double factorDeDesviacionEspacial = 2000.0;

    @Column(name = "f_do", nullable = false)
    private Double factorDeDisposicionOperacional = 3000.0;

    @Column(name = "f_lj", nullable = false)
    private Double factorDeLejania = 0.0085;

    @Column(name = "replanificacion_automatica", nullable = false)
    private Boolean replanificacionAutomatica = true;

    @Column(name = "replanificar_al_registrar_pedido", nullable = false)
    private Boolean replanificarAlRegistrarPedido = true;

    @Column(name = "replanificar_al_registrar_evento", nullable = false)
    private Boolean replanificarAlRegistrarEvento = true;

    @Column(name = "minutos_espera_replanificacion", nullable = false)
    private Integer minutosEsperaReplanificacion = 10;

    @Column(name = "minutos_umbral_replanificacion", nullable = false)
    private Integer minutosUmbralReplanificacion = 5;

    @Column(name = "purga_automatica", nullable = false)
    private Boolean purgaAutomatica = true;

    @Column(name = "minutos_espera_purga", nullable = false)
    private Integer minutosEsperaPurga = 60;

    @Column(name = "verificar_salud", nullable = false)
    private Boolean verificarSalud = true;

    @Column(name = "max_simulaciones_usuario", nullable = false)
    private Integer maxSimulacionesUsuario = 3;

    @Column(name = "max_importaciones_usuario", nullable = false)
    private Integer maxImportacionesUsuario = 3;

    @Column(name = "max_exportaciones_usuario", nullable = false)
    private Integer maxExportacionesUsuario = 3;

    @Column(name = "precio_producto", nullable = false, precision = 10, scale = 2)
    private java.math.BigDecimal precioProducto = new java.math.BigDecimal("69.67");

    @Column(name = "max_pedidos_en_curso_cliente", nullable = false)
    private Integer maxPedidosEnCursoCliente = 5;

    @Column(name = "dias_conservacion", nullable = false)
    private Integer diasConservacion = 7;

    @Column(name = "alerta_almacen_amarillo", nullable = false)
    private Integer alertaAlmacenAmarillo = 50;

    @Column(name = "alerta_almacen_rojo", nullable = false)
    private Integer alertaAlmacenRojo = 85;

    @Column(name = "alerta_vuelo_amarillo", nullable = false)
    private Integer alertaVueloAmarillo = 50;

    @Column(name = "alerta_vuelo_rojo", nullable = false)
    private Integer alertaVueloRojo = 85;

    @Column(name = "max_fallos_sesion", nullable = false)
    private Integer maxFallosSesion = 3;

    @Column(name = "minutos_bloqueo_sesion", nullable = false)
    private Integer minutosBloqueoSesion = 10;

    @Column(name = "demo_activa", nullable = false)
    private Boolean demoActiva = true;

    @Column(name = "max_demos", nullable = false)
    private Integer maxDemos = 3;

    @Column(name = "horas_borrar_demo", nullable = false)
    private Integer horasBorrarDemo = 24;

    @Column(name = "max_pedidos_demo", nullable = false)
    private Integer maxPedidosDemo = 1000;

    @Column(name = "max_eventos_demo", nullable = false)
    private Integer maxEventosDemo = 200;

    @Column(name = "max_productos_pedido", nullable = false)
    private Integer maxProductosPedido = 999;

    @Column(name = "horas_limite_cancelacion", nullable = false)
    private Integer horasLimiteCancelacion = 1;

    @Transient
    private List<String> codOrigenes = new ArrayList<>();

    public ParametrosEntity() {}

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        ParametrosEntity that = (ParametrosEntity) o;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }

    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }
    public Integer getMaxDiasEntregaIntracontinental() { return maxDiasEntregaIntracontinental; }
    public void setMaxDiasEntregaIntracontinental(Integer maxDiasEntregaIntracontinental) { this.maxDiasEntregaIntracontinental = maxDiasEntregaIntracontinental; }
    public Integer getMaxDiasEntregaIntercontinental() { return maxDiasEntregaIntercontinental; }
    public void setMaxDiasEntregaIntercontinental(Integer maxDiasEntregaIntercontinental) { this.maxDiasEntregaIntercontinental = maxDiasEntregaIntercontinental; }
    public Double getMaxHorasRecojo() { return maxHorasRecojo; }
    public void setMaxHorasRecojo(Double maxHorasRecojo) { this.maxHorasRecojo = maxHorasRecojo; }
    public Double getMaxHorasEstancia() { return maxHorasEstancia; }
    public void setMaxHorasEstancia(Double maxHorasEstancia) { this.maxHorasEstancia = maxHorasEstancia; }
    public Double getMinHorasEstancia() { return minHorasEstancia; }
    public void setMinHorasEstancia(Double minHorasEstancia) { this.minHorasEstancia = minHorasEstancia; }
    public Double getProbabilidadReplanificacion() { return probabilidadReplanificacion; }
    public void setProbabilidadReplanificacion(Double probabilidadReplanificacion) { this.probabilidadReplanificacion = probabilidadReplanificacion; }
    public Double getDMin() { return dMin; }
    public void setDMin(Double dMin) { this.dMin = dMin; }
    public Integer getIMax() { return iMax; }
    public void setIMax(Integer iMax) { this.iMax = iMax; }
    public Integer getEleMin() { return eleMin; }
    public void setEleMin(Integer eleMin) { this.eleMin = eleMin; }
    public Integer getEleMax() { return eleMax; }
    public void setEleMax(Integer eleMax) { this.eleMax = eleMax; }
    public Integer getKMin() { return kMin; }
    public void setKMin(Integer kMin) { this.kMin = kMin; }
    public Integer getKMax() { return kMax; }
    public void setKMax(Integer kMax) { this.kMax = kMax; }
    public Integer getNMax() { return nMax; }
    public void setNMax(Integer nMax) { this.nMax = nMax; }
    public Integer getTMax() { return tMax; }
    public void setTMax(Integer tMax) { this.tMax = tMax; }
    public Double getFactorDeUmbralDeAberracion() { return factorDeUmbralDeAberracion; }
    public void setFactorDeUmbralDeAberracion(Double factorDeUmbralDeAberracion) { this.factorDeUmbralDeAberracion = factorDeUmbralDeAberracion; }
    public Double getFactorDeUtilizacionTemporal() { return factorDeUtilizacionTemporal; }
    public void setFactorDeUtilizacionTemporal(Double factorDeUtilizacionTemporal) { this.factorDeUtilizacionTemporal = factorDeUtilizacionTemporal; }
    public Double getFactorDeDesviacionEspacial() { return factorDeDesviacionEspacial; }
    public void setFactorDeDesviacionEspacial(Double factorDeDesviacionEspacial) { this.factorDeDesviacionEspacial = factorDeDesviacionEspacial; }
    public Double getFactorDeDisposicionOperacional() { return factorDeDisposicionOperacional; }
    public void setFactorDeDisposicionOperacional(Double factorDeDisposicionOperacional) { this.factorDeDisposicionOperacional = factorDeDisposicionOperacional; }
    public Double getFactorDeLejania() { return factorDeLejania; }
    public void setFactorDeLejania(Double factorDeLejania) { this.factorDeLejania = factorDeLejania; }
    public Boolean getReplanificacionAutomatica() { return replanificacionAutomatica; }
    public void setReplanificacionAutomatica(Boolean replanificacionAutomatica) { this.replanificacionAutomatica = replanificacionAutomatica; }
    public Integer getMinutosEsperaReplanificacion() { return minutosEsperaReplanificacion; }
    public void setMinutosEsperaReplanificacion(Integer minutosEsperaReplanificacion) { this.minutosEsperaReplanificacion = minutosEsperaReplanificacion; }
    public Boolean getReplanificarAlRegistrarEvento() { return replanificarAlRegistrarEvento; }
    public void setReplanificarAlRegistrarEvento(Boolean replanificarAlRegistrarEvento) { this.replanificarAlRegistrarEvento = replanificarAlRegistrarEvento; }
    public Boolean getPurgaAutomatica() { return purgaAutomatica; }
    public void setPurgaAutomatica(Boolean purgaAutomatica) { this.purgaAutomatica = purgaAutomatica; }
    public Boolean getVerificarSalud() { return verificarSalud; }
    public void setVerificarSalud(Boolean verificarSalud) { this.verificarSalud = verificarSalud; }
    public List<String> getCodOrigenes() { return codOrigenes; }
    public void setCodOrigenes(List<String> codOrigenes) { this.codOrigenes = codOrigenes; }
    public Boolean getReplanificarAlRegistrarPedido() { return replanificarAlRegistrarPedido; }
    public void setReplanificarAlRegistrarPedido(Boolean replanificarAlRegistrarPedido) { this.replanificarAlRegistrarPedido = replanificarAlRegistrarPedido; }
    public Integer getMinutosUmbralReplanificacion() { return minutosUmbralReplanificacion; }
    public void setMinutosUmbralReplanificacion(Integer minutosUmbralReplanificacion) { this.minutosUmbralReplanificacion = minutosUmbralReplanificacion; }
    public Integer getMinutosEsperaPurga() { return minutosEsperaPurga; }
    public void setMinutosEsperaPurga(Integer minutosEsperaPurga) { this.minutosEsperaPurga = minutosEsperaPurga; }
    public Integer getMaxSimulacionesUsuario() { return maxSimulacionesUsuario; }
    public void setMaxSimulacionesUsuario(Integer maxSimulacionesUsuario) { this.maxSimulacionesUsuario = maxSimulacionesUsuario; }
    public Integer getMaxImportacionesUsuario() { return maxImportacionesUsuario; }
    public void setMaxImportacionesUsuario(Integer maxImportacionesUsuario) { this.maxImportacionesUsuario = maxImportacionesUsuario; }
    public Integer getMaxExportacionesUsuario() { return maxExportacionesUsuario; }
    public void setMaxExportacionesUsuario(Integer maxExportacionesUsuario) { this.maxExportacionesUsuario = maxExportacionesUsuario; }
    public java.math.BigDecimal getPrecioProducto() { return precioProducto; }
    public void setPrecioProducto(java.math.BigDecimal precioProducto) { this.precioProducto = precioProducto; }
    public Integer getMaxPedidosEnCursoCliente() { return maxPedidosEnCursoCliente; }
    public void setMaxPedidosEnCursoCliente(Integer maxPedidosEnCursoCliente) { this.maxPedidosEnCursoCliente = maxPedidosEnCursoCliente; }

    public Integer getDiasConservacion() { return diasConservacion; }
    public void setDiasConservacion(Integer diasConservacion) { this.diasConservacion = diasConservacion; }
    public Integer getAlertaAlmacenAmarillo() { return alertaAlmacenAmarillo; }
    public void setAlertaAlmacenAmarillo(Integer alertaAlmacenAmarillo) { this.alertaAlmacenAmarillo = alertaAlmacenAmarillo; }
    public Integer getAlertaAlmacenRojo() { return alertaAlmacenRojo; }
    public void setAlertaAlmacenRojo(Integer alertaAlmacenRojo) { this.alertaAlmacenRojo = alertaAlmacenRojo; }
    public Integer getAlertaVueloAmarillo() { return alertaVueloAmarillo; }
    public void setAlertaVueloAmarillo(Integer alertaVueloAmarillo) { this.alertaVueloAmarillo = alertaVueloAmarillo; }
    public Integer getAlertaVueloRojo() { return alertaVueloRojo; }
    public void setAlertaVueloRojo(Integer alertaVueloRojo) { this.alertaVueloRojo = alertaVueloRojo; }
    public Integer getMaxFallosSesion() { return maxFallosSesion; }
    public void setMaxFallosSesion(Integer maxFallosSesion) { this.maxFallosSesion = maxFallosSesion; }
    public Integer getMinutosBloqueoSesion() { return minutosBloqueoSesion; }
    public void setMinutosBloqueoSesion(Integer minutosBloqueoSesion) { this.minutosBloqueoSesion = minutosBloqueoSesion; }
    public Boolean getDemoActiva() { return demoActiva; }
    public void setDemoActiva(Boolean demoActiva) { this.demoActiva = demoActiva; }
    public Integer getMaxDemos() { return maxDemos; }
    public void setMaxDemos(Integer maxDemos) { this.maxDemos = maxDemos; }
    public Integer getHorasBorrarDemo() { return horasBorrarDemo; }
    public void setHorasBorrarDemo(Integer horasBorrarDemo) { this.horasBorrarDemo = horasBorrarDemo; }
    public Integer getMaxPedidosDemo() { return maxPedidosDemo; }
    public void setMaxPedidosDemo(Integer maxPedidosDemo) { this.maxPedidosDemo = maxPedidosDemo; }
    public Integer getMaxEventosDemo() { return maxEventosDemo; }
    public void setMaxEventosDemo(Integer maxEventosDemo) { this.maxEventosDemo = maxEventosDemo; }
    public Integer getMaxProductosPedido() { return maxProductosPedido; }
    public void setMaxProductosPedido(Integer maxProductosPedido) { this.maxProductosPedido = maxProductosPedido; }
    public Integer getHorasLimiteCancelacion() { return horasLimiteCancelacion; }
    public void setHorasLimiteCancelacion(Integer horasLimiteCancelacion) { this.horasLimiteCancelacion = horasLimiteCancelacion; }
}
