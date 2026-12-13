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
} as const;

export const BUSINESS_ADDRESS = `${BUSINESS.address.street}, ${BUSINESS.address.city}, ${BUSINESS.address.region} ${BUSINESS.address.postalCode}, India`;
