'use client';
import { useState } from 'react';

/** Product photo gallery: large image on soft grey with thumbnails (keyboard and screen-reader friendly). */
export function Gallery({ images, title }: { images: { url: string; alt_text: string | null }[]; title: string }) {
  const [i, setI] = useState(0);
  const list = images.slice(0, 8);
  if (!list.length) return <div className="flex aspect-square items-center justify-center rounded-2xl bg-mist text-sm text-ink-400">No photo from the seller</div>;
  const cur = list[Math.min(i, list.length - 1)]!;
  return (
    <div>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-line bg-mist">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cur.url} alt={cur.alt_text ?? title} referrerPolicy="no-referrer" fetchPriority="high" className="h-full w-full object-contain p-6 mix-blend-multiply" />
      </div>
      {list.length > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-2" aria-label="More photos">
          {list.map((im, k) => (
            <li key={im.url}>
              <button type="button" onClick={() => setI(k)} aria-label={`Photo ${k + 1} of ${list.length}`} aria-current={k === i ? 'true' : undefined}
                className={`block aspect-square w-full overflow-hidden rounded-lg border bg-mist ${k === i ? 'border-teal-700 ring-2 ring-teal-700/20' : 'border-line hover:border-ink-300'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain p-1 mix-blend-multiply" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
