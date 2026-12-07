/**
 * Authoritative Business Details Configuration for GenovaProfile
 * Single source of truth across all pages, footer, receipts, and policies.
 * Rules:
 * - Brand name: GenovaProfile
 * - Legal operator: GenovaProfile, operated by Kalpesh Dhola (Surat, Gujarat, India)
 *   (no middle name and no house/society/street address)
 * - Support email: support@genovaprofile.com
 * - Support hours: Mon–Sat, 10:00 AM – 6:00 PM IST
 * - Location: Surat, Gujarat – 394210, India (City, State & PIN code only)
 * - Governing law: Laws of India; exclusive jurisdiction of courts in Surat, Gujarat, India.
 */
export const BUSINESS = {
  name: 'GenovaProfile',
  legalName: 'GenovaProfile, operated by Kalpesh Dhola (Surat, Gujarat, India)',
  legalOperator: 'GenovaProfile, operated by Kalpesh Dhola (Surat, Gujarat, India)',
  domain: 'genovaprofile.com',
  website: 'https://genovaprofile.com',
  email: 'support@genovaprofile.com',
  supportEmail: 'support@genovaprofile.com',
  phone: '',
  phoneHref: '',
  whatsappHref: '',
  hours: 'Mon–Sat, 10:00 AM – 6:00 PM IST',
  businessHours: 'Mon–Sat, 10:00 AM – 6:00 PM IST',
  phoneHoursNote:
    'Support: Mon–Sat, 10:00 AM – 6:00 PM IST. For assistance, please email support@genovaprofile.com',
  location: 'Surat, Gujarat – 394210, India',
  replyTime: 'within 1–2 working days',
  expectedReplyTime: 'within 1–2 working days',
  complaintsReplyTime: 'within 7 days',
  jurisdiction: 'courts in Surat, Gujarat, India',
  governingLaw: 'laws of India and the exclusive jurisdiction of the courts in Surat, Gujarat, India',
};

export default BUSINESS;
