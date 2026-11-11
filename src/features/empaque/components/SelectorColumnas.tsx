// src/features/empaque/components/SelectorColumnas.tsx
import { useState, useEffect } from "react";
import { Settings2, X, Save, GripVertical } from "lucide-react";
import { toast } from "sonner";

interface Props {
  todasLasColumnas: string[];
  columnasVisibles: string[];
  onGuardar: (columnas: string[]) => void;
}

export function SelectorColumnas({ todasLasColumnas, columnasVisibles, onGuardar }: Props) {
  const [abierto, setAbierto] = useState(false);
  
  // Estado local para manejar tanto la selección como el orden
  const [seleccionadas, setSeleccionadas] = useState<string[]>(columnasVisibles);
  const [draggedItem, setDraggedItem] = useState<string | null>(null);

  useEffect(() => {
    // Al abrir, nos aseguramos de tener TODAS las columnas, 
    // poniendo primero las visibles (en su orden) y luego el resto.
    const resto = todasLasColumnas.filter((c) => !columnasVisibles.includes(c));
    setSeleccionadas([...columnasVisibles, ...resto]);
  }, [columnasVisibles, todasLasColumnas, abierto]);

  const toggleColumna = (col: string) => {
    // Al desmarcar, lo mandamos al final de la lista
    if (columnasVisibles.includes(col)) {
      const nuevasVisibles = columnasVisibles.filter((c) => c !== col);
      const resto = todasLasColumnas.filter((c) => !nuevasVisibles.includes(c));
      setSeleccionadas([...nuevasVisibles, ...resto]);
      onGuardar(nuevasVisibles); 
    } else {
      const nuevasVisibles = [...columnasVisibles, col];
      const resto = todasLasColumnas.filter((c) => !nuevasVisibles.includes(c));
      setSeleccionadas([...nuevasVisibles, ...resto]);
      onGuardar(nuevasVisibles);
    }
  };

  const guardar = () => {
    const finales = seleccionadas.filter((c) => columnasVisibles.includes(c));
    if (finales.length === 0) {
      toast.error("Debes seleccionar al menos una columna.");
      return;
    }
    onGuardar(finales);
    setAbierto(false);
    toast.success("Vista actualizada");
  };

  // --- Lógica Drag & Drop ---
  const onDragStart = (e: React.DragEvent, col: string) => {
    setDraggedItem(col);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e: React.DragEvent, col: string) => {
    e.preventDefault(); // Necesario para permitir el drop
    if (!draggedItem || draggedItem === col) return;

    // Reordenar visualmente mientras arrastras
    const nuevoOrden = [...seleccionadas];
    const draggedIdx = nuevoOrden.indexOf(draggedItem);
    const targetIdx = nuevoOrden.indexOf(col);
    
    nuevoOrden.splice(draggedIdx, 1);
    nuevoOrden.splice(targetIdx, 0, draggedItem);
    
    setSeleccionadas(nuevoOrden);
  };

  const onDragEnd = () => {
    setDraggedItem(null);
    // Guardamos el nuevo orden si las movidas están visibles
    const finales = seleccionadas.filter((c) => columnasVisibles.includes(c));
    onGuardar(finales);
  };

  return (
    <>
      <button
        onClick={() => setAbierto(true)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition"
      >
        <Settings2 className="w-4 h-4" /> Columnas
      </button>

      {abierto && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={() => setAbierto(false)}>
          <div
            className="bg-white w-full max-w-sm h-full shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-900">Seleccionar y Ordenar</h2>
              <button onClick={() => setAbierto(false)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              <p className="text-xs text-slate-500 mb-4">
                Arrastra las columnas para cambiar su orden. Las que no estén marcadas no se mostrarán.
              </p>
              {seleccionadas.map((col) => {
                const isChecked = columnasVisibles.includes(col);
                return (
                  <div
                    key={col}
                    draggable
                    onDragStart={(e) => onDragStart(e, col)}
                    onDragOver={(e) => onDragOver(e, col)}
                    onDragEnd={onDragEnd}
                    className={`flex items-center gap-2 p-2 rounded-lg border-2 transition-all ${
                      isChecked ? "border-brand/20 bg-brand/5" : "border-transparent hover:bg-slate-50 opacity-60"
                    }`}
                  >
                    <GripVertical className="w-4 h-4 text-slate-400 cursor-grab active:cursor-grabbing" />
                    
                    <label className="flex items-center gap-2 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleColumna(col)}
                        className="w-4 h-4 text-brand rounded border-slate-300 focus:ring-brand"
                      />
                      <span className="font-mono text-xs">{col}</span>
                    </label>
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={guardar}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark transition"
              >
                <Save className="w-4 h-4" /> Guardar Orden
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}