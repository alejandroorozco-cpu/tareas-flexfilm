const GIN_GAS_EXEC_URL =
"https://script.google.com/macros/s/AKfycbzmDus4iNOl9uu92FyTAObUVNKK9ouiAx1qVhLdcMptXBAcNv-2VlqunOEnZdAGEg1Z/exec";

interface RespuestaFuncionCorreo {
success?: boolean;
ok?: boolean;
sent?: boolean;
message?: string;
error?: string;
}

export async function apiGin<T>(
action: string,
payload: Record<string, unknown> = {}
): Promise<T> {
const response = await fetch(GIN_GAS_EXEC_URL, {
method: "POST",
redirect: "follow",
headers: { "Content-Type": "text/plain;charset=utf-8" },
body: JSON.stringify({ ...payload, action }),
});

if (!response.ok) {
throw new Error(`HTTP ${response.status} al contactar Google Apps Script`);
}

const text = await response.text();
let data: RespuestaFuncionCorreo;
try {
data = JSON.parse(text) as RespuestaFuncionCorreo;
} catch {
throw new Error("Respuesta no válida de Google Apps Script: " + text.slice(0, 120));
}

if (data.success === false || data.ok === false || data.sent === false) {
throw new Error(data.error || data.message || "El servidor de correo no confirmó el envío");
}

return data as T;
}