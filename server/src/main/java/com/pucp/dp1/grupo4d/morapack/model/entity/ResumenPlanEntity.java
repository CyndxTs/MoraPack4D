/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       ResumenPlanEntity.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.entity;

import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import jakarta.persistence.*;
import java.time.LocalDateTime;

// Medidas de una replanificación de la operación (historial del Dashboard de Estado)
@Entity
@Table(name = "RESUMEN_PLAN")
public class ResumenPlanEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 20)
    private String espacio = Espacio.REAL;

    @Column(name = "fh_planificacion", nullable = false)
    private LocalDateTime fechaHoraPlanificacion;

    @Column(name = "utilizacion_temporal", nullable = false)
    private Double utilizacionTemporal;

    @Column(name = "desviacion_espacial", nullable = false)
    private Double desviacionEspacial;

    @Column(name = "disposicion_operacional", nullable = false)
    private Double disposicionOperacional;

    @Column(name = "pedidos_atendidos", nullable = false)
    private Integer pedidosAtendidos;

    @Column(name = "pedidos_no_atendidos", nullable = false)
    private Integer pedidosNoAtendidos;

    public ResumenPlanEntity() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getEspacio() { return espacio; }
    public void setEspacio(String espacio) { this.espacio = espacio; }
    public LocalDateTime getFechaHoraPlanificacion() { return fechaHoraPlanificacion; }
    public void setFechaHoraPlanificacion(LocalDateTime fechaHoraPlanificacion) { this.fechaHoraPlanificacion = fechaHoraPlanificacion; }
    public Double getUtilizacionTemporal() { return utilizacionTemporal; }
    public void setUtilizacionTemporal(Double utilizacionTemporal) { this.utilizacionTemporal = utilizacionTemporal; }
    public Double getDesviacionEspacial() { return desviacionEspacial; }
    public void setDesviacionEspacial(Double desviacionEspacial) { this.desviacionEspacial = desviacionEspacial; }
    public Double getDisposicionOperacional() { return disposicionOperacional; }
    public void setDisposicionOperacional(Double disposicionOperacional) { this.disposicionOperacional = disposicionOperacional; }
    public Integer getPedidosAtendidos() { return pedidosAtendidos; }
    public void setPedidosAtendidos(Integer pedidosAtendidos) { this.pedidosAtendidos = pedidosAtendidos; }
    public Integer getPedidosNoAtendidos() { return pedidosNoAtendidos; }
    public void setPedidosNoAtendidos(Integer pedidosNoAtendidos) { this.pedidosNoAtendidos = pedidosNoAtendidos; }
}
