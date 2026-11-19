const GAS_URL =
  "https://script.google.com/macros/s/AKfycbxmz8gpFIDlcogZpVRhk2LJLfpeJubkIiCjE4mmxse-M8SPfZ-fG2182wCM3hq-WIuxaA/exec";

export async function apiTurno<T>(
  action: string,
  payload: Record<string, unknown> = {},
  timeoutMs = 35000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const body = { ...payload, action };
    const response = await fetch(GAS_URL, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) throw new Error("HTTP " + response.status);
    const text = await response.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error("Respuesta inválida del servidor GAS");
    }
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new Error("Tiempo de espera agotado al conectar con Google Apps Script");
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}