"use client";

import { memberName, type MemberProfile } from "@/lib/productivity";
import { cn } from "@/lib/cn";

export function ShareField({
  members,
  ownerId,
  currentUserId,
  sharedWith,
  disabled,
  onChange,
}: {
  members: MemberProfile[];
  ownerId: string;
  currentUserId: string | null;
  sharedWith: string[];
  disabled?: boolean;
  onChange: (userId: string, shared: boolean) => void;
}) {
  const others = members.filter((member) => member.id !== ownerId);
  const isOwner = currentUserId === ownerId;
  if (isOwner && others.length === 0) {
    return <p className="text-sm text-ink/50">No one else has an account yet.</p>;
  }
  if (!isOwner) {
    if (!currentUserId || !sharedWith.includes(currentUserId)) return null;
    return (
      <Switch
        label="Shared with you"
        checked
        disabled={disabled}
        onChange={(shared) => {
          if (!shared) onChange(currentUserId, false);
        }}
      />
    );
  }
  return (
    <div className="space-y-2">
      {others.map((member) => (
        <Switch
          key={member.id}
          label={`Share with ${memberName(member)}`}
          checked={sharedWith.includes(member.id)}
          disabled={disabled}
          onChange={(shared) => onChange(member.id, shared)}
        />
      ))}
    </div>
  );
}

function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (shared: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-sm text-ink">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40", checked ? "bg-gold" : "bg-line")}
      >
        <span
          aria-hidden
          className={cn("absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform", checked && "translate-x-5")}
        />
      </button>
    </div>
  );
}
