import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AnchorProvider } from "@coral-xyz/anchor";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import { PROGRAM_ID_STRING } from "./config";
import {
  createVehicle,
  deleteEntry,
  explainError,
  fetchEntries,
  fetchVehicles,
  registerEntry,
  updateEntry,
  type EntryView,
  type VehicleView,
} from "./client/gasolinatrack";
import {
  formatDate,
  formatKm,
  formatLiters,
  formatMoney,
} from "./client/format";

type Status = "idle" | "pending" | "confirmed" | "error";

/** Convierte una cadena decimal de hasta 3 decimales a unidades enteras (x1000). */
function parseToMilli(input: string): bigint | null {
  const text = input.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"));
}

function fromMilli(value: bigint): string {
  const absolute = value < 0n ? -value : value;
  return `${absolute / 1000n}.${(absolute % 1000n).toString().padStart(3, "0")}`;
}

export default function App() {
  const { connection } = useConnection();
  const { wallet, publicKey, connected } = useWallet();

  const programId = useMemo(() => {
    const configured = import.meta.env.VITE_PROGRAM_ID;
    return new PublicKey(configured || PROGRAM_ID_STRING);
  }, []);

  const provider = useMemo(() => {
    if (!wallet || !publicKey) return null;
    return new AnchorProvider(connection, wallet as never, {
      commitment: "confirmed",
    });
  }, [connection, wallet, publicKey]);

  const [vehicles, setVehicles] = useState<VehicleView[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [entries, setEntries] = useState<EntryView[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  const [newVehicleId, setNewVehicleId] = useState("");
  const [odometer, setOdometer] = useState("");
  const [liters, setLiters] = useState("");
  const [price, setPrice] = useState("");

  const [editTarget, setEditTarget] = useState<EntryView | null>(null);
  const [editOdometer, setEditOdometer] = useState("");
  const [editLiters, setEditLiters] = useState("");
  const [editPrice, setEditPrice] = useState("");

  const refreshVehicles = useCallback(async () => {
    if (!provider) {
      setVehicles([]);
      setSelectedId("");
      setEntries([]);
      return;
    }
    const found = await fetchVehicles(provider, programId);
    setVehicles(found);
    setSelectedId((current) =>
      current && found.some((item) => item.vehicleId === current)
        ? current
        : (found[0]?.vehicleId ?? ""),
    );
  }, [provider, programId]);

  const reloadAll = useCallback(async () => {
    if (!provider) return;
    const found = await fetchVehicles(provider, programId);
    setVehicles(found);
    const currentId =
      selectedId && found.some((item) => item.vehicleId === selectedId)
        ? selectedId
        : (found[0]?.vehicleId ?? "");
    setSelectedId(currentId);
    setEntries(
      currentId ? await fetchEntries(provider, currentId, programId) : [],
    );
  }, [provider, programId, selectedId]);

  useEffect(() => {
    void refreshVehicles().catch((error) => {
      setStatus("error");
      setMessage(explainError(error));
    });
  }, [refreshVehicles]);

  useEffect(() => {
    if (!provider || !selectedId) {
      setEntries([]);
      return;
    }
    let cancelled = false;
    void fetchEntries(provider, selectedId, programId)
      .then((found) => {
        if (!cancelled) setEntries(found);
      })
      .catch((error) => {
        if (!cancelled) {
          setStatus("error");
          setMessage(explainError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [provider, programId, selectedId]);

  const selectedVehicle = vehicles.find((item) => item.vehicleId === selectedId) ?? null;

  const totals = useMemo(() => {
    const totalLiters = entries.reduce((sum, item) => sum + item.litersMl, 0n);
    const totalSpend = entries.reduce((sum, item) => sum + item.totalMilli, 0n);
    const averagePrice =
      totalLiters > 0n ? (totalSpend * 1000n) / totalLiters : 0n;
    return { totalLiters, totalSpend, averagePrice };
  }, [entries]);

  async function run(action: () => Promise<string>, success: string) {
    if (!provider) return;
    setStatus("pending");
    setMessage("Transacción pendiente…");
    try {
      const signature = await action();
      setStatus("confirmed");
      setMessage(`${success} — firma: ${signature}`);
      await reloadAll();
    } catch (error) {
      setStatus("error");
      setMessage(explainError(error));
    }
  }

  function handleCreateVehicle(event: FormEvent) {
    event.preventDefault();
    void run(
      () => createVehicle(provider!, newVehicleId.trim(), programId),
      "Vehículo registrado",
    ).then(() => {
      setSelectedId(newVehicleId.trim());
      setNewVehicleId("");
    });
  }

  function handleRegisterEntry(event: FormEvent) {
    event.preventDefault();
    const odometerM = parseToMilli(odometer);
    const litersMl = parseToMilli(liters);
    const priceMilli = parseToMilli(price);
    if (odometerM === null || litersMl === null || priceMilli === null) {
      setStatus("error");
      setMessage("Usa números positivos con hasta 3 decimales.");
      return;
    }
    void run(
      () =>
        registerEntry(
          provider!,
          selectedId,
          odometerM,
          litersMl,
          priceMilli,
          programId,
        ),
      "Carga registrada",
    ).then(() => {
      setOdometer("");
      setLiters("");
      setPrice("");
    });
  }

  function openEdit(entry: EntryView) {
    setEditTarget(entry);
    setEditOdometer(fromMilli(entry.odometerM));
    setEditLiters(fromMilli(entry.litersMl));
    setEditPrice(fromMilli(entry.priceMilli));
  }

  function handleUpdate(event: FormEvent) {
    event.preventDefault();
    if (!editTarget) return;
    const odometerM = parseToMilli(editOdometer);
    const litersMl = parseToMilli(editLiters);
    const priceMilli = parseToMilli(editPrice);
    if (odometerM === null || litersMl === null || priceMilli === null) {
      setStatus("error");
      setMessage("Usa números positivos con hasta 3 decimales.");
      return;
    }
    if (!window.confirm("¿Confirmas la modificación de esta carga?")) return;
    void run(
      () =>
        updateEntry(
          provider!,
          selectedId,
          editTarget,
          entries,
          { odometerM, litersMl, priceMilli },
          programId,
        ),
      "Carga modificada",
    ).then(() => setEditTarget(null));
  }

  function handleDelete(entry: EntryView) {
    if (!window.confirm("¿Eliminar esta carga? Solo se puede borrar la última.")) {
      return;
    }
    void run(
      () => deleteEntry(provider!, selectedId, entry, entries, programId),
      "Carga eliminada; alquiler devuelto al propietario",
    );
  }

  return (
    <main className="layout">
      <header className="header">
        <div>
          <h1>GasolinaTrack</h1>
          <p>Registro de consumo de gasolina en Solana Devnet</p>
        </div>
        <WalletMultiButton />
      </header>

      {!connected && (
        <section className="card">
          <h2>Wallet desconectada</h2>
          <p>Conecta tu wallet de Solana en Devnet para comenzar.</p>
        </section>
      )}

      {connected && (
        <>
          <section className="card">
            <h2>Registrar vehículo</h2>
            <form onSubmit={handleCreateVehicle} className="form">
              <input
                aria-label="Identificador del vehículo"
                placeholder="Ej. AUTO-01"
                maxLength={32}
                value={newVehicleId}
                onChange={(event) => setNewVehicleId(event.target.value)}
                required
              />
              <button type="submit" disabled={status === "pending"}>
                Crear vehículo
              </button>
            </form>
          </section>

          <section className="card">
            <h2>Panel principal</h2>
            {vehicles.length === 0 ? (
              <p>Aún no tienes vehículos registrados.</p>
            ) : (
              <>
                <label className="field">
                  Vehículo seleccionado
                  <select
                    value={selectedId}
                    onChange={(event) => setSelectedId(event.target.value)}
                  >
                    {vehicles.map((vehicle) => (
                      <option key={vehicle.publicKey.toBase58()} value={vehicle.vehicleId}>
                        {vehicle.vehicleId}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="stats">
                  <div>
                    <span>Kilometraje actual</span>
                    <strong>
                      {selectedVehicle ? formatKm(selectedVehicle.latestOdometerM) : "—"} km
                    </strong>
                  </div>
                  <div>
                    <span>Litros acumulados</span>
                    <strong>{formatLiters(totals.totalLiters)} L</strong>
                  </div>
                  <div>
                    <span>Gasto acumulado</span>
                    <strong>{formatMoney(totals.totalSpend)}</strong>
                  </div>
                  <div>
                    <span>Precio promedio / L</span>
                    <strong>{formatMoney(totals.averagePrice)}</strong>
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="card">
            <h2>Registrar carga de gasolina</h2>
            <form onSubmit={handleRegisterEntry} className="form">
              <input
                aria-label="Kilómetro"
                placeholder="Kilómetro (km)"
                value={odometer}
                onChange={(event) => setOdometer(event.target.value)}
                required
              />
              <input
                aria-label="Litros"
                placeholder="Litros"
                value={liters}
                onChange={(event) => setLiters(event.target.value)}
                required
              />
              <input
                aria-label="Precio por litro"
                placeholder="Precio por litro"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                required
              />
              <button
                type="submit"
                disabled={status === "pending" || !selectedId}
              >
                Registrar carga
              </button>
            </form>
          </section>

          <section className="card">
            <h2>Historial de consumo</h2>
            {entries.length === 0 ? (
              <p>No hay cargas registradas para este vehículo.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Kilómetro</th>
                    <th>Litros</th>
                    <th>Precio / L</th>
                    <th>Importe</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.publicKey.toBase58()}>
                      <td>{formatDate(entry.createdAt)}</td>
                      <td>{formatKm(entry.odometerM)} km</td>
                      <td>{formatLiters(entry.litersMl)} L</td>
                      <td>{formatMoney(entry.priceMilli)}</td>
                      <td>{formatMoney(entry.totalMilli)}</td>
                      <td className="actions">
                        <button onClick={() => openEdit(entry)}>Editar</button>
                        <button onClick={() => handleDelete(entry)}>Eliminar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {editTarget && (
            <section className="card">
              <h2>Editar registro</h2>
              <form onSubmit={handleUpdate} className="form">
                <input
                  aria-label="Nuevo kilómetro"
                  value={editOdometer}
                  onChange={(event) => setEditOdometer(event.target.value)}
                  required
                />
                <input
                  aria-label="Nuevos litros"
                  value={editLiters}
                  onChange={(event) => setEditLiters(event.target.value)}
                  required
                />
                <input
                  aria-label="Nuevo precio"
                  value={editPrice}
                  onChange={(event) => setEditPrice(event.target.value)}
                  required
                />
                <button type="submit" disabled={status === "pending"}>
                  Guardar cambios
                </button>
                <button type="button" onClick={() => setEditTarget(null)}>
                  Cancelar
                </button>
              </form>
            </section>
          )}
        </>
      )}

      {status !== "idle" && connected && (
        <section className={`status status-${status}`} role="status">
          {message}
        </section>
      )}
    </main>
  );
}
