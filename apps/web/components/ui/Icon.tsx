/**
 * BuySense icon set (redesign 17 Dec 2026): our own simple line icons on a 24px grid, 1.75px stroke, round joins.
 * Decorative by default (aria-hidden); pass `label` when an icon is the only content of a control.
 */
const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm10 17-5.2-5.2',
  sparkle: 'M12 3v3m0 12v3M3 12h3m12 0h3M6.3 6.3l2.1 2.1m7.2 7.2 2.1 2.1m0-11.4-2.1 2.1m-7.2 7.2-2.1 2.1M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  bag: 'M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2',
  building: 'M4 21V5l8-2v18m0-12h8v12M8 8h.01M8 12h.01M8 16h.01M16 13h.01M16 17h.01M2 21h20',
  quote: 'M7 3h7l5 5v13H7V3Zm7 0v5h5M10 13h6m-6 4h6',
  store: 'M4 9 5.5 4h13L20 9M4 9h16M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5 11v9h14v-9M10 20v-5h4v5',
  code: 'm8 8-5 4 5 4m8-8 5 4-5 4M14 4l-4 16',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  arrowUp: 'M12 19V5m-6 6 6-6 6 6',
  truck: 'M3 6h11v10H3V6Zm11 4h4l3 3v3h-7v-6ZM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  shield: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Zm-3 9 2 2 4-4',
  returns: 'M4 9h11a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5v4l3 2',
  check: 'm5 12 4 4 10-10',
  checkCircle: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9 3 3 5-6',
  chart: 'M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-3',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10a7 7 0 0 1 14 0m1-10a3.5 3.5 0 0 0 0-7m2 17a6 6 0 0 0-3-5.2',
  upload: 'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',
  tag: 'M3 12V3h9l9 9-9 9-9-9Zm5-4h.01',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z',
  chat: 'M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z',
  compare: 'M8 3v18M16 3v18M3 8h5m8 0h5M3 16h5m8 0h5',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 0V6a2 2 0 0 1 2-2h11v3m1 7h.01',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0',
  lock: 'M6 11h12v10H6V11Zm2 0V8a4 4 0 0 1 8 0v3',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v5m0-8h.01',
  box: 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 9 8-4.5M12 12 4 7.5M12 12v9',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 4h4',
  star: 'm12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9L12 3Z',
  gift: 'M4 11h16v10H4V11Zm-1-4h18v4H3V7Zm9 0v14M12 7c-1.5-3-5-3-5-1s5 1 5 1Zm0 0c1.5-3 5-3 5-1s-5 1-5 1Z',
  cpu: 'M7 7h10v10H7V7Zm3 3h4v4h-4v-4ZM9 3v4m6-4v4M9 17v4m6-4v4M3 9h4m-4 6h4m10-6h4m-4 6h4',
  home: 'M3 11 12 4l9 7v9h-6v-6H9v6H3v-9Z',
  paw: 'M12 13c-3 0-5 3-5 5s2 2 5 2 5 0 5-2-2-5-5-5ZM6 9a1.5 2 0 1 0 0 .1M18 9a1.5 2 0 1 0 0 .1M9.5 5a1.5 2 0 1 0 0 .1M14.5 5a1.5 2 0 1 0 0 .1',
  heart: 'M12 20s-8-4.6-8-10.2A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.8C20 15.4 12 20 12 20Z',
  car: 'M5 16h14M5 16v3m14-3v3M4 16l1.5-6A2 2 0 0 1 7.4 8.5h9.2a2 2 0 0 1 1.9 1.5L20 16H4Zm3 0h.01M17 16h.01',
  dumbbell: 'M6 7v10M3 9v6m15-8v10m3-8v6M6 12h12',
  shirt: 'm8 4-5 3 2 4 3-1v10h8V10l3 1 2-4-5-3a4 4 0 0 1-8 0Z',
  briefcase: 'M3 8h18v12H3V8Zm6 0V5h6v3M3 13h18',
  book: 'M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2V5Zm0 16a2 2 0 0 1 2-2h14',
  external: 'M14 4h6v6m0-6-9 9M18 14v6H4V6h6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className = '', label, strokeWidth = 1.75 }: { name: IconName; size?: number; className?: string; label?: string; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      className={`shrink-0 ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Category slug (top level) → icon, for category cards and menus. */
export const CATEGORY_ICON: Record<string, IconName> = {
  'fashion-lifestyle': 'shirt', electronics: 'cpu', 'beauty-personal-care': 'heart', 'home-kitchen': 'home', 'pet-products': 'paw',
  'sports-fitness': 'dumbbell', 'office-business': 'briefcase', 'automobile-accessories': 'car', 'digital-products': 'box', 'ai-products': 'sparkle',
  'software-saas': 'code', education: 'book', 'gifts-personalised': 'gift', 'baby-kids': 'heart', 'health-wellness': 'heart',
};
