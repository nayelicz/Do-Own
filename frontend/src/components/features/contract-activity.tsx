"use client";

import { CheckCircle2, FileCode2, TriangleAlert } from "lucide-react";
import { Card, IconTile, SectionHeading } from "@/components/ui/primitives";
import { useWallet } from "@/providers/wallet-provider";
import { CONTRACT_ACTION_LABELS } from "@/lib/contract/config";

/** Comprobantes de las llamadas al contrato Soroban de Do-Own (mainnet). */
export function ContractActivity() {
  const { contract, contractReceipts, contractError } = useWallet();
  if (!contract?.contractId) return null;
  const red = contract.network === "mainnet" ? "Stellar mainnet" : "Stellar testnet";

  return (
    <section className="account-activity" aria-labelledby="contrato-titulo">
      <SectionHeading>
        <span id="contrato-titulo">Contrato Do-Own · {red}</span>
      </SectionHeading>
      <Card className="empty-state">
        <IconTile icon={FileCode2} tone="violet" />
        <p>
          Tu historial también queda en un contrato público. Solo guarda huellas
          y contadores, nunca montos ni notas.{" "}
          <a
            href={`${contract.explorer}/contract/${contract.contractId}`}
            target="_blank"
            rel="noreferrer"
          >
            Ver contrato
          </a>
        </p>
      </Card>
      {contractError && (
        <Card className="empty-state" role="status">
          <IconTile icon={TriangleAlert} tone="amber" />
          <p>No se pudo registrar en el contrato ({contractError}). Tu información sigue segura en la app.</p>
        </Card>
      )}
      {contractReceipts.length > 0 && (
        <div className="movement-list">
          {contractReceipts.map((r) => (
            <Card key={r.transactionHash} className="movement-row">
              <IconTile icon={CheckCircle2} tone="mint" />
              <div>
                <h3>{CONTRACT_ACTION_LABELS[r.action]}</h3>
                <p>
                  <a href={r.explorerUrl} target="_blank" rel="noreferrer">
                    {new Date(r.createdAt).toLocaleDateString("es-MX", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </a>{" "}
                  · <code>{r.action}</code>
                </p>
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
