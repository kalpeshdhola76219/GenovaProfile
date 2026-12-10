/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, Suspense, lazy } from 'react';
import { DocumentData, DocumentType, TemplateMetadata } from './types/document';
import { storageService, normalizeCoverLetterTemplateId, sanitizeDocument } from './services/storageService';
import { sampleBiodataDocument, sampleResumeDocument, sampleCoverLetterDocument } from './data/sampleData';

// Navigation & Layout
import { Navbar } from './components/navigation/Navbar';
import { Footer } from './components/navigation/Footer';

// Eager Home Page (fast first paint on /)
import { HomePage } from './components/pages/HomePage';

// Lazy-loaded heavy routes (builder, gallery, export libraries, info pages)
const TemplateGallery = lazy(() =>
  import('./components/gallery/TemplateGallery').then((m) => ({ default: m.TemplateGallery }))
);
const TemplateGalleryPage = lazy(() =>
  import('./components/pages/TemplateGalleryPage').then((m) => ({ default: m.TemplateGalleryPage }))
);
const Dashboard = lazy(() =>
  import('./components/dashboard/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const DocumentBuilder = lazy(() =>
  import('./components/builder/DocumentBuilder').then((m) => ({ default: m.DocumentBuilder }))
);
const CoverLetterBuilder = lazy(() =>
  import('./components/builder/CoverLetterBuilder').then((m) => ({ default: m.CoverLetterBuilder }))
);
const AboutPage = lazy(() =>
  import('./components/pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./components/pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./components/pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('./components/pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const RefundPolicyPage = lazy(() =>
  import('./components/pages/RefundPolicyPage').then((m) => ({ default: m.RefundPolicyPage }))
);
const ShippingPolicyPage = lazy(() =>
  import('./components/pages/ShippingPolicyPage').then((m) => ({ default: m.ShippingPolicyPage }))
);
const PaymentResultPage = lazy(() =>
  import('./components/pages/PaymentResultPage').then((m) => ({ default: m.PaymentResultPage }))
);
const PurchaseRecoveryPage = lazy(() =>
  import('./components/pages/PurchaseRecoveryPage').then((m) => ({ default: m.PurchaseRecoveryPage }))
);
const PrintExportPage = lazy(() =>
  import('./components/pages/PrintExportPage').then((m) => ({ default: m.PrintExportPage }))
);
const RestorePurchaseModal = lazy(() =>
  import('./components/payment/RestorePurchaseModal').then((m) => ({ default: m.RestorePurchaseModal }))
);

import { getTemplateById } from './templates/registry';
import { AlertCircle, CheckCircle, Printer, X } from 'lucide-react';
import { BUSINESS } from './config/business';
import { useSeo } from './hooks/useSeo';
import { resolveCurrentRoute, navigateToPath, PAGE_TO_PATH_MAP, SEO_CONFIG } from './utils/routes';

// Single-line master switch for Phase 1 public website dark-blue theme
const THEME_DARK_PUBLIC = true;

const PUBLIC_DARK_PAGES = new Set<string>([
  'home',
  'templates',
  'resume-templates',
  'biodata-templates',
  'cover-letter-templates',
  'about',
  'contact',
  'privacy-policy',
  'terms',
  'refund-policy',
  'shipping-policy',
  'restore',
  'payment-result',
]);

interface ToastState {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<string>(() => {
    return resolveCurrentRoute();
  });
  const [activeDocument, setActiveDocument] = useState<DocumentData | null>(null);
  const [builderPendingAction, setBuilderPendingAction] = useState<'pdf' | 'png' | 'print' | null>(null);
  const [builderAutoCheckout, setBuilderAutoCheckout] = useState<boolean>(false);
  const [builderIsPaid, setBuilderIsPaid] = useState<boolean>(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState<boolean>(false);
  const [isChangingTemplateInBuilder, setIsChangingTemplateInBuilder] = useState<boolean>(false);

  const isDarkPublicPage = THEME_DARK_PUBLIC && PUBLIC_DARK_PAGES.has(currentPage);

  // Set unique <title>, meta description, and canonical URL on every route change
  useSeo(SEO_CONFIG[currentPage] || SEO_CONFIG.home);

  // Sync html color-scheme & root backdrop for dark public pages only
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('theme-dark-root', isDarkPublicPage);
    return () => {
      document.documentElement.classList.remove('theme-dark-root');
    };
  }, [isDarkPublicPage]);

  const showToast = (toastData: Omit<ToastState, 'id'>, durationMs = 4000) => {
    const id = Date.now();
    setToast({ ...toastData, id });
    if (durationMs > 0) {
      setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
      }, durationMs);
    }
  };

  // Initialize with documents from storage if available
  useEffect(() => {
    const docs = storageService.getDocuments();
    if (docs.length > 0 && !activeDocument) {
      setActiveDocument(docs[0]);
    }
  }, []);

  // Handle HTML5 History popstate & backward compatibility redirect for #hash
  useEffect(() => {
    const syncRoute = () => {
      const resolved = resolveCurrentRoute();
      if (resolved === 'restore') {
        setIsRestoreModalOpen(true);
      }
      setIsChangingTemplateInBuilder(false);
      setCurrentPage(resolved);
    };

    // Initial check (redirects any #hash on landing)
    syncRoute();

    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const navigateTo = (page: string) => {
    setIsChangingTemplateInBuilder(false);
    if (page === 'restore') {
      setIsRestoreModalOpen(true);
      navigateToPath('/restore');
      setCurrentPage('restore');
      return;
    }
    if (page === 'pricing') {
      navigateToPath('/');
      setCurrentPage('home');
      return;
    }
    const cleanPath = PAGE_TO_PATH_MAP[page] || (page.startsWith('/') ? page : `/${page}`);
    navigateToPath(cleanPath);
    setCurrentPage(page);
  };

  // Open existing or recovered document by ID with pending export action
  const handleOpenDocumentById = (
    documentId: string,
    templateId?: string,
    action?: 'pdf' | 'png' | 'print',
    openCheckout?: boolean,
    isPaid?: boolean
  ) => {
    const normalizedTemplateId = normalizeCoverLetterTemplateId(templateId);
    let doc = storageService.get(documentId);
    const tpl = normalizedTemplateId ? getTemplateById(normalizedTemplateId) : null;
    if (!doc) {
      const docType: DocumentType = tpl
        ? (tpl.type as DocumentType)
        : normalizedTemplateId?.startsWith('coverletter-')
        ? 'cover-letter'
        : 'resume';
      doc = storageService.createNewDocument(docType, normalizedTemplateId || 'resume-ats-basic');
      doc.id = documentId;
      storageService.saveDocument(doc);
    } else if (normalizedTemplateId && doc.templateId !== normalizedTemplateId) {
      doc = sanitizeDocument({ ...doc, templateId: normalizedTemplateId });
      storageService.saveDocument(doc);
    }
    setActiveDocument(doc);
    setBuilderPendingAction(action || null);
    setBuilderAutoCheckout(Boolean(openCheckout));
    setBuilderIsPaid(Boolean(isPaid));

    navigateTo('builder');
  };

  // Start new document flow: choose template first
  const handleStartNewDocument = (type: DocumentType) => {
    if (type === 'biodata') {
      navigateTo('biodata-templates');
    } else if (type === 'cover-letter') {
      navigateTo('cover-letter-templates');
    } else {
      navigateTo('resume-templates');
    }
  };

  // When a template is chosen from the gallery / Home / Create flow: ALWAYS create a new blank document
  const handleCreateFromTemplate = (template: TemplateMetadata) => {
    const newDoc = sanitizeDocument(storageService.createNewDocument(template.type, template.id));
    setBuilderPendingAction(null);
    setBuilderAutoCheckout(false);
    setBuilderIsPaid(false);
    setActiveDocument(newDoc);
    navigateTo('builder');
  };

  // When changing template from INSIDE the builder: preserve all user data on the active document
  const handleChangeTemplateInBuilder = (template: TemplateMetadata) => {
    if (activeDocument && activeDocument.type === template.type) {
      const updated = sanitizeDocument({
        ...activeDocument,
        templateId: template.id,
        updatedAt: new Date().toISOString(),
      });
      setActiveDocument(updated);
      storageService.saveDocument(updated);
      navigateTo('builder');
      return;
    }
    handleCreateFromTemplate(template);
  };

  // Open the template gallery specifically to switch the active builder document's template
  const handleOpenTemplatesFromBuilder = (type: DocumentType) => {
    const targetPage =
      type === 'biodata'
        ? 'biodata-templates'
        : type === 'cover-letter'
        ? 'cover-letter-templates'
        : 'resume-templates';
    const cleanPath = PAGE_TO_PATH_MAP[targetPage] || `/${targetPage}`;
    navigateToPath(cleanPath);
    setIsChangingTemplateInBuilder(true);
    setCurrentPage(targetPage);
  };

  // Open existing document from dashboard
  const handleOpenDocument = (doc: DocumentData) => {
    setActiveDocument(sanitizeDocument(doc));
    navigateTo('builder');
  };

  // Try Demo immediately
  const handleTryDemo = (type: DocumentType) => {
    const rawDemo =
      type === 'biodata'
        ? sampleBiodataDocument
        : type === 'cover-letter'
        ? sampleCoverLetterDocument
        : sampleResumeDocument;
    const demoDoc = sanitizeDocument(rawDemo);
    storageService.saveDocument(demoDoc);
    setActiveDocument(demoDoc);
    navigateTo('builder');
  };

  if (currentPage === 'print-export') {
    return (
      <Suspense fallback={null}>
        <PrintExportPage />
      </Suspense>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col bg-slate-50 text-slate-900 ${
        isDarkPublicPage ? 'theme-dark' : ''
      }`}
    >
      {/* Hide standard navbar in builder to maximize workspace */}
      {currentPage !== 'builder' && (
        <div className={THEME_DARK_PUBLIC && !isDarkPublicPage ? 'theme-dark contents' : 'contents'}>
          <Navbar
            currentPage={currentPage}
            onNavigate={navigateTo}
            onTryDemo={handleTryDemo}
            onStartCreating={() => navigateTo('templates')}
          />
        </div>
      )}

      {/* Main Page Routing */}
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="min-h-[60vh] flex items-center justify-center">
              <div className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-blue-600 animate-spin" />
            </div>
          }
        >
        {currentPage === 'home' && (
          <HomePage
            onStartDocument={handleStartNewDocument}
            onBrowseTemplates={(type) => {
              if (type === 'biodata') navigateTo('biodata-templates');
              else if (type === 'resume') navigateTo('resume-templates');
              else if (type === 'cover-letter') navigateTo('cover-letter-templates');
              else navigateTo('templates');
            }}
            onTryDemo={handleTryDemo}
            onNavigate={navigateTo}
          />
        )}

        {currentPage === 'templates' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 pb-12 space-y-6">
            <div className="text-center max-w-2xl mx-auto space-y-2 pt-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5B4BDB]">{BUSINESS.name} Directory</span>
              <h1 className="text-3xl font-black text-slate-900 tracking-tight">Professional Templates</h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Choose from beautifully designed templates and create documents that represent you. Your data is preserved automatically when switching designs.
              </p>
            </div>
            <TemplateGallery
              initialType="resume"
              onSelectTemplate={
                isChangingTemplateInBuilder ? handleChangeTemplateInBuilder : handleCreateFromTemplate
              }
              currentDocumentData={isChangingTemplateInBuilder ? activeDocument : null}
            />
          </div>
        )}

        {currentPage === 'biodata-templates' && (
          <TemplateGalleryPage
            key="biodata-templates"
            initialType="biodata"
            onSelectTemplate={
              isChangingTemplateInBuilder ? handleChangeTemplateInBuilder : handleCreateFromTemplate
            }
            currentDocumentData={isChangingTemplateInBuilder ? activeDocument : null}
          />
        )}

        {currentPage === 'resume-templates' && (
          <TemplateGalleryPage
            key="resume-templates"
            initialType="resume"
            onSelectTemplate={
              isChangingTemplateInBuilder ? handleChangeTemplateInBuilder : handleCreateFromTemplate
            }
            currentDocumentData={isChangingTemplateInBuilder ? activeDocument : null}
          />
        )}

        {currentPage === 'cover-letter-templates' && (
          <TemplateGalleryPage
            key="cover-letter-templates"
            initialType="cover-letter"
            onSelectTemplate={
              isChangingTemplateInBuilder ? handleChangeTemplateInBuilder : handleCreateFromTemplate
            }
            currentDocumentData={isChangingTemplateInBuilder ? activeDocument : null}
          />
        )}

        {currentPage === 'dashboard' && (
          <Dashboard
            onOpenDocument={handleOpenDocument}
            onCreateNew={(type) => {
              const defaultTemplateId =
                type === 'biodata'
                  ? 'biodata-traditional-indian'
                  : type === 'cover-letter'
                  ? 'coverletter-modern-corporate'
                  : 'resume-ats-professional';
              const newDoc = storageService.createNewDocument(type, defaultTemplateId);
              setActiveDocument(newDoc);
              navigateTo('builder');
            }}
            onBrowseTemplates={(type) => {
              if (type === 'biodata') navigateTo('biodata-templates');
              else if (type === 'resume') navigateTo('resume-templates');
              else if (type === 'cover-letter') navigateTo('cover-letter-templates');
              else navigateTo('templates');
            }}
          />
        )}

        {currentPage === 'builder' && activeDocument && (
          activeDocument.type === 'cover-letter' ? (
            <CoverLetterBuilder
              initialDocument={activeDocument}
              onBackToDashboard={() => {
                setBuilderPendingAction(null);
                setBuilderAutoCheckout(false);
                setBuilderIsPaid(false);
                navigateTo('dashboard');
              }}
              onOpenTemplates={() => handleOpenTemplatesFromBuilder('cover-letter')}
              onDocumentChange={(updated) => setActiveDocument(updated)}
              initialPendingAction={builderPendingAction}
              autoOpenCheckout={builderAutoCheckout}
              paid={builderIsPaid}
              targetAction={builderPendingAction === 'png' ? 'png' : 'pdf'}
            />
          ) : (
            <DocumentBuilder
              initialDocument={activeDocument}
              onBackToDashboard={() => {
                setBuilderPendingAction(null);
                setBuilderAutoCheckout(false);
                setBuilderIsPaid(false);
                navigateTo('dashboard');
              }}
              onOpenTemplates={() => handleOpenTemplatesFromBuilder(activeDocument.type)}
              onDocumentChange={(updated) => setActiveDocument(updated)}
              initialPendingAction={builderPendingAction}
              autoOpenCheckout={builderAutoCheckout}
              paid={builderIsPaid}
              targetAction={builderPendingAction === 'png' ? 'png' : 'pdf'}
            />
          )
        )}

        {currentPage === 'about' && (
          <AboutPage onNavigate={navigateTo} />
        )}

        {currentPage === 'contact' && (
          <ContactPage onNavigate={navigateTo} />
        )}

        {currentPage === 'privacy-policy' && (
          <PrivacyPolicyPage onNavigate={navigateTo} />
        )}

        {currentPage === 'terms' && (
          <TermsPage onNavigate={navigateTo} />
        )}

        {currentPage === 'refund-policy' && (
          <RefundPolicyPage onNavigate={navigateTo} />
        )}

        {currentPage === 'shipping-policy' && (
          <ShippingPolicyPage onNavigate={navigateTo} />
        )}

        {currentPage === 'payment-result' && (
          <PaymentResultPage
            onNavigate={navigateTo}
            onOpenDocument={handleOpenDocumentById}
          />
        )}

        {currentPage === 'restore' && (
          <PurchaseRecoveryPage
            onNavigate={navigateTo}
            onOpenDocument={handleOpenDocumentById}
          />
        )}
        </Suspense>
      </main>

      {/* Footer */}
      <Footer onNavigate={navigateTo} />

      {/* Global Restore Purchases Modal */}
      {isRestoreModalOpen && (
        <Suspense fallback={null}>
          <RestorePurchaseModal
            isOpen={isRestoreModalOpen}
            onClose={() => setIsRestoreModalOpen(false)}
            onRestoreSuccess={(documentId, templateId) => {
              setIsRestoreModalOpen(false);
              handleOpenDocumentById(documentId, templateId, undefined, false, true);
            }}
          />
        </Suspense>
      )}

      {/* Toast Notification Container */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm w-full bg-white rounded-2xl shadow-2xl border border-slate-200/90 p-4 animate-in slide-in-from-bottom-3 duration-200"
        >
          <div className="flex items-start gap-3">
            <div className="shrink-0 mt-0.5">
              {toast.type === 'success' && <CheckCircle className="w-5 h-5 text-emerald-500" />}
              {toast.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-500" />}
              {toast.type === 'info' && <Printer className="w-5 h-5 text-indigo-500" />}
            </div>
            <div className="flex-1 text-xs text-slate-700 leading-relaxed font-medium">
              {toast.message}
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
