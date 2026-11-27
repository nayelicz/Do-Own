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
      const res = await fetch(new URL("/contracts/do_own.wasm", url.origin), { cache: "no-store" });
      if (!res.ok)
        return NextResponse.json(
          { error: "No se encontró /contracts/do_own.wasm. Revisa que la acción de GitHub lo haya generado." },
          { status: 404 },
        );
      const wasm = Buffer.from(await res.arrayBuffer());
      return NextResponse.json(await deployContract(wasm), { headers: noStore });
    }
    return NextResponse.json({ error: "Usa action=status o action=deploy." }, { status: 400 });
  } catch (error) {
    // Solo el panel de administración (protegido con token) muestra el detalle técnico.
    return failContract(error, true);
  }
}
