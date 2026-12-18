"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  addDropoffLocation,
  addReturnFile,
  closetDatePast,
  archiveReturn,
  listDropoffLocations,
  listReturnFiles,
  listReturnMembers,
  removeReturnFile,
  saveReturnLocation,
  saveSharedReturn,
  separateReturnItem,
  setReturnStatus,
  type ClosetItem,
  type ClosetReturnFile,
  type DropoffLocation,
  type ReturnMember,
} from "@/lib/closet";

export function ClosetReturn({ item, onChange }: { item: ClosetItem; onChange: (patch: Partial<ClosetItem>) => void }) {
  const [locations, setLocations] = useState<DropoffLocation[]>([]);
  const [files, setFiles] = useState<ClosetReturnFile[]>([]);
  const [notes, setNotes] = useState(item.return_notes ?? "");
  const [code, setCode] = useState(item.return_code ?? "");
  const [members, setMembers] = useState<ReturnMember[]>([]);
  const [adding, setAdding] = useState(false);
  const [draftLocation, setDraftLocation] = useState("");
  const [saving, setSaving] = useState<"date" | "location" | "notes" | "file" | "code" | "separate" | "status" | "archive" | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ClosetReturnFile | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNotes(item.return_notes ?? "");
  }, [item.return_notes]);

  useEffect(() => {
    setCode(item.return_code ?? "");
  }, [item.return_code]);

  useEffect(() => {
    if (!item.return_id) {
      setMembers([]);
      return;
    }
    let cancel = false;
    listReturnMembers(item.return_id)
      .then((next) => {
        if (!cancel) setMembers(next);
      })
      .catch(() => {
        if (!cancel) setMembers([]);
      });
    return () => {
      cancel = true;
    };
  }, [item.return_id]);

  useEffect(() => {
    let cancel = false;
    setFiles([]);
    setViewing(null);
    setError(null);
    Promise.all([listDropoffLocations(), listReturnFiles(item.id)])
      .then(([nextLocations, nextFiles]) => {
        if (cancel) return;
        setLocations(nextLocations);
        setFiles(nextFiles);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load the return.");
      });
    return () => {
      cancel = true;
    };
  }, [item.id]);

  const known = locations.some((location) => location.id === item.return_location_id);
  const options =
    item.return_location_id && item.return_location_name && !known
      ? [{ id: item.return_location_id, name: item.return_location_name }, ...locations]
      : locations;
  const photos = files.filter((file) => file.content_type.startsWith("image/"));
  const documents = files.filter((file) => !file.content_type.startsWith("image/"));
  const late = closetDatePast(item.return_by);
  const confirmed = item.return_status === "confirmed";
  const archived = Boolean(item.return_archived_at);

  async function commitDate(value: string) {
    if (value === (item.return_by ?? "")) return;
    setSaving("date");
    setError(null);
    try {
      await saveSharedReturn(item.id, { return_by: value || null });
      onChange({ return_by: value || null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that date.");
    } finally {
      setSaving(null);
    }
  }

  async function commitLocation(locationId: string | null, name: string | null) {
    if (locationId === item.return_location_id) return;
    setSaving("location");
    setError(null);
    try {
      await saveReturnLocation(item.id, locationId);
      onChange({ return_location_id: locationId, return_location_name: name });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that location.");
    } finally {
      setSaving(null);
    }
  }

  async function createLocation() {
    setSaving("location");
    setError(null);
    try {
      const created = await addDropoffLocation(draftLocation);
      setLocations((current) =>
        current.some((location) => location.id === created.id)
          ? current
          : [...current, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      await saveReturnLocation(item.id, created.id);
      onChange({ return_location_id: created.id, return_location_name: created.name });
      setDraftLocation("");
      setAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that location.");
    } finally {
      setSaving(null);
    }
  }

  async function commitNotes(value: string) {
    const next = value.trim();
    if (next === (item.return_notes ?? "")) {
      setNotes(next);
      return;
    }
    setSaving("notes");
    setError(null);
    try {
      await saveSharedReturn(item.id, { return_notes: next || null });
      onChange({ return_notes: next || null });
      setNotes(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that note.");
    } finally {
      setSaving(null);
    }
  }

  async function commitCode(value: string) {
    const next = value.trim().replace(/\s+/g, " ");
    if (next === (item.return_code ?? "")) {
      setCode(next);
      return;
    }
    setSaving("code");
    setError(null);
    try {
      await saveSharedReturn(item.id, { code: next });
      onChange({ return_code: next || null });
      setCode(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that code.");
    } finally {
      setSaving(null);
    }
  }

  async function confirmReceived() {
    if (!item.return_id) {
      setError("This return is not ready yet.");
      return;
    }
    setSaving("status");
    setError(null);
    try {
      await setReturnStatus(item.return_id, "confirmed");
      onChange({ return_status: "confirmed" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update that return.");
    } finally {
      setSaving(null);
    }
  }

  async function undoConfirm() {
    if (!item.return_id || item.return_archived_at) return;
    setSaving("status");
    setError(null);
    try {
      await setReturnStatus(item.return_id, "open");
      onChange({ return_status: "open", return_archived_at: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update that return.");
    } finally {
      setSaving(null);
    }
  }

  async function archive() {
    if (!item.return_id) {
      setError("This return is not ready yet.");
      return;
    }
    if (item.return_status !== "confirmed") {
      setError("Confirm the return before archiving it.");
      return;
    }
    setSaving("archive");
    setError(null);
    try {
      await archiveReturn(item.return_id);
      onChange({ return_status: "confirmed", return_archived_at: new Date().toISOString() });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't archive that return.");
    } finally {
      setSaving(null);
    }
  }

  async function separate() {
    setSaving("separate");
    setError(null);
    try {
      const nextId = await separateReturnItem(item.id);
      onChange({ return_id: nextId, return_code: null });
      setCode("");
      setMembers([{ id: item.id, name: item.name }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't separate that item.");
    } finally {
      setSaving(null);
    }
  }

  async function upload(chosen: File[]) {
    if (chosen.length === 0) return;
    setSaving("file");
    setError(null);
    try {
      for (const file of chosen) {
        const prepared = await prepareReturnFile(file);
        const saved = await addReturnFile(item.id, prepared);
        setFiles((current) => [...current, saved]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that file.");
    } finally {
      setSaving(null);
    }
  }

  async function remove(file: ClosetReturnFile) {
    setRemovingId(file.id);
    setError(null);
    try {
      await removeReturnFile(file);
      setFiles((current) => current.filter((row) => row.id !== file.id));
      setViewing((current) => (current?.id === file.id ? null : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove that file.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <section className="flex flex-col gap-3 border-y border-line py-4">
      <div>
        <h2 className="text-xs uppercase tracking-[0.14em] text-ink/45">Return</h2>
        <p className="mt-1 text-sm text-ink/60">Deadline, dropoff, and the label or receipt.</p>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-xs uppercase tracking-[0.14em] text-ink/45">Status</p>
          {confirmed && !archived ? (
            <button
              type="button"
              disabled={saving === "status" || saving === "archive"}
              onClick={() => void undoConfirm()}
              className="text-sm text-gold-ink disabled:opacity-40"
            >
              {saving === "status" ? "Updating…" : "Undo"}
            </button>
          ) : null}
        </div>
        {archived ? (
          <p className="text-sm text-ink">Confirmed Received · Archived</p>
        ) : confirmed ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-gold-ink">Confirmed Received</p>
            <button
              type="button"
              disabled={saving === "archive" || saving === "status"}
              onClick={() => void archive()}
              className="h-11 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
            >
              {saving === "archive" ? "Archiving…" : "Archive"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={saving === "status"}
            onClick={() => void confirmReceived()}
            className="h-11 w-full rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
          >
            {saving === "status" ? "Saving…" : "Confirmed Received"}
          </button>
        )}
      </div>
      <label className="block">
        <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Code</span>
        <input
          value={code}
          disabled={saving === "code"}
          placeholder="Shared return code"
          onChange={(event) => setCode(event.target.value)}
          onBlur={(event) => void commitCode(event.currentTarget.value)}
          className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink"
        />
      </label>
      {members.length > 1 ? (
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.14em] text-ink/45">In this return</p>
            <button
              type="button"
              disabled={saving === "separate"}
              onClick={() => void separate()}
              className="text-sm text-gold-ink disabled:opacity-40"
            >
              {saving === "separate" ? "Separating…" : "Separate"}
            </button>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {members.map((member) => (
              <li key={member.id} className="py-2 text-sm text-ink">
                {member.id === item.id ? (
                  member.name
                ) : (
                  <Link href={`/closet/${member.id}`} className="text-gold-ink">
                    {member.name}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <label className="block">
        <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Return by</span>
        <input
          type="date"
          value={item.return_by ?? ""}
          disabled={saving === "date"}
          onChange={(event) => void commitDate(event.target.value)}
          className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink"
        />
        {late ? <span className="mt-1 block text-xs text-alert">Past due</span> : null}
      </label>
      <label className="block">
        <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Dropoff</span>
        <span className="relative block">
          <select
            value={adding ? "__new" : (item.return_location_id ?? "")}
            disabled={saving === "location"}
            onChange={(event) => {
              const value = event.target.value;
              if (value === "__new") {
                setAdding(true);
                setDraftLocation("");
                return;
              }
              setAdding(false);
              const location = options.find((row) => row.id === value);
              void commitLocation(value || null, location?.name ?? null);
            }}
            className="h-11 w-full appearance-none rounded-xl border border-line bg-white pr-8 pl-3 text-sm text-ink"
          >
            <option value="">Choose a location</option>
            {options.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
            <option value="__new">Add location…</option>
          </select>
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink/45"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </label>
      {adding ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void createLocation();
          }}
        >
          <input
            autoFocus
            value={draftLocation}
            disabled={saving === "location"}
            placeholder="UPS Store, Whole Foods…"
            aria-label="New dropoff location"
            onChange={(event) => setDraftLocation(event.target.value)}
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm text-ink"
          />
          <button
            type="submit"
            disabled={saving === "location" || !draftLocation.trim()}
            className="h-11 rounded-full bg-gold px-4 text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
          >
            Add
          </button>
          <button
            type="button"
            disabled={saving === "location"}
            onClick={() => {
              setAdding(false);
              setDraftLocation("");
            }}
            className="h-11 px-1 text-sm text-gold-ink"
          >
            Cancel
          </button>
        </form>
      ) : null}
      <label className="block">
        <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-ink/45">Notes</span>
        <textarea
          value={notes}
          disabled={saving === "notes"}
          rows={3}
          placeholder="Label in the side pocket, ask for a receipt…"
          onChange={(event) => setNotes(event.target.value)}
          onBlur={(event) => void commitNotes(event.currentTarget.value)}
          className="w-full resize-none rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink"
        />
      </label>
      <div>
        <p className="mb-2 text-xs uppercase tracking-[0.14em] text-ink/45">Photos and files</p>
        {photos.length > 0 ? (
          <ul className="mb-2 grid grid-cols-3 gap-2">
            {photos.map((file) => (
              <li key={file.id} className="relative">
                <button
                  type="button"
                  onClick={() => setViewing(file)}
                  aria-label={`View ${file.file_name}`}
                  className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-line bg-white"
                >
                  {file.url ? (
                    <img src={file.url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="px-1 text-center text-[10px] text-ink/45">{file.file_name}</span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${file.file_name}`}
                  disabled={removingId === file.id}
                  onClick={() => void remove(file)}
                  className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-ink disabled:opacity-40"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {documents.length > 0 ? (
          <ul className="mb-2 divide-y divide-line border-y border-line">
            {documents.map((file) => (
              <li key={file.id} className="flex items-center gap-3 py-2">
                {file.url ? (
                  <a href={file.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm text-gold-ink">
                    {file.file_name}
                  </a>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{file.file_name}</span>
                )}
                <button
                  type="button"
                  disabled={removingId === file.id}
                  onClick={() => void remove(file)}
                  className="text-sm text-gold-ink disabled:opacity-40"
                >
                  {removingId === file.id ? "Removing…" : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {files.length === 0 ? <p className="mb-2 text-sm text-ink/55">Nothing attached yet.</p> : null}
        <input
          ref={photoRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(event) => {
            const chosen = [...(event.target.files ?? [])];
            event.target.value = "";
            void upload(chosen);
          }}
        />
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/*"
          multiple
          className="sr-only"
          onChange={(event) => {
            const chosen = [...(event.target.files ?? [])];
            event.target.value = "";
            void upload(chosen);
          }}
        />
        <div className="flex gap-2">
          <button
            type="button"
            disabled={saving === "file"}
            onClick={() => photoRef.current?.click()}
            className="h-11 flex-1 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
          >
            {saving === "file" ? "Adding…" : "Add photo"}
          </button>
          <button
            type="button"
            disabled={saving === "file"}
            onClick={() => fileRef.current?.click()}
            className="h-11 flex-1 rounded-full border border-line bg-white text-sm font-semibold tracking-[0.14em] text-ink uppercase disabled:opacity-40"
          >
            {saving === "file" ? "Adding…" : "Add file"}
          </button>
        </div>
      </div>
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      {viewing?.url ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4">
          <button type="button" aria-label="Close photo" className="absolute inset-0" onClick={() => setViewing(null)} />
          <img src={viewing.url} alt={viewing.file_name} className="relative max-h-full max-w-full object-contain" />
        </div>
      ) : null}
    </section>
  );
}

async function prepareReturnFile(file: File): Promise<File> {
  const pdf = file.type === "application/pdf" || (file.type === "" && file.name.toLowerCase().endsWith(".pdf"));
  if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
    if (!pdf) throw new Error("Use a photo or a PDF.");
    if (file.size <= 0 || file.size > 10_485_760) throw new Error("That file needs to be under 10 MB.");
    return file.type === "application/pdf" ? file : new File([file], file.name, { type: "application/pdf" });
  }
  if (file.type && !file.type.startsWith("image/")) throw new Error("Use a photo or a PDF.");
  const jpeg = await toJpeg(file);
  if (jpeg.size > 10_485_760) throw new Error("That photo needs to be under 10 MB.");
  const stem = file.name.replace(/\.[^.]+$/, "").trim() || "Photo";
  return new File([jpeg], `${stem.slice(0, 170)}.jpg`, { type: "image/jpeg" });
}

async function toJpeg(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const max = 2200;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Couldn't read that photo.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) throw new Error("Couldn't read that photo.");
    return blob;
  } catch (err) {
    if (err instanceof Error && err.message === "Couldn't read that photo.") throw err;
    throw new Error("Couldn't read that photo. Use a JPEG, PNG, or PDF.");
  }
}
