const GAS_URL = "https://script.google.com/macros/s/AKfycbxmz8gpFIDlcogZpVRhk2LJLfpeJubkIiCjE4mmxse-M8SPfZ-fG2182wCM3hq-WIuxaA/exec";

export async function apiStock<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const body = { ...payload, action };
  const res = await fetch(GAS_URL, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Respuesta inválida del servidor");
  }
}