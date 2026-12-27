import React from "react";
import { comprobarServidor, useServidor, useServidorBloqueado } from "./estado";
import "./servidor.scss";

const TEXTO = {
  inicial: "El servidor está iniciando. Podrás continuar en un momento.",
  caido: "El servidor no responde. Tus datos siguen aquí.",
};

// Botón cuya acción llama al server: se deshabilita solo mientras el server no esté disponible
export const BotonServidor = React.forwardRef(function BotonServidor({ disabled, title, children, ...props }, ref) {
  const bloqueado = useServidorBloqueado();
  return (
    <button ref={ref} {...props} disabled={disabled || bloqueado} title={bloqueado ? "Disponible cuando el servidor responda" : title}>{children}</button>
  );
});

// Aviso junto a los botones bloqueados (login, registro y modales), con "Reintentar" cuando ya se dio por caído
export function AvisoServidor({ className = "" }) {
  const { fase, comprobando } = useServidor();
  if (!TEXTO[fase]) return null;
  return (
    <div className={`aviso-servidor aviso-servidor--${fase} ${className}`.trim()} role="status">
      <span>{fase === "caido" && comprobando ? "Comprobando el servidor…" : TEXTO[fase]}</span>
      {fase === "caido" && <button type="button" onClick={() => comprobarServidor()} disabled={comprobando}>Reintentar</button>}
    </div>
  );
}
