import { supabase } from "../../../lib/supabase";

interface RespuestaFuncionCorreo {
  success?: boolean;
  ok?: boolean;
  sent?: boolean;
  message?: string;
  error?: string;
}

export async function apiGin<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("send-gin-email", {
    body: { ...payload, action },
  });

  if (error) {
    throw new Error(error.message || "Error invocando send-gin-email");
  }

  if (!data) {
    throw new Error("La función send-gin-email no devolvió respuesta");
  }

  if (typeof data === "object") {
    const resp = data as RespuestaFuncionCorreo;
    if (
      resp.success === false ||
      resp.ok === false ||
      resp.sent === false
    ) {
      throw new Error(resp.error || resp.message || "El servidor de correo no confirmó el envío");
    }
  }

  return data as T;
}