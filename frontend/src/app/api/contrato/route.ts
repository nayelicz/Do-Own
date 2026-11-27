import { NextResponse } from "next/server";
import { CONTRACT_ACTIONS, type ContractAction } from "@/lib/contract/config";
import { invokeContract, publicContractConfig } from "@/lib/contract/server";
import { body, noStore } from "../stellar/_respond";
import { failContract } from "./_respond";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET → configuración pública del contrato (red, ID, si está activo). */
export function GET() {
  try {
    return NextResponse.json(publicContractConfig(), { headers: noStore });
  } catch (error) {
    return failContract(error);
  }
}

/** POST { accion, usuario, ... } → invoca una de las 5 funciones del contrato.
 *  registrar           { usuario }
 *  anclar_registro     { usuario, hash }
 *  reclamar_recompensa { usuario, id, monto }
 *  completar_leccion   { usuario, leccion }
 *  sellar_semana       { usuario, semana, raiz } */
export async function POST(request: Request) {
  try {
    const input = await body(request);
    const accion = String(input.accion ?? "") as ContractAction;
    if (!CONTRACT_ACTIONS.includes(accion))
      return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
    return NextResponse.json(await invokeContract(accion, input), { headers: noStore });
  } catch (error) {
    return failContract(error);
  }
}
