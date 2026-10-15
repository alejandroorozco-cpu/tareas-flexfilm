// ============================================================
// Servicio de autenticación
// ============================================================
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import type { Usuario } from "@/types";

export async function login(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function logout(): Promise<void> {
  await signOut(auth);
}

/**
 * Carga el perfil del usuario desde Firestore.
 * Retorna null si no existe el doc users/{uid}.
 */
export async function cargarPerfil(uid: string): Promise<Usuario | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  const data = snap.data() as Omit<Usuario, "uid">;
  return { uid, ...data };
}

/**
 * Suscribe a cambios de sesión de Firebase Auth.
 * Retorna la función para desuscribirse.
 */
export function escucharSesion(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

/**
 * Envía email de reset de contraseña.
 */
export async function enviarResetPassword(email: string): Promise<void> {
  const { sendPasswordResetEmail } = await import("firebase/auth");
  await sendPasswordResetEmail(auth, email);
}
