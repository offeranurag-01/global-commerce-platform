import { AI_PHONE } from '@/lib/business';

/** Tap-to-call line for the AI phone assistant (29 Dec 2026). Plain tel: link, nothing tracked. */
export function AiPhoneLine({ className = '' }: { className?: string }) {
  return (
    <a href={`tel:${AI_PHONE.tel}`} className={`underline ${className}`}>
      {AI_PHONE.line}: {AI_PHONE.display}
    </a>
  );
}
