// scripts/crear-admin.ts
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

const serviceAccount = JSON.parse(
  readFileSync("./serviceAccountKey.json", "utf-8")
);

initializeApp({ credential: cert(serviceAccount) });

const ADMIN_EMAIL = "alejandro.orozco@flexfilm.com";

async function main() {
  const auth = getAuth();
  const db = getFirestore();

  const user = await auth.getUserByEmail(ADMIN_EMAIL);
  console.log("UID encontrado:", user.uid);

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
  });

  await db.collection("config").doc("sistema").set({
    ultimoNumeroTarea: 0,
    ultimoNumeroIncidencia: 0,
    umbralAlertaComidaMin: 40,
    minutosComida: 30,
  });

  console.log("Doc admin creado y config inicializada");
}

main().catch((e) => {
  console.error("ERROR:", e);
  process.exit(1);
});