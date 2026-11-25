const GAS_URL =
  import.meta.env.VITE_GAS_RESP_URL ||
  "https://script.google.com/macros/s/AKfycbxmz8gpFIDlcogZpVRhk2LJLfpeJubkIiCjE4mmxse-M8SPfZ-fG2182wCM3hq-WIuxaA/exec";

export async function apiResp<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const body = { ...payload, action };
  const response = await fetch(GAS_URL, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Respuesta inválida del servidor");
  }
}