/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       VisitaDemoEntity.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Un navegador que entró a la demo. Su código es el espacio de sus pedidos y eventos. Cuando sus datos se borran,
 * la fila queda como rastro de la visita (código, roles usados, fechas y navegador).
 */
@Entity
@Table(name = "VISITA_DEMO")
public class VisitaDemoEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 20)
    private String codigo;

    @Column(nullable = false, length = 60)
    private String roles;

    @Column(length = 255)
    private String dispositivo;

    @Column(name = "fh_inicio", nullable = false)
    private LocalDateTime fechaHoraInicio;

    @Column(name = "fh_ultimo_acceso", nullable = false)
    private LocalDateTime fechaHoraUltimoAcceso;

    // Desde cuándo no tiene sesiones ni procesos (null = en uso)
    @Column(name = "fh_liberacion")
    private LocalDateTime fechaHoraLiberacion;

    @Column(name = "fh_eliminacion")
    private LocalDateTime fechaHoraEliminacion;

    public VisitaDemoEntity() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getCodigo() { return codigo; }
    public void setCodigo(String codigo) { this.codigo = codigo; }
    public String getRoles() { return roles; }
    public void setRoles(String roles) { this.roles = roles; }
    public String getDispositivo() { return dispositivo; }
    public void setDispositivo(String dispositivo) { this.dispositivo = dispositivo; }
    public LocalDateTime getFechaHoraInicio() { return fechaHoraInicio; }
    public void setFechaHoraInicio(LocalDateTime fechaHoraInicio) { this.fechaHoraInicio = fechaHoraInicio; }
    public LocalDateTime getFechaHoraUltimoAcceso() { return fechaHoraUltimoAcceso; }
    public void setFechaHoraUltimoAcceso(LocalDateTime fechaHoraUltimoAcceso) { this.fechaHoraUltimoAcceso = fechaHoraUltimoAcceso; }
    public LocalDateTime getFechaHoraLiberacion() { return fechaHoraLiberacion; }
    public void setFechaHoraLiberacion(LocalDateTime fechaHoraLiberacion) { this.fechaHoraLiberacion = fechaHoraLiberacion; }
    public LocalDateTime getFechaHoraEliminacion() { return fechaHoraEliminacion; }
    public void setFechaHoraEliminacion(LocalDateTime fechaHoraEliminacion) { this.fechaHoraEliminacion = fechaHoraEliminacion; }
}
