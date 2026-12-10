"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { ShareField } from "@/components/productivity/ShareField";
import { TaskList } from "@/components/productivity/TaskList";
import {
  addProjectFile,
  createBlock,
  deleteBlock,
  deleteProject,
  getProject,
  listBlocks,
  listMembers,
  listProjectFiles,
  moveBlock,
  removeProjectFile,
  setProjectShare,
  updateBlock,
  updateProjectTitle,
  type BlockKind,
  type MemberProfile,
  type Project,
  type ProjectBlock,
  type ProjectFile,
} from "@/lib/productivity";

const BLOCKS: { kind: BlockKind; label: string }[] = [
  { kind: "heading", label: "Heading" },
  { kind: "note", label: "Note" },
  { kind: "photos", label: "Photos" },
  { kind: "files", label: "Files" },
  { kind: "tasks", label: "Tasks" },
];

export function ProjectNotebook({ id }: { id: string }) {
  const router = useRouter();
  const { profile } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [blocks, setBlocks] = useState<ProjectBlock[]>([]);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [title, setTitle] = useState("");
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingBlock, setEditingBlock] = useState<string | null>(null);
  const [confirmBlock, setConfirmBlock] = useState<string | null>(null);
  const [adding, setAdding] = useState<BlockKind | null>(null);
  const titleTimer = useRef<number | null>(null);

  useEffect(() => {
    let cancel = false;
    Promise.all([getProject(id), listBlocks(id), listProjectFiles(id), listMembers()])
      .then(([nextProject, nextBlocks, nextFiles, nextMembers]) => {
        if (cancel) return;
        if (!nextProject) {
          setMissing(true);
          return;
        }
        setProject(nextProject);
        setTitle(nextProject.title);
        setBlocks(nextBlocks);
        setFiles(nextFiles);
        setMembers(nextMembers);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load that project.");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [id]);

  useEffect(() => {
    return () => {
      if (titleTimer.current) window.clearTimeout(titleTimer.current);
    };
  }, []);

  function editTitle(value: string) {
    setTitle(value);
    if (!project) return;
    if (titleTimer.current) window.clearTimeout(titleTimer.current);
    titleTimer.current = window.setTimeout(() => {
      const trimmed = value.trim();
      if (!trimmed || trimmed === project.title) return;
      void updateProjectTitle(project.id, trimmed)
        .then(() => setProject((current) => (current ? { ...current, title: trimmed } : current)))
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "Couldn't save that title."));
    }, 500);
  }

  async function changeShare(userId: string, shared: boolean) {
    if (!project) return;
    setError(null);
    try {
      await setProjectShare(project.id, userId, shared);
      const sharedWith = shared
        ? [...new Set([...project.sharedWith, userId])]
        : project.sharedWith.filter((item) => item !== userId);
      setProject({ ...project, sharedWith });
      if (!shared && userId === profile.id) router.push("/productivity?screen=projects");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update sharing.");
    }
  }

  async function removeProject() {
    if (!project) return;
    setError(null);
    try {
      await deleteProject(project.id);
      router.push("/productivity?screen=projects");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete that project.");
    }
  }

  async function addBlock(kind: BlockKind) {
    if (!project || adding) return;
    setAdding(kind);
    setError(null);
    try {
      const block = await createBlock(project.id, kind);
      setBlocks((current) => [...current, block].sort(byPosition));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that block.");
    } finally {
      setAdding(null);
    }
  }

  async function shift(blockId: string, direction: -1 | 1) {
    setError(null);
    const previous = blocks;
    const optimistic = reorder(blocks, blockId, direction);
    setBlocks(optimistic);
    try {
      setBlocks(await moveBlock(blocks, blockId, direction));
    } catch (err) {
      setBlocks(previous);
      setError(err instanceof Error ? err.message : "Couldn't move that block.");
    }
  }

  async function removeBlock(block: ProjectBlock) {
    setError(null);
    try {
      await deleteBlock(block);
      setBlocks((current) => current.filter((item) => item.id !== block.id));
      setFiles((current) => current.filter((file) => file.blockId !== block.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove that block.");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6 lg:px-8">
        <p className="text-sm text-ink/55">Loading…</p>
      </div>
    );
  }

  if (missing || !project) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6 lg:px-8">
        <Link href="/productivity?screen=projects" className="text-sm text-gold-ink">
          Projects
        </Link>
        <p className="mt-4 text-sm text-ink/60">{error ?? "That project isn't available."}</p>
      </div>
    );
  }

  const ordered = [...blocks].sort(byPosition);
  const hasTasks = ordered.some((block) => block.kind === "tasks");
  const isOwner = profile.id === project.ownerUserId;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 lg:px-8">
      <Link href="/productivity?screen=projects" className="text-sm text-gold-ink">
        Projects
      </Link>
      <input
        value={title}
        onChange={(event) => editTitle(event.target.value)}
        aria-label="Project title"
        className="w-full bg-transparent font-display! text-4xl! text-ink outline-none"
      />
      <ShareField
        members={members}
        ownerId={project.ownerUserId}
        currentUserId={profile.id}
        sharedWith={project.sharedWith}
        onChange={(userId, shared) => void changeShare(userId, shared)}
      />
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {BLOCKS.filter((entry) => entry.kind !== "tasks" || !hasTasks).map((entry) => (
          <button
            key={entry.kind}
            type="button"
            disabled={adding !== null}
            onClick={() => void addBlock(entry.kind)}
            className="h-9 rounded-full border border-line px-3 text-sm text-ink disabled:opacity-40"
          >
            {entry.label}
          </button>
        ))}
      </div>
      {ordered.length === 0 ? <p className="text-sm text-ink/50">Add a heading, note, photos, files, or tasks.</p> : null}
      <div className="flex flex-col gap-5">
        {ordered.map((block, index) => {
          const adjusting = editingBlock === block.id;
          return (
            <section key={block.id} className="relative pr-8">
              <button
                type="button"
                aria-label={`Adjust ${labelFor(block.kind).toLowerCase()}`}
                aria-expanded={adjusting}
                onClick={() => {
                  setEditingBlock(adjusting ? null : block.id);
                  setConfirmBlock(null);
                }}
                className={adjusting ? "absolute top-0 right-0 text-ink/55" : "absolute top-0 right-0 text-ink/25 hover:text-ink/55"}
              >
                <PencilIcon />
              </button>
              {adjusting ? (
                <div className="mb-2 flex gap-3 text-xs text-ink/55">
                  <button type="button" disabled={index === 0} onClick={() => void shift(block.id, -1)} className="disabled:opacity-30">
                    Up
                  </button>
                  <button
                    type="button"
                    disabled={index === ordered.length - 1}
                    onClick={() => void shift(block.id, 1)}
                    className="disabled:opacity-30"
                  >
                    Down
                  </button>
                  <button
                    type="button"
                    onClick={() => (confirmBlock === block.id ? void removeBlock(block) : setConfirmBlock(block.id))}
                    className="text-alert"
                  >
                    {confirmBlock === block.id ? "Remove this?" : "Remove"}
                  </button>
                  {confirmBlock === block.id ? (
                    <button type="button" onClick={() => setConfirmBlock(null)} className="text-ink/45">
                      Cancel
                    </button>
                  ) : null}
                </div>
              ) : null}
              <BlockBody
                block={block}
                files={files.filter((file) => file.blockId === block.id)}
                onBody={(body) => setBlocks((current) => current.map((item) => (item.id === block.id ? { ...item, body } : item)))}
                onError={setError}
                onFile={(file) => setFiles((current) => [...current, file])}
                onRemoveFile={(fileId) => setFiles((current) => current.filter((file) => file.id !== fileId))}
              />
            </section>
          );
        })}
      </div>
      {isOwner ? (
        <div className="mt-8 flex gap-4">
          <button
            type="button"
            onClick={() => (confirmDelete ? void removeProject() : setConfirmDelete(true))}
            className="self-start text-sm text-alert"
          >
            {confirmDelete ? "Delete this project?" : "Delete project"}
          </button>
          {confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(false)} className="text-sm text-ink/55">
              Cancel
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function BlockBody({
  block,
  files,
  onBody,
  onError,
  onFile,
  onRemoveFile,
}: {
  block: ProjectBlock;
  files: ProjectFile[];
  onBody: (body: string) => void;
  onError: (message: string | null) => void;
  onFile: (file: ProjectFile) => void;
  onRemoveFile: (id: string) => void;
}) {
  if (block.kind === "heading") return <HeadingBlock block={block} onBody={onBody} onError={onError} />;
  if (block.kind === "note") return <NoteBlock block={block} onBody={onBody} onError={onError} />;
  if (block.kind === "tasks") return <TaskList projectId={block.projectId} />;
  return (
    <FileBlock
      block={block}
      files={files}
      photos={block.kind === "photos"}
      onError={onError}
      onFile={onFile}
      onRemoveFile={onRemoveFile}
    />
  );
}

function HeadingBlock({
  block,
  onBody,
  onError,
}: {
  block: ProjectBlock;
  onBody: (body: string) => void;
  onError: (message: string | null) => void;
}) {
  const [value, setValue] = useState(block.body);
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  function edit(next: string) {
    const clean = next.replace(/\n/g, " ").slice(0, 200);
    setValue(clean);
    onBody(clean);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void updateBlock(block.id, clean).catch((err: unknown) => {
        onError(err instanceof Error ? err.message : "Couldn't save that heading.");
      });
    }, 400);
  }

  return (
    <input
      value={value}
      onChange={(event) => edit(event.target.value)}
      placeholder="Heading"
      aria-label="Heading"
      className="w-full bg-transparent font-display! text-3xl! leading-tight! font-semibold! tracking-tight text-ink outline-none placeholder:text-ink/30"
    />
  );
}

function NoteBlock({
  block,
  onBody,
  onError,
}: {
  block: ProjectBlock;
  onBody: (body: string) => void;
  onError: (message: string | null) => void;
}) {
  const [value, setValue] = useState(block.body);
  const timer = useRef<number | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  useLayoutEffect(() => {
    const element = areaRef.current;
    if (!element) return;
    const line = Number.parseFloat(getComputedStyle(element).lineHeight);
    const min = (Number.isFinite(line) ? line : 24) * 3;
    element.style.height = "0px";
    element.style.height = `${Math.max(min, element.scrollHeight)}px`;
  }, [value]);

  function edit(next: string) {
    const clean = next.slice(0, 20000);
    setValue(clean);
    onBody(clean);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void updateBlock(block.id, clean).catch((err: unknown) => {
        onError(err instanceof Error ? err.message : "Couldn't save that note.");
      });
    }, 400);
  }

  return (
    <textarea
      ref={areaRef}
      value={value}
      onChange={(event) => edit(event.target.value)}
      placeholder="Write here"
      aria-label="Note"
      rows={3}
      className="w-full resize-none overflow-hidden bg-transparent text-base leading-relaxed text-ink outline-none placeholder:text-ink/30"
    />
  );
}

function FileBlock({
  block,
  files,
  photos,
  onError,
  onFile,
  onRemoveFile,
}: {
  block: ProjectBlock;
  files: ProjectFile[];
  photos: boolean;
  onError: (message: string | null) => void;
  onFile: (file: ProjectFile) => void;
  onRemoveFile: (id: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<ProjectFile | null>(null);

  async function pick(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    onError(null);
    try {
      for (const file of Array.from(list)) {
        const prepared = await prepareProjectFile(file, photos);
        onFile(await addProjectFile(block.projectId, block.id, prepared));
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Couldn't add that file.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(file: ProjectFile) {
    onError(null);
    try {
      await removeProjectFile(file);
      onRemoveFile(file.id);
      if (viewing?.id === file.id) setViewing(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Couldn't remove that file.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={inputRef}
        type="file"
        accept={photos ? "image/*" : "image/*,application/pdf"}
        multiple
        className="sr-only"
        onChange={(event) => void pick(event.target.files)}
      />
      {photos ? (
        <ul className="grid grid-cols-3 gap-2">
          {files.map((file) => (
            <li key={file.id} className="relative">
              <button type="button" onClick={() => setViewing(file)} className="block w-full">
                {file.url ? (
                  <img src={file.url} alt={file.fileName} className="aspect-square w-full rounded-xl object-cover" />
                ) : (
                  <span className="flex aspect-square items-center justify-center rounded-xl bg-sand text-xs text-ink/45">Photo</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => void remove(file)}
                aria-label={`Remove ${file.fileName}`}
                className="absolute top-1 right-1 rounded-full bg-white/90 px-2 py-1 text-[10px] text-ink"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {files.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-3 py-2">
              {file.url ? (
                <a href={file.url} target="_blank" rel="noreferrer" className="min-w-0 truncate text-sm text-ink">
                  {file.fileName}
                </a>
              ) : (
                <span className="min-w-0 truncate text-sm text-ink">{file.fileName}</span>
              )}
              <button type="button" onClick={() => void remove(file)} className="shrink-0 text-sm text-alert">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.length === 0 ? <p className="text-sm text-ink/50">{photos ? "No photos yet." : "No files yet."}</p> : null}
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="h-11 self-start rounded-full border border-line px-4 text-sm text-ink disabled:opacity-40"
      >
        {busy ? "Adding…" : photos ? "Add photo" : "Add file"}
      </button>
      {viewing?.url ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4">
          <button type="button" aria-label="Close photo" className="absolute inset-0" onClick={() => setViewing(null)} />
          <img src={viewing.url} alt={viewing.fileName} className="relative max-h-full max-w-full object-contain" />
        </div>
      ) : null}
    </div>
  );
}

function byPosition(a: ProjectBlock, b: ProjectBlock) {
  return a.position - b.position || a.id.localeCompare(b.id);
}

function reorder(blocks: ProjectBlock[], id: string, direction: -1 | 1): ProjectBlock[] {
  const ordered = [...blocks].sort(byPosition);
  const index = ordered.findIndex((block) => block.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ordered.length) return ordered;
  const next = ordered.slice();
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next.map((block, position) => ({ ...block, position }));
}

function labelFor(kind: BlockKind) {
  return BLOCKS.find((entry) => entry.kind === kind)?.label ?? "Block";
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

async function prepareProjectFile(file: File, photos: boolean): Promise<File> {
  const pdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (pdf) {
    if (photos) throw new Error("Add a photo.");
    if (file.size <= 0 || file.size > 10_485_760) throw new Error("That file needs to be under 10 MB.");
    return file.type === "application/pdf" ? file : new File([file], file.name, { type: "application/pdf" });
  }
  if (file.type && !file.type.startsWith("image/")) throw new Error(photos ? "Add a photo." : "Use a photo or a PDF.");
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
