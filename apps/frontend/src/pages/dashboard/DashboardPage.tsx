import { useEffect, useState } from "react";
import {
  flushOfflineQueue,
  reserveStockWithOfflineFallback,
} from "../../api/endpoints/inventory.api";
import { listQueuedMutations } from "../../shared/offline/queue";

export default function DashboardPage() {
  const [siteId, setSiteId] = useState("");
  const [itemId, setItemId] = useState("");
  const [refDocId, setRefDocId] = useState("");
  const [actorId, setActorId] = useState("");
  const [qty, setQty] = useState("10");
  const [statusMsg, setStatusMsg] = useState("");
  const [queuedCount, setQueuedCount] = useState(0);

  const refreshQueue = async () => {
    const items = await listQueuedMutations();
    setQueuedCount(items.length);
  };

  useEffect(() => {
    refreshQueue();
    const onOnline = async () => {
      const synced = await flushOfflineQueue();
      if (synced > 0)
        setStatusMsg(`Sinkronisasi ${synced} antrean offline berhasil.`);
      await refreshQueue();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const idemKey = crypto.randomUUID();
    const res = await reserveStockWithOfflineFallback(
      {
        site_id: siteId.trim(),
        item_id: itemId.trim(),
        qty,
        ref_doc_type: "SO",
        ref_doc_id: refDocId.trim(),
        actor_id: actorId.trim(),
      },
      idemKey,
    );
    setStatusMsg(
      res.queued
        ? "Tersimpan di antrean offline (IndexedDB). Akan disinkronkan otomatis."
        : `Reservasi berhasil. Sisa available: ${res.data?.available_after ?? "-"}`,
    );
    await refreshQueue();
  };

  return (
    <main className="mx-auto max-w-2xl p-6 font-sans">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">ERP & WMS — Reservasi Stok</h1>
        <span className="rounded bg-slate-100 px-2.5 py-1 text-xs">
          Antrean offline: {queuedCount}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <input
          className="w-full rounded border p-2 text-sm"
          placeholder="Site UUID"
          value={siteId}
          onChange={(e) => setSiteId(e.target.value)}
          required
        />
        <input
          className="w-full rounded border p-2 text-sm"
          placeholder="Item UUID"
          value={itemId}
          onChange={(e) => setItemId(e.target.value)}
          required
        />
        <input
          className="w-full rounded border p-2 text-sm"
          placeholder="Ref Doc UUID (SO/TO)"
          value={refDocId}
          onChange={(e) => setRefDocId(e.target.value)}
          required
        />
        <input
          className="w-full rounded border p-2 text-sm"
          placeholder="Actor UUID"
          value={actorId}
          onChange={(e) => setActorId(e.target.value)}
          required
        />
        <input
          className="w-full rounded border p-2 text-sm"
          placeholder="Qty"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          required
        />
        <div className="flex gap-2">
          <button
            type="submit"
            className="rounded bg-slate-900 px-4 py-2 text-sm text-white"
          >
            Reserve Stok
          </button>
          <button
            type="button"
            onClick={async () => {
              const n = await flushOfflineQueue();
              setStatusMsg(`Sync manual: ${n} item terkirim.`);
              await refreshQueue();
            }}
            className="rounded border px-4 py-2 text-sm"
          >
            Sync Antrean
          </button>
        </div>
      </form>

      {statusMsg && (
        <p className="mt-4 rounded bg-slate-50 p-3 text-sm">{statusMsg}</p>
      )}
    </main>
  );
}
