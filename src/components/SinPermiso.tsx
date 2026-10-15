import { Link } from "react-router-dom";
import { ShieldX } from "lucide-react";

export function SinPermiso() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md text-center">
        <ShieldX className="w-16 h-16 text-red-500 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-slate-900">Sin permiso</h1>
        <p className="text-slate-600 mt-2">
          No tienes acceso a esta sección.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block px-4 py-2 bg-brand text-white rounded-lg"
        >
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
