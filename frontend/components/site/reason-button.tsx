"use client";

import { useId } from "react";

/**
 * A button that can be unavailable for a stated reason. When `reason` is set it stays focusable (aria-disabled, not the disabled
 * attribute), so keyboard and screen-reader users reach it and hear why; it looks grayed out, ignores clicks, and shows the reason as
 * visible text next to it (linked with aria-describedby).
 */
export function ReasonButton({
  reason,
  onClick,
  children,
  className,
  enabledClass,
  pressed,
}: {
  reason: string | null;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  /** styles for the available state (the unavailable state is always the same gray) */
  enabledClass: string;
  pressed?: boolean;
}) {
  const id = useId();
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 ${className ?? ""}`}>
      <button
        type="button"
        aria-disabled={reason ? true : undefined}
        aria-describedby={reason ? id : undefined}
        aria-pressed={pressed}
        onClick={reason ? undefined : onClick}
        className={`inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-medium ${
          reason ? "cursor-not-allowed border border-rule bg-[#e1dbcf] text-ink-2" : enabledClass
        }`}
      >
        {children}
      </button>
      {reason && (
        <span id={id} className="text-sm text-ink-2" data-reason>
          {reason}
        </span>
      )}
    </span>
  );
}
