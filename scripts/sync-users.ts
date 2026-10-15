// scripts/sync-users.ts
// Sincroniza la colección users/ con Firebase Auth
// Uso: npx tsx scripts/sync-users.ts

import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

const serviceAccount = JSON.parse(
  readFileSync("./serviceAccountKey.json", "utf-8")
);

initializeApp({ credential: cert(serviceAccount) });

const ADMIN_EMAIL = "alejandro.orozco@flexfilm.com";

// Paleta de colores para asignar a operadores
const PALETA = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#3b82f6", "#8b5cf6", "#ec4899", "#06b6d4", "#84cc16",
  "#f43f5e", "#a855f7", "#10b981", "#f59e0b", "#6366f1",
];

function colorAleatorio(coloresEnUso: string[]): string {
  const libres = PALETA.filter((c) => !coloresEnUso.includes(c));
  if (libres.length > 0) {
    return libres[Math.floor(Math.random() * libres.length)];
  }
  return PALETA[Math.floor(Math.random() * PALETA.length)];
}

async function main() {
  const auth = getAuth();
  const db = getFirestore();

  // ------------------------------------------------------------
  // 1. Listar TODOS los usuarios de Auth
  // ------------------------------------------------------------
  console.log("📋 Listando usuarios de Firebase Auth...");
  const authUsers: { uid: string; email: string; displayName?: string }[] = [];
  let pageToken: string | undefined = undefined;

  do {
    const result = await auth.listUsers(1000, pageToken);
    result.users.forEach((u) => {
      if (u.email) {
        authUsers.push({
          uid: u.uid,
          email: u.email,
          displayName: u.displayName,
        });
      }
    });
    pageToken = result.pageToken;
  } while (pageToken);

  console.log(`   Encontrados: ${authUsers.length} usuarios en Auth\n`);

  // ------------------------------------------------------------
  // 2. Listar TODOS los docs actuales en users/
  // ------------------------------------------------------------
  console.log("📋 Listando docs actuales en users/...");
  const usersSnap = await db.collection("users").get();
  const docsExistentes = new Map<string, FirebaseFirestore.DocumentData>();
  const coloresEnUso: string[] = [];

  usersSnap.docs.forEach((d) => {
    docsExistentes.set(d.id, d.data());
    if (d.data().colorTarjeta) coloresEnUso.push(d.data().colorTarjeta);
  });

  console.log(`   Encontrados: ${docsExistentes.size} docs en users/\n`);

  // ------------------------------------------------------------
  // 3. Para cada usuario de Auth, verificar/crear doc en users/
  // ------------------------------------------------------------
  const batch = db.batch();
  let creados = 0;
  let actualizados = 0;
  let eliminados = 0;

  for (const u of authUsers) {
    const esAdmin = u.email === ADMIN_EMAIL;
    const existente = docsExistentes.get(u.uid);

    if (!existente) {
      // Crear doc nuevo
      const color = esAdmin ? "#2563eb" : colorAleatorio(coloresEnUso);
      coloresEnUso.push(color);

      const rol = esAdmin ? "admin" : "operador";

      batch.set(db.collection("users").doc(u.uid), {
        nombre: u.displayName || u.email.split("@")[0],
        email: u.email,
        rol,
        montacargasAsignado: null,
        colorTarjeta: color,
        estatus: "activo",
        comidaInicio: null,
        comidaFin: null,
        creadoEn: Date.now(),
        creadoPor: esAdmin ? u.uid : "sistema",
      });

      console.log(`   ✅ Creado doc para: ${u.email}  (${rol}, color ${color})`);
      creados++;
      docsExistentes.delete(u.uid);
    } else {
      // Ya existe: verificar que sea admin si corresponde
      if (esAdmin && existente.rol !== "admin") {
        batch.update(db.collection("users").doc(u.uid), { rol: "admin" });
        console.log(`   🔧 Actualizado a admin: ${u.email}`);
        actualizados++;
      }
      docsExistentes.delete(u.uid); // lo saco del map para no borrarlo despues
    }
  }

  // ------------------------------------------------------------
  // 4. Eliminar docs huerfanos (que ya no tienen usuario en Auth)
  // ------------------------------------------------------------
  for (const [uid, data] of docsExistentes.entries()) {
    batch.delete(db.collection("users").doc(uid));
    console.log(`   🗑️  Borrado doc huerfano: ${uid} (${data.email || "sin email"})`);
    eliminados++;
  }

  // ------------------------------------------------------------
  // 5. Inicializar config/sistema si no existe
  // ------------------------------------------------------------
  const configRef = db.collection("config").doc("sistema");
  const configSnap = await configRef.get();
  if (!configSnap.exists) {
    batch.set(configRef, {
      ultimoNumeroTarea: 0,
      ultimoNumeroIncidencia: 0,
      umbralAlertaComidaMin: 40,
      minutosComida: 30,
    });
    console.log(`\n   ✅ Inicializado config/sistema`);
  }

  // ------------------------------------------------------------
  // 6. Commit del batch
  // ------------------------------------------------------------
  await batch.commit();

  console.log("\n=============================================");
  console.log(" RESUMEN");
  console.log("=============================================");
  console.log(` Docs creados:      ${creados}`);
  console.log(` Docs actualizados: ${actualizados}`);
  console.log(` Docs eliminados:   ${eliminados}`);
  console.log("=============================================\n");
}

main()
  .then(() => {
    console.log("🎉 Sincronización completa\n");
    process.exit(0);
  })
  .catch((e) => {
    console.error("\n❌ ERROR:", e);
    process.exit(1);
  });