import { NextResponse } from "next/server";
import { ContractApiError } from "@/lib/contract/server";
import { StellarApiError } from "@/lib/stellar/server";

export function failContract(error: unknown, withDetail = false) {
  if (error instanceof ContractApiError && withDetail && error.detail)
    return NextResponse.json(
      { error: error.message, detalle: error.detail },
      { status: error.status },
    );
  if (error instanceof ContractApiError || error instanceof StellarApiError)
    return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("[contrato] unexpected", error);
  return NextResponse.json(
    { error: "No pudimos completar la llamada al contrato. Intenta de nuevo." },
    { status: 500 },
  );
}
