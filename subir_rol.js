import fs from 'fs';
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

const TURNOS_HORAS = {
  A: { inicio: '07:00', fin: '15:00' },
  B: { inicio: '15:00', fin: '23:00' },
  C: { inicio: '23:00', fin: '07:00' },
  D: { inicio: '-', fin: '-' }
};

async function subirDatos() {
  console.log("Leyendo archivo CSV...");
  const content = fs.readFileSync('rol_turnos.csv', 'utf-8');
  const lineas = content.split('\n');
  
  const registros = [];
  let anio = 2026;
  let mesActual = 0;
  
  const meses = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
  const empleados = ["LUIS", "ARMANDO", "IRVING", "CESAR", "OSCAR"];

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i].trim();
    if (!linea) continue;

    const mesIdx = meses.findIndex(m => linea.startsWith(m));
    if (mesIdx !== -1) {
      mesActual = mesIdx + 1;
      continue;
    }

    const primeraCelda = linea.split(',')[0].toUpperCase();
    if (empleados.includes(primeraCelda)) {
      const celdas = linea.split(',');
      const nombre = celdas[0].charAt(0) + celdas[0].slice(1).toLowerCase();
      
      for (let dia = 1; dia <= 31; dia++) {
        const turnoLetra = celdas[dia] ? celdas[dia].trim().toUpperCase() : '';
        
        if (['A', 'B', 'C', 'D'].includes(turnoLetra)) {
          const fechaStr = `${anio}-${String(mesActual).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
          const fechaObj = new Date(fechaStr);
          
          if (fechaObj.getMonth() + 1 === mesActual) {
            registros.push({
              empleado: nombre,
              fecha: fechaStr,
              turno: turnoLetra,
              hora_inicio: TURNOS_HORAS[turnoLetra].inicio,
              hora_fin: TURNOS_HORAS[turnoLetra].fin
            });
          }
        }
      }
    }
  }

  console.log(`Se encontraron ${registros.length} registros para subir.`);
  console.log("Limpiando tabla actual...");
  const { error: deleteError } = await supabase.from('rol_turnos').delete().neq('id', 0);
  if (deleteError) console.log("Nota al limpiar:", deleteError.message);

  console.log("Subiendo a Supabase (esto puede tardar un momento)...");
  const { error } = await supabase.from('rol_turnos').insert(registros);

  if (error) {
    console.error("❌ Error al subir:", error);
  } else {
    console.log("✅ ¡Datos subidos con éxito! Recarga la página.");
  }
}

subirDatos();
