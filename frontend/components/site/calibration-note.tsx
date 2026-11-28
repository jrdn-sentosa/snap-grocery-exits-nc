import { CALIBRATION_NOTE } from "@/lib/site";

/** Shown wherever the site prints a model probability. */
export function CalibrationNote({ className }: { className?: string }) {
  return (
    <p role="note" className={`text-xs leading-snug text-ink-2 ${className ?? ""}`}>
      {CALIBRATION_NOTE}
    </p>
  );
}
