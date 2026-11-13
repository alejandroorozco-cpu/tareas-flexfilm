import { ControlStock } from "./components/ControlStock";
import { MotorStock } from "./components/MotorStock";

export function PaginaStock() {
  return (
    <div className="min-h-screen bg-slate-100">
      <MotorStock />
      <ControlStock />
    </div>
  );
}