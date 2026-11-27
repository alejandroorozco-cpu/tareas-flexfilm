import { useEffect, useMemo, useState } from "react";
import { X, Search, ShieldCheck, RotateCcw, Database } from "lucide-react";
import { usePermisosModuloStore } from "@/store/permisosModuloStore";
import type { NivelPermiso } from "@/config/modulos";

interface Props {
  abierto: boolean;
  x: number;
  y: number;
  moduloKey: string;
  moduloLabel: string;
  onCerrar: () => void;
}

type OpcionNivel = NivelPermiso | "default";

const OPCIONES_NIVEL: Array<{ valor: OpcionNivel; etiqueta: string }> = [
  { valor: "default", etiqueta: "Actual (sin cambio)" },
  { valor: "lectura", etiqueta: "Lectura" },
  { valor: "consulta", etiqueta: "Consulta" },
  { valor: "modificación", etiqueta: "Modificación" },
  { valor: "none", etiqueta: "Sin acceso" },
];

export function MenuPermisosModulo({
  abierto,
  x,
  y,
  moduloKey,
  moduloLabel,
  onCerrar,
}: Props) {
  const {
    usuariosFirebase,
    cargandoUsuarios,
    overrides,
    cargarUsuariosFirebase,
    setPermisoUsuarioModulo,
  } = usePermisosModuloStore();

  const [busqueda, setBusqueda] = useState("");
  const [sincronizarFirestore, setSincronizarFirestore] = useState(false);
  const [guardandoUid, setGuardandoUid] = useState<string | null>(null);

  useEffect(() => {
    if (abierto && usuariosFirebase.length === 0) {
      void cargarUsuariosFirebase();
    }
  }, [abierto, usuariosFirebase.length, cargarUsuariosFirebase]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return usuariosFirebase;
    return usuariosFirebase.filter((u) =>
      `${u.nombre} ${u.email} ${u.rol} ${u.departamento || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [usuariosFirebase, busqueda]);

  if (!abierto) return null;

  const left = Math.min(Math.max(12, x), window.innerWidth - 420);
  const top = Math.min(Math.max(12, y), window.innerHeight - 480);

  const manejarCambio = async (uid: string, seleccion: OpcionNivel) => {
    setGuardandoUid(uid);
    try {
      const nivel = seleccion === "default" ? null : seleccion;
      await setPermisoUsuarioModulo(uid, moduloKey, nivel, sincronizarFirestore);
    } finally {
      setGuardandoUid(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90]"
      onClick={onCerrar}
      onContextMenu={(e) => {
        e.preventDefault();
        onCerrar();
      }}
    >
      <div
        style={{ left: `${left}px`, top: `${top}px` }}
        onClick={(e) => e.stopPropagation()}
        className="fixed w-[400px] max-w-[94vw] max-h-[460px] bg-slate-900 text-slate-100 border border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-amber-400 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Permisos por módulo
            </div>
            <div className="text-sm font-bold text-white truncate">
              {moduloLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 py-2 border-b border-slate-800 space-y-2 bg-slate-950/40">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar persona o rol..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-800 text-white placeholder-slate-400 rounded-lg border border-slate-700 focus:outline-none focus:border-blue-500"
            />
          </div>

          <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer select-none">
            <span className="inline-flex items-center gap-1.5">
              <Database className="w-3 h-3 text-blue-400" />
              Guardar también en Firestore (users)
            </span>
            <input
              type="checkbox"
              checked={sincronizarFirestore}
              onChange={(e) => setSincronizarFirestore(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800"
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80 px-2 py-1">
          {cargandoUsuarios ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Cargando personas desde Firebase...
            </div>
          ) : filtrados.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No se encontraron personas.
            </div>
          ) : (
            filtrados.map((persona) => {
              const valorOverride = overrides[persona.uid]?.[moduloKey];
              const actual: OpcionNivel = valorOverride ? valorOverride : "default";
              return (
                <div
                  key={persona.uid}
                  className="py-2 px-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">
                      {persona.nombre}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {persona.rol || "sin rol"}
                      {persona.departamento ? ` · ${persona.departamento}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <select
                      disabled={guardandoUid === persona.uid}
                      value={actual}
                      onChange={(e) =>
                        void manejarCambio(
                          persona.uid,
                          e.target.value as OpcionNivel
                        )
                      }
                      className="bg-slate-800 text-slate-100 border border-slate-700 rounded-md px-2 py-1 text-[11px] focus:outline-none focus:border-blue-500"
                    >
                      {OPCIONES_NIVEL.map((op) => (
                        <option key={op.valor} value={op.valor}>
                          {op.etiqueta}
                        </option>
                      ))}
                    </select>

                    {actual !== "default" && (
                      <button
                        type="button"
                        disabled={guardandoUid === persona.uid}
                        onClick={() => void manejarCambio(persona.uid, "default")}
                        className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
                        title="Dejar como está por defecto"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}