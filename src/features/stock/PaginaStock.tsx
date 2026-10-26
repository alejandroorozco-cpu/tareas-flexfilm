import { useAuthStore } from "@/store/authStore";
import { ControlStock } from "./components/ControlStock";

export function PaginaStock() {
  const { usuario } = useAuthStore();
  const u = usuario as { email?: string; correo?: string } | null;
  const email = (u && (u.email || u.correo)) || "";
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-white border-b border-slate-200 p-4">
        <h1 className="text-2xl font-bold text-slate-800">Control de Stock</h1>
      </header>
      <main className="py-4">
        <ControlStock userEmail={email} />
      </main>
    </div>
  );
}