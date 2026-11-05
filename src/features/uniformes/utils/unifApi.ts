const GAS_URL = "https://script.google.com/macros/s/AKfycbz6XgRXvDr8azs2JWjzuTTzt0IqkfzVS0q4Wtg3hDEu4ckfn6DG3GzXIQzLZPFzxva-pQ/exec";

export async function apiUnif<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const body = { ...payload, action };
  const response = await fetch(GAS_URL, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const text = await response.text();
  try { return JSON.parse(text) as T; }
  catch { throw new Error("Respuesta inválida del servidor"); }
}
