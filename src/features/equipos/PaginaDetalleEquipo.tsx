import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  Wrench,
  Hash,
  Calendar,
  User,
  FileText,
  Package,
  Layers,
  Target,
  Pencil,
  Trash2,
  QrCode,
  X,
  CheckCircle2,
  History,
} from "lucide-react";
import { toast } from "sonner";
import type { Equipo, TablaEquipo } from "@/lib/equipos";
import { obtenerEquipoPorTag } from "@/lib/equipos";
import {
  obtenerOverride,
  eliminarEquipo,
  fusionarEquipo,
  type OverrideEquipo,
} from "@/lib/equiposOverrides";
import { ModalEditarEquipo } from "./ModalEditarEquipo";
import { ModalGenerarQrEquipo } from "./ModalGenerarQrEquipo";
import { ModalCalibrarEquipo } from "./ModalCalibrarEquipo";
import { urlOptimizada } from "@/lib/cloudinary";
import { useAuthStore } from "@/store/authStore";

export function PaginaDetalleEquipo() {
  const { tabla, tag } = useParams<{ tabla: string; tag: string }>();
  const navigate = useNavigate();
  const { usuario } = useAuthStore();

  const [equipo, setEquipo] = useState<(Equipo & { _override?: OverrideEquipo }) | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [modalEditar, setModalEditar] = useState(false);
  const [modalQr, setModalQr] = useState(false);
  const [modalCalibrar, setModalCalibrar] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState<string | null>(null);

  const esAdmin = usuario?.rol === "admin";
  const baseUrl = usuario?.rol === "operador" ? "/operador" : "/supervisor";

  async function cargar() {
    if (!tabla || !tag) return;
    setCargando(true);
    setError("");

    try {
      const decodedTag = decodeURIComponent(tag);
      const equipoBase = await obtenerEquipoPorTag(
        tabla as TablaEquipo,
        decodedTag
      );

      if (!equipoBase) {
        setError(`No se encontró el equipo con TAG: ${decodedTag}`);
        return;
      }

      // Cargar override y fusionar
      const override = await obtenerOverride(tabla as TablaEquipo, equipoBase.tag);
      const fusionado = fusionarEquipo(equipoBase, override);
      setEquipo(fusionado);
    } catch (e: any) {
      console.error(e);
      setError("Error al cargar: " + (e.message || "desconocido"));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabla, tag]);

  function volver() {
    if (tabla) {
      navigate(`${baseUrl}/equipos/${tabla}`);
    } else {
      navigate(`${baseUrl}/equipos`);
    }
  }

  async function eliminar() {
    if (!tabla || !equipo || !usuario) return;
    if (
      !confirm(
        `¿Eliminar "${equipo.nombre}"?\n\nPodrás restaurarlo desde la sección de eliminados.`
      )
    )
      return;

    try {
      await eliminarEquipo(tabla as TablaEquipo, equipo.tag, {
        uid: usuario.uid,
        nombre: usuario.nombre,
      });
      toast.success("Equipo eliminado");
      volver();
    } catch (e: any) {
      console.error(e);
      toast.error("Error: " + (e.message || "desconocido"));
    }
  }

  // Cargando
  if (cargando) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh] gap-3 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin" />
        <p className="text-sm">Cargando equipo...</p>
      </div>
    );
  }

  // Error
  if (error || !equipo) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-2xl mx-auto">
        <button
          onClick={volver}
          className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Regresar
        </button>

        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-red-900 mb-2">
            Equipo no encontrado
          </h1>
          <p className="text-sm text-red-700 max-w-md mx-auto">{error}</p>
        </div>
      </div>
    );
  }

  const vencida = esFechaVencida(equipo.fechaProximaVerificacion);
  const tieneQr = !!equipo._override?.qrUrl;

  return (
    <>
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-5">
        {/* Header */}
        <div>
          <button
            onClick={volver}
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand transition mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Regresar
          </button>

          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-start gap-3 flex-1 min-w-0">
              <div className="p-2.5 rounded-xl bg-brand/10 flex-shrink-0">
                <Wrench className="w-7 h-7 text-brand" />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {equipo.nombre}
                </h1>
                <p className="text-sm text-slate-500 font-mono mt-1">
                  {equipo.tag}
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 capitalize">
                    {equipo.tabla}
                  </span>
                  {equipo._override?.editadoEn && (
                    <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">
                      Editado
                    </span>
                  )}
                  {tieneQr && (
                    <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-700">
                      QR generado
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Acciones */}
          <div className="flex flex-wrap gap-2 mt-4">
            {(esAdmin || usuario?.rol === "supervisor") && (
              <button
                onClick={() => setModalCalibrar(true)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold shadow-lg shadow-green-600/20 hover:bg-green-700 transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                Calibrar
              </button>
            )}
            <button
              onClick={() => setModalQr(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-brand hover:text-brand transition"
            >
              <QrCode className="w-4 h-4" />
              {tieneQr ? "Ver QR" : "Generar QR"}
            </button>

            {esAdmin && (
              <>
                <button
                  onClick={() => setModalEditar(true)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition"
                >
                  <Pencil className="w-4 h-4" />
                  Editar
                </button>
                <button
                  onClick={eliminar}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:border-red-300 hover:bg-red-50 hover:text-red-700 transition"
                >
                  <Trash2 className="w-4 h-4" />
                  Eliminar
                </button>
              </>
            )}
          </div>
        </div>

        {/* Estado verificación */}
        <div
          className={
            vencida
              ? "rounded-2xl border-2 p-4 flex items-center gap-3 bg-red-50 border-red-200"
              : "rounded-2xl border-2 p-4 flex items-center gap-3 bg-green-50 border-green-200"
          }
        >
          <Calendar
            className={
              vencida ? "w-8 h-8 text-red-600" : "w-8 h-8 text-green-600"
            }
          />
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide opacity-70">
              Próxima verificación
            </p>
            <p
              className={
                vencida
                  ? "text-xl font-bold text-red-900"
                  : "text-xl font-bold text-green-900"
              }
            >
              {equipo.fechaProximaVerificacion || "—"}
              {vencida && " ⚠️"}
            </p>
          </div>
          <span
            className={
              vencida
                ? "px-3 py-1.5 rounded-full text-xs font-bold bg-red-600 text-white"
                : "px-3 py-1.5 rounded-full text-xs font-bold bg-green-600 text-white"
            }
          >
            {vencida ? "VENCIDA" : "VIGENTE"}
          </span>
        </div>

        {/* Foto del equipo */}
        {equipo._override?.foto && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">
              Foto del equipo
            </h2>
            <img
              src={urlOptimizada(equipo._override.foto, 1200, 900)}
              alt={equipo.nombre}
              className="w-full max-h-96 object-contain rounded-xl cursor-pointer bg-slate-50"
              onClick={() => setFotoAmpliada(equipo._override!.foto!)}
            />
          </div>
        )}

        {/* Datos generales */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Datos generales
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Info label="TAG del equipo" value={equipo.tag} icon={Hash} />
            <Info label="No. Serie" value={equipo.numeroSerie} icon={Package} />
            <Info label="Tipo" value={equipo.tipo} icon={Layers} />
            <Info label="Frecuencia" value={equipo.frecuencia} icon={Calendar} />
          </div>
        </div>

        {/* Certificados */}
        {equipo._override?.certificados && equipo._override.certificados.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Certificados ({equipo._override.certificados.length})
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {equipo._override.certificados.map((url: string, idx: number) => (
                <img
                  key={idx}
                  src={urlOptimizada(url, 400, 400)}
                  alt={`Certificado ${idx + 1}`}
                  className="w-full h-32 object-cover rounded-lg border border-slate-200 cursor-pointer hover:border-brand transition"
                  onClick={() => setFotoAmpliada(url)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Medición */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Medición
          </h2>
          <div className="space-y-3">
            <Info
              label="Alcance de medición"
              value={equipo.alcanceMedicion}
              icon={Target}
            />
            <Info
              label="Exactitud requerida"
              value={equipo.exactitudRequerida}
              icon={Target}
            />
          </div>
        </div>

        {/* Efectos y justificación */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Impacto y justificación
          </h2>
          <div className="space-y-3">
            <Info
              label="Efectos locales"
              value={equipo.efectosLocales}
              icon={AlertCircle}
            />
            <Info
              label="Efectos finales"
              value={equipo.efectosFinales}
              icon={AlertCircle}
            />
            <Info
              label="Justificación de la frecuencia"
              value={equipo.justificacion}
              icon={FileText}
            />
          </div>
        </div>

        {/* Verificación */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Verificación
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Info label="Ejecutante" value={equipo.ejecutante} icon={User} />
            <Info
              label="Fecha de verificación"
              value={equipo.fechaVerificacion}
              icon={Calendar}
            />
            <Info
              label="Fecha próxima verificación"
              value={equipo.fechaProximaVerificacion}
              icon={Calendar}
            />
            <Info label="Referencia" value={equipo.referencia} icon={FileText} />
          </div>
        </div>

        {/* Historial de calibraciones */}
        {equipo._override?.historialCalibraciones &&
          equipo._override.historialCalibraciones.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 flex items-center gap-2">
                <History className="w-4 h-4" />
                Historial de calibraciones ({equipo._override.historialCalibraciones.length})
              </h2>
              <div className="space-y-2">
                {equipo._override.historialCalibraciones
                  .slice()
                  .reverse()
                  .map((reg: any, idx: number) => (
                    <div key={idx} className="border border-slate-200 rounded-lg p-3 text-sm">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="font-semibold text-slate-900">
                          {reg.fecha}
                        </span>
                        <span
                          className={
                            reg.resultado === "aprobado"
                              ? "px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700"
                              : reg.resultado === "condicional"
                              ? "px-2 py-0.5 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-700"
                              : "px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700"
                          }
                        >
                          {reg.resultado}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Técnico: {reg.tecnico || "—"}
                      </p>
                      {reg.notas && (
                        <p className="text-xs text-slate-600 mt-1">{reg.notas}</p>
                      )}
                      {reg.foto && (
                        <img
                          src={urlOptimizada(reg.foto, 200, 200)}
                          alt="Foto calibración"
                          className="mt-2 w-20 h-20 object-cover rounded-lg border border-slate-200 cursor-pointer"
                          onClick={() => setFotoAmpliada(reg.foto)}
                        />
                      )}
                      {reg.certificados && reg.certificados.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2">
                          {reg.certificados.map((url: string, i: number) => (
                            <img
                              key={i}
                              src={urlOptimizada(url, 200, 200)}
                              alt={`Certificado ${i + 1}`}
                              className="w-16 h-16 object-cover rounded border border-slate-200 cursor-pointer"
                              onClick={() => setFotoAmpliada(url)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}

        {/* Footer */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-slate-500 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-slate-700">
            <p className="font-semibold mb-1">Origen de los datos</p>
            <p className="text-slate-600">
              Este equipo proviene del FO-SGI-016 (Excel oficial). Los cambios
              se guardan como override.
            </p>
          </div>
        </div>
      </div>

      {/* Modal foto ampliada */}
      {fotoAmpliada && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setFotoAmpliada(null)}
        >
          <button
            onClick={() => setFotoAmpliada(null)}
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white hover:bg-white/20 transition"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={fotoAmpliada}
            alt="Foto ampliada"
            className="max-w-full max-h-full object-contain"
          />
        </div>
      )}

      {/* Modales */}
      {modalEditar && (
        <ModalEditarEquipo
          equipo={equipo}
          tabla={equipo.tabla}
          onClose={() => setModalEditar(false)}
          onGuardado={cargar}
        />
      )}
      {modalCalibrar && (
        <ModalCalibrarEquipo
          equipo={equipo}
          tabla={equipo.tabla}
          onClose={() => setModalCalibrar(false)}
          onGuardado={cargar}
        />
      )}
      {modalQr && (
        <ModalGenerarQrEquipo
          equipo={equipo}
          tabla={equipo.tabla}
          onClose={() => setModalQr(false)}
          onGuardado={cargar}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------
interface InfoProps {
  label: string;
  value?: string | null;
  icon?: React.ComponentType<{ className?: string }>;
}

function Info({ label, value, icon: Icon }: InfoProps) {
  if (!value || value.trim() === "") {
    return (
      <div>
        <p className="text-xs font-semibold text-slate-500 mb-0.5 flex items-center gap-1.5">
          {Icon && <Icon className="w-3.5 h-3.5" />}
          {label}
        </p>
        <p className="text-sm text-slate-400 italic">—</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 mb-0.5 flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        {label}
      </p>
      <p className="text-sm text-slate-900 whitespace-pre-wrap">{value}</p>
    </div>
  );
}

// ------------------------------------------------------------
function esFechaVencida(fecha: string): boolean {
  if (!fecha) return false;

  const match = fecha.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (match) {
    const dia = parseInt(match[1], 10);
    const mes = parseInt(match[2], 10) - 1;
    const anio = parseInt(match[3], 10);
    return new Date(anio, mes, dia) < new Date();
  }

  const texto = fecha.toUpperCase();
  if (
    texto.includes("DAÑAD") ||
    texto.includes("EXTRAVIAD") ||
    texto.includes("SUSTITUYE")
  ) {
    return true;
  }

  const meses = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  ];
  const mesMatch = fecha.toLowerCase().match(/^(\w+)\s+de\s+(\d{4})$/);
  if (mesMatch) {
    const mesIdx = meses.indexOf(mesMatch[1]);
    const anio = parseInt(mesMatch[2], 10);
    if (mesIdx >= 0) {
      return new Date(anio, mesIdx + 1, 0) < new Date();
    }
  }

  return false;
}