import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Loader2, AlertCircle, Camera, CheckCircle2 } from "lucide-react";
import { subirDocumento } from "@/lib/cloudinaryDoc";

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxQYLVdvRiDvBlPk9eS9qKtyDVaRwQzlsK1imKr60jcYDA73NlpsDb0I6-0hoffgFe0gg/exec";

export function PaginaVerificacion() {
  const { token } = useParams<{ token: string }>();
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [verificacion, setVerificacion] = useState<any>(null);
  const [item, setItem] = useState<any>(null);
  
  const [cantidad, setCantidad] = useState("");
  const [comentarios, setComentarios] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [exito, setExito] = useState(false);

  useEffect(() => {
    async function cargar() {
      if (!token) return;
      try {
        const { data: verData, error: verError } = await supabase
          .from("verificaciones_stock")
          .select("*")
          .eq("token", token)
          .single();

        if (verError || !verData) {
          setError("Token no válido o expirado.");
          return;
        }

        if (verData.estatus === "verificado") {
          setError("Este material ya fue verificado.");
          return;
        }

        const { data: itemData } = await supabase
          .from("pr_items")
          .select(`*, pr:prs(req_no)`)
          .eq("id", verData.pr_item_id)
          .single();

        // 🔥 Buscamos el stock real directamente por código
        if (itemData) {
          const { data: stockData } = await supabase
            .from("stock_almacen")
            .select("*")
            .ilike("code", itemData.item_code?.trim() || "")
            .single();
          
          if (stockData) {
            itemData.stock_info = stockData;
          }
        }

        setItem(itemData);
        setVerificacion(verData);
      } catch (e: any) {
        setError(e.message);
      } finally {
        setCargando(false);
      }
    }
    cargar();
  }, [token]);

  async function subirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendo(true);
    try {
      const res = await subirDocumento(file, "verificaciones");
      setFoto(res.url);
      toast.success("Foto subida");
    } catch (err: any) {
      toast.error("Error al subir foto: " + err.message);
    } finally {
      setSubiendo(false);
    }
  }

  async function enviarVerificacion() {
    if (!foto) {
      toast.error("Es obligatorio subir una foto del material físico.");
      return;
    }
    if (!cantidad) {
      toast.error("Ingresa la cantidad física real.");
      return;
    }

    setEnviando(true);
    try {
      await supabase
        .from("verificaciones_stock")
        .update({
          estatus: "verificado",
          cantidad_fisica: Number(cantidad),
          comentarios: comentarios,
          fotos_urls: [foto],
          verificado_por: "Almacén",
        })
        .eq("token", token);

      // 🔥 Enviar correo de vuelta al comprador
      const { data: tokenData } = await supabase
        .from("verificaciones_stock")
        .select("*, pr_item:pr_items(*, pr:prs(req_no))")
        .eq("token", token)
        .single();

      if (tokenData && tokenData.pr_item) {
        await fetch(APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({
            accion: "notificarVerificacion",
            datos: {
              item: tokenData.pr_item,
              cantidad_fisica: Number(cantidad),
              foto_url: foto,
              comentarios: comentarios
            }
          })
        });
      }

      setExito(true);
    } catch (e: any) {
      toast.error("Error al guardar: " + e.message);
    } finally {
      setEnviando(false);
    }
  }

  if (cargando) return <div className="p-10 text-center"><Loader2 className="animate-spin inline" /> Cargando...</div>;
  if (error) return <div className="p-10 text-center text-red-500"><AlertCircle className="inline mr-2" />{error}</div>;

  if (exito) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl text-center max-w-md">
          <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-slate-900">¡Verificación completada!</h2>
          <p className="text-slate-600 mt-2">Gracias, Compras ha recibido la evidencia.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 p-4 py-8 flex justify-center">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden">
        
        <div className="bg-[#004b9b] p-6 text-white text-center">
          <h1 className="text-2xl font-bold">Verificación de Stock</h1>
          <p className="text-blue-200 mt-1">Favor de colocar la cantidad real y subir una foto del material.</p>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">PR / Item</p>
            <p className="font-mono text-brand font-bold">{item?.pr?.req_no} - {item?.item_code}</p>
            <p className="text-sm mt-2 font-semibold">{item?.descripcion}</p>
            <p className="text-xs text-slate-600 mt-1">Stock en sistema: <b>{item?.stock_info?.quantity || 0}</b></p>
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">Cantidad Física Real *</label>
            <input
              type="number"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              placeholder="Ej. 150"
              className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30"
            />
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">Foto del material físico *</label>
            {foto ? (
              <div className="relative inline-block">
                <img src={foto} alt="Evidencia" className="w-40 h-40 object-cover rounded-lg border" />
                <button onClick={() => setFoto(null)} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 text-xs">X</button>
              </div>
            ) : (
              <label className="border-2 border-dashed border-slate-300 rounded-xl p-8 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-50">
                {subiendo ? <Loader2 className="animate-spin text-brand" /> : <Camera className="w-8 h-8 text-slate-400 mb-2" />}
                <span className="text-sm font-semibold text-slate-600">Tomar foto o subir archivo</span>
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={subirFoto} disabled={subiendo} />
              </label>
            )}
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">Comentarios (Opcional)</label>
            <textarea
              value={comentarios}
              onChange={(e) => setComentarios(e.target.value)}
              className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand/30"
              placeholder="Ej. El material está dañado, o está en otra ubicación..."
            />
          </div>

          <button
            onClick={enviarVerificacion}
            disabled={enviando}
            className="w-full bg-brand text-white py-3 rounded-xl font-bold hover:bg-brand-dark transition disabled:opacity-50"
          >
            {enviando ? "Guardando..." : "Enviar Verificación"}
          </button>
        </div>
      </div>
    </div>
  );
}




