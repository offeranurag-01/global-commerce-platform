/**
 * Our own short summaries for the most-viewed product pages (AdSense "low-value content" fix, owner 25 Dec 2026: "fix adsense").
 * The supplier's imported text on these pages was boilerplate, a spec dump, or wrong (one described a car-wash brush, one was
 * shipping-label text). Each summary is written only from the stored specifications and the title, says plainly what the
 * listing does not tell you, and repeats no supplier claim (quality, safety, UV protection, "non-toxic"). No prices, ratings
 * or delivery promises. When a summary exists it replaces the supplier's overview text; the specifications table stays.
 * Ids are product ids (top 15 by views, 11-25 Dec, read by BUILD 25 Dec 4:40 PM IST).
 */
export interface ProductSummary { paragraphs: string[]; meta: string }

export const PRODUCT_SUMMARIES: Record<string, ProductSummary> = {
  '42351b29-7f55-4875-b156-aa676f272431': {
    paragraphs: [
      'A large shoulder backpack in Oxford cloth, about 32 x 23 x 35 cm, listed with a capacity of 20 to 35 litres. It comes in beige, grey, brown, black, khaki and blue, in a plain urban style that works for shopping, commuting or a day out.',
      'The listing does not say whether the fabric is waterproof or whether there is a padded laptop sleeve, so check with the store if you need either. The box holds one bag.',
    ],
    meta: 'Oxford cloth shoulder backpack, about 32 x 23 x 35 cm, 20-35 L, six colours. Compare current offers on BuySense.',
  },
  'cd14c48a-2bff-4123-9ef0-cdaa78af80b0': {
    paragraphs: [
      'Magnetic cable clips that stick under a desk or along a wall to hold charging cables and cords in place. They are made of ABS plastic, rated for a maximum load of 2 kg, and come in packs of 6 in white or black, each with a single hook.',
      'Clips like these suit phone and laptop chargers, lamp cords and headphone cables. Check that the adhesive suits your desk surface: rough or dusty surfaces hold less well.',
    ],
    meta: 'Magnetic under-desk cable clips, ABS, 2 kg max load, packs of 6 in white or black. Compare current offers on BuySense.',
  },
  '2200e822-0cd1-4c8d-a2fe-659bd96bee3e': {
    paragraphs: [
      'A portable power bank for charging a phone and other small devices away from a socket. The listing gives the package size as about 9 x 13.2 x 3 cm and the weight as about 0.228 kg.',
      'The seller has not listed the capacity (mAh), the output in watts or the ports. Ask the store for these before you buy, and check your airline’s rules if you plan to fly with it: most airlines limit power banks by capacity and allow them in cabin bags only.',
    ],
    meta: 'Portable power bank, about 9 x 13.2 x 3 cm and 0.228 kg. Capacity not listed: check with the store. Compare offers on BuySense.',
  },
  'e6435e58-bdb8-446b-94d1-ed679be8b329': {
    paragraphs: [
      'A titanium steel keychain with a "drive safe" message, a small personal gift for a new driver, a partner or a family member. The tag is about 10 x 40 mm and hangs from a 25 mm ring, and the listing shows an option with an 18 mm round charm.',
      'It is listed as unisex. Look at the store’s photos for the exact wording and finish, because lettering designs can differ between options.',
    ],
    meta: 'Titanium steel "drive safe" keychain, 10 x 40 mm tag, 25 mm ring. A small gift for drivers. Compare offers on BuySense.',
  },
  'a719d4a6-4b5c-46c4-877c-48a76f629eff': {
    paragraphs: [
      'A large backpack for men and women with several pockets and zips, made of waterproof Oxford cloth and about 31 x 20 x 44 cm. It is listed as fitting a 15.6-inch laptop, which makes it a fit for work, study and business trips.',
      'The box holds one backpack. Measure your laptop, including its case, against the 15.6-inch size before buying.',
    ],
    meta: 'Waterproof Oxford cloth backpack, about 31 x 20 x 44 cm, fits a 15.6-inch laptop. Compare current offers on BuySense.',
  },
  '2fa09b35-3008-4e6a-ab1a-695205644947': {
    paragraphs: [
      'A women’s travel backpack in soft PU, about 32 x 31 x 14 cm, in black or brown. It has a three-dimensional outer pocket, and the seller lists it as waterproof and wear-resistant.',
      'It is a mid-size bag, suited to everyday use and short trips rather than a full laptop load. The box holds one bag.',
    ],
    meta: 'Women’s PU travel backpack, about 32 x 31 x 14 cm, black or brown, outer pocket. Compare current offers on BuySense.',
  },
  '05f974f5-6f43-4b07-aaa9-ccd7ced99252': {
    paragraphs: [
      'A modern LED wall lamp with an acrylic shade, offered in cool white (6500K) or warm white (3000K). The stated LED service life is 20,000 hours.',
      'The listing is not consistent about how the lamp is powered: the specifications give an 85-265 V mains input, while the seller’s text mentions USB charging and a battery. Ask the store which version you will receive, and whether it needs wiring, before you buy.',
    ],
    meta: 'LED wall lamp, acrylic shade, 6500K or 3000K. Check the power type with the store before buying. Compare offers on BuySense.',
  },
  '4faa329b-b1dc-4466-aad4-ff617549646b': {
    paragraphs: [
      'A small striped backpack that can also be worn on one shoulder or across the body, with a lock-style clasp. It is about 16 x 6 x 21 cm and comes in red, blue, black, brown and pink.',
      'At this size it holds a phone, keys, a wallet and small items, not a laptop or large water bottle. It is listed in a casual style.',
    ],
    meta: 'Small striped backpack and crossbody bag, about 16 x 6 x 21 cm, five colours. Compare current offers on BuySense.',
  },
  '93af16d8-5aad-42f3-bb79-2e2d3f8e7295': {
    paragraphs: [
      'A decorative phone stand shaped like an animal figure, such as a pony or a kung fu or tai chi pose. It holds a phone upright on a desk for video calls, recipes or watching.',
      'The title mentions beech wood, but the specifications list the material as resin, so ask the store which material you will receive. The box holds one stand.',
    ],
    meta: 'Animal-figure phone stand for desks (pony and other designs). Check the material with the store. Compare offers on BuySense.',
  },
  '54b08dd5-00e8-4f0b-a8d5-d5e0a769e090': {
    paragraphs: [
      'A plastic face shield and glasses set with a clear lens, made to keep splashes and spray away from the face. The box holds one protective cover.',
      'The listing gives no safety standard (such as EN 166 or ANSI Z87.1). For work that needs certified eye protection, choose a product that states the standard you need.',
    ],
    meta: 'Plastic face shield and glasses with clear lens, against splashes. No safety standard listed. Compare offers on BuySense.',
  },
  '05f76193-fd7d-4b48-886b-369d447b08aa': {
    paragraphs: [
      'A car seat storage bag and handbag holder that keeps a handbag, CDs, magazines, books and small items in one place. It is made of black PU leather and comes with or without a pocket.',
      'The box holds one storage bag. Check how it attaches on the store’s photos against your car’s seats.',
    ],
    meta: 'Car seat storage bag and handbag holder in black PU leather, with or without pocket. Compare current offers on BuySense.',
  },
  '9b631377-82f1-4e4e-b180-7c3a08ae2f65': {
    paragraphs: [
      'A long wallet and phone bag with flower embroidery and a lock-style buckle, worn on the shoulder. It is made of PU in a vertical square shape, with a zip, a slit pocket and a phone compartment.',
      'It comes in black, pink, red, grey and yellow. Check the inner size on the store’s page against your phone, especially for large models.',
    ],
    meta: 'Embroidered PU phone bag and long wallet with lock buckle, five colours. Compare current offers on BuySense.',
  },
  '2763d223-7521-42c6-a4e8-9656103eec31': {
    paragraphs: [
      'Elastic loop resistance bands for yoga, stretching and strength training, in five resistance levels. The listing offers a single band, a set of three with a storage bag, or a set of five with a storage bag.',
      'Start with a lighter band and move up as you get stronger. Check bands for nicks or tears before each use.',
    ],
    meta: 'Loop resistance bands for yoga and training, five levels; single band or sets of 3 or 5 with a bag. Compare offers on BuySense.',
  },
  '61cd4f65-26ae-4cc6-8d7d-a34e65b7f6e4': {
    paragraphs: [
      'A matte skincare stick sold by a partner store. The listing gives no SPF rating and no full ingredient list.',
      'Because no SPF figure is stated, do not rely on it as a sunscreen. If you have sensitive skin, ask the store for the full ingredient list and try a small patch first.',
    ],
    meta: 'Matte skincare stick. No SPF rating or ingredient list given: check with the store. Compare current offers on BuySense.',
  },
  'a1491e81-6ce7-40d1-a95e-fa8f201be95e': {
    paragraphs: [
      'A set of 24 press-on nails in 12 sizes, long with a square tip and a "diamond snake" design. The nails are made of ABS plastic.',
      'Pick the size that matches each nail before applying, and follow the store’s instructions for the glue or adhesive tabs. The listing does not say whether glue is included.',
    ],
    meta: '24 long square press-on nails in 12 sizes, ABS, diamond snake design. Compare current offers on BuySense.',
  },
};
