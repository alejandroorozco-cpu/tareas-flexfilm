import { supabase } from "../../../lib/supabase";

export async function apiGin<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("send-gin-email", {
    body: { ...payload, action },
  });

  if (error) {
    throw new Error(error.message || "Error invocando send-gin-email");
  }
  if (data && typeof data === "object" && "success" in data && data.success === false) {
    throw new Error((data as { message?: string }).message || "Error en servidor GIN");
  }
  return data as T;
}