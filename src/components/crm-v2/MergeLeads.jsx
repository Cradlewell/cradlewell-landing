"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Avatar, Modal, SecondaryButton, btn } from "./ui";
import { matchesSearch } from "./customers";
import { showPhone, waKey, leadNumbers } from "./whatsapp-inbox";
import { keepFirst } from "./merge-leads";

const Row = ({ lead, label }) => (
  <div className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
    <Avatar name={lead.name} />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-body font-medium text-ink">{lead.name}</span>
      <span className="block truncate text-small tabular-nums text-ink-4">{lead.customerId} · {lead.phone ? showPhone(waKey(lead.phone)) : "No phone number"} · {lead.stage}</span>
    </span>
    {label && <span className="shrink-0 text-small font-medium text-ink-3">{label}</span>}
  </div>
);

// Two leads, one family. onMerge(keep, gone) saves it and throws a message to show if it can't.
export default function MergeLeads({ lead, leads, onMerge, onClose }) {
  const [q, setQ] = useState("");
  const [other, setOther] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const found = q.trim() ? leads.filter((l) => l.id !== lead.id && matchesSearch(l, q)).slice(0, 6) : [];
  const [keep, gone] = other ? keepFirst(lead, other) : [];
  const noPhone = other && (!lead.phone || !other.phone);

  const merge = async () => {
    setBusy(true);
    setError(null);
    try {
      await onMerge(keep, gone);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Merge with another lead" onClose={busy ? null : onClose} width={480}>
      <div className="p-5">
        {!other ? (
          <>
            <p className="text-small text-ink-3">For one family with two leads, for example one number on the website and another on WhatsApp. Find the other lead of {lead.name}.</p>
            <label className="mt-3 flex h-9 items-center gap-2 rounded-md border border-line-control px-3 focus-within:border-brand">
              <Search className="h-4 w-4 text-ink-4" aria-hidden="true" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone number or customer ID" aria-label="Find the other lead" className="min-w-0 flex-1 bg-transparent text-body outline-none focus-visible:outline-none" />
            </label>
            <div className="mt-2 max-h-[40vh] space-y-1 overflow-y-auto">
              {found.map((l) => (
                <button key={l.id} type="button" onClick={() => setOther(l)} className="block w-full rounded-lg text-left hover:bg-surface-subtle"><Row lead={l} /></button>
              ))}
              {q.trim() && !found.length && <p className="py-2 text-small text-ink-4">Nobody matches.</p>}
            </div>
          </>
        ) : (
          <>
            <div className="space-y-2">
              <Row lead={keep} label="Stays" />
              <Row lead={gone} label="Joins it" />
            </div>
            <p className="mt-4 text-body text-ink-2">
              {gone.name}&apos;s chats, notes, follow-ups, consultations and payments move to {keep.customerId}, and {gone.customerId} is removed. Where both have a detail, the one on {keep.customerId} stays. Both numbers ({[...leadNumbers(keep), ...leadNumbers(gone)].map(showPhone).join(", ")}) then reach the same lead.
            </p>
            <p className="mt-2 text-small text-ink-4">Only merge leads you know are the same family. There is no undo button.</p>
            {(noPhone || error) && <p role="alert" className="mt-3 text-small text-red-700">{noPhone ? "Both leads need a phone number before they can be merged." : error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <SecondaryButton onClick={() => { setOther(null); setError(null); }} disabled={busy}>Back</SecondaryButton>
              <button type="button" onClick={merge} disabled={busy || noPhone} className={btn("primary")}>{busy ? "Merging…" : "Merge leads"}</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
