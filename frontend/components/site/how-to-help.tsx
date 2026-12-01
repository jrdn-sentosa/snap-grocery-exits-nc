"use client";

import Image from "next/image";
import { reveal } from "@/lib/reveal";
import { ExternalLink, Phone } from "lucide-react";
import { HELP_CHECKED, HELP_DISCLAIMER, HELP_SECTIONS, type HelpEntry } from "@/lib/help";
// 1536x1024 WebP, 62 KB. Imported statically so width and height are known (no layout shift).
import headerPhoto from "@/public/images/how-to-help.webp";

const PHOTO_PAGE = "https://unsplash.com/photos/volunteers-sorting-canned-food-donations-3k3l2brxmwQ";

/**
 * Wide, short header photo: 16:9 on phones, 21:9 from md up, cropped toward the top of the frame where the gloved hands
 * and bananas are. No text sits on the photo, so it needs no overlay; the credit is a caption under it.
 * Only this page imports it. It is lazy (the browser fetches it only near the viewport), not preloaded and not optimized:
 * the file is served byte-for-byte (already sized and compressed), so it adds nothing to the home page or its hero.
 */
function HeaderPhoto() {
  return (
    <figure className="mt-8">
      <div className="relative aspect-video overflow-hidden border-2 border-ink md:aspect-[21/9]">
        <Image
          src={headerPhoto}
          alt="Volunteers in gloves sorting donated food at a food drive."
          fill
          unoptimized
          sizes="(min-width: 1040px) 1000px, 100vw"
          className="object-cover object-[50%_18%]"
        />
      </div>
      <figcaption className="mt-1.5 text-sm text-ink-2">
        Photo by{" "}
        <a href={PHOTO_PAGE} className="underline underline-offset-2">
          Joel Muniz
        </a>{" "}
        on{" "}
        <a href={PHOTO_PAGE} className="underline underline-offset-2">
          Unsplash
        </a>{" "}
        (edited)
      </figcaption>
    </figure>
  );
}

function Entry({ entry }: { entry: HelpEntry }) {
  return (
    <li className="lift lift-block border-b border-rule py-4">
      <h4 className="font-medium">
        {entry.url ? (
          <a href={entry.url} className="text-forest underline underline-offset-2">
            {entry.name}
          </a>
        ) : (
          entry.name
        )}
      </h4>
      <p className="mt-1 text-ink-2">{entry.text}</p>
      <ul className="mt-1 flex flex-wrap gap-x-5">
        {entry.links.map((l) => (
          <li key={l.url + l.label}>
            <a href={l.url} className="inline-flex min-h-11 items-center gap-1.5 text-forest underline underline-offset-2">
              {l.label}
              <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              {/* the same link label can appear under several organizations */}
              <span className="sr-only"> ({entry.name})</span>
            </a>
          </li>
        ))}
        {entry.phone && (
          <li className="flex min-h-11 items-center gap-1.5">
            <Phone className="size-3.5 shrink-0 text-ink-2" aria-hidden />
            <a href={`tel:${entry.phone.tel}`} className="inline-flex min-h-11 items-center font-mono text-sm underline underline-offset-2">
              <span className="sr-only">Call {entry.name} at </span>
              {entry.phone.label}
            </a>
            {entry.phone.note && <span className="text-sm text-ink-2">{entry.phone.note}</span>}
          </li>
        )}
      </ul>
    </li>
  );
}

export function HowToHelp() {
  return (
    <div className="mx-auto max-w-[1040px] px-4 pb-4 pt-10 md:px-5">
      <p className="label-mono text-forest">Take action</p>
      <h1 className="mt-2 font-serif text-5xl leading-none md:text-7xl">How to help</h1>
      <p className="mt-5 max-w-3xl text-xl text-ink-2">
        What you can do in Charlotte–Mecklenburg: find fresh food, help a store keep accepting SNAP, volunteer or donate, and speak up. These links do not depend on any store’s risk score.
      </p>
      <div role="note" className="mt-5 max-w-3xl border-l-4 border-forest pl-3 text-sm text-ink-2">
        <p>
          Last checked: <time dateTime={HELP_CHECKED.iso}>{HELP_CHECKED.label}</time>
        </p>
        <p>{HELP_DISCLAIMER}</p>
      </div>

      <HeaderPhoto />

      <nav aria-label="On this page" className="no-print mt-6 border-y-2 border-ink py-1">
        <ul className="grid sm:grid-cols-2 lg:grid-cols-4">
          {HELP_SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="flex min-h-11 items-center gap-2 pr-3 hover:underline">
                <span className="font-serif text-2xl italic text-forest" aria-hidden>
                  {s.number}
                </span>
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {HELP_SECTIONS.map((s) => (
        <section key={s.id} ref={reveal} className="mt-14" aria-labelledby={s.id}>
          <p className="label-mono text-ink-2">
            {s.number} · {s.audience}
          </p>
          <h2 id={s.id} className="mt-1 scroll-mt-4 font-serif text-4xl md:text-5xl">
            {s.title}
          </h2>
          {s.groups.map((g) => (
            <div key={g.id} className="mt-8">
              <h3 id={g.id} className="scroll-mt-4 border-b-2 border-ink pb-1 font-serif text-3xl">
                {g.title}
              </h3>
              {g.note && <p className={`mt-3 max-w-3xl ${g.id === "standards" ? "border-2 border-dashed border-mustard-text/60 bg-notice px-4 py-3" : "text-ink-2"}`}>{g.note}</p>}
              {g.entries.length > 0 && (
                <ul className="grid gap-x-8 md:grid-cols-2">
                  {g.entries.map((e) => (
                    <Entry key={e.name} entry={e} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      ))}

      <p className="mt-12 border-t-2 border-ink pt-3 text-sm text-ink-2">
        {HELP_DISCLAIMER} Last checked: {HELP_CHECKED.label}.
      </p>
    </div>
  );
}
