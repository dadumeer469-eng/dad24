import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { CheckCircle2, Clock3, Eye, LoaderCircle, MessageSquareText, X } from "lucide-react";
import { db } from "../firebase";

interface AdminComplaint {
  id: string;
  source?: string;
  customerName?: string;
  customerPhone?: string;
  orderId?: string;
  orderDetails?: string;
  restaurantName?: string;
  restaurantPhone?: string;
  description?: string;
  photoDataUrl?: string;
  status?: "pending" | "resolved" | string;
  createdAt?: unknown;
}

type ComplaintFilter = "all" | "pending" | "resolved";

function createdAtMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (value && typeof value === "object") {
    const timestamp = value as { toMillis?: () => number; seconds?: number };
    if (typeof timestamp.toMillis === "function") return timestamp.toMillis();
    if (typeof timestamp.seconds === "number") return timestamp.seconds * 1000;
  }
  return typeof value === "number" ? value : 0;
}

function formatCreatedAt(value: unknown): string {
  const millis = createdAtMillis(value);
  return millis ? new Date(millis).toLocaleString("en-PK") : "Date unavailable";
}

export default function AdminComplaintsPanel() {
  const [complaints, setComplaints] = useState<AdminComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<ComplaintFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const selectedComplaint = complaints.find((complaint) => complaint.id === selectedId) || null;

  useEffect(() => {
    const complaintsQuery = query(
      collection(db, "contact_messages"),
      where("type", "==", "munchi_complaint"),
    );
    return onSnapshot(
      complaintsQuery,
      (snapshot) => {
        setComplaints(
          snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id }) as AdminComplaint),
        );
        setError("");
        setLoading(false);
      },
      (snapshotError) => {
        console.error("Could not load Admin Panel complaints:", snapshotError);
        setError("Shikayaat load nahi ho sakin. Firestore permissions ya index check karein.");
        setLoading(false);
      },
    );
  }, []);

  const visibleComplaints = useMemo(
    () =>
      complaints
        .filter((complaint) => filter === "all" || (complaint.status || "pending") === filter)
        .sort((a, b) => createdAtMillis(b.createdAt) - createdAtMillis(a.createdAt)),
    [complaints, filter],
  );

  const setStatus = async (complaint: AdminComplaint, status: "pending" | "resolved") => {
    setUpdatingId(complaint.id);
    setError("");
    try {
      await updateDoc(doc(db, "contact_messages", complaint.id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (updateError) {
      console.error("Could not update complaint status:", updateError);
      setError("Shikayat ka status update nahi ho saka. Dobara koshish karein.");
    } finally {
      setUpdatingId(null);
    }
  };

  const counts = useMemo(
    () => ({
      all: complaints.length,
      pending: complaints.filter((complaint) => (complaint.status || "pending") === "pending").length,
      resolved: complaints.filter((complaint) => complaint.status === "resolved").length,
    }),
    [complaints],
  );

  return (
    <section className="space-y-5 animate-fade-in text-white">
      <div className="glass-dark rounded-2xl border border-white/10 p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-[#E21B70]/15 p-2.5 text-pink-300">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-black uppercase tracking-wide">Customer Complaints</h2>
            <p className="mt-1 text-xs font-medium text-white/65">
              Munchi complaints and two-minute no-reply reports, newest first.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter complaints">
        {(["all", "pending", "resolved"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={`rounded-xl border px-3.5 py-2 text-xs font-black capitalize transition ${
              filter === value
                ? "border-[#E21B70] bg-[#E21B70] text-white"
                : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]"
            }`}
          >
            {value} <span className="ml-1 tabular-nums">{counts[value]}</span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm font-semibold text-red-200">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm font-semibold text-zinc-300">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Loading complaints…
        </div>
      ) : visibleComplaints.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
          <MessageSquareText className="mx-auto h-8 w-8 text-zinc-500" aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-zinc-300">No complaints in this view.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleComplaints.map((complaint) => {
            const status = complaint.status || "pending";
            return (
              <article
                key={complaint.id}
                className="rounded-2xl border border-white/10 bg-[#0B0D12] p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-black text-white">
                        {complaint.customerName || "Customer"}
                      </h3>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                        status === "resolved"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-amber-500/15 text-amber-200"
                      }`}>
                        {status}
                      </span>
                      {complaint.source === "order_followup" && (
                        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-black uppercase text-sky-200">
                          No-reply report
                        </span>
                      )}
                    </div>
                    <p className="mt-1 break-all text-xs text-zinc-400">
                      {complaint.customerPhone || "Phone unavailable"}
                      {complaint.orderId ? ` · Order ${complaint.orderId}` : ""}
                    </p>
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-zinc-200">
                      {complaint.description || "No description"}
                    </p>
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
                      <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCreatedAt(complaint.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(complaint.id)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-bold text-zinc-200 hover:bg-white/[0.06]"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Details
                    </button>
                    <button
                      type="button"
                      onClick={() => void setStatus(complaint, status === "resolved" ? "pending" : "resolved")}
                      disabled={updatingId === complaint.id}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600/90 px-2.5 text-xs font-black text-white hover:bg-emerald-600 disabled:opacity-50"
                    >
                      {updatingId === complaint.id ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {status === "resolved" ? "Reopen" : "Resolve"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedComplaint && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 sm:p-6">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-complaint-detail-title"
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#11141C] p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="admin-complaint-detail-title" className="text-lg font-black">
                  Complaint details
                </h3>
                <p className="mt-1 text-xs text-zinc-400">{formatCreatedAt(selectedComplaint.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close complaint details"
                className="rounded-lg p-2 text-zinc-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="mt-5 grid gap-3 sm:grid-cols-2">
              {[
                ["Customer", selectedComplaint.customerName],
                ["Phone", selectedComplaint.customerPhone],
                ["Order ID", selectedComplaint.orderId],
                ["Order details", selectedComplaint.orderDetails],
                ["Restaurant / shop", selectedComplaint.restaurantName],
                ["Restaurant phone", selectedComplaint.restaurantPhone],
                ["Status", selectedComplaint.status || "pending"],
                ["Source", selectedComplaint.source === "order_followup" ? "2-minute no-reply report" : "Munchi"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <dt className="text-[10px] font-black uppercase tracking-wide text-zinc-500">{label}</dt>
                  <dd className="mt-1 break-words whitespace-pre-wrap text-sm font-semibold text-zinc-100">
                    {value || "Not provided"}
                  </dd>
                </div>
              ))}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:col-span-2">
                <dt className="text-[10px] font-black uppercase tracking-wide text-zinc-500">Complaint</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">
                  {selectedComplaint.description || "Not provided"}
                </dd>
              </div>
            </dl>
            {selectedComplaint.photoDataUrl && (
              <figure className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <figcaption className="mb-2 text-xs font-bold text-zinc-300">Photo evidence</figcaption>
                <img
                  src={selectedComplaint.photoDataUrl}
                  alt="Customer-provided complaint evidence"
                  className="max-h-[50dvh] max-w-full rounded-lg object-contain"
                />
              </figure>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
