# GasolinaTrack

Repositorio: https://github.com/jennifer17enoe-png/gasolinatrack

**Autora (nombre para el certificado):** Jennifer Enoe López de la Cruz
**Correo utilizado en el registro (destinatario del certificado):** jennifer_delacruz@upatlautla.edu.mx
**Correo personal (referencia):** jennifer17enoe@gmail.com

**Ruta elegida: proyecto propio.** El modelo de datos, las semillas PDA, las reglas de integridad y la interfaz se diseñaron para el control de consumo de combustible; no se parte del template `Registro-Ventas-Solana-PDA`.

Registro descentralizado de cargas de combustible en Solana Devnet. Cada wallet propietaria administra sus vehículos y el historial de repostajes asociado a cada uno. El importe de cada carga se calcula **dentro del programa On-Chain**, no en el navegador.

## 1. Propósito y justificación temática

GasolinaTrack resuelve un problema distinto al de un registro comercial o de ventas: llevar un control de **consumo y gasto de combustible por vehículo**. No hay compradores, pedidos, productos ni inventario. La unidad de organización es el vehículo y el evento registrado es una carga de gasolina.

El proyecto es una implementación propia: el modelo de datos, las semillas PDA, las reglas de integridad cronológica y la interfaz se diseñaron para este caso de uso concreto.

### Aporto propio

- Doble PDA por propietario: `["vehicle", owner, vehicle_id]` y `["fuel", owner, vehicle_id, sequence]`.
- Contador `entry_seq` dentro del perfil: produce PDAs únicas y mantiene el orden cronológico sin depender del reloj del sistema.
- Conteo `active_entries` para exigir al cliente el conjunto completo de cargas al modificar o eliminar, evitando que se oculten registros para falsificar el kilometraje.
- Verificación cruzada de autoría, PDA y relación vehículo-carga en cada instrucción.
- Regla de borrado restringido: solo la carga más reciente, con `close` y devolución de rent.
- Recálculo del último kilómetro del vehículo tanto al editar como al eliminar.
- Aritmética entera con producto intermedio en `u128` para evitar overflow y pérdida de precisión.

## 2. Tecnologías

| Capa | Tecnología | Versión |
| --- | --- | --- |
| Programa | Rust + Anchor (`anchor-lang`) | 0.32.1 |
| Cliente | `@coral-xyz/anchor` | 0.32.1 |
| Web3 | `@solana/web3.js` | 1.99.0 |
| Wallet | Wallet Adapter (Phantom) | react 0.15.40 / ui 0.9.40 |
| Frontend | React + Vite + TypeScript | 18.3.1 / 5.4.20 / 5.6.3 |
| Pruebas | Anchor + Mocha + Chai | — |
| Red | Solana Devnet | `https://api.devnet.solana.com` |

> Se usa `@solana/web3.js@1.99.0` porque es la rama declarada como peer dependency por `@solana/wallet-adapter-react@0.15.40`. La rama 3.x no es compatible con ese adapter.

## 3. Arquitectura

```
Wallet (Phantom)
      │ firma transacciones
      ▼
React / Vite  ──►  AnchorProvider  ──►  Programa Anchor (Devnet)
      │                                      │
      └── lee cuentas ────────────────────────┘
                                              │
                         VehicleProfile (PDA)  FuelEntry (PDA por secuencia)
```

El navegador prepara las cuentas y calcula las PDAs, pero **no decide** los importes ni valida las reglas de negocio: esas comprobaciones viven en `programs/gasolinatrack/src/lib.rs`.

## 4. Estructura

```
gasolinatrack/
├── Anchor.toml                    Configuración de Devnet y script de pruebas
├── Cargo.toml                     Workspace Rust
├── package.json                   Comandos build/test/deploy
├── .gitignore
├── programs/gasolinatrack/
│   ├── Cargo.toml
│   └── src/lib.rs                 Programa: cuentas, instrucciones y errores
├── app/
│   ├── package.json
│   ├── index.html
│   ├── vite.config.ts
│   ├── tsconfig.json
│   ├── tsconfig.tests.json
│   ├── .env.example
│   ├── src/
│   │   ├── config.ts              Program ID y RPC por defecto
│   │   ├── main.tsx               Providers de conexión y wallet
│   │   ├── App.tsx                Panel principal y formularios
│   │   ├── styles.css
│   │   ├── client/
│   │   │   ├── pdas.ts            Derivación de PDAs
│   │   │   ├── format.ts          Conversión de unidades enteras a texto
│   │   │   └── gasolinatrack.ts   create / query / update / close
│   │   └── idl/
│   │       ├── gasolinatrack.json IDL generado por `anchor build`
│   │       └── gasolinatrack.ts   Tipo generado por `anchor idl type`
│   └── tests/gasolinatrack.ts     10 pruebas obligatorias + 2 adicionales
├── idl/gasolinatrack.json         Copia del IDL para el programa
├── scripts/
│   ├── generate-program-keypair.mjs
│   ├── deploy-devnet.mjs          Despliegue directo con BPFLoaderUpgradeab1e
│   └── verify-idl.mjs             Verifica discriminadores y PDAs sin red
└── target/deploy/                 Keypair del programa usado en Devnet
```

## 5. Cuentas, semillas y unidades

### `VehicleProfile`

| Campo | Tipo | Significado |
| --- | --- | --- |
| `owner` | `Pubkey` | Wallet propietaria |
| `vehicle_id` | `String` | Identificador corto (`<= 32` caracteres) |
| `latest_odometer_m` | `u64` | Kilometraje más reciente, en metros |
| `created_at` | `i64` | Unix timestamp en segundos |
| `entry_seq` | `u64` | Próxima secuencia (semilla de la siguiente carga) |
| `active_entries` | `u64` | Número de cargas activas |
| `bump` | `u8` | Bump de la PDA |

PDA: `["vehicle", owner_pubkey, vehicle_id_bytes]`

### `FuelEntry`

| Campo | Tipo | Significado |
| --- | --- | --- |
| `owner` | `Pubkey` | Wallet propietaria |
| `vehicle` | `Pubkey` | PDA del perfil al que pertenece |
| `sequence` | `u64` | Número de secuencia del vehículo |
| `odometer_m` | `u64` | Kilómetro de la carga, en metros |
| `liters_ml` | `u64` | Litros, en mililitros |
| `price_milli` | `u64` | Precio por litro, en milésimas |
| `total_milli` | `u64` | Importe calculado en el programa |
| `created_at` | `i64` | Unix timestamp en segundos |
| `bump` | `u8` | Bump de la PDA |

PDA: `["fuel", owner_pubkey, vehicle_id_bytes, sequence_le_bytes]`

### Unidades enteras

| Magnitud | Unidad | Ejemplo |
| --- | --- | --- |
| Odómetro | metros | `123.456 km` → `123456` |
| Litros | mililitros | `40,000 L` → `40000` |
| Precio / litro | milésimas de moneda | `1,500` → `1500` |
| Importe total | milésimas de moneda | `40000 * 1500 / 1000 = 60000` |

El producto se calcula en `u128` y se convierte a `u64` con comprobación de desbordamiento.

## 6. Instrucciones

| Instrucción | Descripción |
| --- | --- |
| `create_vehicle(vehicle_id)` | Crea el perfil PDA del vehículo. |
| `register_entry(odometer_m, liters_ml, price_milli)` | Registra una carga, calcula el importe y actualiza secuencia, contador y kilometraje. |
| `update_entry(odometer_m, liters_ml, price_milli)` | Modifica una carga y recalcula importe y último kilometraje. |
| `delete_entry()` | Cierra solo la carga más reciente, actualiza el kilometraje restante y devuelve la rent al propietario. |

Para `update_entry` y `delete_entry`, el cliente entrega **todas las demás cargas activas** del vehículo en `remaining_accounts`. El programa verifica que la cantidad coincida con `active_entries - 1`, que no haya duplicados y que cada cuenta pertenezca al mismo propietario y vehículo. Así se conserva el orden cronológico y se recalcula el kilometraje sin confiar en el cliente.

### Validaciones y errores

| Código | Error | Condición |
| --- | --- | --- |
| 6000 | `EmptyVehicleId` | ID de vehículo vacío |
| 6001 | `VehicleIdTooLong` | Más de 32 caracteres |
| 6002 | `InvalidLiters` | Litros iguales o inferiores a cero |
| 6003 | `InvalidPrice` | Precio igual o inferior a cero |
| 6004 | `InvalidOdometer` | Kilómetro cero, no creciente o que rompe el orden |
| 6005 | `Unauthorized` | Firmante distinto del propietario |
| 6006 | `InvalidVehicleRelation` | Carga de otro vehículo |
| 6007 | `InvalidEntrySet` | Conjunto de cargas incompleto o ajeno |
| 6008 | `ChronologyViolation` | La edición invierte el orden de los kilómetros |
| 6009 | `EntryNotLatest` | Intentar borrar una carga que no es la última |
| 6010 | `ArithmeticOverflow` | Desbordamiento al calcular el importe |

Además, Anchor valida automáticamente firmantes, semillas PDA (`constraint` y `bump`) y la relación de `close = owner`.

## 7. Instalación

Requisitos: Node >= 20, Rust stable, Anchor CLI 0.32.1 y `cargo-build-sbf`. En Windows también hacen falta Visual Studio Build Tools (para `link.exe`); no es obligatorio WSL.

```powershell
cd gasolinatrack
npm install                 # comandos del workspace (opcional)
cd app
npm install
cp .env.example .env        # en Windows: Copy-Item .env.example .env
cd ..
```

## 8. Devnet

### Estado real de este proyecto

- Se generó un keypair real en `target/deploy/gasolinatrack-keypair.json`.
- Program ID generado: `7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2`.
- Ese ID aparece en `Anchor.toml`, `declare_id!`, `app/src/config.ts` y en el IDL.
- El programa ya compila: `anchor build` generó `target/deploy/gasolinatrack.so` y el IDL real en `target/idl/gasolinatrack.json`.
- **Desplegado en Devnet**: la cuenta `7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2` es ejecutable y pertenece a `BPFLoaderUpgradeab1e11111111111111111111111`.
- Firma de despliegue: `3MKq6dZSSCEUUscfv8As1c4sqN7xbuYTwZxhUL6wrKoQ97vHS2X9smNjVmzPTxmpBkJbDVEMMeaCBnGSrFpphhSs` (slot `525336599`, `meta.err = null`).
- Explorer: https://explorer.solana.com/address/7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2?cluster=devnet
- Transacción: https://explorer.solana.com/tx/3MKq6dZSSCEUUscfv8As1c4sqN7xbuYTwZxhUL6wrKoQ97vHS2X9smNjVmzPTxmpBkJbDVEMMeaCBnGSrFpphhSs?cluster=devnet

### Herramientas instaladas en este entorno

```bash
winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
cargo install cargo-build-sbf --version 4.6.0 --locked
anchor build          # OK: .so + IDL real
anchor idl type target/idl/gasolinatrack.json -o app/src/idl/gasolinatrack.ts
cp target/idl/gasolinatrack.json app/src/idl/gasolinatrack.json
cp target/idl/gasolinatrack.json idl/gasolinatrack.json
```

### Pasos exactos para desplegar manualmente

Necesitas una wallet de Devnet con SOL. El faucet RPC público cerró (`410 Gone`), pero el faucet web https://faucet.solana.com sí funciona para personas. La wallet usada aquí se financió con 5 SOL de Devnet por ese medio.

```bash
# 1. Configurar cluster y wallet
solana config set --url devnet
solana-keygen new --no-bip39-passphrase -o ~/.config/solana/id.json   # si no existe
# financiar la wallet con SOL de Devnet antes de continuar

# 2. Sincronizar IDs y comprobar que coinciden
anchor keys sync
anchor keys list

# 3. Desplegar con el keypair incluido
anchor deploy --program-name gasolinatrack --provider.cluster devnet \
  --program-keypair target/deploy/gasolinatrack-keypair.json

# 4. Verificar en Explorer
solana program show 7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2 --url devnet
```

> En este equipo `anchor deploy` terminó con `program not found` (fallo del CLI de Anchor 0.32.1 al buscar el binario). El despliegue real se hizo con `scripts/deploy-devnet.mjs`, que habla directamente con `BPFLoaderUpgradeab1e` y dejó la cuenta ejecutable. Para repetirlo:
>
> ```bash
> node scripts/deploy-devnet.mjs
> ```
>
> El script usa `~/.config/solana/id.json` como payer y `target/deploy/gasolinatrack-keypair.json` como programa. Admite `BUFFER_PUBKEY` y `START_OFFSET` para reanudar si el RPC corta la conexión a mitad de la carga del `.so`.

## 9. Comandos

```bash
# Desde gasolinatrack/
npm run build              # anchor build
npm test                   # ts-mocha sobre app/tests (Devnet; requiere ANCHOR_PROVIDER_URL y ANCHOR_WALLET)
npm run idl                # anchor idl build
npm run deploy:devnet      # anchor deploy ( CLI 0.32.1 puede fallar con "program not found")
npm run deploy:devnet:manual # despliegue directo con BPFLoaderUpgradeab1e (usado aquí)
npm run keys:sync          # anchor keys sync
npm run frontend:dev       # npm --prefix app run dev
npm run frontend:build     # npm --prefix app run build
npm run frontend:typecheck # npm --prefix app run typecheck

# Verificación sin red
node scripts/verify-idl.mjs
node scripts/generate-program-keypair.mjs

# Desde gasolinatrack/app/
npm run typecheck
npm run build
npm run test:anchor
```

### Pruebas incluidas

1. Creación de perfil con propietario y PDA correctos.
2. Registro de carga e importe calculado por el programa.
3. Consulta filtrada por vehículo.
4. Modificación con recálculo del importe y del kilometraje.
5. Rechazo de litros `<= 0`.
6. Rechazo de kilometraje inválido (cero e igual al anterior).
7. Rechazo de operaciones de wallet ajena.
8. Rechazo de eliminación de una carga no reciente.
9. Eliminación correcta de la carga más reciente y devolución de rent.
10. Actualización del kilometraje del vehículo tras la eliminación.
11. Rechazo de modificación que rompe la cronología.
12. Rechazo de identificador de vehículo vacío.

Las pruebas están escritas en `app/tests/gasolinatrack.ts`, usan `AnchorProvider.env()` e IDs de vehículo únicos por ejecución, por lo que pueden repetirse sin colisiones. **Ejecutadas realmente contra Devnet: 12 passing, exit 0.** El comando que funciona en este entorno es:

```bash
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
ANCHOR_WALLET=~/.config/solana/id.json \
npm --prefix app run test:anchor
```

`anchor test` con `--provider.cluster devnet` falla en este CLI con `program not found`, por eso se invoca el script de pruebas directamente con las dos variables de entorno. La wallet ajena de la prueba 7 se financia con una transferencia desde el provider porque el faucet RPC está cerrado.

## 10. Estado de verificación

| Elemento | Estado | Evidencia |
| --- | --- | --- |
| Estructura y archivos | Verificado | Árbol de archivos |
| Keypair del programa | Verificado | ID derivado e impreso por `generate-program-keypair.mjs` |
| Formato/sintaxis Rust | Verificado | `cargo fmt --check` → exit 0 |
| Manifiesto Rust | Verificado | `cargo metadata --no-deps` → OK |
| IDL generado por Anchor | Verificado | `anchor idl build` → `target/idl/gasolinatrack.json` |
| Coherencia del IDL | Verificado | `verify-idl.mjs` → 17/17 OK |
| Compilación on-chain | Verificado | `anchor build` → exit 0, `gasolinatrack.so` (230 KB) |
| Tipos del cliente y frontend | Verificado | `tsc -b` → exit 0 |
| Build de producción | Verificado | `vite build` → `dist/` generado |
| Tipos de pruebas | Verificado | `tsc -p tsconfig.tests.json --noEmit` → exit 0 |
| Pruebas reales en Devnet | Verificado | `npm --prefix app run test:anchor` → **12 passing**, exit 0 (última corrida 19s) |
| Despliegue en Devnet | Verificado | `scripts/deploy-devnet.mjs` → `DEPLOYED_OK=true`, cuenta ejecutable |
| Explorer / firma de tx | Verificado | Slot `525336599`, `meta.err = null`, enlaces en §8 |

### Errores del entorno ya resueltos

1. `error: linker 'link.exe' not found` → se instalaron Visual Studio Build Tools con la carga de trabajo VCTools.
2. `error: no such command: 'build-sbf'` → se instaló `cargo-build-sbf 4.6.0`.
3. Error de lifetimes en `load_other_entries` al compilar de verdad → se cambió para devolver datos copiados (`OtherEntry`) y deserializar con `try_deserialize`.
4. El IDL real incluye metadatos PDA → el cliente usa `accountsStrict(...)` y los tipos se regeneraron con `anchor idl type`.

### Nota sobre el faucet y el despliegue

El faucet RPC (`https://api.devnet.solana.com/requestAirdrop`) responde `410 Gone`. El faucet web oficial https://faucet.solana.com sí funcionó y entregó 5 SOL a la wallet del provider, con los que se pagaron el buffer, el despliegue y las transacciones de prueba. Quedaban ≈0,66 SOL al cerrar.

Durante la carga del `.so` el RPC público devolvió varios `429 Too Many Requests`; el script `scripts/deploy-devnet.mjs` permite reanudar con `BUFFER_PUBKEY` / `START_OFFSET`. El despliegue final se confirmó con `DEPLOYED_OK=true`.

### Validador local (contexto del entorno)

```
thread 'http.worker0' panicked at surfpool-core-0.1.2/src/rpc/full.rs:413:9: not implemented
TypeError: fetch failed — CAUSE: SocketError: other side closed  (getBalance / requestAirdrop)
```

Surfpool 0.1.2 es el único validador local que compila en Windows sin WSL, pero su RPC no cubre lo que Anchor necesita. No hizo falta: las pruebas se ejecutaron contra Devnet. En Linux/WSL también pueden ejecutarse con `solana-test-validator` oficial y `anchor test --skip-build`.

## 11. Frontend y operaciones

1. Conectar Phantom en Devnet.
2. Registrar un vehículo con un ID corto.
3. Registrar cargas indicando kilómetro, litros y precio por litro (hasta 3 decimales).
4. Ver métricas: kilometraje actual, litros acumulados, gasto acumulado y precio promedio.
5. Editar o eliminar desde el historial; ambas acciones piden confirmación.
6. Cada operación muestra estado pendiente, confirmado (con firma) o error, y recarga los datos.

La wallet desconectada, la ausencia de vehículos y la ausencia de cargas tienen estados explícitos. No hay datos simulados.

## 12. Seguridad

- Solo el `owner` firmante puede modificar o cerrar sus cuentas.
- Las semillas PDA impiden sustituir cuentas por otras ajenas.
- `entry.vehicle == vehicle.key()` evita mezclar cargas de distintos vehículos.
- `active_entries` y la validación de `remaining_accounts` impiden ocultar cargas.
- El importe y las validaciones numéricas se ejecutan on-chain.
- Aritmética entera con `checked_*` y producto en `u128`.
- `close = owner` devuelve el alquiler únicamente al propietario.

## 13. Evidencias obtenidas

1. `anchor build` → exit 0, `target/deploy/gasolinatrack.so` (230.248 bytes).
2. `anchor keys list` → `7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2`.
3. `node scripts/verify-idl.mjs` → PASS, 17/17 comprobaciones del IDL real.
4. `npm.cmd --prefix app run build` → `tsc -b && vite build` correcto.
5. `npx.cmd --prefix app tsc -p app/tsconfig.tests.json --noEmit` → exit 0.
6. `cargo fmt --check` → exit 0.
7. Despliegue Devnet → `DEPLOYED_OK=true`, firma `3MKq6dZSS…pBkJbDVEMMeaCBnGSrFpphhSs`, slot `525336599`, `meta.err = null`.
8. Cuenta del programa verificada en RPC: `executable = true`, owner `BPFLoaderUpgradeab1e…`.
9. Pruebas reales en Devnet → **12 passing**, exit 0 (última corrida 19s); las 12 incluyen las 10 obligatorias y 2 adicionales.
10. Enlaces verificables: [programa en Explorer](https://explorer.solana.com/address/7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2?cluster=devnet) y [transacción de despliegue](https://explorer.solana.com/tx/3MKq6dZSSCEUUscfv8As1c4sqN7xbuYTwZxhUL6wrKoQ97vHS2X9smNjVmzPTxmpBkJbDVEMMeaCBnGSrFpphhSs?cluster=devnet).

Las firmas de las operaciones funcionales, las direcciones públicas y el detalle resultado esperado / observado se recopilan en [`evidence/EVIDENCIAS.md`](evidence/EVIDENCIAS.md). El volcado de la comprobación realizada directamente contra RPC (8 transacciones `finalized` con `err = null` y estado final de las cuentas) está en [`evidence/verificacion-rpc.txt`](evidence/verificacion-rpc.txt). La checklist admite capturas **o** al menos una transacción verificable; se entregan ocho transacciones verificables en Explorer. Si se ejecuta en local con Phantom, se puede añadir `evidence/frontend.png` como prueba visual complementaria.
