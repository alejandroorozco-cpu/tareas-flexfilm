import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

async function arreglarDia1() {
  console.log("Iniciando corrección del Día 1...");
  
  // Traemos todos los registros para saber qué días faltan
  const { data: todos, error } = await supabase.from('rol_turnos').select('*').order('fecha', { ascending: true });
  if (error) return console.error(error);

  const registrosFaltantes = [];
  const anio = 2026; // Año de los datos
  const meses = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const empleados = ["Armando", "Cesar", "Irving", "Luis", "Oscar"];

  for (const mes of meses) {
    for (const emp of empleados) {
      // Verificamos si existe el registro del día 1 para este mes y empleado
      const fechaDia1 = `${anio}-${String(mes).padStart(2, '0')}-01`;
      const existeDia1 = todos.find(r => r.fecha === fechaDia1 && r.empleado === emp);

      if (!existeDia1) {
        // Si no existe, buscamos el turno del día 2 para replicarlo (o el del último día del mes anterior)
        const fechaDia2 = `${anio}-${String(mes).padStart(2, '0')}-02`;
        const registroDia2 = todos.find(r => r.fecha === fechaDia2 && r.empleado === emp);

        if (registroDia2) {
          registrosFaltantes.push({
            empleado: emp,
            fecha: fechaDia1,
            turno: registroDia2.turno, // Usamos el turno del día 2 como lógica de rotación
            hora_inicio: registroDia2.hora_inicio,
            hora_fin: registroDia2.hora_fin
          });
        }
      }
    }
  }

  if (registrosFaltantes.length === 0) {
    return console.log("✅ No hay días 1 faltantes. Todo está correcto.");
  }

  console.log(`Se encontraron ${registrosFaltantes.length} huecos en el Día 1. Insertando...`);
  
  const { error: insertError } = await supabase.from('rol_turnos').insert(registrosFaltantes);
  
  if (insertError) {
    console.error("❌ Error al insertar:", insertError);
  } else {
    console.log("✅ ¡Días 1 corregidos en la base de datos con éxito!");
  }
}

arreglarDia1();
