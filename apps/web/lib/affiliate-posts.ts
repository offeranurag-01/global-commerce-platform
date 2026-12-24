/** Ready-made posts for affiliates who don't want to make their own (owner 24 Dec 2026): a caption with the disclosure the terms ask
 *  for, and a reel or posters that already show "Affiliate". No earnings, no health claims, no rates, no studio or maker name. */
const END = 'Affiliate link: I may earn a commission if you buy.';
const KIT = '/affiliate-kit';
export const READY_POSTS: { id: string; title: string; path: string; text: string; files: { label: string; href: string }[] }[] = [
  { id: 'plants-reel', title: 'Reel: bonsai and terrariums (20 seconds, Hinglish)', path: '/our-products#studio',
    text: `Birthday, shaadi ya naya ghar? Is baar zinda gift do. Handmade bonsai aur terrarium, order WhatsApp par.\n{link}\n${END}`,
    files: [{ label: 'Download the reel', href: `${KIT}/reel-plants.mp4` }] },
  { id: 'powders-reel', title: 'Reel: powders, India only (21 seconds, Hinglish)', path: '/our-products#powders',
    text: `25 bulk powders aur 10 jars. India ke daam page par hain, delivery aur GST alag. Order WhatsApp par.\n{link}\n${END}`,
    files: [{ label: 'Download the reel', href: `${KIT}/reel-powders.mp4` }] },
  { id: 'plants-poster', title: 'Posters: bonsai, terrarium, succulents', path: '/our-products#studio',
    text: `Looking for a gift that stays longer than flowers? These bonsai and terrariums are handmade in Lucknow, and you order on WhatsApp.\n{link}\n${END}`,
    files: [{ label: 'Bonsai poster', href: `${KIT}/poster-bonsai.jpg` }, { label: 'Terrarium poster', href: `${KIT}/poster-terrarium.jpg` }, { label: 'Succulent poster', href: `${KIT}/poster-succulent.jpg` }] },
  { id: 'powders-poster', title: 'Poster: beetroot powder jar, India only', path: '/our-products#powder-beetroot',
    text: `Beetroot powder in a 100 g jar, delivered in India. Order on WhatsApp.\n{link}\n${END}`,
    files: [{ label: 'Beetroot poster', href: `${KIT}/poster-beetroot-powder-jar.jpg` }] },
];
