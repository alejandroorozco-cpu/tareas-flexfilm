import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

const sa = JSON.parse(readFileSync("./serviceAccountKey.json", "utf-8"));
initializeApp({ credential: cert(sa) });
const db = getFirestore();

const ADMIN_EMAIL = "alejandro.orozco@flexfilm.com";

async function main() {
  const user = await getAuth().getUserByEmail(ADMIN_EMAIL);
  console.log("UID:", user.uid);

  await db.collection("users").doc(user.uid).set({
    nombre: "Alejandro Orozco",
    email: ADMIN_EMAIL,
    rol: "admin",
    montacargasAsignado: null,
    colorTarjeta: "#2563eb",
    estatus: "activo",
    comidaInicio: null,
    comidaFin: null,
    creadoEn: Date.now(),
    creadoPor: user.uid,
    noEmpleado: "627",
    departamento: "Almacén",
    turno: "Central",
    puesto: "Officer Store",
    categoria: "No Sindicalizado",
  });

  // Recrear config/sistema si tampoco existe
  await db.collection("config").doc("sistema").set({
    ultimoNumeroTarea: 0,
    ultimoNumeroIncidencia: 0,
    umbralAlertaComidaMin: 40,
    minutosComida: 30,
    nombreEmpresa: "Flex Film",
    zonasTrabajo: [],
    version: "1.0.0",
  }, { merge: true });

  // Recrear config/catalogos si tampoco existe
  await db.collection("config").doc("catalogos").set({
    departamentos: ["Almacén"],
    turnos: ["Central"],
    puestos: ["Officer Store", "Montacargas", "Operador"],
    actualizadoEn: Date.now(),
  }, { merge: true });

  console.log("✅ Admin, config/sistema y config/catalogos recreados");
}

main().catch((e) => {
  console.error("ERROR:", e);
  process.exit(1);
});
