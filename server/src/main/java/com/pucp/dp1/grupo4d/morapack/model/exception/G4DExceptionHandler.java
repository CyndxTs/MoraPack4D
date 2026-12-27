/**
 >> Project:    MoraPack
 >> Author:     Grupo 4D
 >> File:       G4DExceptionHandler.java
 **/

package com.pucp.dp1.grupo4d.morapack.model.exception;

import com.pucp.dp1.grupo4d.morapack.model.dto.response.ErrorResponse;
import com.pucp.dp1.grupo4d.morapack.model.dto.response.GenericResponse;
import com.pucp.dp1.grupo4d.morapack.controller.PaginaController;
import com.pucp.dp1.grupo4d.morapack.util.PaginaServer;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@Slf4j
@RestControllerAdvice
public class G4DExceptionHandler {
    private final PaginaServer paginaServer;

    public G4DExceptionHandler(PaginaServer paginaServer) {
        this.paginaServer = paginaServer;
    }

    // Una dirección que no existe es un 404, no un error interno (ni llena la consola): página para quien la abre en el
    // navegador, JSON para la API
    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<?> handleException(NoResourceFoundException e, HttpServletRequest request) {
        String acepta = request.getHeader(HttpHeaders.ACCEPT);
        boolean esNavegador = acepta != null && acepta.contains(MediaType.TEXT_HTML_VALUE) && !request.getRequestURI().startsWith("/api");
        if (esNavegador) return ResponseEntity.status(HttpStatus.NOT_FOUND).contentType(PaginaController.HTML).body(paginaServer.noEncontrada());
        return ResponseEntity.status(HttpStatus.NOT_FOUND).contentType(MediaType.APPLICATION_JSON).body(new GenericResponse(false, "Esta dirección no existe."));
    }

    @ExceptionHandler(G4DAuthException.class)
    public ResponseEntity<GenericResponse> handleException(G4DAuthException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(new ErrorResponse(e.getMessage(), e.getCodigo()));
    }

    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<GenericResponse> handleException(org.springframework.security.access.AccessDeniedException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new ErrorResponse("No tienes permisos para esta acción.", "SIN_PERMISO"));
    }

    @ExceptionHandler(G4DException.class)
    public ResponseEntity<GenericResponse> handleException(G4DException e) {
        log.warn("G4D - WARN: {}", e.getMessage());
        return ResponseEntity.badRequest().body(new GenericResponse(false, e.getMessage()));
    }

    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    public ResponseEntity<GenericResponse> handleException(org.springframework.web.multipart.MaxUploadSizeExceededException e) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(new GenericResponse(false, "El archivo supera el máximo de 200 MB."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<GenericResponse> handleException(Exception e) {
        log.error(String.format("G4D - ERROR: %s", e.getMessage()), e);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(new GenericResponse(false, "ERROR INTERNO: " + e.getMessage()));
    }
}
