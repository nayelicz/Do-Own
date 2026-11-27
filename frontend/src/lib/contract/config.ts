// Ajustes públicos (sin secretos) del contrato Soroban de Do-Own.
// El contrato vive en su propia red (mainnet para la entrega), independiente
// del token DOWN y las cuentas patrocinadas, que siguen en testnet.

export type ContractNetwork = "mainnet" | "testnet";

export const CONTRACT_NETWORKS: Record<
  ContractNetwork,
  { passphrase: string; explorer: string; defaultRpc?: string }
> = {
  mainnet: {
    passphrase: "Public Global Stellar Network ; September 2015",
    explorer: "https://stellar.expert/explorer/public",
  },
  testnet: {
    passphrase: "Test SDF Network ; September 2015",
    explorer: "https://stellar.expert/explorer/testnet",
    defaultRpc: "https://soroban-testnet.stellar.org",
  },
};

/** Las 5 funciones del contrato que usa el frontend. */
export const CONTRACT_ACTIONS = [
  "registrar",
  "anclar_registro",
  "reclamar_recompensa",
  "completar_leccion",
  "sellar_semana",
] as const;
export type ContractAction = (typeof CONTRACT_ACTIONS)[number];

export const CONTRACT_ACTION_LABELS: Record<ContractAction, string> = {
  registrar: "Alta de tu cuenta",
  anclar_registro: "Registro anclado",
  reclamar_recompensa: "Recompensa reclamada",
  completar_leccion: "Microlección completada",
  sellar_semana: "Semana sellada",
};

export interface PublicContractConfig {
  enabled: boolean;
  network: ContractNetwork;
  contractId: string | null;
  explorer: string;
}

export interface ContractReceipt {
  action: ContractAction;
  transactionHash: string;
  explorerUrl: string;
  network: ContractNetwork;
  createdAt: string;
}
