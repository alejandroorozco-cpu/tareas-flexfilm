import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { ConfigSistema } from "@/types";

export function useConfig() {
  const [config, setConfig] = useState<ConfigSistema | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "config", "sistema"), (snap) => {
      if (snap.exists()) {
        setConfig(snap.data() as ConfigSistema);
      }
      setCargando(false);
    });
    return () => unsub();
  }, []);

  return { config, cargando };
}
