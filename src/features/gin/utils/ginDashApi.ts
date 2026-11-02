const GAS_DASHBOARD_URL = "https://script.google.com/macros/s/AKfycbzJI7Hw8cC7dTfWQlq0eW3R_pC9iL70Knj_ud2PgkFYUSS4jcwipByUxIK6CUTUIpQ/exec";
const CORS_PROXY = "https://corsproxy.io/?";

export async function apiGinDash<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const body = { ...payload, action };
  const response = await fetch(CORS_PROXY + encodeURIComponent(GAS_DASHBOARD_URL), {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const text = await response.text();
  try { return JSON.parse(text) as T; }
  catch { throw new Error("Respuesta inválida del servidor dashboard"); }
}