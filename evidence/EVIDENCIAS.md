# Evidencias verificables — GasolinaTrack

**Program ID (Devnet):** `7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2`
**RPC usada para verificar:** `https://api.devnet.solana.com`
**Programa en Explorer:** https://explorer.solana.com/address/7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2?cluster=devnet
**Despliegue:** https://explorer.solana.com/tx/3MKq6dZSSCEUUscfv8As1c4sqN7xbuYTwZxhUL6wrKoQ97vHS2X9smNjVmzPTxmpBkJbDVEMMeaCBnGSrFpphhSs?cluster=devnet — `finalized`, `err = null`, slot `525336599`.

Este archivo sigue el formato solicitado por WayLearn: **código/revisión, Program ID, direcciones públicas, firmas cuando existan, resultado esperado y resultado observado**. No incluye claves privadas, frases semilla ni datos personales.

## Estado de la evidencia

La checklist admite *capturas de pantalla **o al menos una transacción verificable***. Se entregan **ocho transacciones verificables en Devnet** (1 de despliegue + 7 funcionales), todas `finalized` con `err = null`, más el estado final de las cuentas leído directamente por RPC el 30-nov-2026. El volcado de esa verificación está en [`verificacion-rpc.txt`](verificacion-rpc.txt).

No se adjunta `frontend.png`: el entorno de auditoría no tiene Phantom instalado. La rama alternativa de la checklist queda cubierta por las firmas anteriores. Al ejecutar en local con Phantom, se puede añadir la captura sin cambiar el resto del paquete.

### Direcciones públicas de la corrida funcional

| Elemento | Dirección |
| --- | --- |
| Owner / wallet firmante | `5F6Jyyx8ZeBDheCcUjtbYmMnJpS8xZW1xg9NdenHiWZD` |
| VehicleProfile `TEST-MWSVHVXA` | `9CLWqRpojXUVtvKGMCAkBK7D573fa3KaQ1rw9woSVpoa` |
| FuelEntry secuencia 0 (editada) | `5VuSaijaUdQvJ7SeRh7HbaY5t9H9jPVTm8nCtAA592LX` |
| FuelEntry secuencia 1 (cerrada) | `C3psV8E6MQnHGCW5r9idijDZvgyE1PxTYaosGUWoW8iS` |
| FuelEntry secuencia 2 | `CYughCrNHbk3ghbdMT7cxPgAJs73HjjJncpdctq3NkEn` |
| VehicleProfile `OTRO-MWSVHVXA` (filtro) | `8HoSH9eDC5iFxqw4NQHZXhmvwXy8pVQXpSertVS9fBcm` |

## Recorrido funcional

Los `args` se decodificaron de los datos de instrucción tal como están en la cadena: `(odómetro_m, litros_ml, precio_milli)`. `total_milli = litros_ml × precio_milli / 1000`.

| Caso | Cuenta / PDA | Resultado esperado | Resultado observado | Firma / evidencia |
| --- | --- | --- | --- | --- |
| Crear vehículo `TEST-MWSVHVXA` | `["vehicle", owner, vehicle_id]` | Perfil con `owner`, `latest_odometer_m = 0`, `active_entries = 0` | Slot `525337924`, `finalized`, `err = null`. El perfil existe y es propiedad de la wallet anterior | [3vxSq4nx…GRmHkcdDY](https://explorer.solana.com/tx/3vxSq4nxziMUGqyMFMBvbpwVm6n46FdbjuXaoVZmNfZtWoamCYrDQNv8V3jMiLSNqnYBhDi6uuECQdqGRmHkcdDY?cluster=devnet) |
| Registrar 1.ª carga | `["fuel", owner, vehicle_id, 0]` | `total_milli = 60000` | Slot `525337929`, `finalized`, `err = null`. Args `(120000, 40000, 1500)` → `40000×1500/1000 = 60000` | [SoM11HLF…JLR](https://explorer.solana.com/tx/SoM11HLFWRrBBiM2mJjvSaeDNwB8vv52nDSCQ8HzCNj4nTBZRTsXY2R4xiRKnEmWstzNxAZLt2EfnJ3GCfYNJLR?cluster=devnet) |
| Leer cargas del vehículo | Filtro `memcmp` por `vehicle` y `owner` | Solo las cargas de ese vehículo, ordenadas por secuencia | Sin firma (lectura RPC). Estado final: 2 cuentas `FuelEntry` activas para este `vehicle`, secuencias 0 y 2 | Lectura pública |
| Modificar 1.ª carga | Misma PDA de la secuencia 0 | `total_milli = 65600`, odómetro `121000` | Slot `525337938`, `finalized`, `err = null`. Args `(121000, 41000, 1600)` → `65600`. La cuenta final conserva esos valores | [27PiXktB…rvHvc9](https://explorer.solana.com/tx/27PiXktBCcZAEFKfTky3TTe3xsSe78xEFMd5FgYuVD3JPU1x754vHkXmoxJFJLdp7zSJbpu3WRA9u5ibVdryHvc9?cluster=devnet) |
| Rechazar litros = 0 | Sin cuenta nueva | Error `InvalidLiters`, sin cambios | Rechazo en preflight; no hay tx en Explorer. Se reproduce con la prueba 5 | Log de pruebas / sin tx |
| Rechazar kilometraje no creciente | Sin cuenta nueva | Error `InvalidOdometer` | Rechazo en preflight. Prueba 6 | Log de pruebas / sin tx |
| Rechazar wallet ajena | PDA derivada con otro `owner` | Error de seeds/autoridad, sin cambios | Rechazo en preflight. Prueba 7 | Log de pruebas / sin tx |
| Registrar 2.ª carga | `["fuel", owner, vehicle_id, 1]` | `total_milli = 17000` | Slot `525337970`, `finalized`, `err = null`. Args `(130000, 10000, 1700)` → `17000` | [bg4cUB9y…BTke724iFg8Kc](https://explorer.solana.com/tx/bg4cUB9yed2CiFxPjVVCzLCZtwYaMw4dE1pfa8nH7UuDcTy73T9PN2aUz3E6PpzJxWEw1RfLMSBTke724iFg8Kc?cluster=devnet) |
| Rechazar borrar carga no última | Carga de secuencia menor | Error `EntryNotLatest` | Rechazo en preflight. Prueba 8 | Log de pruebas / sin tx |
| Cerrar carga más reciente | PDA de la secuencia 1 | Cuenta cerrada, rent devuelta al `owner`, `active_entries - 1` | Slot `525337984`, `finalized`, `err = null`. `remaining_accounts` incluye la carga 0, es decir, el conjunto completo. RPC confirma que la PDA de la secuencia 1 **ya no existe** | [2aUzip6F…O3b3s19](https://explorer.solana.com/tx/2aUzip6FhedaicHe3C1pBWF1UWAy4GZ2BW3LJDozp29TWNDMZRJHy9HoCymWxGc8ioC7W2fXY3DkRfJC8C3b3s19?cluster=devnet) |
| Recalcular odómetro tras borrado | `VehicleProfile` | `latest_odometer_m = 121000` tras el borrado | Según la regla del programa y la secuencia de txs, tras el borrado quedó en `121000` y `active_entries = 1`; la 3.ª carga lo llevó a `140000` y `active_entries = 2`, que es el estado final confirmado por RPC (sección siguiente) | [`verificacion-rpc.txt`](verificacion-rpc.txt) |
| Rechazar edición que invierte cronología | Carga intermedia | Error `ChronologyViolation` | Rechazo en preflight. Prueba extra 1 | Log de pruebas / sin tx |
| Rechazar ID de vehículo vacío | Sin cuenta nueva | Error `EmptyVehicleId` | Rechazo en preflight. Prueba extra 2 | Log de pruebas / sin tx |
| Crear otro vehículo para el filtro | `["vehicle", owner, "OTRO-MWSVHVXA"]` | Perfil independiente, no aparece al filtrar el primero | Slot `525337934`, `finalized`, `err = null` | [4YqmJsxs…ioFSBA](https://explorer.solana.com/tx/4YqmJsxs4MAVbkik7WeovUM5JDoZ1z8GGRgURAmNCdUZLteqop8bqPMnrv29iB72zZRm75zhvKrE47chNDioFSBA?cluster=devnet) |
| Registrar 3.ª carga | `["fuel", owner, vehicle_id, 2]` | `total_milli = 21600` | Slot `525337991`, `finalized`, `err = null`. Args `(140000, 12000, 1800)` → `21600`. Cuenta final verificada por RPC | [46TjY3Ag…n8u5ndG](https://explorer.solana.com/tx/46TjY3AgBgW32QPUnSGyX6eG7FCLqaYiC9ZBbtwhhBxcEDoWCLqtPLv6Kdt2BoLKMKK3zMjZUYijne6Y9n8u5ndG?cluster=devnet) |

## Estado final leído por RPC (30-nov-2026)

```
VehicleProfile 9CLWqRpo…: vehicle_id=TEST-MWSVHVXA latest_odometer_m=140000
                         entry_seq=3 active_entries=2 bump=255
FuelEntry seq0 5VuSaija…: odometer_m=121000 liters_ml=41000 price_milli=1600
                         total_milli=65600 bump=252
FuelEntry seq1 C3psV8E6…: CUENTA NO EXISTE (cerrada con close = owner)
FuelEntry seq2 CYughCrN…: odometer_m=140000 liters_ml=12000 price_milli=1800
                         total_milli=21600 bump=255
```

## Cómo corresponde esto a los criterios

- **Creación, lectura y modificación:** filas 1–4 y 13.
- **Autoridad y pertenencia:** la wallet firmante es la `owner` de todos los PDAs; la fila 7 documenta el rechazo de una wallet ajena; las constraints están en `programs/gasolinatrack/src/lib.rs`.
- **Baja condicionada por regla del programa:** filas 8 y 10 (`EntryNotLatest` + `close = owner`).
- **Firma, confirmación, actualización y errores:** las 7 firmas están `finalized` con `err = null`; los rechazos aparecen como `InvalidLiters`, `InvalidOdometer`, `Unauthorized`/`ConstraintSeeds`, `EntryNotLatest`, `ChronologyViolation` y `EmptyVehicleId`.
- **Reproducibilidad:** todos los enlaces apuntan a Explorer de Devnet; `verificar-firmas.mjs` y `verificacion-rpc.txt` permiten repetir la comprobación sin depender del autor.
- **Aporte propio:** secuencia monotónica por vehículo, conjunto completo de cargas en `remaining_accounts` y recálculo del odómetro al editar/borrar, explicados en el README §1 y §6.

## Reproducción local (opcional)

```bash
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
ANCHOR_WALLET=~/.config/solana/id.json \
npm test 2>&1 | tee evidence/test-output.txt

node evidence/verificar-firmas.mjs \
  3vxSq4nxziMUGqyMFMBvbpwVm6n46FdbjuXaoVZmNfZtWoamCYrDQNv8V3jMiLSNqnYBhDi6uuECQdqGRmHkcdDY \
  SoM11HLFWRrBBiM2mJjvSaeDNwB8vv52nDSCQ8HzCNj4nTBZRTsXY2R4xiRKnEmWstzNxAZLt2EfnJ3GCfYNJLR \
  27PiXktBCcZAEFKfTky3TTe3xsSe78xEFMd5FgYuVD3JPU1x754vHkXmoxJFJLdp7zSJbpu3WRA9u5ibVdryHvc9 \
  bg4cUB9yed2CiFxPjVVCzLCZtwYaMw4dE1pfa8nH7UuDcTy73T9PN2aUz3E6PpzJxWEw1RfLMSBTke724iFg8Kc \
  2aUzip6FhedaicHe3C1pBWF1UWAy4GZ2BW3LJDozp29TWNDMZRJHy9HoCymWxGc8ioC7W2fXY3DkRfJC8C3b3s19 \
  46TjY3AgBgW32QPUnSGyX6eG7FCLqaYiC9ZBbtwhhBxcEDoWCLqtPLv6Kdt2BoLKMKK3zMjZUYijne6Y9n8u5ndG
```

`npm test` usa `npm --prefix app run test:anchor`, que es el comando que funciona en este entorno. Para la captura del frontend, ejecutar la app con `npm --prefix app run dev` y conectar Phantom en Devnet.
