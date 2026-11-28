# Contrato Soroban de Do-Own en mainnet

Do-Own tiene un contrato Soroban propio (`contracts/do-own`) desplegado en **Stellar mainnet**. El contrato guarda el historial verificable de cada persona: su alta, la huella de cada registro, las recompensas cobradas, las microlecciones completadas y el sello de cada semana.

**Privacidad:** el contrato solo guarda huellas (hashes SHA-256) y contadores. Los montos, productos, notas y fotos nunca salen del dispositivo.

## Enlaces de la entrega

| Qué | Enlace |
|---|---|
| Contrato en mainnet | https://stellar.expert/explorer/public/contract/CCRUD3PENCDGOG5H5EGHMRW4JO56Z4LJL6WJQZ75CFZTZLLUS6SFOR6E |
| Subida del WASM | https://stellar.expert/explorer/public/tx/dc0f2223a313f0245a23a2e20931059852f383c673b23f9e4865a2afbf7f8ee3 |
| Despliegue del contrato | https://stellar.expert/explorer/public/tx/0571ab71882f46eef9867a5ad207a6a19ae443553a400a487084dc883a38f5a4 |
| ID del contrato | `CCRUD3PENCDGOG5H5EGHMRW4JO56Z4LJL6WJQZ75CFZTZLLUS6SFOR6E` |
| Cuenta administradora | https://stellar.expert/explorer/public/account/GC35XQ3HNYDP5NJLSQNIQ4ATZX66S3PXAWBC52RLBNPGAMCOF47MN4IH |
| Prueba previa en testnet | https://stellar.expert/explorer/testnet/contract/CDITZRLHGNINP4TKALHU5IO65G2HAX32VIIIXNZNSYPIOPR7IZUDRGNB |
| App en producción | https://do-own.vercel.app |

## Las 5 invocaciones en mainnet

| # | Función | Transacción |
|---|---|---|
| 1 | `registrar` | https://stellar.expert/explorer/public/tx/a084a69fb89ba458afe6216b4aafd9135d532276ac59eedcf8114f427fe8964b |
| 2 | `anclar_registro` | https://stellar.expert/explorer/public/tx/e628f7dc1c99755884ab8e39681001d0b3f4872bfeed59a959bd26558afc72f3 |
| 3 | `reclamar_recompensa` | https://stellar.expert/explorer/public/tx/d7f215776389c98b69c776711b559752d0b8f148664bbf7302d06a977a0a13b2 |
| 4 | `completar_leccion` | https://stellar.expert/explorer/public/tx/13d68e5564b858a890179c2493b7ba561b277438fe865a39c9489322f2fbd419 |
| 5 | `sellar_semana` | https://stellar.expert/explorer/public/tx/b77fc46b6fba627756ddc046cda5c532f4cb35f43b08188eb34b81236195e0a8 |

## Las 5 funciones y dónde las usa el frontend

Cada función se ejecuta desde una acción real de la persona en la app. El navegador no firma nada: llama a `POST /api/contrato` y el servidor de Do-Own firma con la cuenta administradora del contrato. La persona se identifica con su cuenta Stellar.

| # | Función | Pantalla (ruta) | Qué hace la persona | Archivo y llamada | Transacción en mainnet |
|---|---|---|---|---|---|
| 1 | `registrar(usuario)` | Bienvenida (`/bienvenida`) y Mi cuenta (`/cuenta`) | Escribe su nombre y entra a la app; se activa su cuenta | `providers/wallet-provider.tsx` → `ensureAccount()` → `runContract(key, "registrar")` | [a084a69f…](https://stellar.expert/explorer/public/tx/a084a69fb89ba458afe6216b4aafd9135d532276ac59eedcf8114f427fe8964b) |
| 2 | `anclar_registro(usuario, hash)` | Registra tu decisión (`/registro`) | Guarda un gasto con su emoción | `components/features/register-screen.tsx` → `anchorDecision(id, contenido)` | [e628f7dc…](https://stellar.expert/explorer/public/tx/e628f7dc1c99755884ab8e39681001d0b3f4872bfeed59a959bd26558afc72f3) |
| 3 | `reclamar_recompensa(usuario, id, monto)` | Recompensa (`/recompensa`) y Mis recompensas (`/mis-recompensas`) | Toca **Reclamar** en una recompensa disponible | `providers/wallet-provider.tsx` → `claim(rewardId)` | [d7f21577…](https://stellar.expert/explorer/public/tx/d7f215776389c98b69c776711b559752d0b8f148664bbf7302d06a977a0a13b2) |
| 4 | `completar_leccion(usuario, leccion)` | Aprender (`/aprender`) | Termina la microlección con las respuestas correctas | `components/features/learn-screen.tsx` → `finishLesson()` → `completeLessonOnContract(lesson.id)` | [13d68e55…](https://stellar.expert/explorer/public/tx/13d68e5564b858a890179c2493b7ba561b277438fe865a39c9489322f2fbd419) |
| 5 | `sellar_semana(usuario, semana, raiz)` | Comprobante (`/comprobante`) | Toca **Sellar mi semana** | `providers/wallet-provider.tsx` → `sealWeek(records)` | [b77fc46b…](https://stellar.expert/explorer/public/tx/b77fc46b6fba627756ddc046cda5c532f4cb35f43b08188eb34b81236195e0a8) |

Todas las llamadas quedan listadas en **Mi cuenta → Contrato Do-Own**, cada una con su enlace a stellar.expert (`components/features/contract-activity.tsx`).

### 1. `registrar`

- **Cuándo:** la primera vez que la persona activa su cuenta, justo después de crear su cuenta Stellar patrocinada (`lib.onboard`).
- **Cómo:** `ensureAccount()` ejecuta `runContract(key, "registrar", {})`. Si la persona ya existía en el contrato, la app lo toma como correcto y no repite la llamada.
- **En el contrato:** crea el perfil con la fecha de alta y todos los contadores en cero. Emite el evento `usuario_registrado`.
- **Respaldo:** cualquier otra función revisa primero que la persona esté dada de alta y, si no, llama antes a `registrar` (cubre a quienes se registraron antes de que existiera el contrato).

### 2. `anclar_registro`

- **Cuándo:** al guardar una decisión nueva en `/registro`. Los registros repetidos (misma foto o mismo gasto) no se anclan.
- **Cómo:** `register-screen.tsx` llama a `anchorDecision(result.id, { item, amount, currency, category, emotion, photoHash })`. `lib/contract/client.ts → decisionHash()` calcula `sha256(sal aleatoria ‖ id ‖ contenido)` en el navegador y solo envía ese hash.
- **En el contrato:** suma 1 a `registros` y guarda el último hash. Emite `registro_anclado`.

### 3. `reclamar_recompensa`

- **Cuándo:** al reclamar una recompensa: 1 punto por registro o lección, 3 por la semanal y 10 por la mensual.
- **Cómo:** `claim(rewardId)` primero paga los DOWN como antes (`/api/stellar/reward`) y luego ejecuta `runContract(key, "reclamar_recompensa", { id: rewardId, monto })`. El monto lo calcula `rewardUnits()`.
- **En el contrato:** suma los puntos y marca ese `id` como cobrado. Si el mismo `id` se intenta cobrar otra vez, el contrato lo rechaza (`RecompensaDuplicada`). Emite `recompensa_reclamada`.

### 4. `completar_leccion`

- **Cuándo:** al terminar una microlección por primera vez (repetirla no la vuelve a registrar).
- **Cómo:** `finishLesson()` llama a `completeLessonOnContract(lesson.id)`, por ejemplo `"antojo-v1"`.
- **En el contrato:** suma 1 a `lecciones` y marca la lección como completada (`LeccionDuplicada` si se repite). Emite `leccion_completada`.

### 5. `sellar_semana`

- **Cuándo:** al tocar **Sellar mi semana** en `/comprobante`.
- **Cómo:** `sealWeek(records)` calcula la raíz Merkle de los registros (`commitRecords` + `merkleRoot`), la ancla como antes con memo hash y después ejecuta `runContract(key, "sellar_semana", { semana: "2026-W48", raiz })`. La semana se calcula con `isoWeekId(todayKey())`.
- **En el contrato:** guarda la raíz de esa semana. Una semana sellada no se puede reescribir (`SemanaYaSellada`). Emite `semana_sellada`.

### Funciones de lectura (sin transacción)

`perfil(usuario)`, `recompensa_reclamada(usuario, id)`, `sello(usuario, semana)` y `admin()`. Sirven para verificar el historial desde stellar.expert o con la CLI, sin costo.

## Arquitectura

```
Pantalla de la app ──► WalletProvider.runContract()
                          │  (lib/contract/client.ts)
                          ▼
                    POST /api/contrato  { accion, usuario, ... }
                          │  (app/api/contrato/route.ts)
                          ▼
                    lib/contract/server.ts
                    simula → prepara → firma (admin) → envía → confirma
                          │
                          ▼
                Contrato Do-Own en Stellar mainnet (Soroban RPC)
```

- Las llamadas al contrato **no bloquean** la app: si fallan, la persona sigue usando Do-Own y el aviso aparece en Mi cuenta.
- El contrato exige la firma de la cuenta administradora en cada función (`require_auth`), así que nadie puede escribir en él sin pasar por la app.
- El token DOWN y las cuentas patrocinadas siguen en testnet. El contrato es independiente y vive en mainnet.

## Código del contrato

- `contracts/do-own/src/lib.rs`: las 5 funciones, eventos y errores.
- `contracts/do-own/src/test.rs`: pruebas del flujo completo, duplicados, validación y firma del admin (`cargo test`).
- `.github/workflows/contrato.yml`: corre las pruebas, compila a WASM (`wasm32v1-none`) y guarda `frontend/public/contracts/do_own.wasm`.

## Variables en Vercel

| Variable | Valor |
|---|---|
| `DOOWN_CONTRACT_NETWORK` | `mainnet` (o `testnet` para probar) |
| `DOOWN_SOROBAN_RPC_URL` | URL del RPC de Soroban de mainnet |
| `DOOWN_CONTRACT_ADMIN_SECRET` | Clave secreta (`S...`) de la cuenta administradora, con XLM |
| `DOOWN_CONTRACT_ID` | ID del contrato (`C...`), se obtiene al desplegar |
| `DOOWN_CONTRACT_PAUSED` | Opcional: `true` para apagar las llamadas |

## Cómo se despliega

1. Configurar `DOOWN_CONTRACT_NETWORK`, `DOOWN_SOROBAN_RPC_URL` y `DOOWN_CONTRACT_ADMIN_SECRET` en Vercel y volver a desplegar.
2. Abrir `/api/contrato/admin?token=<STELLAR_ADMIN_TOKEN>&action=status` para revisar la cuenta administradora.
3. Abrir `/api/contrato/admin?token=<STELLAR_ADMIN_TOKEN>&action=deploy`. Sube el WASM, crea el contrato y devuelve su ID y los enlaces.
4. Agregar `DOOWN_CONTRACT_ID` en Vercel y volver a desplegar.
5. Usar la app: entrar, registrar una decisión, reclamar la recompensa, completar la microlección y sellar la semana. Cada acción deja su transacción en Mi cuenta.
