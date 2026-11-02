import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

const correcciones = [
  // NOVIEMBRE 2026
  { empleado: "Luis", fecha: "2026-11-01", turno: "C", hora_inicio: "23:00", hora_fin: "07:00" },
  { empleado: "Armando", fecha: "2026-11-01", turno: "B", hora_inicio: "15:00", hora_fin: "23:00" },
  { empleado: "Irving", fecha: "2026-11-01", turno: "D", hora_inicio: "-", hora_fin: "-" },
  { empleado: "Cesar", fecha: "2026-11-01", turno: "A", hora_inicio: "07:00", hora_fin: "15:00" },
  { empleado: "Oscar", fecha: "2026-11-01", turno: "A", hora_inicio: "07:00", hora_fin: "15:00" },
  
  // DICIEMBRE 2026 (Por si acaso)
  { empleado: "Luis", fecha: "2026-12-01", turno: "B", hora_inicio: "15:00", hora_fin: "23:00" },
  { empleado: "Armando", fecha: "2026-12-01", turno: "D", hora_inicio: "-", hora_fin: "-" },
  { empleado: "Irving", fecha: "2026-12-01", turno: "A", hora_inicio: "07:00", hora_fin: "15:00" },
  { empleado: "Cesar", fecha: "2026-12-01", turno: "C", hora_inicio: "23:00", hora_fin: "07:00" },
  { empleado: "Oscar", fecha: "2026-12-01", turno: "B", hora_inicio: "15:00", hora_fin: "23:00" }
];

async function corregir() {
  console.log("Corrigiendo días 1 faltantes...");
  
  for (const reg of correcciones) {
    // Primero intentamos actualizar si ya existe (por si el script viejo lo puso en NULL)
    const { data, error } = await supabase
      .from('rol_turnos')
      .update({ turno: reg.turno, hora_inicio: reg.hora_inicio, hora_fin: reg.hora_fin })
      .match({ empleado: reg.empleado, fecha: reg.fecha })
      .select();

    // Si no actualizó nada, significa que no existía, así que lo insertamos
    if (!data || data.length === 0) {
      await supabase.from('rol_turnos').insert(reg);
    }
  }
  
  console.log("✅ Días 1 corregidos exactamente como en tu archivo.");
}

corregir();
