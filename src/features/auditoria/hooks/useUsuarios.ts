import { useState, useEffect } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export interface UsuarioFirebase {
  id: string;
  nombre: string;
  email: string;
  rol: string;
}

export function useUsuarios() {
  const [usuarios, setUsuarios] = useState<UsuarioFirebase[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUsuarios = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, 'users'));
        const lista: UsuarioFirebase[] = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          // Solo agregamos usuarios que tengan correo
          if (data.email) {
            lista.push({
              id: doc.id,
              nombre: data.nombre || data.email.split('@')[0],
              email: data.email,
              rol: data.rol || 'sin rol',
            });
          }
        });
        // Ordenamos alfabéticamente por nombre
        lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
        setUsuarios(lista);
      } catch (err) {
        console.error("Error al cargar usuarios de Firebase:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchUsuarios();
  }, []);

  return { usuarios, loading };
}