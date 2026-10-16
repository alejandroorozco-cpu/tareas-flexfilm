import { useState } from "react";
import { toast } from "sonner";
import {
  Save,
  Loader2,
  Plus,
  Trash2,
  MapPin,
  RefreshCw,
  AlertCircle,
  X,
} from "lucide-react";
import { SubirFoto } from "@/components/SubirFoto";
import { SelectConNuevo } from "@/components/SelectConNuevo";
import { useCatalogos } from "@/hooks/useCatalogos";
import { activarBascula, actualizarBascula, obtenerBascula } from "@/lib/basculas";
import type { Bascula, GpsBascula, ResultadoCalibracion } from "@/types";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";

interface Props {
  id: string;
  modo: "crear" | "editar";
  basculaExistente?: Bascula | null;
  onGuardado: () => void;
  onCancelar?: () => void;
}

interface FormState {
  nombre: string;
  linea: string;
  area: string;
  marca: string;
  modelo: string;
  numeroSerie: string;
  fechaCalibracion: string;
  proximaCalibracion: string;
  tecnico: string;
  resultado: ResultadoCalibracion;
  notas: string;
  fotoBascula: string | null;
  certificados: string[];
}

const HOY = new Date().toISOString().split("T")[0];

export function FormularioCalibracion({
  id,
  modo,
  basculaExistente,
  onGuardado,
  onCancelar,
}: Props) {
  const { usuario } = useAuthStore();
  const { catalogos } = useCatalogos();

  const [form, setForm] = useState<FormState>({
    nombre: basculaExistente?.nombre ?? "",
    linea: (basculaExistente as any)?.linea ?? "",
    area: (basculaExistente as any)?.area ?? "",
    marca: basculaExistente?.marca ?? "",
    modelo: basculaExistente?.modelo ?? "",
    numeroSerie: basculaExistente?.numeroSerie ?? "",
    fechaCalibracion: basculaExistente?.fechaCalibracion ?? HOY,
    proximaCalibracion: basculaExistente?.proximaCalibracion ?? "",
    tecnico: basculaExistente?.tecnico ?? usuario?.nombre ?? "",
    resultado: basculaExistente?.resultado ?? "aprobado",
    notas: basculaExistente?.notas ?? "",
    fotoBascula: basculaExistente?.fotoBascula ?? null,
    certificados: basculaExistente?.certificados ?? [],
  });

  const [guardando, setGuardando] = useState(false);
  const [capturandoGps, setCapturandoGps] = useState(false);
  const [gps, setGps] = useState<GpsBascula | null>(
    basculaExistente?.gps ?? null
  );
  const [nuevoCertificado, setNuevoCertificado] = useState<string | null>(null);
  const [errorGps, setErrorGps] = useState("");

  const lineas = (catalogos as any)?.lineas ?? [];
  const departamentos = (catalogos as any)?.departamentos ?? [];

  function set<K extends keyof FormState>(campo: K, valor: FormState[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  // ─── Capturar GPS ───
  async function capturarGps() {
    if (!navigator.geolocation) {
      setErrorGps("Tu dispositivo no soporta GPS");
      return;
    }
    setCapturandoGps(true);
    setErrorGps("");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          precision: pos.coords.accuracy,
          capturadoEn: Date.now(),
        });
        setCapturandoGps(false);
        toast.success("Ubicación capturada");
      },
      (err) => {
        setCapturandoGps(false);
        setErrorGps(
          err.code === err.PERMISSION_DENIED
            ? "Permiso de ubicación denegado"
            : "No se pudo obtener la ubicación"
        );
        toast.error("Error de GPS: " + err.message);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  // ─── Agregar certificado ───
  function agregarCertificado() {
    if (!nuevoCertificado) {
      toast.error("Sube primero una imagen");
      return;
    }
    set("certificados", [...form.certificados, nuevoCertificado]);
    setNuevoCertificado(null);
  }

  function quitarCertificado(idx: number) {
    set("certificados", form.certificados.filter((_, i) => i !== idx));
  }

  // ─── Guardar ───
  async function guardar() {
    if (!usuario) return;

    // Validaciones
    if (!form.linea.trim()) {
      toast.error("Falta la línea");
      return;
    }
    if (!form.area.trim()) {
      toast.error("Falta el área");
      return;
    }
    if (!form.fotoBascula) {
      toast.error("La foto de la báscula es obligatoria");
      return;
    }
    if (!gps) {
      toast.error("Captura la ubicación GPS antes de guardar");
      return;
    }

    setGuardando(true);
    try {
      // Construir objeto SIN campos undefined (Firestore no los acepta)
      const datos: any = {
        nombre: form.nombre.trim() || id,
        fechaCalibracion: form.fechaCalibracion || "",
        resultado: form.resultado,
        fotoBascula: form.fotoBascula,
        certificados: form.certificados, // siempre array (aunque vacío)
        gps,
        linea: form.linea,
        area: form.area,
      };

      // Solo agregar campos opcionales si tienen valor
      if (form.marca.trim()) datos.marca = form.marca.trim();
      if (form.modelo.trim()) datos.modelo = form.modelo.trim();
      if (form.numeroSerie.trim()) datos.numeroSerie = form.numeroSerie.trim();
      if (form.proximaCalibracion) datos.proximaCalibracion = form.proximaCalibracion;
      if (form.tecnico.trim()) datos.tecnico = form.tecnico.trim();
      if (form.notas.trim()) datos.notas = form.notas.trim();

      if (modo === "crear") {
        await activarBascula(id, datos as any, {
          uid: usuario.uid,
          nombre: usuario.nombre,
        });
        toast.success(`${id} calibrada correctamente`);
      } else {
        // Editar: guardar en historial si cambia la fecha
        const fechaCambio =
          basculaExistente?.fechaCalibracion !== form.fechaCalibracion;
        await actualizarBascula(
          id,
          datos as any,
          { uid: usuario.uid, nombre: usuario.nombre },
          fechaCambio
        );
        toast.success(`${id} actualizada`);
      }

      onGuardado();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Datos principales */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Datos de la báscula
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Campo
            label="Nombre"
            value={form.nombre}
            onChange={(v) => set("nombre", v)}
            placeholder={`Ej: Báscula Andén 1 (por defecto: ${id})`}
            span2
          />

          <SelectConNuevo
            label="Línea *"
            valor={form.linea}
            onChange={(v) => set("linea", v)}
            opciones={lineas}
            tipo="lineas"
            placeholder="Selecciona o crea"
          />

          <SelectConNuevo
            label="Área *"
            valor={form.area}
            onChange={(v) => set("area", v)}
            opciones={departamentos}
            tipo="departamentos"
            placeholder="Selecciona o crea"
          />

          <Campo label="Marca" value={form.marca} onChange={(v) => set("marca", v)} />
          <Campo label="Modelo" value={form.modelo} onChange={(v) => set("modelo", v)} />
          <Campo label="No. Serie" value={form.numeroSerie} onChange={(v) => set("numeroSerie", v)} span2 />
        </div>
      </div>

      {/* Calibración */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Calibración
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Campo
            label="Fecha de calibración"
            type="date"
            value={form.fechaCalibracion}
            onChange={(v) => set("fechaCalibracion", v)}
          />
          <Campo
            label="Próxima calibración"
            type="date"
            value={form.proximaCalibracion}
            onChange={(v) => set("proximaCalibracion", v)}
          />
          <Campo label="Técnico" value={form.tecnico} onChange={(v) => set("tecnico", v)} />
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Resultado
            </label>
            <select
              value={form.resultado}
              onChange={(e) => set("resultado", e.target.value as ResultadoCalibracion)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              <option value="aprobado">Aprobado</option>
              <option value="condicional">Condicional</option>
              <option value="rechazado">Rechazado</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Notas / Observaciones
          </label>
          <textarea
            rows={3}
            value={form.notas}
            onChange={(e) => set("notas", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30 resize-none"
            placeholder="Observaciones adicionales..."
          />
        </div>
      </div>

      {/* Foto báscula */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Foto de la báscula *
        </h2>
        <SubirFoto
          valor={form.fotoBascula}
          onChange={(url) => {
            set("fotoBascula", url);
            // Auto-capturar GPS al subir foto (si aún no hay)
            if (url && !gps) capturarGps();
          }}
          carpeta="basculas"
          label="Foto"
        />
      </div>

      {/* GPS */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Ubicación GPS *
        </h2>

        {gps ? (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-2">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-green-900">
                  Ubicación capturada
                </p>
                <p className="text-xs text-green-700 font-mono mt-1">
                  {gps.lat.toFixed(6)}, {gps.lng.toFixed(6)}
                </p>
                {gps.precision && (
                  <p className="text-xs text-green-600 mt-0.5">
                    Precisión: ±{Math.round(gps.precision)} m
                  </p>
                )}
                <a
                  href={`https://www.google.com/maps?q=${gps.lat},${gps.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-green-700 underline mt-1 inline-block"
                >
                  Ver en Google Maps
                </a>
              </div>
              <button
                type="button"
                onClick={capturarGps}
                className="p-2 rounded-lg text-green-600 hover:bg-green-100 transition"
                title="Volver a capturar"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={capturarGps}
            disabled={capturandoGps}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-dashed border-slate-300 text-slate-600 font-semibold hover:border-brand hover:text-brand hover:bg-brand/5 transition disabled:opacity-50"
          >
            {capturandoGps ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Capturando ubicación...
              </>
            ) : (
              <>
                <MapPin className="w-5 h-5" />
                Capturar ubicación GPS
              </>
            )}
          </button>
        )}

        {errorGps && (
          <div className="flex items-start gap-2 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{errorGps}</span>
          </div>
        )}
      </div>

      {/* Certificados */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Certificados ({form.certificados.length})
        </h2>

        {form.certificados.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {form.certificados.map((url, idx) => (
              <div key={idx} className="relative group">
                <img
                  src={url}
                  alt={`Certificado ${idx + 1}`}
                  className="w-full h-24 object-cover rounded-lg border border-slate-200 cursor-pointer"
                  onClick={() => window.open(url, "_blank")}
                />
                <button
                  type="button"
                  onClick={() => quitarCertificado(idx)}
                  className="absolute top-1 right-1 p-1 rounded-lg bg-red-500 text-white opacity-0 group-hover:opacity-100 transition"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {nuevoCertificado ? (
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <img
                src={nuevoCertificado}
                alt="Nuevo certificado"
                className="w-24 h-24 object-cover rounded-lg border border-slate-200"
              />
            </div>
            <button
              type="button"
              onClick={agregarCertificado}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition"
            >
              <Plus className="w-4 h-4" />
              Agregar
            </button>
            <button
              type="button"
              onClick={() => setNuevoCertificado(null)}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <SubirFoto
            valor={null}
            onChange={(url) => url && setNuevoCertificado(url)}
            carpeta="basculas/certificados"
            label="Subir certificado"
          />
        )}
      </div>

      {/* Botones */}
      <div className="flex flex-wrap gap-2 sticky bottom-4">
        {onCancelar && (
          <button
            type="button"
            onClick={onCancelar}
            className="px-4 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold hover:border-slate-300 transition"
          >
            Cancelar
          </button>
        )}
        <button
          type="button"
          onClick={guardar}
          disabled={guardando}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand text-white font-semibold shadow-lg shadow-brand/20 hover:bg-brand-dark transition disabled:opacity-50"
        >
          {guardando ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Save className="w-5 h-5" />
          )}
          {modo === "crear" ? "Guardar calibración" : "Guardar cambios"}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
interface CampoProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  span2?: boolean;
}

function Campo({ label, value, onChange, type = "text", placeholder, span2 }: CampoProps) {
  return (
    <div className={span2 ? "md:col-span-2" : ""}>
      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand/30"
      />
    </div>
  );
}