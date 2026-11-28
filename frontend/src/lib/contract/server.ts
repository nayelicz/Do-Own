// Solo servidor. Firma y envía las llamadas al contrato Soroban de Do-Own con
// la cuenta administradora (DOOWN_CONTRACT_ADMIN_SECRET). Nunca importar desde
// componentes del cliente.
import {
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  StrKey,
  TransactionBuilder,
  hash,
  nativeToScVal,
  rpc,
  scValToNative,
  type xdr,
} from "@stellar/stellar-sdk";
import {
  CONTRACT_NETWORKS,
  type ContractAction,
  type ContractNetwork,
  type ContractReceipt,
  type PublicContractConfig,
} from "./config";

export class ContractApiError extends Error {
  constructor(
    message: string,
    public status = 400,
    public detail?: string,
  ) {
    super(message);
  }
}

function settings() {
  const network = (process.env.DOOWN_CONTRACT_NETWORK ?? "testnet") as ContractNetwork;
  if (!(network in CONTRACT_NETWORKS))
    throw new ContractApiError("DOOWN_CONTRACT_NETWORK debe ser mainnet o testnet.", 500);
  const net = CONTRACT_NETWORKS[network];
  const rpcUrl = process.env.DOOWN_SOROBAN_RPC_URL || net.defaultRpc || "";
  const secret = process.env.DOOWN_CONTRACT_ADMIN_SECRET ?? "";
  const contractId = process.env.DOOWN_CONTRACT_ID ?? "";
  return {
    network,
    passphrase: net.passphrase,
    explorer: net.explorer,
    rpcUrl,
    admin: StrKey.isValidEd25519SecretSeed(secret) ? Keypair.fromSecret(secret) : null,
    contractId: StrKey.isValidContract(contractId) ? contractId : null,
    // Interruptor para apagar las llamadas (p. ej. después de la entrega).
    paused: process.env.DOOWN_CONTRACT_PAUSED === "true",
  };
}

export function publicContractConfig(): PublicContractConfig {
  const s = settings();
  return {
    enabled: !!(s.admin && s.contractId && s.rpcUrl && !s.paused),
    network: s.network,
    contractId: s.contractId,
    explorer: s.explorer,
  };
}

function ready() {
  const s = settings();
  if (!s.rpcUrl) throw new ContractApiError("Falta DOOWN_SOROBAN_RPC_URL.", 503);
  if (!s.admin) throw new ContractApiError("Falta DOOWN_CONTRACT_ADMIN_SECRET.", 503);
  return { ...s, admin: s.admin, server: new rpc.Server(s.rpcUrl) };
}

/** Simula, prepara (recursos + comisión), firma, envía y espera la confirmación.
 * Si la red rechaza por número de secuencia (otra llamada salió al mismo
 * tiempo), lo vuelve a intentar con la secuencia nueva. */
async function submit(
  op: xdr.Operation,
): Promise<{ transactionHash: string; returnValue?: xdr.ScVal }> {
  const { server, admin, passphrase } = ready();
  for (let attempt = 1; ; attempt++) {
    const source = await server.getAccount(admin.publicKey());
    const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: passphrase })
      .addOperation(op)
      .setTimeout(60)
      .build();

    let prepared;
    try {
      prepared = await server.prepareTransaction(tx);
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      throw new ContractApiError(simulationMessage(e), 409, raw.slice(0, 1500));
    }
    prepared.sign(admin);

    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
      // Lo más común es txBadSeq (otra llamada usó la misma secuencia).
      if (attempt < 4) {
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      throw new ContractApiError("La red rechazó la transacción.", 502, sent.status);
    }

    const result = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS)
      throw new ContractApiError(`La transacción no se confirmó (${result.status}).`, 502);
    return {
      transactionHash: sent.hash,
      returnValue: "returnValue" in result ? result.returnValue : undefined,
    };
  }
}

const CONTRACT_ERRORS: Record<number, string> = {
  1: "El usuario no está registrado en el contrato.",
  2: "El usuario ya estaba registrado.",
  3: "Esa recompensa ya se había reclamado.",
  4: "Esa microlección ya se había completado.",
  5: "Esa semana ya estaba sellada.",
  6: "Monto inválido.",
  7: "Identificador inválido.",
};

function simulationMessage(e: unknown) {
  const text = e instanceof Error ? e.message : String(e);
  const code = /Error\(Contract, #(\d+)\)/.exec(text)?.[1];
  return code ? (CONTRACT_ERRORS[Number(code)] ?? `Error del contrato #${code}.`) : "No se pudo simular la llamada al contrato.";
}

// ---------- Llamadas del frontend ----------

const addr = (v: string) => {
  if (!StrKey.isValidEd25519PublicKey(v)) throw new ContractApiError("Cuenta inválida.");
  return new Address(v).toScVal();
};
const bytes32 = (hex: unknown) => {
  if (typeof hex !== "string" || !/^[0-9a-f]{64}$/i.test(hex))
    throw new ContractApiError("Hash inválido (se esperan 64 caracteres hex).");
  return nativeToScVal(Buffer.from(hex, "hex"), { type: "bytes" });
};
const id = (v: unknown) => {
  if (typeof v !== "string" || !/^[\w.:-]{1,64}$/.test(v))
    throw new ContractApiError("Identificador inválido.");
  return nativeToScVal(v, { type: "string" });
};
const amount = (v: unknown) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 10) throw new ContractApiError("Monto inválido.");
  return nativeToScVal(n, { type: "i128" });
};

/** Convierte el cuerpo de la petición en los argumentos de cada función. */
function argsFor(action: ContractAction, body: Record<string, unknown>): xdr.ScVal[] {
  const usuario = addr(String(body.usuario ?? ""));
  switch (action) {
    case "registrar":
      return [usuario];
    case "anclar_registro":
      return [usuario, bytes32(body.hash)];
    case "reclamar_recompensa":
      return [usuario, id(body.id), amount(body.monto)];
    case "completar_leccion":
      return [usuario, id(body.leccion)];
    case "sellar_semana":
      return [usuario, id(body.semana), bytes32(body.raiz)];
  }
}

export async function invokeContract(
  action: ContractAction,
  body: Record<string, unknown>,
): Promise<ContractReceipt> {
  const s = settings();
  if (s.paused) throw new ContractApiError("Las llamadas al contrato están pausadas.", 503);
  if (!s.contractId) throw new ContractApiError("Falta DOOWN_CONTRACT_ID.", 503);
  const op = new Contract(s.contractId).call(action, ...argsFor(action, body));
  const { transactionHash } = await submit(op);
  return {
    action,
    transactionHash,
    explorerUrl: `${s.explorer}/tx/${transactionHash}`,
    network: s.network,
    createdAt: new Date().toISOString(),
  };
}

// ---------- Administración (despliegue) ----------

export async function adminStatus() {
  const { server, admin, network, explorer, contractId } = ready();
  let funded = true;
  try {
    await server.getAccount(admin.publicKey());
  } catch {
    funded = false;
  }
  return {
    network,
    admin: admin.publicKey(),
    adminExplorer: `${explorer}/account/${admin.publicKey()}`,
    adminFunded: funded,
    contractId,
    contractExplorer: contractId ? `${explorer}/contract/${contractId}` : null,
  };
}

/** Sube el WASM y crea el contrato con la cuenta administradora como admin.
 * En testnet fondea la cuenta con Friendbot si todavía no existe. */
export async function deployContract(wasm: Buffer) {
  const { admin, explorer, network, server } = ready();
  if (network === "testnet") {
    try {
      await server.getAccount(admin.publicKey());
    } catch {
      const res = await fetch(`https://friendbot.stellar.org/?addr=${admin.publicKey()}`);
      if (!res.ok) throw new ContractApiError("Friendbot no pudo fondear la cuenta de testnet.", 502);
    }
  }
  const upload = await submit(Operation.uploadContractWasm({ wasm }));
  const wasmHash = Buffer.from(hash(wasm));
  const created = await submit(
    Operation.createCustomContract({
      address: new Address(admin.publicKey()),
      wasmHash,
      salt: Buffer.from(hash(Buffer.concat([wasmHash, Buffer.from(String(Date.now()))]))),
      constructorArgs: [new Address(admin.publicKey()).toScVal()],
    }),
  );
  const contractId = created.returnValue
    ? (scValToNative(created.returnValue) as string)
    : null;
  return {
    wasmHash: wasmHash.toString("hex"),
    uploadTx: `${explorer}/tx/${upload.transactionHash}`,
    deployTx: `${explorer}/tx/${created.transactionHash}`,
    contractId,
    contractExplorer: contractId ? `${explorer}/contract/${contractId}` : null,
    siguientePaso: contractId
      ? `Agrega DOOWN_CONTRACT_ID=${contractId} en Vercel y vuelve a desplegar.`
      : "Revisa la transacción de despliegue para obtener el ID del contrato.",
  };
}
