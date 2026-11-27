import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { adminStatus, deployContract } from "@/lib/contract/server";
import { assertAdmin } from "@/lib/stellar/admin";
import { noStore } from "../../stellar/_respond";
import { failContract } from "../_respond";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Abrir en el navegador (protegido por STELLAR_ADMIN_TOKEN):
 *  /api/contrato/admin?token=…&action=status  → cuenta admin, saldo y contrato
 *  /api/contrato/admin?token=…&action=deploy  → sube el WASM y crea el contrato */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    assertAdmin(url.searchParams.get("token"));
    const action = url.searchParams.get("action");
    if (action === "status")
      return NextResponse.json(await adminStatus(), { headers: noStore });
    if (action === "deploy") {
      // Se lee del disco (no por HTTP): los despliegues Preview de Vercel
      // exigen inicio de sesión y devolverían la página de login.
      let wasm: Buffer;
      try {
        wasm = await readFile(path.join(process.cwd(), "public", "contracts", "do_own.wasm"));
      } catch {
        return NextResponse.json(
          { error: "No se encontró public/contracts/do_own.wasm. Revisa que la acción de GitHub lo haya generado." },
          { status: 404 },
        );
      }
      if (wasm.subarray(0, 4).toString("hex") !== "0061736d")
        return NextResponse.json({ error: "El archivo do_own.wasm no es un WASM válido." }, { status: 422 });
      return NextResponse.json(await deployContract(wasm), { headers: noStore });
    }
    return NextResponse.json({ error: "Usa action=status o action=deploy." }, { status: 400 });
  } catch (error) {
    // Solo el panel de administración (protegido con token) muestra el detalle técnico.
    return failContract(error, true);
  }
}
