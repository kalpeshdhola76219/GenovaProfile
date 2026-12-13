import React, { useState, useEffect, useRef, useCallback } from 'react';
import { DocumentData } from '../../types/document';
import { storageService, sanitizeDocument } from '../../services/storageService';
import { sanitizeDocumentTextFields } from '../../utils/textSanitizer';
import { exportService, generateExportFilename } from '../../services/exportService';
import { sessionService } from '../../services/sessionService';
import { BiodataForm } from '../forms/BiodataForm';
import { ResumeForm } from '../forms/ResumeForm';
import { TemplateRenderer } from '../preview/TemplateRenderer';
import { FitOnePageStatus } from '../preview/PaginatedDocumentPreview';
import { PreviewToolbar } from '../preview/PreviewToolbar';
import { DocumentCustomizer } from '../preview/DocumentCustomizer';
import { SampleDataButton } from './SampleDataButton';
import { getTemplateById, templateRequiresPhoto } from '../../templates/registry';
import { RazorpayCheckoutFlow } from '../payment/RazorpayCheckoutFlow';
import { isSampleDocumentId, generateUniqueDocumentId } from '../../utils/documentId';
import {
  isDocumentEmpty,
  buildSampleFilledDocument,
  clearToEmptyDocument,
  hasUserEditedSampleData,
} from '../../utils/documentEmpty';
import { loadFontsForPreviewAndNotify } from '../../utils/fontsReadySignal';
import {
  ArrowLeft,
  Edit3,
  Check,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Scan,
  Eye,
  FileText,
  Download,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';

interface DocumentBuilderProps {
  initialDocument: DocumentData;
  onBackToDashboard: () => void;
  onOpenTemplates: () => void;
  onDocumentChange?: (doc: DocumentData) => void;
  isExternalExporting?: boolean;
  externalExportingType?: 'pdf' | 'png' | 'print' | null;
  initialPendingAction?: 'pdf' | 'png' | 'print' | null;
  autoOpenCheckout?: boolean;
  paid?: boolean;
  targetAction?: 'pdf' | 'png';
}

export const DocumentBuilder: React.FC<DocumentBuilderProps> = ({
  initialDocument,
  onBackToDashboard,
  onOpenTemplates,
  onDocumentChange,
  isExternalExporting = false,
  externalExportingType = null,
  initialPendingAction = null,
  autoOpenCheckout = false,
  paid = false,
  targetAction,
}) => {
  const ONE_PAGE_BADGE_HEIGHT_PX = 44;

  const calculateOptimalZoom = () => {
    if (typeof window === 'undefined') return 0.9;
    const isMobile = window.innerWidth < 1024;
    const availableWidth = isMobile
      ? window.innerWidth - 32
      : Math.min(window.innerWidth * 0.58, 860) - 48;
    return Math.max(0.35, Math.min(1.0, Number((availableWidth / 800).toFixed(2))));
  };

  const normalizeResumeState = (input: DocumentData): DocumentData => {
    const sanitized = sanitizeDocument(input);
    if (sanitized.type !== 'resume') return sanitized;
    const isFreshlyCreated =
      Boolean(sanitized.createdAt) &&
      sanitized.createdAt === sanitized.updatedAt &&
      sanitized.id !== 'doc_sample_resume';
    const sampleCertIdPattern = /^(?:int_cert_|corp_cert_|ph_c|m_cert_|cert_)\d{1,2}$/;
    const rawCerts = Array.isArray(sanitized.certifications) ? sanitized.certifications : [];
    const certifications = isFreshlyCreated
      ? rawCerts.filter((c) => c && typeof c.id === 'string' && !sampleCertIdPattern.test(c.id))
      : rawCerts;
    return {
      ...sanitized,
      contact: {
        ...sanitized.contact,
        city: typeof sanitized.contact?.city === 'string' ? sanitized.contact.city : '',
        state: typeof sanitized.contact?.state === 'string' ? sanitized.contact.state : '',
        country: typeof sanitized.contact?.country === 'string' ? sanitized.contact.country : '',
      },
      certifications,
      achievements: [],
    };
  };

  const [doc, setDoc] = useState<DocumentData>(() => normalizeResumeState(initialDocument));
  const [zoom, setZoom] = useState<number>(() => calculateOptimalZoom());
  const [pageCount, setPageCount] = useState<number>(1);
  const [isOverfull, setIsOverfull] = useState<boolean>(false);
  const [fitOnePageStatus, setFitOnePageStatus] = useState<FitOnePageStatus>({
    eligible: false,
    active: false,
    bodyPx: 13.3,
    fitScale: 1,
    usedSpacingCompaction: false,
    baselinePage2Lines: 0,
    autoTurnedOff: false,
  });
  const [fitAutoOffNotice, setFitAutoOffNotice] = useState<boolean>(false);
  const fitAutoOffTimerRef = useRef<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isExportingPNG, setIsExportingPNG] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [mobileView, setMobileView] = useState<'form' | 'preview'>('form');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState(doc.title);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);
  const [exportError, setExportError] = useState<{
    message: string;
    action: 'pdf' | 'png' | 'print' | 'validation' | 'photo-required';
  } | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [showRemoveSampleConfirm, setShowRemoveSampleConfirm] = useState(false);
  const [focusPhotoSignal, setFocusPhotoSignal] = useState<number>(0);
  const isEmptyDoc = isDocumentEmpty(doc);
  const isSampleDataActive = Boolean(doc.sampleDataActive) && !isEmptyDoc;

  const RESUME_OVERFULL_MESSAGE =
    'Overfull: your resume does not fit in 2 pages. Content beyond page 2 is not shown. Please shorten your summary, bullets or skills.';
  const PHOTO_REQUIRED_MESSAGE = 'Please add your photo for this template';

  const isMissingRequiredPhoto = (targetDoc: DocumentData): boolean =>
    targetDoc.type === 'resume' &&
    templateRequiresPhoto(targetDoc.templateId) &&
    !Boolean(targetDoc.personal?.profilePhoto?.trim());

  const triggerMissingPhotoPrompt = () => {
    setMobileView('form');
    setFocusPhotoSignal((s) => s + 1);
    setExportError({
      message: PHOTO_REQUIRED_MESSAGE,
      action: 'photo-required',
    });
  };

  // Razorpay Direct Checkout Modal State & Pending Action
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<'pdf' | 'png' | 'print' | null>(null);
  const [isPaidServerConfirmed, setIsPaidServerConfirmed] = useState<boolean>(false);

  // Background build & prepared Blob state (Single payment flow without auto-download)
  const targetType: 'pdf' | 'png' = targetAction || (initialPendingAction === 'png' ? 'png' : 'pdf');
  const [preparedBlob, setPreparedBlob] = useState<{
    blob: Blob;
    filename: string;
    type: 'pdf' | 'png';
  } | null>(null);
  const [isPreparingBlob, setIsPreparingBlob] = useState<boolean>(false);
  const [hasDownloaded, setHasDownloaded] = useState<boolean>(false);
  const [isDocumentEditedSinceBuild, setIsDocumentEditedSinceBuild] = useState<boolean>(false);
  const [hasBackgroundBuildFailed, setHasBackgroundBuildFailed] = useState<boolean>(false);

  // Guard against React double-running with useRef
  const hasAutoBuiltRef = useRef<boolean>(false);
  const docVersionRef = useRef<number>(0);
  const docRef = useRef<DocumentData>(doc);
  docRef.current = doc;
  const isOverfullRef = useRef<boolean>(false);
  isOverfullRef.current = doc.type === 'resume' && isOverfull;

  const isResumeOverfullBlocked = (): boolean => {
    if (docRef.current.type !== 'resume') return false;
    if (isOverfullRef.current) return true;
    if (typeof document !== 'undefined') {
      const previewRoot = document.getElementById('document-preview-root');
      if (previewRoot?.querySelector('[data-overfull="true"]')) {
        return true;
      }
    }
    return false;
  };

  useEffect(() => {
    if (doc.type !== 'resume') {
      if (isOverfull) setIsOverfull(false);
      return;
    }
    if (isOverfull) {
      setPreparedBlob(null);
      return;
    }
    setExportError((prev) => {
      if (prev?.message === RESUME_OVERFULL_MESSAGE) {
        setHasBackgroundBuildFailed(false);
        return null;
      }
      return prev;
    });
  }, [doc.type, isOverfull]);

  useEffect(() => {
    if (!isMissingRequiredPhoto(doc)) {
      setExportError((prev) => (prev?.action === 'photo-required' ? null : prev));
    }
  }, [doc.type, doc.templateId, doc.personal?.profilePhoto]);

  // Responsive Fit to Screen handler
  const handleFitToScreen = () => {
    setZoom(calculateOptimalZoom());
  };

  // Switch to preview and auto-fit to screen for smartphone viewports
  const handleSwitchToPreview = () => {
    setMobileView('preview');
    setZoom(calculateOptimalZoom());
  };

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setZoom(calculateOptimalZoom());
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const invalidatePreparedBlob = (markEdited = true) => {
    docVersionRef.current += 1;
    setHasBackgroundBuildFailed(false);
    if (preparedBlob || isPreparingBlob) {
      setPreparedBlob(null);
      if (markEdited) {
        setIsDocumentEditedSinceBuild(true);
      }
    }
  };

  // Sync state if initialDocument id or templateId changes
  useEffect(() => {
    const sanitized = normalizeResumeState(initialDocument);
    docRef.current = sanitized;
    setDoc(sanitized);
    setTempTitle(sanitized.title);
    setFitAutoOffNotice(false);
    invalidatePreparedBlob(false);
    setIsDocumentEditedSinceBuild(false);
    hasAutoBuiltRef.current = false;
  }, [initialDocument.id, initialDocument.templateId, initialDocument.updatedAt]);

  useEffect(() => {
    return () => {
      if (fitAutoOffTimerRef.current !== null) {
        window.clearTimeout(fitAutoOffTimerRef.current);
      }
    };
  }, []);

  // Autosave to localStorage on changes (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      storageService.saveDocument(doc);
      onDocumentChange?.(doc);
    }, 600);
    return () => clearTimeout(timer);
  }, [doc]);

  // Explicitly load active template/font weights after DOM update when template, fontFamily, or fontSize changes
  useEffect(() => {
    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (cancelled) return;
      const previewRoot = document.getElementById('document-preview-root');
      void loadFontsForPreviewAndNotify(previewRoot);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [doc.templateId, doc.customization?.fontFamily, doc.customization?.fontSize]);

  const handleDocumentIdSynced = (newDocumentId: string, clonedDocumentData?: any) => {
    const prev = docRef.current;
    const next = normalizeResumeState(
      clonedDocumentData && typeof clonedDocumentData === 'object'
        ? { ...prev, ...clonedDocumentData, id: newDocumentId }
        : { ...prev, id: newDocumentId }
    );
    docRef.current = next;
    setDoc(next);
    storageService.saveDocument(next);
    onDocumentChange?.(next);
  };

  // Requirement 4: The rule that edited documents rebuild the file
  const handleDocumentChange = (updated: DocumentData) => {
    const cleanText = sanitizeDocumentTextFields(updated);
    const nowMs = Date.now();
    const withUniqueId = isSampleDocumentId(cleanText.id)
      ? {
          ...cleanText,
          id: generateUniqueDocumentId(),
          createdAt:
            cleanText.createdAt && cleanText.createdAt !== new Date(nowMs).toISOString()
              ? cleanText.createdAt
              : new Date(nowMs - 1000).toISOString(),
          updatedAt: new Date(nowMs).toISOString(),
          status: 'draft' as const,
        }
      : cleanText;
    let clean =
      withUniqueId.type === 'resume'
        ? {
            ...withUniqueId,
            certifications: Array.isArray(withUniqueId.certifications) ? withUniqueId.certifications : [],
            achievements: [],
          }
        : withUniqueId;
    if (clean.sampleDataActive && isDocumentEmpty(clean)) {
      const { sampleDataActive: _cleared, ...withoutFlag } = clean;
      clean = withoutFlag;
      storageService.saveDocument(clean);
    } else if (
      clean.id !== docRef.current.id ||
      clean.personal?.profilePhoto !== docRef.current.personal?.profilePhoto
    ) {
      storageService.saveDocument(clean);
    }
    invalidatePreparedBlob(true);
    docRef.current = clean;
    setDoc(clean);
    onDocumentChange?.(clean);
  };

  const handleDocumentChangeRef = useRef(handleDocumentChange);
  handleDocumentChangeRef.current = handleDocumentChange;

  const handleFitOnePageStatusChange = useCallback((status: FitOnePageStatus) => {
    setFitOnePageStatus((prev) =>
      prev.eligible === status.eligible &&
      prev.active === status.active &&
      prev.bodyPx === status.bodyPx &&
      prev.fitScale === status.fitScale &&
      prev.usedSpacingCompaction === status.usedSpacingCompaction &&
      prev.baselinePage2Lines === status.baselinePage2Lines &&
      prev.autoTurnedOff === status.autoTurnedOff
        ? prev
        : status
    );
    if (status.autoTurnedOff && docRef.current.type === 'resume' && docRef.current.customization?.fitOnePage) {
      const updated: DocumentData = {
        ...docRef.current,
        customization: {
          ...docRef.current.customization,
          fitOnePage: false,
        },
      };
      handleDocumentChangeRef.current(updated);
      storageService.saveDocument(docRef.current);
      setFitAutoOffNotice(true);
      if (fitAutoOffTimerRef.current !== null) {
        window.clearTimeout(fitAutoOffTimerRef.current);
      }
      fitAutoOffTimerRef.current = window.setTimeout(() => {
        setFitAutoOffNotice(false);
        fitAutoOffTimerRef.current = null;
      }, 7000);
    }
  }, []);

  const handleToggleFitOnePage = () => {
    const current = docRef.current;
    if (current.type !== 'resume') return;
    const nextFit = !Boolean(current.customization?.fitOnePage);
    if (fitAutoOffTimerRef.current !== null) {
      window.clearTimeout(fitAutoOffTimerRef.current);
      fitAutoOffTimerRef.current = null;
    }
    setFitAutoOffNotice(false);
    const updated: DocumentData = {
      ...current,
      customization: {
        ...current.customization,
        fitOnePage: nextFit,
      },
    };
    handleDocumentChange(updated);
    storageService.saveDocument(docRef.current);
  };

  const handleManualSave = () => {
    setIsSaving(true);
    storageService.saveDocument(doc);
    onDocumentChange?.(doc);
    setTimeout(() => {
      setIsSaving(false);
      setSaveSuccessNotice(true);
      setTimeout(() => setSaveSuccessNotice(false), 2500);
    }, 300);
  };

  const applySampleClearedDocument = () => {
    const rawCleared = clearToEmptyDocument(docRef.current);
    const cleared: DocumentData =
      rawCleared.type === 'resume' && rawCleared.customization?.fitOnePage
        ? {
            ...rawCleared,
            customization: {
              ...rawCleared.customization,
              fitOnePage: false,
            },
          }
        : rawCleared;
    setFitAutoOffNotice(false);
    setShowRemoveSampleConfirm(false);
    setExportError(null);
    storageService.saveDocument(cleared);
    handleDocumentChange(cleared);
  };

  const handleToggleSampleData = () => {
    const current = docRef.current;
    const active = Boolean(current.sampleDataActive) && !isDocumentEmpty(current);
    if (!active) {
      const filled = buildSampleFilledDocument(current);
      setExportError(null);
      storageService.saveDocument(filled);
      handleDocumentChange(filled);
      return;
    }
    if (hasUserEditedSampleData(current)) {
      setShowRemoveSampleConfirm(true);
      return;
    }
    applySampleClearedDocument();
  };

  // Direct export execution
  const executeExportPDF = async () => {
    if (isMissingRequiredPhoto(docRef.current)) {
      triggerMissingPhotoPrompt();
      return;
    }
    if (isResumeOverfullBlocked()) {
      setExportError({
        message: RESUME_OVERFULL_MESSAGE,
        action: 'pdf',
      });
      return;
    }
    if (isExportingPDF || isExportingPNG || isExternalExporting || exportService.isBusy()) {
      return;
    }
    // Ensure preview element is active and visible on mobile screens
    if (mobileView !== 'preview') {
      handleSwitchToPreview();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    setIsExportingPDF(true);
    setExportError(null);
    setExportSuccess(null);
    const activeDoc = docRef.current;
    const filename = generateExportFilename(activeDoc.personal?.fullName, activeDoc.title, activeDoc.type, 'pdf');

    try {
      const result = await exportService.downloadPDF('document-preview-root', filename, {
        documentId: activeDoc.id,
        templateId: activeDoc.templateId,
        doc: activeDoc,
        onPaymentRequired: () => {
          setPendingAction('pdf');
          setIsCheckoutOpen(true);
        },
      });
      if (result.paymentRequired) {
        return;
      }
      if (!result.success) {
        setExportError({
          message: result.error || 'PDF could not be generated. Please try again.',
          action: 'pdf',
        });
      } else {
        setExportSuccess(result.message || 'PDF downloaded successfully!');
        setTimeout(() => setExportSuccess(null), 4000);
      }
    } catch (err: any) {
      console.error('PDF export execution error:', err);
      setExportError({
        message: err?.message || 'PDF generation failed. Please try again.',
        action: 'pdf',
      });
    } finally {
      setIsExportingPDF(false);
    }
  };

  const executeExportPNG = async () => {
    if (isMissingRequiredPhoto(docRef.current)) {
      triggerMissingPhotoPrompt();
      return;
    }
    if (isResumeOverfullBlocked()) {
      setExportError({
        message: RESUME_OVERFULL_MESSAGE,
        action: 'png',
      });
      return;
    }
    if (isExportingPDF || isExportingPNG || isExternalExporting || exportService.isBusy()) {
      return;
    }
    // Ensure preview element is active and visible on mobile screens
    if (mobileView !== 'preview') {
      handleSwitchToPreview();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    setIsExportingPNG(true);
    setExportError(null);
    setExportSuccess(null);
    const filename = generateExportFilename(doc.personal?.fullName, doc.title, doc.type, 'png');

    try {
      const result = await exportService.downloadPNG('document-preview-root', filename);
      if (!result.success) {
        setExportError({
          message: result.error || 'Image export failed. Please try again.',
          action: 'png',
        });
      } else {
        setExportSuccess(result.message || 'Image downloaded successfully!');
        setTimeout(() => setExportSuccess(null), 4000);
      }
    } catch (err: any) {
      console.error('PNG export execution error:', err);
      setExportError({
        message: err?.message || 'Image export failed. Please try again.',
        action: 'png',
      });
    } finally {
      setIsExportingPNG(false);
    }
  };

  const currentTemplate = getTemplateById(doc.templateId);

  // Authoritative server entitlement re-check on mount and whenever template changes
  useEffect(() => {
    const isFree = (currentTemplate?.priceINR ?? 0) === 0;
    if (isFree) {
      setIsPaidServerConfirmed(false);
      return;
    }
    let active = true;
    sessionService
      .checkEntitlement(doc.id, doc.templateId)
      .then((allowed) => {
        if (active) {
          setIsPaidServerConfirmed(allowed);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [doc.id, doc.templateId, currentTemplate?.priceINR]);

  const isDocumentPaid =
    (currentTemplate?.priceINR ?? 0) > 0 &&
    (isPaidServerConfirmed || sessionService.isDocumentPaidLocally(doc.id, doc.templateId));
  const isUnpaidPremium = (currentTemplate?.priceINR ?? 0) > 0 && !isDocumentPaid;

  const executeExportPrint = () => {
    if (isMissingRequiredPhoto(docRef.current)) {
      triggerMissingPhotoPrompt();
      return;
    }
    if (isResumeOverfullBlocked()) {
      setExportError({
        message: RESUME_OVERFULL_MESSAGE,
        action: 'print',
      });
      return;
    }
    exportService.printDocument();
  };

  // Authoritative gating for ALL export actions (PDF, PNG, Print)
  const isAllowedToExport = async (action: 'pdf' | 'png' | 'print'): Promise<boolean> => {
    const isFree = (currentTemplate?.priceINR ?? 0) === 0;
    if (isFree) return true;

    // Server check is authoritative source of truth before every export
    try {
      const serverAllowed = await sessionService.checkEntitlement(doc.id, doc.templateId);
      if (serverAllowed) {
        setIsPaidServerConfirmed(true);
        return true;
      }
    } catch {
      if (sessionService.isDocumentPaidLocally(doc.id, doc.templateId)) {
        return true;
      }
    }

    setPendingAction(action);
    setIsCheckoutOpen(true);
    return false;
  };

  // Auto-open checkout if requested via route navigation
  useEffect(() => {
    if (autoOpenCheckout) {
      setIsCheckoutOpen(true);
    }
  }, [autoOpenCheckout]);

  // Background build triggered once when paid=true, using the exact same readiness pipeline as manual download
  const runBackgroundBuild = async (type: 'pdf' | 'png', docOverride?: DocumentData) => {
    const initialActiveDoc = docOverride || docRef.current;
    if (isMissingRequiredPhoto(initialActiveDoc)) {
      setPreparedBlob(null);
      setHasBackgroundBuildFailed(true);
      triggerMissingPhotoPrompt();
      return;
    }
    if (isResumeOverfullBlocked()) {
      setPreparedBlob(null);
      setHasBackgroundBuildFailed(true);
      setExportError({
        message: RESUME_OVERFULL_MESSAGE,
        action: type,
      });
      return;
    }
    if (isPreparingBlob || isExportingPDF || isExportingPNG || exportService.isBusy()) return;
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && mobileView !== 'preview') {
      handleSwitchToPreview();
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    if (isResumeOverfullBlocked()) {
      setPreparedBlob(null);
      setHasBackgroundBuildFailed(true);
      setExportError({
        message: RESUME_OVERFULL_MESSAGE,
        action: type,
      });
      return;
    }
    setIsPreparingBlob(true);
    setIsDocumentEditedSinceBuild(false);
    setHasBackgroundBuildFailed(false);
    setExportError(null);

    const activeDoc = docOverride || docRef.current;
    const captureVersion = docVersionRef.current;
    const filename = generateExportFilename(activeDoc.personal?.fullName, activeDoc.title, activeDoc.type, type);

    try {
      // Wait briefly for preview pagination & fonts to settle so resume overfull state is exact before exporting
      if (activeDoc.type === 'resume' && typeof document !== 'undefined') {
        const settleStart = Date.now();
        while (Date.now() - settleStart < 2500) {
          if (docVersionRef.current !== captureVersion) return;
          const previewRoot = document.getElementById('document-preview-root');
          if (!previewRoot) break;
          if (previewRoot.querySelector('[data-overfull="true"]') || isResumeOverfullBlocked()) {
            break;
          }
          if (!previewRoot.querySelector('[data-pagination-settled="false"]') && previewRoot.querySelector('[data-pagination-settled="true"]')) {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }

      if (docVersionRef.current !== captureVersion) {
        return;
      }

      if (isResumeOverfullBlocked()) {
        setPreparedBlob(null);
        setHasBackgroundBuildFailed(true);
        setExportError({
          message: RESUME_OVERFULL_MESSAGE,
          action: type,
        });
        return;
      }

      let blob: Blob | undefined;
      if (type === 'png') {
        blob = await exportService.generatePngBlob('document-preview-root');
      } else {
        let serverResult = await exportService.fetchServerPdfBlob({
          documentId: activeDoc.id,
          templateId: activeDoc.templateId,
          doc: activeDoc,
        });

        for (let attempt = 1; attempt <= 4 && serverResult.paymentRequired; attempt++) {
          if (docVersionRef.current !== captureVersion) {
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 1500));
          if (docVersionRef.current !== captureVersion) {
            return;
          }
          await sessionService.checkEntitlement(activeDoc.id, activeDoc.templateId);
          serverResult = await exportService.fetchServerPdfBlob({
            documentId: activeDoc.id,
            templateId: activeDoc.templateId,
            doc: activeDoc,
          });
        }

        if (docVersionRef.current !== captureVersion) {
          return;
        }

        if (serverResult.paymentRequired) {
          const entitlementAllowed = await sessionService.checkEntitlement(
            activeDoc.id,
            activeDoc.templateId
          );
          if (entitlementAllowed) {
            console.warn(
              '[DocumentBuilder] Server PDF export returned 402 after retries despite confirmed entitlement; falling back to client PDF:',
              serverResult.reason || 'unknown'
            );
            blob = await exportService.generatePdfBlob('document-preview-root');
          } else {
            setHasBackgroundBuildFailed(true);
            setExportError({
              message:
                'We could not confirm your payment yet. Please wait a few seconds and tap Download again. If money was deducted, use Restore Purchase.',
              action: 'pdf',
            });
            return;
          }
        } else if (serverResult.photoRequired) {
          setPreparedBlob(null);
          setHasBackgroundBuildFailed(true);
          triggerMissingPhotoPrompt();
          return;
        } else {
          blob = serverResult.blob || (await exportService.generatePdfBlob('document-preview-root'));
        }
      }

      if (docVersionRef.current === captureVersion) {
        if (isResumeOverfullBlocked()) {
          setPreparedBlob(null);
          setHasBackgroundBuildFailed(true);
          setExportError({
            message: RESUME_OVERFULL_MESSAGE,
            action: type,
          });
        } else if (blob) {
          setPreparedBlob({ blob, filename, type });
        } else {
          setHasBackgroundBuildFailed(true);
          setExportError({
            message: 'Could not prepare your file. Please tap Download to try again.',
            action: type,
          });
        }
      }
    } catch (err: any) {
      console.warn('[DocumentBuilder] Background blob build error:', err);
      if (docVersionRef.current === captureVersion) {
        setHasBackgroundBuildFailed(true);
        setExportError({
          message: err?.message || 'Could not prepare your file. Please tap Download to try again.',
          action: type,
        });
      }
    } finally {
      setIsPreparingBlob(false);
    }
  };

  useEffect(() => {
    if (paid && !hasAutoBuiltRef.current) {
      hasAutoBuiltRef.current = true;
      runBackgroundBuild(targetType);
    }
  }, [paid]);

  // Requirement 3: Clicking Download must call saveBlob immediately and not run html2canvas again
  const handleDownloadPreparedBlob = () => {
    if (!preparedBlob) return;
    exportService.saveBlob(preparedBlob.blob, preparedBlob.filename);
    setHasDownloaded(true);
    setExportSuccess(`${preparedBlob.type.toUpperCase()} downloaded successfully!`);
    setTimeout(() => setExportSuccess(null), 3500);
  };

  const EMPTY_DOC_VALIDATION_MESSAGE =
    doc.type === 'biodata'
      ? 'Please enter your profile details before downloading.'
      : 'Please enter your resume details before downloading.';

  // Download Trigger: If prepared blob matches, download immediately without html2canvas.
  // Otherwise, fallback build with full-screen "Preparing..." overlay.
  const handleDownloadPDF = async () => {
    if (isDocumentEmpty(docRef.current)) {
      setExportError({
        message: EMPTY_DOC_VALIDATION_MESSAGE,
        action: 'validation',
      });
      return;
    }
    if (isMissingRequiredPhoto(docRef.current)) {
      triggerMissingPhotoPrompt();
      return;
    }
    if (isResumeOverfullBlocked()) {
      setExportError({
        message: RESUME_OVERFULL_MESSAGE,
        action: 'pdf',
      });
      return;
    }
    if (preparedBlob && preparedBlob.type === 'pdf') {
      handleDownloadPreparedBlob();
      return;
    }
    if (isExportingPDF || isExportingPNG || isExternalExporting || exportService.isBusy()) {
      return;
    }
    // Save latest document data
    storageService.saveDocument(doc);
    onDocumentChange?.(doc);

    const allowed = await isAllowedToExport('pdf');
    if (allowed) {
      executeExportPDF();
    }
  };

  const handleDownloadPNG = async () => {
    if (isDocumentEmpty(docRef.current)) {
      setExportError({
        message: EMPTY_DOC_VALIDATION_MESSAGE,
        action: 'validation',
      });
      return;
    }
    if (isMissingRequiredPhoto(docRef.current)) {
      triggerMissingPhotoPrompt();
      return;
    }
    if (isResumeOverfullBlocked()) {
      setExportError({
        message: RESUME_OVERFULL_MESSAGE,
        action: 'png',
      });
      return;
    }
    if (preparedBlob && preparedBlob.type === 'png') {
      handleDownloadPreparedBlob();
      return;
    }
    if (isExportingPDF || isExportingPNG || isExternalExporting || exportService.isBusy()) {
      return;
    }
    storageService.saveDocument(doc);
    onDocumentChange?.(doc);

    const allowed = await isAllowedToExport('png');
    if (allowed) {
      executeExportPNG();
    }
  };

  const handlePrint = async () => {
    if (isDocumentEmpty(docRef.current)) {
      setExportError({
        message: EMPTY_DOC_VALIDATION_MESSAGE,
        action: 'validation',
      });
      return;
    }
    if (isMissingRequiredPhoto(docRef.current)) {
      triggerMissingPhotoPrompt();
      return;
    }
    if (isResumeOverfullBlocked()) {
      setExportError({
        message: RESUME_OVERFULL_MESSAGE,
        action: 'print',
      });
      return;
    }
    if (exportService.isBusy()) {
      return;
    }
    storageService.saveDocument(doc);
    onDocumentChange?.(doc);

    const allowed = await isAllowedToExport('print');
    if (allowed) {
      executeExportPrint();
    }
  };

  const saveTitle = () => {
    const trimmed = tempTitle.trim() || doc.title;
    const updated = { ...doc, title: trimmed };
    invalidatePreparedBlob(true);
    setDoc(updated);
    storageService.saveDocument(updated);
    onDocumentChange?.(updated);
    setIsEditingTitle(false);
  };

  // Combined export loading states
  const effectiveIsExportingPDF = isExportingPDF || (isExternalExporting && externalExportingType === 'pdf');
  const effectiveIsExportingPNG = isExportingPNG || (isExternalExporting && externalExportingType === 'png');

  return (
    <div className={`min-h-screen bg-slate-100 flex flex-col overflow-x-hidden pb-14 lg:pb-0 ${isFullscreen ? 'fixed inset-0 z-50 overflow-hidden !pb-0' : ''}`}>
      {/* Top Builder Navigation */}
      <header className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 builder-nav no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Back to Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {/* Editable Document Title */}
          {isEditingTitle ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={tempTitle}
                onChange={(e) => setTempTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveTitle()}
                className="px-2 py-1 text-sm font-bold border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900 bg-white"
                autoFocus
              />
              <button
                type="button"
                onClick={saveTitle}
                className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
              >
                <Check className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div
              onClick={() => setIsEditingTitle(true)}
              className="flex items-center gap-2 cursor-pointer group"
            >
              <h1 className="text-sm font-bold text-slate-900 group-hover:text-[#0066FF] transition-colors">
                {doc.title}
              </h1>
              <Edit3 className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0066FF]" />
            </div>
          )}

          {isDocumentPaid ? (
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Paid & Unlocked
            </span>
          ) : (currentTemplate?.priceINR ?? 0) === 0 ? (
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Free Template (₹0)
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-md border border-violet-200">
              ₹{currentTemplate?.priceINR}
            </span>
          )}

          {saveSuccessNotice && (
            <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
              Autosaved
            </span>
          )}
        </div>

        {/* Center: Four-Step Progress Bar for Resumes */}
        {doc.type === 'resume' ? (
          <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
            <button
              type="button"
              onClick={onOpenTemplates}
              className="flex items-center gap-1 text-slate-700 hover:text-[#0066FF] transition-colors cursor-pointer"
              title="Click to select a different template"
            >
              <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center justify-center shrink-0">✓</span>
              <span>1. Select Template</span>
            </button>

            <span className="text-slate-300 font-normal">&bull;</span>

            <button
              type="button"
              onClick={() => setMobileView('form')}
              className={`flex items-center gap-1 transition-colors cursor-pointer ${
                mobileView === 'form' ? 'text-[#0066FF] font-bold' : 'text-slate-700 hover:text-[#0066FF]'
              }`}
            >
              <span className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                mobileView === 'form' ? 'bg-[#0066FF] text-white' : 'bg-slate-200 text-slate-700'
              }`}>2</span>
              <span>2. Enter Details</span>
            </button>

            <span className="text-slate-300 font-normal">&bull;</span>

            <button
              type="button"
              onClick={handleSwitchToPreview}
              className={`flex items-center gap-1 transition-colors cursor-pointer ${
                mobileView === 'preview' ? 'text-[#0066FF] font-bold' : 'text-slate-700 hover:text-[#0066FF]'
              }`}
            >
              <span className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                mobileView === 'preview' ? 'bg-[#0066FF] text-white' : 'bg-slate-200 text-slate-700'
              }`}>3</span>
              <span>3. Preview</span>
            </button>

            <span className="text-slate-300 font-normal">&bull;</span>

            <button
              type="button"
              onClick={handleDownloadPDF}
              className="flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-bold transition-colors cursor-pointer"
            >
              <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">4</span>
              <span>4. Download</span>
            </button>
          </div>
        ) : (currentTemplate?.priceINR ?? 0) === 0 ? (
          <div className="hidden xl:flex items-center gap-2 text-[11px] font-semibold text-slate-500 bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
            <span className="text-slate-800">1 Choose Template</span>
            <span>&bull;</span>
            <span className="text-slate-800">2 Fill Details</span>
            <span>&bull;</span>
            <span className="text-[#0066FF] font-bold">3 Preview</span>
            <span>&bull;</span>
            <span className="text-emerald-700 font-bold">4 Free Instant Download</span>
          </div>
        ) : (
          <div className="hidden xl:flex items-center gap-2 text-[11px] font-semibold text-slate-500 bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
            <span className="text-slate-800">1 Choose Template</span>
            <span>&bull;</span>
            <span className="text-slate-800">2 Fill Details</span>
            <span>&bull;</span>
            <span className="text-[#0066FF] font-bold">3 Preview</span>
            <span>&bull;</span>
            <span>4 Mobile</span>
            <span>&bull;</span>
            <span>5 Payment (₹{currentTemplate?.priceINR})</span>
            <span>&bull;</span>
            <span>6 Download</span>
          </div>
        )}

        {/* Right Quick Template Info */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Template: <strong className="text-slate-800">{currentTemplate?.name || 'Standard'}</strong></span>
            <button
              type="button"
              onClick={onOpenTemplates}
              className="text-[#0066FF] font-semibold hover:underline ml-1 cursor-pointer"
            >
              Change Template
            </button>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Tab Switcher + Sample Data Row (< lg) */}
      <div
        data-builder-mobile-tabs="true"
        className="lg:hidden bg-white border-b border-slate-200 px-3 sm:px-4 py-2 flex items-center justify-between gap-2 flex-nowrap no-print"
      >
        <div className="inline-flex items-center h-10 bg-slate-100 p-0.5 rounded-xl text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setMobileView('form')}
            className={`h-9 px-3 rounded-[10px] transition-all cursor-pointer whitespace-nowrap flex items-center ${
              mobileView === 'form' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Edit Form
          </button>
          <button
            type="button"
            onClick={handleSwitchToPreview}
            className={`h-9 px-3 rounded-[10px] transition-all cursor-pointer whitespace-nowrap flex items-center ${
              mobileView === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Preview
          </button>
        </div>

        <SampleDataButton
          visible={isEmptyDoc || isSampleDataActive}
          active={isSampleDataActive}
          onClick={handleToggleSampleData}
        />
      </div>

      {/* Top Banner when editor opens with paid=true or while preparing/ready/error */}
      {(paid || isPreparingBlob || preparedBlob || isDocumentEditedSinceBuild || (hasBackgroundBuildFailed && exportError)) && (
        <div
          className={`${
            !isPreparingBlob && !preparedBlob && !isDocumentEditedSinceBuild && hasBackgroundBuildFailed && exportError
              ? 'bg-rose-700'
              : 'bg-emerald-600'
          } text-white px-4 py-2.5 sm:px-6 shadow-md flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 no-print`}
        >
          {isPreparingBlob ? (
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
              <span>Payment successful ✓ Preparing your file...</span>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-200" />
            </div>
          ) : preparedBlob ? (
            <>
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
                <span>Your file is ready ✓</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPreparedBlob}
                  className="bg-white text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100 px-4 py-1.5 rounded-xl font-bold text-xs sm:text-sm shadow-sm flex items-center gap-2 cursor-pointer transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>{hasDownloaded ? 'Download again' : 'Download Now'}</span>
                </button>
              </div>
            </>
          ) : isDocumentEditedSinceBuild ? (
            <>
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Document edited — download will rebuild your file with latest changes.</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => runBackgroundBuild(targetType)}
                  disabled={isPreparingBlob}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1 rounded-xl font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Rebuild file</span>
                </button>
              </div>
            </>
          ) : hasBackgroundBuildFailed && exportError ? (
            <>
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-200 shrink-0" />
                <span>{exportError.message}</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="/restore"
                  className="bg-white/15 hover:bg-white/25 text-white px-3 py-1.5 rounded-xl font-bold text-xs transition-colors"
                >
                  Restore Purchase
                </a>
                <button
                  type="button"
                  onClick={() => runBackgroundBuild(targetType)}
                  className="bg-white text-rose-800 hover:bg-rose-50 px-3.5 py-1.5 rounded-xl font-bold text-xs shadow-sm cursor-pointer transition-all"
                >
                  Try Again
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
              <span>Payment successful ✓</span>
            </div>
          )}
        </div>
      )}

      {/* Main Builder Workspace Grid */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Left Form Area (40% width on desktop) */}
        <div
          className={`lg:w-[42%] xl:w-[40%] bg-white border-r border-slate-200 overflow-y-auto p-6 builder-sidebar ${
            mobileView === 'form' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="max-w-xl mx-auto space-y-6">
            <div className="border-b border-slate-100 pb-3 space-y-1">
              <div
                data-builder-form-header-row="true"
                className="flex items-center justify-between gap-3 flex-nowrap"
              >
                <h2 className="text-base font-extrabold text-slate-900 truncate min-w-0">
                  {doc.type === 'biodata'
                    ? 'Matrimonial Profile Information'
                    : 'Resume Details'}
                </h2>
                <div className="hidden lg:flex shrink-0">
                  <SampleDataButton
                    visible={isEmptyDoc || isSampleDataActive}
                    active={isSampleDataActive}
                    onClick={handleToggleSampleData}
                  />
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Information entered here populates into all templates automatically.
              </p>
            </div>

            {doc.type === 'biodata' ? (
              <BiodataForm data={doc} onChange={handleDocumentChange} />
            ) : (
              <ResumeForm
                data={doc}
                onChange={handleDocumentChange}
                pageCount={pageCount}
                focusPhotoSignal={focusPhotoSignal}
              />
            )}
          </div>
        </div>

        {/* Right Live Preview Area (60% width on desktop) */}
        <div
          className={`flex-1 flex flex-col bg-slate-200/70 overflow-hidden relative ${
            mobileView === 'preview' ? 'block' : 'hidden lg:flex'
          }`}
        >
          {/* Top Sticky Toolbar */}
          <div className="p-4 z-20">
            <PreviewToolbar
              zoom={zoom}
              pageCount={pageCount}
              onZoomIn={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(1))))}
              onZoomOut={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(1))))}
              onResetZoom={() => setZoom(0.9)}
              onFitToScreen={handleFitToScreen}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => setIsFullscreen(!isFullscreen)}
              onPrint={handlePrint}
              onDownloadPDF={handleDownloadPDF}
              onDownloadPNG={handleDownloadPNG}
              onSave={handleManualSave}
              isSaving={isSaving}
              isExportingPDF={effectiveIsExportingPDF}
              isExportingPNG={effectiveIsExportingPNG}
              onToggleCustomizer={() => setIsCustomizerOpen(!isCustomizerOpen)}
              isCustomizerOpen={isCustomizerOpen}
              showFitOnePage={
                doc.type === 'resume' &&
                (Boolean(doc.customization?.fitOnePage) || fitOnePageStatus.eligible)
              }
              fitOnePageActive={Boolean(doc.customization?.fitOnePage) && fitOnePageStatus.active}
              fitOnePageBodyPx={fitOnePageStatus.bodyPx}
              onToggleFitOnePage={handleToggleFitOnePage}
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-2 pt-1.5">
              <span>Your document is saved on our secure server. <a href="#privacy" className="text-[#0066FF] underline hover:text-indigo-800 font-medium">See Privacy Policy</a>.</span>
              {saveSuccessNotice && (
                <span className="text-emerald-600 font-medium bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Autosaved
                </span>
              )}
            </div>
          </div>

          {/* Slide-Down Customizer Panel */}
          {isCustomizerOpen && (
            <div className="px-4 pb-4 z-20 max-w-2xl mx-auto w-full">
              <DocumentCustomizer
                data={doc}
                onChange={handleDocumentChange}
                onClose={() => setIsCustomizerOpen(false)}
              />
            </div>
          )}

          {/* Auto-off Notice when content grows past 1-page floor */}
          {doc.type === 'resume' && fitAutoOffNotice && (
            <div
              role="status"
              data-fit-auto-off-notice="true"
              className="mx-4 mb-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-center justify-between gap-2 shadow-xs no-print"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Content grew, Fit to 1 page was turned off.</span>
              </div>
              <button
                type="button"
                onClick={() => setFitAutoOffNotice(false)}
                className="p-0.5 rounded hover:bg-amber-200/50 text-amber-800 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Overfull Resume Warning Banner above Preview */}
          {doc.type === 'resume' && isOverfull && (
            <div
              role="alert"
              data-overfull-banner="true"
              className="mx-4 mb-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm font-medium flex items-center gap-2.5 shadow-xs no-print"
            >
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{RESUME_OVERFULL_MESSAGE}</span>
            </div>
          )}

          {/* Preview Viewport Container */}
          <div className="flex-1 overflow-auto p-2 sm:p-6 lg:p-8 flex justify-center items-start print-container">
            <div
              style={{
                width: `${Math.round(800 * zoom)}px`,
                height: `${Math.round((pageCount * 1131 + Math.max(0, pageCount - 1) * 32 + (doc.type === 'biodata' ? ONE_PAGE_BADGE_HEIGHT_PX : 0)) * zoom)}px`,
                position: 'relative',
                overflow: 'hidden',
              }}
              className="my-auto transition-all"
            >
              <div
                id="document-preview-root"
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  width: '800px',
                  height: `${pageCount * 1131 + Math.max(0, pageCount - 1) * 32 + (doc.type === 'biodata' ? ONE_PAGE_BADGE_HEIGHT_PX : 0)}px`,
                  transition: 'transform 0.15s ease-out',
                }}
                className="print:transform-none print:shadow-none relative origin-top-left"
              >
                <TemplateRenderer
                  data={doc}
                  isUnpaidPremium={isUnpaidPremium}
                  onPageCountChange={setPageCount}
                  onOverfullChange={setIsOverfull}
                  onFitOnePageStatusChange={handleFitOnePageStatusChange}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Error Notice with Action Buttons */}
      {exportError && (
        <div
          data-export-notice="true"
          className="fixed bottom-6 right-6 z-50 bg-rose-900/95 text-white p-4 rounded-2xl shadow-2xl border border-rose-700 max-w-md animate-in slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
            <div className="space-y-2 flex-1">
              <div className="font-bold text-sm">
                {exportError.action === 'validation'
                  ? 'Required Details Missing'
                  : exportError.action === 'photo-required'
                    ? 'Profile Photo Required'
                    : 'Export Notice'}
              </div>
              <p className="text-xs text-rose-100 leading-relaxed">{exportError.message}</p>
              <div className="flex items-center gap-2 pt-1">
                {exportError.action === 'photo-required' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileView('form');
                      setFocusPhotoSignal((s) => s + 1);
                      setExportError(null);
                    }}
                    className="px-3 py-1 bg-white text-rose-950 font-bold text-xs rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    Add Photo
                  </button>
                )}
                {exportError.action === 'pdf' && !isResumeOverfullBlocked() && (
                  <button
                    type="button"
                    onClick={() => {
                      setExportError(null);
                      handleDownloadPDF();
                    }}
                    className="px-3 py-1 bg-white text-rose-950 font-bold text-xs rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    Try Again
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExportError(null)}
                  className="px-2 py-1 text-xs text-rose-300 hover:text-white transition-colors cursor-pointer ml-auto"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PDF Exporting Modal Loader */}
      {effectiveIsExportingPDF && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150 no-print">
          <div className="bg-white rounded-2xl p-6 sm:p-8 max-w-sm w-full shadow-2xl border border-slate-100 text-center space-y-4">
            <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-indigo-100 animate-ping opacity-75"></div>
              <div className="relative w-14 h-14 rounded-full bg-gradient-to-tr from-[#0066FF] to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-indigo-200">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                Preparing high-quality PDF…
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Preparing your high-quality document.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Floating Success Notice */}
      {exportSuccess && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900/95 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-2.5 text-xs font-semibold animate-in slide-in-from-bottom-2 duration-200">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{exportSuccess}</span>
        </div>
      )}

      {/* Razorpay Direct Purchase Checkout Flow */}
      <RazorpayCheckoutFlow
        isOpen={isCheckoutOpen}
        onClose={() => {
          setIsCheckoutOpen(false);
          setPendingAction(null);
        }}
        documentId={doc.id}
        templateId={doc.templateId}
        documentTitle={doc.title}
        documentType={
          doc.type === 'biodata'
            ? 'Marriage Biodata'
            : 'Resume'
        }
        documentData={doc}
        pendingAction={pendingAction}
        onDocumentIdSynced={handleDocumentIdSynced}
        onPaymentSuccess={(paidDocId) => {
          const baseDoc = docRef.current;
          const resolvedId = paidDocId || baseDoc.id;
          const syncedDoc =
            baseDoc.id === resolvedId ? baseDoc : { ...baseDoc, id: resolvedId };
          if (syncedDoc !== baseDoc) {
            docRef.current = syncedDoc;
            setDoc(syncedDoc);
            storageService.saveDocument(syncedDoc);
            onDocumentChange?.(syncedDoc);
          }
          setIsPaidServerConfirmed(true);
          sessionService.markDocumentPaidLocally(resolvedId, syncedDoc.templateId);
          setIsCheckoutOpen(false);
          runBackgroundBuild(targetType, syncedDoc);
        }}
        onExecuteDownload={async () => {
          setIsCheckoutOpen(false);
          runBackgroundBuild(targetType);
        }}
      />

      {/* Mobile Sticky Bottom Navigation Toolbar & Preview Actions */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-3.5 py-2 flex items-center justify-between shadow-lg no-print">
        <div className="flex bg-slate-100 p-0.5 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMobileView('form')}
            className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
              mobileView === 'form' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Form</span>
          </button>
          <button
            type="button"
            onClick={handleSwitchToPreview}
            className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
              mobileView === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
        </div>

        {mobileView === 'preview' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleFitToScreen}
              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
              title="Fit to Screen"
            >
              <Scan className="w-3.5 h-3.5 text-slate-600" />
              <span>Fit ({Math.round(zoom * 100)}%)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={effectiveIsExportingPDF}
              className="px-3 py-1.5 bg-[#0066FF] text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleSwitchToPreview}
            className="px-3.5 py-1.5 bg-[#0066FF] text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Sheet</span>
          </button>
        )}
      </div>

      {/* Full-screen Preparing Overlay for fallback build / direct builds */}
      {(isExportingPDF || isExportingPNG || isExternalExporting) && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex flex-col items-center justify-center text-white p-6 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700/80 rounded-3xl p-8 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-indigo-600/20 text-indigo-400 mx-auto flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold">
                {effectiveIsExportingPNG ? 'Preparing your HD Image...' : 'Preparing high-quality PDF…'}
              </h3>
              <p className="text-xs text-slate-400">Preparing your high-quality PDF</p>
            </div>
          </div>
        </div>
      )}
      {/* Confirm removing edited sample data modal */}
      {showRemoveSampleConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sample-remove-title"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          onClick={() => setShowRemoveSampleConfirm(false)}
        >
          <div
            className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 id="sample-remove-title" className="text-sm font-bold text-slate-900">
                  Remove sample data?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Remove sample data? Your edits in this document will be cleared.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowRemoveSampleConfirm(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applySampleClearedDocument}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                Remove sample data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
