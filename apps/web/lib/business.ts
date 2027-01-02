/**
 * Operating company details (owner-supplied, from the GST registration certificate).
 * Public by law on seller and contact pages (Consumer Protection (E-Commerce) Rules 2020).
 */
export const BUSINESS = {
  legalName: 'Shashwatek Innovations Private Limited',
  constitution: 'Private Limited Company',
  gstin: '09ABQCS6175A1Z0',
  address: {
    street: 'C-6, First Floor, Lohia Path, near Ashoka Tubewells, Gomti Nagar',
    city: 'Lucknow',
    region: 'Uttar Pradesh',
    postalCode: '226010',
    country: 'IN',
  },
  grievanceOfficer: 'Anurag Srivastava',
  email: 'info@buysense.online',
  phone: '+91-9151554418',
  /** Owner 2 Jan 2027: wherever the email address is given, give WhatsApp too. */
  whatsapp: '+91 91515 54418',
  whatsappUrl: 'https://wa.me/919151554418',
} as const;

export const BUSINESS_ADDRESS = `${BUSINESS.address.street}, ${BUSINESS.address.city}, ${BUSINESS.address.region} ${BUSINESS.address.postalCode}, India`;

/** 29 Dec 2026 (owner: "put that number also on website"): our AI phone assistant, Hindi or English. Always called an AI
 * assistant on the page; the owner's own number and WhatsApp stay as they are. */
export const AI_PHONE = { display: '+91 79 6586 5401', tel: '+917965865401', line: 'Call our AI phone assistant (Hindi or English, calls are recorded)' } as const;
