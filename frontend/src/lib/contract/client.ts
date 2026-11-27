// Cliente del contrato Soroban de Do-Own. El navegador nunca firma: envía la
// acción a /api/contrato y el servidor la firma con la cuenta administradora.
import type {
  ContractAction,
  ContractReceipt,
  PublicContractConfig,
} from "./config";

export class ContractCallError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function fetchContractConfig(): Promise<PublicContractConfig | null> {
  try {
    const res = await fetch("/api/contrato", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as PublicContractConfig;
  } catch {
    return null;
  }
}

export async function callContract(
  accion: ContractAction,
  payload: Record<string, unknown>,
): Promise<ContractReceipt> {
  const res = await fetch("/api/contrato", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accion, ...payload }),
  });
  const data = (await res.json().catch(() => ({}))) as ContractReceipt & { error?: string };
  if (!res.ok) throw new ContractCallError(data.error ?? `Error ${res.status}`, res.status);
  return data;
}

/** Huella de una decisión: sha256(sal aleatoria ‖ id ‖ contenido). El
 * contenido nunca sale del dispositivo; solo el hash va al contrato. */
export async function decisionHash(id: string, content: Record<string, unknown>) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const text = new TextEncoder().encode(`${id}|${JSON.stringify(content)}`);
  const joined = new Uint8Array(salt.length + text.length);
  joined.set(salt);
  joined.set(text, salt.length);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", joined));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Mismo criterio de montos que el servidor (Product Definition F06). */
export function rewardUnits(rewardId: string) {
  if (rewardId.startsWith("week-")) return 3;
  if (rewardId.startsWith("month-")) return 10;
  return 1;
}

/** Errores del contrato que significan "ya estaba hecho": no son fallas. */
export const ALREADY_DONE = [
  "El usuario ya estaba registrado.",
  "Esa recompensa ya se había reclamado.",
  "Esa microlección ya se había completado.",
  "Esa semana ya estaba sellada.",
];
