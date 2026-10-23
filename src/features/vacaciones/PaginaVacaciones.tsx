import { useState, useEffect } from "react";
import { CalendarDays, Save, Trash2, Users, Gift } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";

// Tabla oficial LFT (Art. 76) - Días completos por año
function diasPorAnio(anios: number): number {
  if (anios === 1) return 12;
  if (anios === 2) return 14;
  if (anios === 3) return 16;
  if (anios === 4) return 18;
  if (anios === 5) return 20;
  if (anios >= 6 && anios <= 10) return 22;
  if (anios >= 11 && anios <= 15) return 24;
  if (anios >= 16 && anios <= 20) return 26;
  if (anios >= 21 && anios <= 25) return 28;
  if (anios >= 26 && anios <= 30) return 30;
  return 30 + Math.floor((anios - 30) / 5) * 2;
}

type Registro = {
  id: number;
  empleado_nombre: string;
  fecha_ingreso: string;
  dias_actuales: number; // Los días que el empleado ya sabe que tiene
  proximo_aniversario: string;
  user_id: string;
  creado_por: string;
};

export function PaginaVacaciones() {
  const { usuario } = useAuthStore();
  const esAdmin = usuario?.rol === "admin";

  const [registros, setRegistros] = useState<Registro[]>([]);
  const [cargando, setCargando] = useState(false);

  // Estados para el formulario de "Nuevo Empleado"
  const [nombre, setNombre] = useState("");
  const [fechaIngreso, setFechaIngreso] = useState("");
  const [diasActuales, setDiasActuales] = useState<number | "">("");

  const cargarRegistros = async () => {
    if (!usuario) return;
    setCargando(true);
    let query = supabase.from("vacaciones_registros").select("*").order("creado_en", { ascending: true });
    if (!esAdmin) query = query.eq("user_id", usuario.uid);

    const { data, error } = await query;
    if (!error && data) setRegistros(data as Registro[]);
    setCargando(false);
  };

  useEffect(() => {
    cargarRegistros();
  }, [usuario, esAdmin]);

  const handleGuardar = async () => {
    if (!usuario || !nombre || !fechaIngreso || diasActuales === "") return;
    
    // Calcular el próximo aniversario (el próximo año que cumple)
    const ingreso = new Date(fechaIngreso);
    const hoy = new Date();
    const proximoAnio = new Date(hoy.getFullYear(), ingreso.getMonth(), ingreso.getDate());
    if (proximoAnio < hoy) proximoAnio.setFullYear(proximoAnio.getFullYear() + 1);

    const { error } = await supabase.from("vacaciones_registros").insert({
      empleado_nombre: nombre,
      fecha_ingreso: fechaIngreso,
      dias_actuales: Number(diasActuales),
      proximo_aniversario: proximoAnio.toISOString().split("T")[0],
      user_id: usuario.uid,
      creado_por: usuario.email,
    });

    if (!error) {
      setNombre(""); setFechaIngreso(""); setDiasActuales(""); cargarRegistros();
    } else {
      alert("Error al guardar: " + error.message);
    }
  };

  const handleEliminar = async (id: number) => {
    if (!confirm("¿Eliminar este registro?")) return;
    await supabase.from("vacaciones_registros").delete().eq("id", id);
    cargarRegistros();
  };

  // FUNCIÓN CLAVE: Revisa si ya pasó su aniversario y suma los días
  const handleSumarAnio = async (r: Registro) => {
    const hoy = new Date();
    const ingreso = new Date(r.fecha_ingreso);
    
    // Años de antigüedad que cumple en su próximo aniversario
    let aniosAntiguedad = hoy.getFullYear() - ingreso.getFullYear();
    
    // Días que le tocan por ese año cumplido
    const nuevosDias = diasPorAnio(aniosAntiguedad);
    
    // Actualizamos el saldo sumando los nuevos días
    const nuevoSaldo = r.dias_actuales + nuevosDias;

    // Movemos su aniversario al próximo año
    const nuevoAniversario = new Date(r.proximo_aniversario);
    nuevoAniversario.setFullYear(nuevoAniversario.getFullYear() + 1);

    const { error } = await supabase.from("vacaciones_registros").update({
      dias_actuales: nuevoSaldo,
      proximo_aniversario: nuevoAniversario.toISOString().split("T")[0]
    }).eq("id", r.id);

    if (!error) {
      alert(`✅ Se sumaron ${nuevosDias} días a ${r.empleado_nombre}. Nuevo saldo: ${nuevoSaldo} días.`);
      cargarRegistros();
    }
  };

  return (
    <div className="p-8 max-w-5xl">
      <div className="flex items-center gap-3 mb-6">
        <CalendarDays className="w-8 h-8 text-blue-600" />
        <h1 className="text-3xl font-bold">Control de Vacaciones</h1>
      </div>

      <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 mb-8">
        <h2 className="text-lg font-semibold mb-4">Registrar / Actualizar Días</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium mb-1">Nombre del Empleado</label>
            <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Jazziel" className="w-full p-2 border rounded-md" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Fecha de Ingreso</label>
            <input type="date" value={fechaIngreso} onChange={(e) => setFechaIngreso(e.target.value)} className="w-full p-2 border rounded-md" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Días que tiene actualmente</label>
            <input type="number" value={diasActuales} onChange={(e) => setDiasActuales(e.target.value === "" ? "" : Number(e.target.value))} placeholder="Ej. 9" className="w-full p-2 border rounded-md" />
          </div>
        </div>
        <button onClick={handleGuardar} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">
          <Save className="w-4 h-4" /> Guardar Registro
        </button>
      </div>

      <div>
        <h2 className="text-xl font-semibold mb-3 flex items-center gap-2">
          {esAdmin ? <><Users className="w-5 h-5"/> Todo el equipo</> : "Mi contador de vacaciones"}
        </h2>
        
        {cargando ? <p className="text-slate-500">Cargando...</p> : (
          <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden text-left">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-3">Empleado</th>
                <th className="p-3">Ingreso</th>
                <th className="p-3 text-center">Días Actuales</th>
                <th className="p-3">Próximo Aniversario</th>
                <th className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {registros.map((r) => {
                // Verificamos si ya llegó su aniversario
                const hoy = new Date();
                const prox = new Date(r.proximo_aniversario);
                const yaCumplio = hoy >= prox;

                return (
                  <tr key={r.id} className="border-t border-slate-200">
                    <td className="p-3 font-medium">{r.empleado_nombre}</td>
                    <td className="p-3 text-slate-500">{r.fecha_ingreso}</td>
                    <td className="p-3 text-center">
                      <span className="bg-green-100 text-green-800 font-bold px-3 py-1 rounded-full text-base">
                        {r.dias_actuales}
                      </span>
                    </td>
                    <td className="p-3">
                      {r.proximo_aniversario}
                      {yaCumplio && <span className="ml-2 text-xs text-red-600 font-bold">¡Ya cumplió!</span>}
                    </td>
                    <td className="p-3 flex gap-2">
                      {(esAdmin || r.user_id === usuario?.uid) && (
                        <>
                          {yaCumplio && (
                            <button onClick={() => handleSumarAnio(r)} className="flex items-center gap-1 text-xs bg-purple-600 text-white px-2 py-1 rounded hover:bg-purple-700" title="Sumar días por año cumplido">
                              <Gift className="w-3 h-3" /> Sumar Año
                            </button>
                          )}
                          <button onClick={() => handleEliminar(r.id)} className="text-red-600 hover:text-red-800">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}