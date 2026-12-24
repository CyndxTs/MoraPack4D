/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       UsuarioMapper.java
 [**/

package com.pucp.dp1.grupo4d.morapack.mapper;

import com.pucp.dp1.grupo4d.morapack.util.G4DUtility;
import com.pucp.dp1.grupo4d.morapack.model.dto.UsuarioDTO;
import com.pucp.dp1.grupo4d.morapack.model.entity.UsuarioEntity;
import org.springframework.stereotype.Component;

@Component
public class UsuarioMapper {

    // Nunca expone la contraseña; solo si la cuenta tiene una
    public UsuarioDTO toDTO(UsuarioEntity entity) {
        if (entity == null) return null;
        UsuarioDTO dto = new UsuarioDTO();
        dto.setCodigo(entity.getCodigo());
        dto.setNombres(entity.getNombres());
        dto.setApellidos(entity.getApellidos());
        dto.setCorreo(entity.getCorreo());
        dto.setEstado(entity.getEstado().toString());
        dto.setTipoUsuario(entity.getRol().toString());
        dto.setPais((entity.getPais() != null) ? entity.getPais().getNombre() : null);
        dto.setTieneContrasenia(entity.tieneContrasenia());
        dto.setHusoHorario((entity.getPais() != null) ? entity.getPais().getHusoHorario() : null);
        dto.setEsDemo(entity.getEsDemo());
        dto.setEnBaja(entity.getEnBaja());
        dto.setFechaHoraEliminacion((entity.getFechaHoraEliminacion() != null) ? G4DUtility.Convertor.toDisplayString(entity.getFechaHoraEliminacion()) : null);
        return dto;
    }

    // Para el administrador demo: los datos personales de las cuentas reales no se muestran
    public UsuarioDTO toDTOOculto(UsuarioEntity entity) {
        UsuarioDTO dto = this.toDTO(entity);
        if (dto == null || Boolean.TRUE.equals(entity.getEsDemo())) return dto;
        dto.setNombres("Usuario " + entity.getCodigo());
        dto.setApellidos(null);
        dto.setCorreo("oculto@demo");
        return dto;
    }
}
