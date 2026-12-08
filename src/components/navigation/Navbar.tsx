import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Menu,
  X,
  Heart,
  FileText,
  Mail,
  Plus,
  RotateCcw,
  ArrowRight,
} from 'lucide-react';
import { GenovaDocLogo } from '../common/GenovaDocLogo';
import { PAGE_TO_PATH_MAP } from '../../utils/routes';

interface NavbarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  onTryDemo?: (type: 'biodata' | 'resume' | 'cover-letter') => void;
  onStartCreating?: () => void;
}

interface DocumentCategoryItem {
  id: string;
  label: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  activeBorder: string;
  activeText: string;
}

interface CenterNavLink {
  id: string;
  label: string;
  href: string;
  isFaq?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  onStartCreating,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCreateChooserOpen, setIsCreateChooserOpen] = useState(false);
  const desktopChooserRef = useRef<HTMLDivElement>(null);
  const mobileCreateBtnRef = useRef<HTMLButtonElement>(null);
  const mobileChooserRef = useRef<HTMLDivElement>(null);
  const faqScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const documentCategories: DocumentCategoryItem[] = [
    {
      id: 'resume-templates',
      label: 'Resume',
      description: 'ATS-friendly corporate and tech resumes',
      icon: FileText,
      iconBg: 'bg-resume/10 text-resume',
      activeBorder: 'bg-resume/5 border-resume/25',
      activeText: 'text-resume',
    },
    {
      id: 'cover-letter-templates',
      label: 'Cover Letter',
      description: 'Tailored executive and job application letters',
      icon: Mail,
      iconBg: 'bg-cover-letter/10 text-cover-letter',
      activeBorder: 'bg-cover-letter/5 border-cover-letter/25',
      activeText: 'text-cover-letter',
    },
    {
      id: 'biodata-templates',
      label: 'Matrimonial Biodata',
      description: 'Culturally authentic matrimonial & alliance portfolios',
      icon: Heart,
      iconBg: 'bg-matrimonial/10 text-matrimonial ring-1 ring-matrimonial-gold/30',
      activeBorder: 'bg-matrimonial/5 border-matrimonial/25',
      activeText: 'text-matrimonial',
    },
  ];

  const centerNavLinks: CenterNavLink[] = [
    { id: 'resume-templates', label: 'Resume Templates', href: '/resume-templates' },
    { id: 'cover-letter-templates', label: 'Cover Letters', href: '/cover-letter-templates' },
    { id: 'biodata-templates', label: 'Matrimonial Biodata', href: '/biodata-templates' },
    { id: 'faq', label: 'FAQ', href: '/#faq', isFaq: true },
  ];

  // Close chooser/menu on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const inDesktopChooser = desktopChooserRef.current?.contains(target);
      const inMobileChooser = mobileChooserRef.current?.contains(target);
      const inMobileCreateBtn = mobileCreateBtnRef.current?.contains(target);

      if (!inDesktopChooser && !inMobileChooser && !inMobileCreateBtn) {
        setIsCreateChooserOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsCreateChooserOpen(false);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      if (faqScrollTimerRef.current) clearTimeout(faqScrollTimerRef.current);
    };
  }, []);

  const handleNavigateFaq = useCallback(() => {
    setIsCreateChooserOpen(false);
    setMobileMenuOpen(false);

    if (faqScrollTimerRef.current) {
      clearTimeout(faqScrollTimerRef.current);
      faqScrollTimerRef.current = null;
    }

    const scrollToFaqEl = () => {
      const el = document.getElementById('faq');
      if (!el) return false;
      const headerOffset = 88;
      const targetY = el.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
      return true;
    };

    if (currentPage === 'home') {
      scrollToFaqEl();
      return;
    }

    onNavigate('home');

    // Wait for HomePage to mount, cancel navigateToPath's scroll-to-top, and align cleanly to #faq
    let attempts = 0;
    const pollForFaq = () => {
      attempts += 1;
      const el = document.getElementById('faq');
      if (el && attempts >= 3) {
        const headerOffset = 88;
        const targetY = el.getBoundingClientRect().top + window.scrollY - headerOffset;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });

        // Re-verify once after initial layout/scroll settles in case of late section expansion
        faqScrollTimerRef.current = setTimeout(() => {
          const settledEl = document.getElementById('faq');
          if (settledEl) {
            const rect = settledEl.getBoundingClientRect();
            if (rect.top < 0 || rect.top > 220) {
              const correctedY = rect.top + window.scrollY - headerOffset;
              window.scrollTo({ top: Math.max(0, correctedY), behavior: 'smooth' });
            }
          }
          faqScrollTimerRef.current = null;
        }, 420);
        return;
      }
      if (attempts < 40) {
        faqScrollTimerRef.current = setTimeout(pollForFaq, 60);
      }
    };
    faqScrollTimerRef.current = setTimeout(pollForFaq, 80);
  }, [currentPage, onNavigate]);

  const handleSelectCategory = (categoryId: string) => {
    setIsCreateChooserOpen(false);
    setMobileMenuOpen(false);
    onNavigate(categoryId);
  };

  // Opens the 3-option Create chooser popover (Resume, Cover Letter, Matrimonial Biodata)
  const handlePrimaryCreate = () => {
    setMobileMenuOpen(false);
    setIsCreateChooserOpen((prev) => !prev);
  };

  // Preserves existing creation flow for the mobile fixed bottom "Start free" bar
  const handleStartFreeBar = () => {
    if (onStartCreating) {
      onStartCreating();
    } else {
      onNavigate('resume-templates');
    }
  };

  const renderChooserOptions = () => (
    <>
      <div className="px-3 py-2 border-b border-slate-100 mb-1 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-slate-500">
          What would you like to create?
        </span>
      </div>
      <div className="space-y-1">
        {documentCategories.map((cat) => {
          const Icon = cat.icon;
          const isSelected = currentPage === cat.id;
          const targetPath = PAGE_TO_PATH_MAP[cat.id] || `/${cat.id}`;
          return (
            <a
              key={cat.id}
              href={targetPath}
              onClick={(e) => {
                e.preventDefault();
                handleSelectCategory(cat.id);
              }}
              className={`w-full text-left p-2.5 rounded-xl transition-all flex items-start gap-3 group cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                isSelected
                  ? cat.activeBorder
                  : 'hover:bg-slate-50 border-transparent'
              }`}
              role="menuitem"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${cat.iconBg}`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-bold leading-tight ${
                      isSelected ? cat.activeText : 'text-navy group-hover:text-brand'
                    }`}
                  >
                    {cat.label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug mt-0.5 truncate">
                  {cat.description}
                </p>
              </div>
            </a>
          );
        })}
      </div>
    </>
  );

  return (
    <>
      <header className="site-shell sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-5 xl:px-8 relative">
          <div className="flex items-center justify-between h-16 lg:h-[72px] gap-2 lg:gap-3 xl:gap-4">
            {/* LEFT: GenovaProfile Custom Logo */}
            <div className="flex items-center shrink-0">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  setIsCreateChooserOpen(false);
                  setMobileMenuOpen(false);
                  onNavigate('home');
                }}
                className="group flex items-center hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-xl"
                aria-label="GenovaProfile Home"
              >
                <span className="inline-flex sm:hidden">
                  <GenovaDocLogo size="sm" iconTheme="dark" />
                </span>
                <span className="hidden sm:inline-flex">
                  <GenovaDocLogo size="md" iconTheme="dark" />
                </span>
              </a>
            </div>

            {/* CENTER: Direct Navigation Links (Desktop lg and up) */}
            <nav
              aria-label="Primary"
              className="hidden lg:flex items-center gap-3 xl:gap-7 text-[13px] xl:text-sm font-semibold"
            >
              {centerNavLinks.map((item) => {
                const isActive = !item.isFaq && currentPage === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      if (item.isFaq) {
                        handleNavigateFaq();
                      } else {
                        setIsCreateChooserOpen(false);
                        onNavigate(item.id);
                      }
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative py-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg px-0.5 xl:px-1 ${
                      isActive
                        ? 'text-brand after:content-[""] after:absolute after:left-0.5 xl:after:left-1 after:right-0.5 xl:after:right-1 after:bottom-0 after:h-[2px] after:rounded-full after:bg-brand'
                        : 'text-slate-700 hover:text-navy'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </nav>

            {/* RIGHT: My Documents + Restore purchase + Highlighted Create button (Desktop lg and up) */}
            <div className="hidden lg:flex items-center gap-2.5 xl:gap-5 shrink-0">
              <div className="flex items-center gap-2 xl:gap-3.5">
                <a
                  href="/dashboard"
                  onClick={(e) => {
                    e.preventDefault();
                    setIsCreateChooserOpen(false);
                    onNavigate('dashboard');
                  }}
                  aria-current={currentPage === 'dashboard' ? 'page' : undefined}
                  className={`relative text-[13px] xl:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg px-0.5 xl:px-1 py-1.5 ${
                    currentPage === 'dashboard'
                      ? 'text-brand after:content-[""] after:absolute after:left-0.5 xl:after:left-1 after:right-0.5 xl:after:right-1 after:bottom-0 after:h-[2px] after:rounded-full after:bg-brand'
                      : 'text-slate-700 hover:text-navy'
                  }`}
                >
                  My Documents
                </a>

                <span className="h-3.5 w-px bg-slate-200 shrink-0" aria-hidden="true" />

                <a
                  href="/restore"
                  onClick={(e) => {
                    e.preventDefault();
                    setIsCreateChooserOpen(false);
                    onNavigate('restore');
                  }}
                  aria-current={currentPage === 'restore' ? 'page' : undefined}
                  className={`text-[11px] xl:text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg px-0.5 xl:px-1 py-1 ${
                    currentPage === 'restore'
                      ? 'text-brand font-semibold'
                      : 'text-slate-500 hover:text-brand'
                  }`}
                  title="Restore a purchased template on this device"
                >
                  <RotateCcw className="w-3.5 h-3.5 hidden xl:inline-block" />
                  <span>Restore purchase</span>
                </a>
              </div>

              {/* Big Highlighted "+ Create" CTA with Chooser Popover */}
              <div ref={desktopChooserRef} className="relative">
                <button
                  type="button"
                  onClick={handlePrimaryCreate}
                  aria-expanded={isCreateChooserOpen}
                  aria-haspopup="menu"
                  aria-controls="desktop-create-chooser"
                  className="px-6 py-3 text-sm font-bold text-white bg-brand hover:bg-brand-hover rounded-2xl transition-all duration-200 flex items-center gap-1.5 cursor-pointer shadow-md shadow-brand/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand/35 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.98]"
                >
                  <Plus className="w-4 h-4 stroke-[2.75]" />
                  <span>Create</span>
                </button>

                {isCreateChooserOpen && (
                  <div
                    id="desktop-create-chooser"
                    className="absolute top-full right-0 mt-2.5 w-80 bg-white border border-slate-200/90 rounded-2xl shadow-[0_14px_36px_-8px_rgba(11,27,58,0.18)] p-2 z-50 max-h-[calc(100vh-100px)] overflow-y-auto"
                    role="menu"
                    aria-label="Choose document type to create"
                  >
                    {renderChooserOptions()}
                  </div>
                )}
              </div>
            </div>

            {/* MOBILE Right Controls: Compact Highlighted Create + Hamburger (below lg) */}
            <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                ref={mobileCreateBtnRef}
                type="button"
                onClick={handlePrimaryCreate}
                aria-expanded={isCreateChooserOpen}
                aria-haspopup="menu"
                aria-controls="mobile-create-chooser"
                className="px-3.5 py-2 text-xs font-bold text-white bg-brand hover:bg-brand-hover rounded-xl flex items-center gap-1 shadow-sm shadow-brand/25 transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 active:scale-[0.98]"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
                <span>Create</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCreateChooserOpen(false);
                  setMobileMenuOpen((prev) => !prev);
                }}
                className="p-2 text-slate-600 hover:text-navy rounded-xl hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                aria-label="Toggle Menu"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
              >
                {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>

          {/* Mobile Create Chooser Popover (positioned safely within 360px viewport) */}
          {isCreateChooserOpen && (
            <div
              ref={mobileChooserRef}
              id="mobile-create-chooser"
              className="lg:hidden absolute top-full left-4 right-4 sm:left-auto sm:right-6 sm:w-80 mt-2 bg-white border border-slate-200/90 rounded-2xl shadow-[0_14px_36px_-8px_rgba(11,27,58,0.18)] p-2 z-50 max-h-[calc(100dvh-5.5rem)] overflow-y-auto"
              role="menu"
              aria-label="Choose document type to create"
            >
              {renderChooserOptions()}
            </div>
          )}
        </div>

        {/* Mobile Drawer Menu (below lg) */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-slate-100 border-b border-b-slate-200 bg-white px-4 pt-3 pb-5 shadow-xl max-h-[calc(100dvh-4.5rem)] overflow-y-auto"
          >
            <div className="space-y-1">
              {centerNavLinks.map((item) => {
                const isActive = !item.isFaq && currentPage === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      if (item.isFaq) {
                        handleNavigateFaq();
                      } else {
                        onNavigate(item.id);
                        setMobileMenuOpen(false);
                      }
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full text-left py-2.5 px-3 rounded-xl text-sm font-semibold cursor-pointer flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                      isActive
                        ? 'text-brand bg-brand/6'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-navy'
                    }`}
                  >
                    <span>{item.label}</span>
                  </a>
                );
              })}

              <a
                href="/dashboard"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('dashboard');
                  setMobileMenuOpen(false);
                }}
                aria-current={currentPage === 'dashboard' ? 'page' : undefined}
                className={`w-full text-left py-2.5 px-3 rounded-xl text-sm font-semibold cursor-pointer flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  currentPage === 'dashboard'
                    ? 'text-brand bg-brand/6'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-navy'
                }`}
              >
                <span>My Documents</span>
              </a>
            </div>

            {/* Smaller "Restore purchase" link at bottom */}
            <div className="mt-3 pt-3 border-t border-slate-100">
              <a
                href="/restore"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('restore');
                  setMobileMenuOpen(false);
                }}
                aria-current={currentPage === 'restore' ? 'page' : undefined}
                className={`w-full text-left py-2 px-3 rounded-xl text-xs font-medium cursor-pointer flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  currentPage === 'restore'
                    ? 'text-brand bg-brand/6 font-semibold'
                    : 'text-slate-500 hover:text-brand hover:bg-slate-50'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore purchase</span>
              </a>
            </div>
          </nav>
        )}
      </header>

      {/* Mobile-Only Fixed Bottom "Start free" Bar (hidden inside Builder & Desktop) */}
      {currentPage !== 'builder' && !mobileMenuOpen && (
        <div className="site-shell lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-4 py-2.5 shadow-[0_-6px_24px_-8px_rgba(11,27,58,0.12)] no-print">
          <button
            type="button"
            onClick={handleStartFreeBar}
            className="w-full py-3 px-5 bg-brand hover:bg-brand-hover active:scale-[0.99] text-white rounded-2xl text-sm font-semibold transition-all shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Start free</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
};
