'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/** Header link: "My account" when the sign-in hint cookie is present, otherwise "Sign in". The hint holds no secret. */
export function AccountLink() {
  const [signedIn, setSignedIn] = useState(false);
  const path = usePathname();
  useEffect(() => { setSignedIn(/(?:^|; )bs_in=1/.test(document.cookie)); }, [path]);
  return signedIn
    ? <Link href="/account" className="hover:text-teal-700">My account</Link>
    : <Link href="/account/login" className="hover:text-teal-700">Sign in</Link>;
}
