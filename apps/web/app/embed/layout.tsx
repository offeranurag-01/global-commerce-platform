/** Embeddable widgets: never indexed (the full pages are the canonical ones). */
export const metadata = { robots: { index: false, follow: false } };
export default function EmbedLayout({ children }: { children: React.ReactNode }) { return children; }
