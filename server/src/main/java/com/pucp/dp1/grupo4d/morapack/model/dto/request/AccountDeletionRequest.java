/**]
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       AccountDeletionRequest.java
 [**/

package com.pucp.dp1.grupo4d.morapack.model.dto.request;

import lombok.Data;

// Con contraseña: 'contrasenia'. Cuenta de Google sin contraseña: 'codigo' enviado al correo
@Data
public class AccountDeletionRequest {
    private String contrasenia;
    private String codigo;
}
