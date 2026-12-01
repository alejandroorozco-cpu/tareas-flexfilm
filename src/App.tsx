import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { useAuthListener } from "@/features/auth/useAuthListener";
import { useInicializarCatalogos } from "@/hooks/useInicializarCatalogos";
import { LoginPage } from "@/features/auth/LoginPage";
import { RutaProtegida } from "@/components/RutaProtegida";
import { PanelLayout } from "@/components/PanelLayout";
import { PanelSupervisor } from "@/features/tareas/PanelSupervisor";
import { PanelOperador } from "@/features/tareas/PanelOperador";
import { PaginaTareas } from "@/features/tareas/PaginaTareas";
import { PaginaReporteSemanal } from "@/features/tareas/PaginaReporteSemanal";
import { PaginaHistorial } from "@/features/historial/PaginaHistorial";
import { PaginaIncidencias } from "@/features/incidencias/PaginaIncidencias";
import { PaginaUsuarios } from "@/features/usuarios/PaginaUsuarios";
import { PaginaConfiguracion } from "@/features/usuarios/PaginaConfiguracion";
import { PaginaInventarioPersonal } from "@/features/inventario/PaginaInventarioPersonal";
import { PaginaInventarioGlobal } from "@/features/inventario/PaginaInventarioGlobal";
import { PaginaPedidos } from "@/features/pedidos/PaginaPedidos";
import { SinPermiso } from "@/components/SinPermiso";
import { RedirigirPorRol } from "@/components/RedirigirPorRol";
import { PaginaTiempoExtra } from "@/features/tiempoExtra/PaginaTiempoExtra";
import { PaginaBasculas } from "@/features/basculas/PaginaBasculas";
import { PaginaGenerarQr } from "@/features/basculas/PaginaGenerarQr";
import { PaginaEscanearQr } from "@/features/basculas/PaginaEscanearQr";
import { PaginaScanBascula } from "@/features/basculas/PaginaScanBascula";
import { PaginaDetalleEquipo } from "@/features/equipos/PaginaDetalleEquipo";
import { PaginaCompras } from "@/features/compras/PaginaCompras";
import { PaginaScrap } from "@/features/scrap/PaginaScrap";
import { PaginaBasculaScrapPublica } from "@/features/scrap/PaginaBasculaScrapPublica";
import { PaginaManifiestosScrapPublica } from "@/features/scrap/PaginaManifiestosScrapPublica";
import { PaginaRolTurnos } from "@/features/rol_turnos/PaginaRolTurnos";
import { PaginaAuditoria } from "@/features/auditoria/PaginaAuditoria";
import { PaginaVacaciones } from "@/features/vacaciones/PaginaVacaciones";
import { PaginaEntradas } from "@/features/entradas/PaginaEntradas";
import { PaginaEntradaProveedores } from "@/features/entrada_proveedores/PaginaEntradaProveedores";
import { PaginaVigilanciaPublica } from "@/features/entrada_proveedores/PaginaVigilanciaPublica";
import { PaginaStock } from "@/features/stock/PaginaStock";
import { PaginaGin } from "@/features/gin/PaginaGin";
import { PaginaResponsiva } from "@/features/responsiva/PaginaResponsiva";
import { PaginaUniformes } from "@/features/uniformes/PaginaUniformes";
import { PaginaTurno } from "@/features/turno/PaginaTurno";
import { PaginaTurnoAlertas } from "@/features/turno_alertas/PaginaTurnoAlertas";
import { PaginaCotizarPublica } from "@/features/compras/PaginaCotizarPublica";
import TestRfqPdf from "@/features/TestRfqPdf";
import { PaginaProveedoresTemporales } from "@/features/compras/PaginaProveedoresTemporales";
import { PaginaCotizaciones } from "@/features/compras/PaginaCotizaciones";
import { PaginaRespuestasRfq } from "@/features/compras/PaginaRespuestasRfq";
import { PaginaHistorialTiempoExtra } from "@/features/tiempoExtra/PaginaHistorialTiempoExtra";
import { PaginaVerificacion } from "@/features/verificacion_stock/PaginaVerificacion";
import { PaginaEmpaque } from "@/features/empaque/PaginaEmpaque";
import { PaginaValesManuales } from "@/features/vales_manuales";
import { PaginaBitacoraVales } from "@/features/bitacora_vales";

export default function App() {
  useAuthListener();
  useInicializarCatalogos();

  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/cotizar/:token" element={<PaginaCotizarPublica />} />
        <Route path="/verificar/:token" element={<PaginaVerificacion />} />
        <Route path="/bascula-scrap" element={<PaginaBasculaScrapPublica />} />
        <Route path="/manifiestos-scrap" element={<PaginaManifiestosScrapPublica />} />
        <Route path="/vigilancia-entrada" element={<PaginaVigilanciaPublica />} />
        <Route path="/vales-manuales-publico" element={<PaginaValesManuales soloPublico={true} />} />
        <Route path="/bitacora-vales-publico" element={<PaginaBitacoraVales soloPublico={true} />} />
        <Route path="/test-rfq-pdf" element={<TestRfqPdf />} />
        <Route path="/sin-permiso" element={<SinPermiso />} />

        {/* Grupo: Dashboard y Tareas (Admin, Supervisor, Auditor) */}
        <Route element={<RutaProtegida rolesPermitidos={["admin", "supervisor", "auditor"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/supervisor" element={<PanelSupervisor />} />
            <Route path="/supervisor/resumen" element={<PaginaReporteSemanal />} />
            <Route path="/supervisor/tareas" element={<PaginaTareas />} />
            <Route path="/supervisor/historial" element={<PaginaHistorial />} />
            <Route path="/supervisor/incidencias" element={<PaginaIncidencias />} />
            <Route path="/supervisor/inventario" element={<PaginaInventarioPersonal />} />
            <Route path="/supervisor/inventario-global" element={<PaginaInventarioGlobal />} />
            <Route path="/supervisor/pedidos" element={<PaginaPedidos />} />
            <Route path="/supervisor/tiempo-extra" element={<PaginaTiempoExtra />} />
            <Route path="/supervisor/equipos" element={<PaginaBasculas />} />
            <Route path="/supervisor/equipos/:tabla" element={<PaginaBasculas />} />
            <Route path="/supervisor/equipos/generar-qr" element={<PaginaGenerarQr />} />
            <Route path="/supervisor/equipos/escanear" element={<PaginaEscanearQr />} />
            <Route path="/supervisor/tiempo-extra/historial" element={<PaginaHistorialTiempoExtra />} />
          </Route>
        </Route>

        {/* Grupo: Compras (Admin, Supervisor, Comprador) */}
        <Route element={<RutaProtegida rolesPermitidos={["admin", "supervisor", "comprador"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/supervisor/compras" element={<PaginaCompras />} />
            <Route path="/supervisor/scrap" element={<PaginaScrap />} />
            <Route path="/supervisor/rol-turnos" element={<PaginaRolTurnos />} />
            <Route path="/supervisor/compras/proveedores" element={<PaginaProveedoresTemporales />} />
            <Route path="/supervisor/compras/cotizaciones" element={<PaginaCotizaciones />} />
            <Route path="/supervisor/compras/cotizaciones/:rfqNo" element={<PaginaRespuestasRfq />} />
          </Route>
        </Route>

        {/* Grupo: Operador (operador) */}
        <Route element={<RutaProtegida rolesPermitidos={["operador"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/operador" element={<PanelOperador />} />
            <Route path="/operador/inventario" element={<PaginaInventarioPersonal />} />
            <Route path="/operador/pedidos" element={<PaginaPedidos />} />
            <Route path="/operador/historial" element={<PaginaHistorial />} />
            <Route path="/operador/incidencias" element={<PaginaIncidencias />} />
            <Route path="/operador/tiempo-extra" element={<PaginaTiempoExtra />} />
            <Route path="/operador/equipos" element={<PaginaBasculas />} />
            <Route path="/operador/equipos/:tabla" element={<PaginaBasculas />} />
            <Route path="/operador/equipos/escanear" element={<PaginaEscanearQr />} />
            <Route path="/operador/tiempo-extra/historial" element={<PaginaHistorialTiempoExtra />} />
            <Route path="/operador/auditoria" element={<PaginaAuditoria />} />
            <Route path="/operador/vales-manuales" element={<PaginaValesManuales />} />
            <Route path="/operador/bitacora-vales" element={<PaginaBitacoraVales />} />
          </Route>
        </Route>

        {/* Grupo: AuditorÃƒÂ­a (Todos los roles) */}
        <Route element={<RutaProtegida rolesPermitidos={["admin", "supervisor", "auditor", "auditado", "comprador"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/supervisor/auditoria" element={<PaginaAuditoria />} />

          </Route>
        </Route>

        {/* Grupo: Control de Stock (SOLO Admin y Supervisor) */}
        <Route element={<RutaProtegida rolesPermitidos={["admin", "supervisor"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/supervisor/stock" element={<PaginaStock />} />
            <Route path="/supervisor/empaque" element={<PaginaEmpaque />} />
            <Route path="/supervisor/vales-manuales" element={<PaginaValesManuales />} />
            <Route path="/supervisor/bitacora-vales" element={<PaginaBitacoraVales />} />
          </Route>
        </Route>
        {/* Grupo: Usuarios (SOLO Admin y Auditor) */}
        <Route element={<RutaProtegida rolesPermitidos={["admin", "auditor"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/supervisor/usuarios" element={<PaginaUsuarios />} />
          </Route>
        </Route>

        {/* Grupo: ConfiguraciÃƒÂ³n (SOLO Admin) */}
        <Route element={<RutaProtegida rolesPermitidos={["admin", "supervisor", "operador", "auditor", "comprador"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/supervisor/vacaciones" element={<PaginaVacaciones />} />
            <Route path="/supervisor/entradas" element={<PaginaEntradas />} />
            <Route path="/supervisor/entrada-proveedores" element={<PaginaEntradaProveedores />} />
            <Route path="/supervisor/gin" element={<PaginaGin />} />
            <Route path="/supervisor/responsiva" element={<PaginaResponsiva />} />
            <Route path="/supervisor/uniformes" element={<PaginaUniformes />} />
            <Route path="/supervisor/turno" element={<PaginaTurno />} />
            <Route path="/supervisor/turno-alertas" element={<PaginaTurnoAlertas />} />
          </Route>
        </Route>
        <Route element={<RutaProtegida rolesPermitidos={["admin"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/supervisor/configuracion" element={<PaginaConfiguracion />} />
          </Route>
        </Route>

        {/* Ruta accesible desde el QR escaneado */}
        <Route element={<RutaProtegida rolesPermitidos={["admin", "supervisor", "operador"]} />}>
          <Route element={<PanelLayout />}>
            <Route path="/basculas/scan/:id" element={<PaginaScanBascula />} />
            <Route path="/equipos/:tabla/:tag" element={<PaginaDetalleEquipo />} />
          </Route>
        </Route>

        <Route path="/" element={<RedirigirPorRol />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}