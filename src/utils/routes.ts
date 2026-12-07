/**
 * GenovaProfile Clean Path Routing & Canonical SEO Configuration
 * Replaces hash routing with standard HTML5 History API paths.
 */

export interface PageSeoConfig {
  title: string;
  description: string;
  canonicalPath: string;
}

export const SEO_CONFIG: Record<string, PageSeoConfig> = {
  home: {
    title: 'GenovaProfile – Free ATS Resume, Matrimonial Biodata & Cover Letter Maker',
    description: 'Create ATS-friendly resumes, traditional & modern matrimonial biodatas and cover letters in minutes. Free live preview across 74+ templates and instant high-quality PDF download.',
    canonicalPath: '/',
  },
  'resume-templates': {
    title: 'Professional Resume Templates – GenovaProfile',
    description: 'ATS-friendly single column, modern corporate, tech stack showcases, and executive leadership resume templates.',
    canonicalPath: '/resume-templates',
  },
  'biodata-templates': {
    title: 'Marriage Biodata Templates – GenovaProfile',
    description: 'Culturally authentic Vedic formats, elegant gold crests, royal floral frames, and modern Indian matrimonial biodata designs.',
    canonicalPath: '/biodata-templates',
  },
  'cover-letter-templates': {
    title: 'Cover Letter Templates – GenovaProfile',
    description: 'Pair your resume with beautifully formatted corporate, executive, tech, and creative cover letter templates.',
    canonicalPath: '/cover-letter-templates',
  },
  pricing: {
    title: 'Pricing – GenovaProfile',
    description: 'Create and preview free. Free starter templates (₹0) or unlock premium designer templates with a one-time payment of ₹40 to ₹100.',
    canonicalPath: '/pricing',
  },
  about: {
    title: 'About Us – GenovaProfile',
    description: 'Learn about GenovaProfile, our mission to simplify document design, and our commitment to privacy and craftsmanship.',
    canonicalPath: '/about',
  },
  contact: {
    title: 'Contact Support – GenovaProfile',
    description: 'Get in touch with the GenovaProfile support team. We reply to all customer inquiries and refund requests within 1-2 working days.',
    canonicalPath: '/contact',
  },
  'privacy-policy': {
    title: 'Privacy Policy – GenovaProfile',
    description: 'Read our privacy policy. Learn how GenovaProfile securely processes customer data, document sessions, and payment information.',
    canonicalPath: '/privacy-policy',
  },
  terms: {
    title: 'Terms & Conditions – GenovaProfile',
    description: 'Review the terms and conditions for using the GenovaProfile document creation and digital download services.',
    canonicalPath: '/terms',
  },
  'refund-policy': {
    title: 'Refund Policy – GenovaProfile',
    description: 'Understand GenovaProfile’s transparent refund policy for digital purchases and downloadable PDF files.',
    canonicalPath: '/refund-policy',
  },
  'shipping-policy': {
    title: 'Shipping & Delivery Policy – GenovaProfile',
    description: 'GenovaProfile delivers 100% digital products instantly upon successful payment completion. No physical shipping is required.',
    canonicalPath: '/shipping-policy',
  },
  restore: {
    title: 'Restore Purchases & Recovery – GenovaProfile',
    description: 'Recover previously purchased documents using your order ID, mobile number, or secret recovery code.',
    canonicalPath: '/restore',
  },
  dashboard: {
    title: 'My Documents – GenovaProfile',
    description: 'Manage your saved resumes, matrimonial biodatas, and cover letters.',
    canonicalPath: '/dashboard',
  },
  builder: {
    title: 'Document Builder – GenovaProfile',
    description: 'Customize your document with live preview, typography selection, and instant high-quality A4 export.',
    canonicalPath: '/builder',
  },
  'payment-result': {
    title: 'Payment Result – GenovaProfile',
    description: 'Verify your payment status and download your unlocked high-quality document PDF.',
    canonicalPath: '/payment-result',
  },
};

// Clean Path to Page Identifier Mapping
export const PATH_TO_PAGE_MAP: Record<string, string> = {
  '/': 'home',
  '/resume-templates': 'resume-templates',
  '/biodata-templates': 'biodata-templates',
  '/cover-letter-templates': 'cover-letter-templates',
  '/pricing': 'home',
  '/about': 'about',
  '/contact': 'contact',
  '/privacy-policy': 'privacy-policy',
  '/privacy': 'privacy-policy',
  '/terms': 'terms',
  '/refund-policy': 'refund-policy',
  '/shipping-policy': 'shipping-policy',
  '/restore': 'restore',
  '/recovery': 'restore',
  '/dashboard': 'dashboard',
  '/builder': 'builder',
  '/payment-result': 'payment-result',
  '/print-export': 'print-export',
};

// Page Identifier to Canonical Clean Path
export const PAGE_TO_PATH_MAP: Record<string, string> = {
  home: '/',
  'resume-templates': '/resume-templates',
  'biodata-templates': '/biodata-templates',
  'cover-letter-templates': '/cover-letter-templates',
  pricing: '/pricing',
  about: '/about',
  contact: '/contact',
  'privacy-policy': '/privacy-policy',
  privacy: '/privacy-policy',
  terms: '/terms',
  'refund-policy': '/refund-policy',
  'shipping-policy': '/shipping-policy',
  restore: '/restore',
  recovery: '/restore',
  dashboard: '/dashboard',
  builder: '/builder',
  'payment-result': '/payment-result',
  'print-export': '/print-export',
};

/**
 * Resolves current URL pathname (or legacy hash) to page identifier.
 * Automatically performs backward compatibility redirect from legacy #hash URLs.
 */
export function resolveCurrentRoute(): string {
  if (typeof window === 'undefined') return 'home';

  // 1. Backward Compatibility: Redirect legacy #hash URLs to clean paths
  if (window.location.hash) {
    const rawHash = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    const targetPath = PAGE_TO_PATH_MAP[rawHash] || (rawHash ? `/${rawHash}` : '/');
    const search = window.location.search;
    window.history.replaceState({}, '', `${targetPath}${search}`);
    const resolvedPage = PATH_TO_PAGE_MAP[targetPath] || 'home';
    return resolvedPage;
  }

  // 2. Standard Pathname Resolution
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_PAGE_MAP[pathname] || 'home';
}

/**
 * Clean HTML5 History API Navigation
 */
export function navigateToPath(target: string, searchParams?: string): void {
  if (typeof window === 'undefined') return;

  // If passed a page ID, map to clean path; otherwise treat as path
  const cleanPath = PAGE_TO_PATH_MAP[target] || (target.startsWith('/') ? target : `/${target}`);
  const url = searchParams ? `${cleanPath}${searchParams.startsWith('?') ? searchParams : `?${searchParams}`}` : cleanPath;

  if (window.location.pathname !== cleanPath) {
    window.history.pushState({}, '', url);
  }

  // Dispatch custom popstate event so all listeners sync
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
