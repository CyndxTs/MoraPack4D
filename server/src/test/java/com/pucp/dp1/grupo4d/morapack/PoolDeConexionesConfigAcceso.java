package com.pucp.dp1.grupo4d.morapack;

// Acceso de prueba al cálculo del pool (es de paquete)
public final class PoolDeConexionesConfigAcceso {
    private PoolDeConexionesConfigAcceso() {}
    public static int tamanioPara(int hilos) { return PoolDeConexionesConfig.tamanioPara(hilos); }
}
