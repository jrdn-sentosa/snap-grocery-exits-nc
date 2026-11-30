import Link from "next/link";
import { Scissors } from "lucide-react";
import { STOCKING_NOTE, STOCKING_NOTICE_URL } from "@/lib/site";

/** USDA stocking standards: the compliance date is Feb 11, 2027 (see STOCKING_NOTE), after the scored year, so the notice speaks in the future tense. */
export function NoticeBand({ className }: { className?: string }) {
  return (
    <div role="note" className={`relative border-2 border-dashed border-mustard-text/60 bg-notice px-4 py-3 pl-5 ${className ?? ""}`}>
      <Scissors aria-hidden className="absolute -top-2.5 left-3 size-4 bg-paper text-mustard-text" />
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <span className="label-mono border border-mustard-text px-2 py-0.5 font-medium text-mustard-text">Due Feb 11, 2027</span>
        <span>
          {STOCKING_NOTE} The model was trained on earlier years and doesn’t reflect the rule.{" "}
          <a href={STOCKING_NOTICE_URL} className="font-medium underline underline-offset-2">
            USDA retailer notice
          </a>
          {" · "}
          <Link href="/how-it-works#limits" className="font-medium underline underline-offset-2">
            What this means
          </Link>
        </span>
      </p>
    </div>
  );
}
