/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       EventoAeropuertoEntity.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.entity;

import com.pucp.dp1.grupo4d.morapack.model.enumeration.EstadoEvento;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEscenario;
import com.pucp.dp1.grupo4d.morapack.model.enumeration.TipoEventoAeropuerto;
import com.pucp.dp1.grupo4d.morapack.util.Espacio;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.Objects;

/**
 * Cambio de un aeropuerto: cierre, reapertura, designación o retiro de sede (fechas en UTC).
 * En OPERACION lo aplica el server cuando ya no afecta a envíos aceptados; en SIMULACION, cada simulación con su reloj.
 */
@Entity
@Table(name = "EVENTO_AEROPUERTO")
public class EventoAeropuertoEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false, unique = true, length = 20)
    private String codigo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TipoEventoAeropuerto tipo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EstadoEvento estado = EstadoEvento.PROGRAMADO;

    @Column(name = "fh_inicio", nullable = false)
    private LocalDateTime fechaHoraInicio;

    @Column(name = "fh_registro", nullable = false)
    private LocalDateTime fechaHoraRegistro;

    @Column(name = "fh_aplicacion")
    private LocalDateTime fechaHoraAplicacion;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_escenario", nullable = false)
    private TipoEscenario tipoEscenario = TipoEscenario.OPERACION;

    @Column(nullable = false, length = 20)
    private String espacio = Espacio.REAL;

    @Column(name = "cod_usuario", length = 20)
    private String codUsuario;

    @ManyToOne
    @JoinColumn(name = "id_aeropuerto", nullable = false)
    private AeropuertoEntity aeropuerto;

    public EventoAeropuertoEntity() {}

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        EventoAeropuertoEntity that = (EventoAeropuertoEntity) o;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }

    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }
    public String getCodigo() { return codigo; }
    public void setCodigo(String codigo) { this.codigo = codigo; }
    public TipoEventoAeropuerto getTipo() { return tipo; }
    public void setTipo(TipoEventoAeropuerto tipo) { this.tipo = tipo; }
    public EstadoEvento getEstado() { return estado; }
    public void setEstado(EstadoEvento estado) { this.estado = estado; }
    public LocalDateTime getFechaHoraInicio() { return fechaHoraInicio; }
    public void setFechaHoraInicio(LocalDateTime fechaHoraInicio) { this.fechaHoraInicio = fechaHoraInicio; }
    public LocalDateTime getFechaHoraRegistro() { return fechaHoraRegistro; }
    public void setFechaHoraRegistro(LocalDateTime fechaHoraRegistro) { this.fechaHoraRegistro = fechaHoraRegistro; }
    public LocalDateTime getFechaHoraAplicacion() { return fechaHoraAplicacion; }
    public void setFechaHoraAplicacion(LocalDateTime fechaHoraAplicacion) { this.fechaHoraAplicacion = fechaHoraAplicacion; }
    public TipoEscenario getTipoEscenario() { return tipoEscenario; }
    public void setTipoEscenario(TipoEscenario tipoEscenario) { this.tipoEscenario = tipoEscenario; }
    public String getEspacio() { return espacio; }
    public void setEspacio(String espacio) { this.espacio = espacio; }
    public String getCodUsuario() { return codUsuario; }
    public void setCodUsuario(String codUsuario) { this.codUsuario = codUsuario; }
    public AeropuertoEntity getAeropuerto() { return aeropuerto; }
    public void setAeropuerto(AeropuertoEntity aeropuerto) { this.aeropuerto = aeropuerto; }
}
