import Link from 'next/link';
import { LEGAL } from '@/lib/legal';
export const metadata = { title: 'Policies' };
export default function Legal() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl">Policies</h1>
      <ul className="mt-6 space-y-2">{Object.entries(LEGAL).map(([k, d]) => <li key={k}><Link className="text-teal-700 underline" href={`/legal/${k}`}>{d.title}</Link></li>)}</ul>
    </div>
  );
}
