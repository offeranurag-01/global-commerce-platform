'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';

/** Header link: "My account" when the sign-in hint cookie is present, otherwise "Sign in". The hint holds no secret. */
export function AccountLink() {
  const [signedIn, setSignedIn] = useState(false);
  const path = usePathname();
  useEffect(() => { setSignedIn(/(?:^|; )bs_in=1/.test(document.cookie)); }, [path]);
  return (
    <Link href={signedIn ? '/account' : '/account/login'} className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-ink-700 hover:bg-ink-50 hover:text-ink-900">
      <Icon name="user" size={18} /><span className="hidden sm:inline">{signedIn ? 'My account' : 'Sign in'}</span>
    </Link>
  );
}
