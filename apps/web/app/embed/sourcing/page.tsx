import { EmbedFrame } from '@/components/embed/EmbedFrame';

/** Sourcing assistant widget (owner 31 Dec 2026): the visitor's words open our purchasing assistant in a new tab. Nothing is stored or sent from here. */
export default function SourcingWidget() {
  return (
    <EmbedFrame widget="sourcing" note="nothing is sent until you check and confirm it">
      <form action="/business/assistant" target="_blank" method="get" className="space-y-2">
        <input type="hidden" name="utm_source" value="widget" /><input type="hidden" name="utm_medium" value="sourcing" /><input type="hidden" name="utm_campaign" value="sourcing-widget" />
        <label htmlFor="sw-q" className="block text-base font-semibold text-ink-900">What does your business need to buy?</label>
        <textarea id="sw-q" name="q" required minLength={5} maxLength={500} rows={3} className="input" placeholder="200 stackable chairs for a school in Nairobi, delivered by 15 March" />
        <button className="btn-primary w-full">Find suppliers, free</button>
        <p className="text-xs text-ink-500">Any product or service. The assistant writes the request with you; suppliers are searched after you confirm by email. No match is promised.</p>
      </form>
    </EmbedFrame>
  );
}
