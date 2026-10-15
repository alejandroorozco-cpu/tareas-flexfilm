import { doc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { ConfigSistema } from "@/types";

export async function actualizarConfig(
  cambios: Partial<ConfigSistema>
): Promise<void> {
  await updateDoc(doc(db, "config", "sistema"), cambios);
}

export async function agregarZona(zona: string): Promise<void> {
  const zonaTrim = zona.trim();
  if (!zonaTrim) return;
  const { getDoc } = await import("firebase/firestore");
  const ref = doc(db, "config", "sistema");
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const actual = (snap.data() as ConfigSistema).zonasTrabajo || [];
  if (actual.includes(zonaTrim)) return;
  await updateDoc(ref, { zonasTrabajo: [...actual, zonaTrim] });
}

export async function eliminarZona(zona: string): Promise<void> {
  const { getDoc } = await import("firebase/firestore");
  const ref = doc(db, "config", "sistema");
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const actual = (snap.data() as ConfigSistema).zonasTrabajo || [];
  await updateDoc(ref, { zonasTrabajo: actual.filter((z) => z !== zona) });
}
