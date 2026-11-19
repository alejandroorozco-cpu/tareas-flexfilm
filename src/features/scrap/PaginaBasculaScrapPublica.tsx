import { useState, useEffect } from "react";
import { Scale, Plus, Trash2, Camera, CheckCircle2, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { Consignatario } from "./types";
import { listarConsignatarios, crearTicketsBasculaLote } from "./services/scrapService";

interface TicketItemForm {
  id_temp: string;
  ticket_no: string;
  peso_neto: string;
  peso_bruto: string;
  archivo: File | null;
  preview: string;
}

function crearTicketVacio(): TicketItemForm {
  return {
    id_temp: String(Date.now() + Math.random()),
    ticket_no: "",
    peso_neto: "",
    peso_bruto: "",
    archivo: null,
    preview: "",
  };
}

async function comprimirImagen(file: File): Promise<Blob> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.src = ev.target?.result as string;
      img.onload = () => {
        const MAX = 1200;
        let w = img.width;
        let h = img.height;
        if (w > MAX || h > MAX) {
          if (w > h) {
            h = Math.round((h * MAX) / w);
            w = MAX;
          } else {
            w = Math.round((w * MAX) / h);
            h = MAX;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.78);
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

async function subirFotoCloudinary(file: File, ticketNo: string): Promise<string> {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

  if (!cloudName || !uploadPreset) {
    throw new Error("Falta configuración de Cloudinary en el sistema");
  }

  const optimizada = await comprimirImagen(file);
  const formData = new FormData();
  formData.append("file", optimizada, `ticket_${ticketNo}.jpg`);
  formData.append("upload_preset", uploadPreset);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error("No se pudo subir la foto del ticket " + ticketNo);
  const data = await res.json();
  return data.secure_url;
}

export function PaginaBasculaScrapPublica() {
  const [consignatarios, setConsignatarios] = useState<Consignatario[]>([]);
  const [proveedor, setProveedor] = useState("Residuos Industriales Mexicanos SA de CV");
  const [proveedorOtro, setProveedorOtro] = useState("");
  const [placas, setPlacas] = useState("");
  const [cajaNo, setCajaNo] = useState("");
  const [conductor, setConductor] = useState("");
  const [observaciones, setObservaciones] = useState("");

  const [tickets, setTickets] = useState<TicketItemForm[]>([crearTicketVacio()]);
  const [enviando, setEnviando] = useState(false);
  const [enviadoOk, setEnviadoOk] = useState(false);

  useEffect(() => {
    listarConsignatarios()
      .then((lista) => {
        setConsignatarios(lista);
        if (lista.length > 0) setProveedor(lista[0].nombre);
      })
      .catch(() => {});
  }, []);

  const actualizarTicket = (idx: number, campo: keyof TicketItemForm, valor: any) => {
    setTickets((prev) => {
      const copia = [...prev];
      copia[idx] = { ...copia[idx], [campo]: valor };
      return copia;
    });
  };

  const handleFoto = (idx: number, file: File | null) => {
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setTickets((prev) => {
      const copia = [...prev];
      copia[idx] = { ...copia[idx], archivo: file, preview };
      return copia;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const proveedorFinal = proveedor === "__OTRO__" ? proveedorOtro.trim() : proveedor.trim();

    if (!proveedorFinal) {
      toast.error("Selecciona o escribe el proveedor");
      return;
    }
    if (!placas.trim()) {
      toast.error("Ingresa las placas de la unidad");
      return;
    }

    for (let i = 0; i < tickets.length; i++) {
      const t = tickets[i];
      if (!t.ticket_no.trim()) {
        toast.error(`Falta el número de ticket en la fila ${i + 1}`);
        return;
      }
      const neto = Number(t.peso_neto);
      const bruto = Number(t.peso_bruto);
      if (!neto || neto <= 0 || !bruto || bruto < neto) {
        toast.error(`Revisa los pesos Neto y Bruto del ticket #${t.ticket_no}`);
        return;
      }
      if (!t.archivo) {
        toast.error(`Adjunta la foto del ticket #${t.ticket_no}`);
        return;
      }
    }

    setEnviando(true);
    try {
      const loteViaje = `VIAJE-${Date.now()}`;
      const fechaHoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

      const registrosParaGuardar = [];
      for (const t of tickets) {
        const fotoUrl = await subirFotoCloudinary(t.archivo!, t.ticket_no.trim());
        registrosParaGuardar.push({
          lote_viaje: loteViaje,
          fecha_pesaje: fechaHoy,
          consignatario_nombre: proveedorFinal,
          placas_caja: placas.trim().toUpperCase(),
          caja_no: cajaNo.trim().toUpperCase() || null,
          conductor: conductor.trim().toUpperCase() || null,
          ticket_no: t.ticket_no.trim().toUpperCase(),
          peso_neto: Number(t.peso_neto),
          peso_bruto: Number(t.peso_bruto),
          foto_url: fotoUrl,
          observaciones: observaciones.trim() || null,
        });
      }

      await crearTicketsBasculaLote(registrosParaGuardar);
      setEnviadoOk(true);
      toast.success("✅ Tickets y evidencias enviados correctamente");
    } catch (e: any) {
      toast.error("Error al enviar: " + e.message);
    } finally {
      setEnviando(false);
    }
  };

  if (enviadoOk) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center space-y-4">
          <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900">¡Tickets Registrados!</h1>
          <p className="text-sm text-slate-600">
            Se enviaron <b>{tickets.length} ticket(s)</b> con sus fotos y pesos al sistema de Scrap de FlexFilm.
          </p>
          <button
            type="button"
            onClick={() => {
              setTickets([crearTicketVacio()]);
              setPlacas("");
              setCajaNo("");
              setObservaciones("");
              setEnviadoOk(false);
            }}
            className="w-full py-3 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800"
          >
            Registrar Otro Viaje / Ticket
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-3 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-md flex items-center gap-3">
          <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-xl">
            <Scale className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold">Portal de Báscula — Scrap FlexFilm</h1>
            <p className="text-xs text-slate-300">Sube la foto del ticket y captura peso neto y bruto (puedes agregar varios tickets del mismo viaje).</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* DATOS DEL VIAJE / PROVEEDOR */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase text-slate-400 tracking-wider">1. Datos de la Unidad y Proveedor</h2>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Proveedor / Consignatario *</label>
              <select
                value={proveedor}
                onChange={(e) => setProveedor(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white"
              >
                {consignatarios.map((c) => (
                  <option key={c.id} value={c.nombre}>
                    {c.nombre}
                  </option>
                ))}
                {consignatarios.length === 0 && (
                  <option value="Residuos Industriales Mexicanos SA de CV">Residuos Industriales Mexicanos SA de CV</option>
                )}
                <option value="__OTRO__">Otro proveedor...</option>
              </select>
              {proveedor === "__OTRO__" && (
                <input
                  type="text"
                  value={proveedorOtro}
                  onChange={(e) => setProveedorOtro(e.target.value)}
                  placeholder="Escribe el nombre del proveedor"
                  className="mt-2 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Placas *</label>
                <input
                  type="text"
                  value={placas}
                  onChange={(e) => setPlacas(e.target.value.toUpperCase())}
                  placeholder="Ej. 2WP009A"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">No. Caja (opcional)</label>
                <input
                  type="text"
                  value={cajaNo}
                  onChange={(e) => setCajaNo(e.target.value.toUpperCase())}
                  placeholder="Ej. 1"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Chofer (opcional)</label>
                <input
                  type="text"
                  value={conductor}
                  onChange={(e) => setConductor(e.target.value.toUpperCase())}
                  placeholder="Nombre del chofer"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase"
                />
              </div>
            </div>
          </div>

          {/* LISTA DE TICKETS */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase text-slate-500 tracking-wider">
                2. Tickets de Báscula ({tickets.length})
              </h2>
              <button
                type="button"
                onClick={() => setTickets((prev) => [...prev, crearTicketVacio()])}
                className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" /> Agregar Otro Ticket
              </button>
            </div>

            {tickets.map((t, idx) => (
              <div key={t.id_temp} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-extrabold text-blue-700 uppercase">Ticket #{idx + 1}</span>
                  {tickets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setTickets((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg text-xs flex items-center gap-1"
                    >
                      <Trash2 className="w-4 h-4" /> Quitar
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">No. de Ticket *</label>
                    <input
                      type="text"
                      value={t.ticket_no}
                      onChange={(e) => actualizarTicket(idx, "ticket_no", e.target.value.toUpperCase())}
                      placeholder="Ej. 45890"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Peso Neto (Kg) *</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={t.peso_neto}
                      onChange={(e) => actualizarTicket(idx, "peso_neto", e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold text-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Peso Bruto (Kg) *</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={t.peso_bruto}
                      onChange={(e) => actualizarTicket(idx, "peso_bruto", e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Foto Evidencia del Ticket *</label>
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:border-emerald-500 hover:bg-emerald-50/30 transition">
                    {t.preview ? (
                      <div className="flex items-center gap-3 w-full">
                        <img src={t.preview} alt="Ticket" className="w-16 h-16 object-cover rounded-lg border" />
                        <div className="text-xs text-emerald-700 font-bold flex-1">
                          ✅ Foto lista ({t.archivo?.name}) — Toca para cambiar
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-600 text-sm font-semibold">
                        <Camera className="w-5 h-5 text-emerald-600" />
                        <span>Tomar foto o seleccionar imagen del ticket</span>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => handleFoto(idx, e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <label className="block text-xs font-bold text-slate-700 mb-1">Observaciones (opcional)</label>
            <input
              type="text"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Alguna nota sobre el pesaje..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>

          <button
            type="submit"
            disabled={enviando}
            className="w-full py-4 bg-emerald-600 text-white font-extrabold text-base rounded-2xl shadow-lg hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {enviando ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" /> Subiendo fotos y guardando...
              </>
            ) : (
              <>
                <Upload className="w-5 h-5" /> Enviar {tickets.length} Ticket(s) al Sistema
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}