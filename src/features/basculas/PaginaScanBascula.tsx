// Placeholder — se implementa en la siguiente fase
import { useParams } from "react-router-dom";

export function PaginaScanBascula() {
  const { id } = useParams();
  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold text-slate-900">Báscula {id}</h1>
      <p className="text-slate-500 mt-2">Módulo en construcción</p>
    </div>
  );
}