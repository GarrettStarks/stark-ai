"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ShareField } from "@/components/productivity/ShareField";
import { cn } from "@/lib/cn";
import { chicagoToday, dateAtNoon, formatDay } from "@/lib/dates";
import {
  createTask,
  deleteTask,
  listMembers,
  listProjects,
  listTasks,
  nextAppearOn,
  repeatLabel,
  saveTaskSchedule,
  setTaskDone,
  setTaskShare,
  taskBucket,
  updateTask,
  WEEKDAY_LABELS,
  type MemberProfile,
  type Project,
  type RecurrenceFreq,
  type Task,
} from "@/lib/productivity";

type View = "now" | "later" | "done";

const VIEWS: { id: View; label: string }[] = [
  { id: "now", label: "Now" },
  { id: "later", label: "Later" },
  { id: "done", label: "Done" },
];

const fieldClass = "h-11 w-full rounded-xl border border-line bg-white px-3 text-base text-ink outline-none focus:border-gold";

export function TaskList({ projectId }: { projectId?: string }) {
  const { profile } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [view, setView] = useState<View>("now");
  const [includeProjects, setIncludeProjects] = useState(false);
  const [title, setTitle] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const today = chicagoToday();

  useEffect(() => {
    let cancel = false;
    Promise.all([listTasks(), listProjects(), listMembers()])
      .then(([nextTasks, nextProjects, nextMembers]) => {
        if (cancel) return;
        setTasks(nextTasks);
        setProjects(nextProjects);
        setMembers(nextMembers);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Couldn't load tasks.");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const scoped = projectId
    ? tasks.filter((task) => task.projectId === projectId)
    : includeProjects
      ? tasks
      : tasks.filter((task) => !task.projectId);
  const visible = scoped.filter((task) => taskBucket(task, today) === view).sort((a, b) => compareTasks(a, b, view));
  const projectName = new Map(projects.map((project) => [project.id, project.title]));
  const grouped = !projectId && includeProjects;
  const loose = grouped ? visible.filter((task) => !task.projectId) : visible;
  const projectGroups = grouped ? groupByProject(visible.filter((task) => task.projectId), projectName) : [];

  function replace(task: Task) {
    setTasks((current) => current.map((item) => (item.id === task.id ? task : item)));
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    const next = title.trim();
    if (!next || adding) return;
    setAdding(true);
    setError(null);
    try {
      const task = await createTask(next, projectId ?? null);
      setTasks((current) => [...current, task]);
      setTitle("");
      setView("now");
      setOpenId(task.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that task.");
    } finally {
      setAdding(false);
    }
  }

  async function toggle(task: Task) {
    const done = !task.completedAt;
    const previous = tasks;
    setError(null);
    setTasks((current) => current.map((item) => (item.id === task.id ? previewDone(item, done, today) : item)));
    try {
      replace(await setTaskDone(task, done, today));
    } catch (err) {
      setTasks(previous);
      setError(err instanceof Error ? err.message : "Couldn't update that task.");
    }
  }

  if (loading) return <p className="text-sm text-ink/55">Loading…</p>;

  const rowProps = {
    today,
    openId,
    projectId,
    projects,
    members,
    currentUserId: profile.id,
    onOpen: (id: string) => setOpenId(openId === id ? null : id),
    onToggle: (task: Task) => void toggle(task),
    onChange: replace,
    onDelete: (id: string) => {
      setTasks((current) => current.filter((task) => task.id !== id));
      setOpenId((current) => (current === id ? null : current));
    },
    onError: setError,
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={(event) => void add(event)} className="flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">New task</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Add a task"
            autoComplete="off"
            className={fieldClass}
          />
        </label>
        <button
          type="submit"
          disabled={adding || !title.trim()}
          className="h-11 shrink-0 rounded-full bg-gold px-4 text-sm font-semibold tracking-[0.14em] text-white uppercase disabled:opacity-40"
        >
          Add
        </button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex gap-5" role="tablist" aria-label="Task views">
          {VIEWS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={view === entry.id}
              onClick={() => setView(entry.id)}
              className={cn("h-9 border-b-2 text-sm", view === entry.id ? "border-gold text-ink" : "border-transparent text-ink/45")}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {projectId ? null : (
          <button
            type="button"
            role="switch"
            aria-checked={includeProjects}
            onClick={() => setIncludeProjects((on) => !on)}
            className="flex items-center gap-2 text-sm text-ink/70"
          >
            Include Projects
            <span className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", includeProjects ? "bg-gold" : "bg-line")}>
              <span
                aria-hidden
                className={cn(
                  "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                  includeProjects && "translate-x-4",
                )}
              />
            </span>
          </button>
        )}
      </div>
      {error ? <p className="text-sm text-alert">{error}</p> : null}
      {visible.length === 0 ? <p className="text-sm text-ink/50">{emptyCopy(view)}</p> : null}
      {view === "later" ? (
        <LaterGroups tasks={loose} projectName={projectName} {...rowProps} />
      ) : (
        <TaskRows tasks={loose} projectName={projectName} {...rowProps} />
      )}
      {projectGroups.map((group) => (
        <section key={group.id} className="flex flex-col gap-2">
          <h3 className="font-display text-xl leading-tight text-ink">
            {projectName.has(group.id) ? (
              <Link href={`/productivity/project/${group.id}`} className="text-ink">
                {group.title}
              </Link>
            ) : (
              group.title
            )}
          </h3>
          {view === "later" ? (
            <LaterGroups tasks={group.tasks} projectName={new Map()} {...rowProps} />
          ) : (
            <TaskRows tasks={group.tasks} projectName={new Map()} {...rowProps} />
          )}
        </section>
      ))}
    </div>
  );
}

function TaskRows({
  tasks,
  projectName,
  ...props
}: {
  tasks: Task[];
  projectName: Map<string, string>;
} & RowHandlers) {
  if (!tasks.length) return null;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} projectTitle={projectName.get(task.projectId ?? "") ?? null} {...props} />
      ))}
    </ul>
  );
}

function LaterGroups({
  tasks,
  projectName,
  ...props
}: {
  tasks: Task[];
  projectName: Map<string, string>;
} & RowHandlers) {
  if (!tasks.length) return null;
  const groups = new Map<string, Task[]>();
  for (const task of tasks) {
    const day = task.appearOn ?? "";
    groups.set(day, [...(groups.get(day) ?? []), task]);
  }
  return (
    <div className="flex flex-col gap-5">
      {[...groups.entries()].map(([day, group]) => (
        <section key={day}>
          <h3 className="text-sm text-ink/55">{day ? formatDay(day, true) : "Later"}</h3>
          <ul className="mt-1 divide-y divide-line border-y border-line">
            {group.map((task) => (
              <TaskRow key={task.id} task={task} projectTitle={projectName.get(task.projectId ?? "") ?? null} {...props} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

type RowHandlers = {
  today: string;
  openId: string | null;
  projectId?: string;
  projects: Project[];
  members: MemberProfile[];
  currentUserId: string | null;
  onOpen: (id: string) => void;
  onToggle: (task: Task) => void;
  onChange: (task: Task) => void;
  onDelete: (id: string) => void;
  onError: (message: string | null) => void;
};

function TaskRow({
  task,
  today,
  openId,
  projectId,
  projectTitle,
  projects,
  members,
  currentUserId,
  onOpen,
  onToggle,
  onChange,
  onDelete,
  onError,
}: { task: Task; projectTitle: string | null } & RowHandlers) {
  const done = Boolean(task.completedAt);
  const repeat = repeatLabel(task.recurrenceFreq, task.recurrenceInterval, task.recurrenceWeekdays);
  const sharedNames = task.sharedWith.flatMap((id) => {
    const member = members.find((item) => item.id === id);
    return member ? [member.displayName.trim() || member.email.trim() || "Someone"] : [];
  });
  const showProject = Boolean(projectTitle && task.projectId && task.projectId !== projectId);
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
          onClick={() => onToggle(task)}
          className={cn("mt-0.5 h-5 w-5 shrink-0 rounded-full border", done ? "border-gold bg-gold" : "border-ink/30")}
        />
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpen(task.id)} className="block w-full text-left">
            <span className={cn("text-base text-ink", done && "text-ink/45 line-through")}>{task.title}</span>
          </button>
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-sm text-ink/50">
            {showProject && task.projectId ? (
              <Link href={`/productivity/project/${task.projectId}`} className="text-gold-ink">
                {projectTitle}
              </Link>
            ) : null}
            {task.appearOn && task.appearOn < today ? <span>{formatDay(task.appearOn, true)}</span> : null}
            {repeat ? <span>{repeat}</span> : null}
            {sharedNames.length ? <span>Shared with {sharedNames.join(", ")}</span> : null}
          </p>
          {openId === task.id ? (
            <TaskEditor
              task={task}
              projects={projects}
              members={members}
              currentUserId={currentUserId}
              onChange={onChange}
              onDelete={() => onDelete(task.id)}
              onError={onError}
            />
          ) : null}
        </div>
      </div>
    </li>
  );
}

function TaskEditor({
  task,
  projects,
  members,
  currentUserId,
  onChange,
  onDelete,
  onError,
}: {
  task: Task;
  projects: Project[];
  members: MemberProfile[];
  currentUserId: string | null;
  onChange: (task: Task) => void;
  onDelete: () => void;
  onError: (message: string | null) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [appearOn, setAppearOn] = useState(task.appearOn ?? "");
  const [freq, setFreq] = useState<RecurrenceFreq | "">(task.recurrenceFreq ?? "");
  const [interval, setInterval] = useState(String(task.recurrenceInterval));
  const [weekdays, setWeekdays] = useState<number[]>(task.recurrenceWeekdays);
  const [pending, setPending] = useState(false);
  const timers = useRef<{ title?: number; notes?: number }>({});
  const hiddenProject = Boolean(task.projectId && !projects.some((project) => project.id === task.projectId));

  useEffect(() => {
    const pendingTimers = timers.current;
    return () => {
      if (pendingTimers.title) window.clearTimeout(pendingTimers.title);
      if (pendingTimers.notes) window.clearTimeout(pendingTimers.notes);
    };
  }, []);

  function queueText(kind: "title" | "notes", value: string) {
    window.clearTimeout(timers.current[kind]);
    timers.current[kind] = window.setTimeout(() => {
      if (kind === "title") {
        const trimmed = value.trim();
        if (!trimmed || trimmed === task.title) return;
        void persist({ title: trimmed });
        return;
      }
      if (value !== task.notes) void persist({ notes: value });
    }, 500);
  }

  async function persist(patch: Parameters<typeof updateTask>[1]) {
    setPending(true);
    onError(null);
    try {
      onChange(await updateTask(task.id, patch));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Couldn't save that task.");
    } finally {
      setPending(false);
    }
  }

  async function persistSchedule(next: { appearOn?: string; freq?: RecurrenceFreq | ""; interval?: string; weekdays?: number[] }) {
    const appear = next.appearOn ?? appearOn;
    const nextFreq = next.freq ?? freq;
    const nextDays = next.weekdays ?? weekdays;
    setPending(true);
    onError(null);
    try {
      const saved = await saveTaskSchedule(task.id, {
        appearOn: appear || null,
        freq: nextFreq || null,
        interval: Number(next.interval ?? interval),
        weekdays: nextDays,
      });
      setAppearOn(saved.appearOn ?? "");
      setFreq(saved.recurrenceFreq ?? "");
      setInterval(String(saved.recurrenceInterval));
      setWeekdays(saved.recurrenceWeekdays);
      onChange(saved);
    } catch (err) {
      setAppearOn(task.appearOn ?? "");
      setFreq(task.recurrenceFreq ?? "");
      setInterval(String(task.recurrenceInterval));
      setWeekdays(task.recurrenceWeekdays);
      onError(err instanceof Error ? err.message : "Couldn't save that schedule.");
    } finally {
      setPending(false);
    }
  }

  async function changeShare(userId: string, shared: boolean) {
    setPending(true);
    onError(null);
    try {
      await setTaskShare(task.id, userId, shared);
      onChange({
        ...task,
        sharedWith: shared ? [...new Set([...task.sharedWith, userId])] : task.sharedWith.filter((id) => id !== userId),
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "Couldn't update sharing.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    onError(null);
    try {
      await deleteTask(task.id);
      onDelete();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Couldn't delete that task.");
      setPending(false);
    }
  }

  return (
    <div className="mt-3 space-y-3">
      <label className="block">
        <span className="mb-1 block text-xs text-ink/50">Title</span>
        <input
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            queueText("title", event.target.value);
          }}
          className={fieldClass}
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-ink/50">Note</span>
        <textarea
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
            queueText("notes", event.target.value);
          }}
          rows={3}
          className="w-full rounded-xl border border-line bg-white px-3 py-2 text-base text-ink outline-none focus:border-gold"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-ink/50">Appears on</span>
        <input
          type="date"
          value={appearOn}
          onChange={(event) => {
            const value = event.target.value;
            setAppearOn(value);
            if (!value) setFreq("");
            void persistSchedule({ appearOn: value, freq: value ? freq : "" });
          }}
          className={fieldClass}
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-ink/50">Repeat</span>
        <select
          value={freq}
          onChange={(event) => {
            const value = event.target.value as RecurrenceFreq | "";
            const days = value === "weekly" && weekdays.length === 0 ? [weekdayFromDate(appearOn)] : weekdays;
            setFreq(value);
            setWeekdays(value === "weekly" ? days : []);
            void persistSchedule({ freq: value, weekdays: value === "weekly" ? days : [] });
          }}
          className={fieldClass}
        >
          <option value="">Does not repeat</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
      </label>
      {freq ? (
        <label className="block">
          <span className="mb-1 block text-xs text-ink/50">Every</span>
          <input
            type="number"
            min={1}
            max={99}
            value={interval}
            onChange={(event) => {
              setInterval(event.target.value);
              const value = Number(event.target.value);
              if (value >= 1 && value <= 99) void persistSchedule({ interval: event.target.value });
            }}
            className={fieldClass}
          />
        </label>
      ) : null}
      {freq === "weekly" ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Weekdays">
          {WEEKDAY_LABELS.map((label, index) => {
            const on = weekdays.includes(index);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const next = on ? weekdays.filter((day) => day !== index) : [...weekdays, index].sort((a, b) => a - b);
                  if (!next.length) return;
                  setWeekdays(next);
                  void persistSchedule({ weekdays: next });
                }}
                className={cn("h-9 min-w-9 rounded-full px-2 text-xs", on ? "bg-gold text-white" : "border border-line text-ink/60")}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : null}
      {freq ? <p className="text-sm text-ink/50">Checking this off schedules the next one.</p> : null}
      <label className="block">
        <span className="mb-1 block text-xs text-ink/50">Project</span>
        <select
          value={task.projectId ?? ""}
          onChange={(event) => void persist({ projectId: event.target.value || null })}
          className={fieldClass}
        >
          <option value="">No project</option>
          {hiddenProject ? <option value={task.projectId ?? ""}>Private project</option> : null}
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
        </select>
      </label>
      <ShareField
        members={members}
        ownerId={task.ownerUserId}
        currentUserId={currentUserId}
        sharedWith={task.sharedWith}
        disabled={pending}
        onChange={(userId, shared) => void changeShare(userId, shared)}
      />
      <button type="button" onClick={() => void remove()} disabled={pending} className="text-sm text-alert disabled:opacity-40">
        Delete task
      </button>
    </div>
  );
}

function previewDone(task: Task, done: boolean, today: string): Task {
  if (!done) return { ...task, completedAt: null };
  if (task.recurrenceFreq && task.appearOn) {
    return {
      ...task,
      appearOn: nextAppearOn(task.appearOn, task.recurrenceFreq, task.recurrenceInterval, task.recurrenceWeekdays, today),
      completedAt: null,
      lastCompletedAt: new Date().toISOString(),
    };
  }
  return { ...task, completedAt: new Date().toISOString() };
}

function groupByProject(tasks: Task[], names: Map<string, string>) {
  const groups = new Map<string, { id: string; title: string; tasks: Task[] }>();
  for (const task of tasks) {
    const id = task.projectId ?? "";
    const current = groups.get(id) ?? { id, title: names.get(id) ?? "Private project", tasks: [] };
    current.tasks.push(task);
    groups.set(id, current);
  }
  return [...groups.values()].sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

function compareTasks(a: Task, b: Task, view: View) {
  if (view === "done") return (b.completedAt ?? "").localeCompare(a.completedAt ?? "");
  if (view === "later") return (a.appearOn ?? "").localeCompare(b.appearOn ?? "") || a.createdAt.localeCompare(b.createdAt);
  if (a.appearOn && b.appearOn) return a.appearOn.localeCompare(b.appearOn) || a.createdAt.localeCompare(b.createdAt);
  if (a.appearOn) return -1;
  if (b.appearOn) return 1;
  return a.createdAt.localeCompare(b.createdAt);
}

function emptyCopy(view: View) {
  if (view === "later") return "Nothing waiting.";
  if (view === "done") return "Nothing finished yet.";
  return "Nothing for now.";
}

function weekdayFromDate(day: string) {
  const value = /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : chicagoToday();
  return dateAtNoon(value).getUTCDay();
}
