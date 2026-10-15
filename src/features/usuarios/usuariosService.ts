import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
} from "firebase/firestore";
import { sendPasswordResetEmail, signOut } from "firebase/auth";
import { secondaryAuth, db, auth } from "@/lib/firebase";
import { PALETA_OPERADORES, asignarColor } from "@/lib/colores";
import type { Categoria, Rol, Usuario } from "@/types";

export interface DatosNuevoUsuario {
  nombre: string;
  email: string;
  password: string;
  rol: Rol;
  montacargasAsignado: string | null;
  creadoPor: string;
  coloresEnUso: string[];
  noEmpleado: string;
  departamento: string;
  turno: string;
  puesto: string;
  categoria: Categoria;
}

export async function noEmpleadoExiste(noEmpleado: string): Promise<boolean> {
  const limpio = noEmpleado.trim();
  if (!limpio) return false;
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.some((d) => {
    const data = d.data() as Usuario;
    return data.noEmpleado?.trim() === limpio;
  });
}

export async function crearUsuario(datos: DatosNuevoUsuario): Promise<string> {
  const existe = await noEmpleadoExiste(datos.noEmpleado);
  if (existe) {
    throw new Error("El No. Empleado " + datos.noEmpleado + " ya esta registrado");
  }

  const cred = await createUserWithEmailAndPassword(
    secondaryAuth,
    datos.email,
    datos.password
  );

  await updateProfile(cred.user, { displayName: datos.nombre });

  const color =
    datos.rol === "admin" ? "#2563eb" : asignarColor(datos.coloresEnUso);

  const nuevo: Omit<Usuario, "uid"> = {
    nombre: datos.nombre,
    email: datos.email,
    rol: datos.rol,
    montacargasAsignado: datos.montacargasAsignado,
    colorTarjeta: color,
    estatus: "activo",
    comidaInicio: null,
    comidaFin: null,
    creadoEn: Date.now(),
    creadoPor: datos.creadoPor,
    noEmpleado: datos.noEmpleado.trim(),
    departamento: datos.departamento,
    turno: datos.turno,
    puesto: datos.puesto,
    categoria: datos.categoria,
  };

  await setDoc(doc(db, "users", cred.user.uid), nuevo);
  await signOut(secondaryAuth);
  return cred.user.uid;
}

export async function enviarResetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function actualizarMontacargas(
  uid: string,
  montacargas: string | null
): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    montacargasAsignado: montacargas,
  });
}

export async function cambiarEstatusUsuario(
  uid: string,
  estatus: "activo" | "inactivo"
): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    estatus,
    comidaInicio: null,
    comidaFin: null,
  });
}

export async function borrarDocUsuario(uid: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid));
}

/**
 * Cambia el rol de un usuario.
 * Reglas:
 *  - Solo admin puede llamar esta funcion (validado en UI + reglas Firestore)
 *  - No se puede cambiar el rol del ultimo admin
 */
export async function cambiarRolUsuario(
  uid: string,
  nuevoRol: Rol
): Promise<void> {
  // Si queremos QUITAR el rol admin, verificar que queden otros admins
  if (nuevoRol !== "admin") {
    const snap = await getDocs(collection(db, "users"));
    const admins = snap.docs.filter(
      (d) => (d.data() as Usuario).rol === "admin"
    );
    const esAdminActual = admins.find((d) => d.id === uid);
    if (esAdminActual && admins.length === 1) {
      throw new Error(
        "No puedes quitar el rol admin al ultimo administrador del sistema"
      );
    }
  }

  await updateDoc(doc(db, "users", uid), { rol: nuevoRol });
}

export { PALETA_OPERADORES };
