import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Lock } from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import {
  CardSheetCanvas,
  LAYOUT_SPECS,
  THEME_OPTIONS,
} from './components/CardSheetCanvas';
import type {
  CardLayoutId,
  CardSides,
  HostContext,
  HostTier,
  PaperSize,
  ThemeId,
  ToastNotice,
} from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  PAPER_CONFIGS,
  exportSvgStream,
  formatBytes,
  isStandaloneWindow,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';
import { SHOP_PRESETS, type ShopPreset } from './utils/cardText';
import { MAX_QR_BYTES } from './utils/qrCode';

interface CardSheetFormState extends Record<string, unknown> {
  shopName: string;
  tagline: string;
  message: string;
  discountCode: string;
  socialHandle: string;
  qrUrl: string;
  qrLabel: string;
  cardSides: CardSides;
  careTitle: string;
  careSteps: string;
  careFooter: string;
  paperSize: PaperSize;
  layout: CardLayoutId;
  showCropMarks: boolean;
  themeId: ThemeId;
}

const FORM_STORAGE_KEY = buildStorageKey('thank-you-care-card-sheet', 1);

const DEFAULT_PRESET = SHOP_PRESETS[0];

const DEFAULT_FORM_STATE: CardSheetFormState = {
  shopName: DEFAULT_PRESET.shopName,
  tagline: DEFAULT_PRESET.tagline,
  message: DEFAULT_PRESET.message,
  discountCode: DEFAULT_PRESET.discountCode,
  socialHandle: DEFAULT_PRESET.socialHandle,
  qrUrl: DEFAULT_PRESET.qrUrl,
  qrLabel: DEFAULT_PRESET.qrLabel,
  cardSides: 'single',
  careTitle: DEFAULT_PRESET.careTitle,
  careSteps: DEFAULT_PRESET.careSteps,
  careFooter: DEFAULT_PRESET.careFooter,
  paperSize: 'letter',
  layout: '4-up',
  showCropMarks: true,
  themeId: 'ink-saver',
};

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));
const VALID_LAYOUT_IDS = new Set<CardLayoutId>(['4-up', '6-up', '8-up']);

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: CardSheetFormState
): CardSheetFormState {
  const shopName =
    typeof raw.shopName === 'string' ? raw.shopName.slice(0, 48) : defaults.shopName;
  const tagline =
    typeof raw.tagline === 'string' ? raw.tagline.slice(0, 64) : defaults.tagline;
  const message =
    typeof raw.message === 'string' ? raw.message.slice(0, 220) : defaults.message;
  const discountCode =
    typeof raw.discountCode === 'string'
      ? raw.discountCode.slice(0, 32)
      : defaults.discountCode;
  const socialHandle =
    typeof raw.socialHandle === 'string'
      ? raw.socialHandle.slice(0, 40)
      : defaults.socialHandle;
  const qrUrl =
    typeof raw.qrUrl === 'string' ? raw.qrUrl.slice(0, 160) : defaults.qrUrl;
  const qrLabel =
    typeof raw.qrLabel === 'string' ? raw.qrLabel.slice(0, 24) : defaults.qrLabel;
  const cardSides: CardSides =
    raw.cardSides === 'single' || raw.cardSides === 'double'
      ? raw.cardSides
      : defaults.cardSides;
  const careTitle =
    typeof raw.careTitle === 'string' ? raw.careTitle.slice(0, 48) : defaults.careTitle;
  const careSteps =
    typeof raw.careSteps === 'string' ? raw.careSteps.slice(0, 260) : defaults.careSteps;
  const careFooter =
    typeof raw.careFooter === 'string' ? raw.careFooter.slice(0, 64) : defaults.careFooter;
  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;
  const layout: CardLayoutId =
    typeof raw.layout === 'string' && VALID_LAYOUT_IDS.has(raw.layout as CardLayoutId)
      ? (raw.layout as CardLayoutId)
      : defaults.layout;
  const showCropMarks =
    typeof raw.showCropMarks === 'boolean' ? raw.showCropMarks : defaults.showCropMarks;
  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  return {
    shopName,
    tagline,
    message,
    discountCode,
    socialHandle,
    qrUrl,
    qrLabel,
    cardSides,
    careTitle,
    careSteps,
    careFooter,
    paperSize,
    layout,
    showCropMarks,
    themeId,
  };
}

function toSafeFilename(shopName: string, layout: CardLayoutId): string {
  const slug = shopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${slug || 'thank-you-cards'}-${layout}.pdf`;
}

function formatCardDimensions(
  paperId: PaperSize,
  widthPt: number,
  heightPt: number,
  marginPt: number,
  cols: number,
  rows: number
): string {
  const gutter = 12;
  const cardWPt = (widthPt - marginPt * 2 - gutter * (cols - 1)) / cols;
  const cardHPt = (heightPt - marginPt * 2 - gutter * (rows - 1)) / rows;
  if (paperId === 'a4') {
    const mmW = (cardWPt * 25.4) / 72;
    const mmH = (cardHPt * 25.4) / 72;
    return `${mmW.toFixed(0)} × ${mmH.toFixed(0)} mm`;
  }
  const inW = cardWPt / 72;
  const inH = cardHPt / 72;
  return `${inW.toFixed(2)} × ${inH.toFixed(2)} in`;
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );
  const {
    shopName,
    tagline,
    message,
    discountCode,
    socialHandle,
    qrUrl,
    qrLabel,
    cardSides,
    careTitle,
    careSteps,
    careFooter,
    paperSize,
    layout,
    showCropMarks,
    themeId,
  } = formState;

  const pageCount = cardSides === 'double' ? 2 : 1;

  const updateFormField = useCallback(
    <K extends keyof CardSheetFormState>(field: K, value: CardSheetFormState[K]) => {
      setFormState((prev) =>
        prev[field] === value ? prev : { ...prev, [field]: value }
      );
    },
    [setFormState]
  );

  const applyPreset = useCallback(
    (preset: ShopPreset) => {
      setFormState((prev) => ({
        ...prev,
        shopName: preset.shopName,
        tagline: preset.tagline,
        message: preset.message,
        discountCode: preset.discountCode,
        socialHandle: preset.socialHandle,
        qrUrl: preset.qrUrl,
        qrLabel: preset.qrLabel,
        careTitle: preset.careTitle,
        careSteps: preset.careSteps,
        careFooter: preset.careFooter,
      }));
    },
    [setFormState]
  );

  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const paper = PAPER_CONFIGS[paperSize];
  const layoutSpec = LAYOUT_SPECS[layout];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const qrByteLength = useMemo(
    () => new TextEncoder().encode(qrUrl.trim()).length,
    [qrUrl]
  );

  const cardSizeLabel = useMemo(
    () =>
      formatCardDimensions(
        paper.id,
        paper.widthPt,
        paper.heightPt,
        paper.marginPt,
        layoutSpec.cols,
        layoutSpec.rows
      ),
    [paper, layoutSpec]
  );

  const handleExport = () => {
    const activeRefs = svgRefs.current.slice(0, pageCount);
    const result = exportSvgStream(activeRefs, {
      pageSize: paper.id,
      widthPt: paper.widthPt,
      heightPt: paper.heightPt,
      filename: toSafeFilename(shopName, layout),
      isProTheme: activeTheme.isPro,
    });

    if (result.pageCount === 0) {
      showToast({
        tone: 'error',
        title: 'No printable vector sheets found',
        detail: 'Unable to serialize SVG stream from the preview stage.',
      });
      return;
    }

    const sizeLabel = formatBytes(result.totalBytes);
    const proFlag = activeTheme.isPro ? 'Pro theme' : 'Free theme';
    const sheetSummary = `${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'} · ${layoutSpec.label} · ${paper.shortLabel}`;

    if (result.mode === 'standalone') {
      showToast({
        tone: 'success',
        title: 'Vector SVG stream generated',
        detail: `${sheetSummary} · ${proFlag} · ${sizeLabel}`,
      });
    } else if (result.mode === 'iframe') {
      showToast({
        tone: 'info',
        title: 'Sent to PrintReady host',
        detail: `${sheetSummary} · ${sizeLabel}`,
      });
    } else if (result.mode === 'android') {
      showToast({
        tone: 'info',
        title: 'Sent to Android print bridge',
        detail: `${sheetSummary} · ${sizeLabel}`,
      });
    } else {
      showToast({
        tone: 'info',
        title: 'Sent to iOS print bridge',
        detail: `${sheetSummary} · ${sizeLabel}`,
      });
    }
  };

  const controls = (
    <>
      {/* Quick-Start Shop Presets */}
      <section aria-labelledby="section-presets" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-presets" className="text-xs font-semibold text-slate-900">
            Quick-Start Presets
          </h2>
          <span className="text-[11px] text-slate-500">Fill sample copy</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {SHOP_PRESETS.map((preset) => {
            const isMatching =
              shopName.trim() === preset.shopName &&
              discountCode.trim() === preset.discountCode;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`min-w-0 w-full min-h-[36px] px-2 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap truncate transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isMatching
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white hover:text-slate-900'
                }`}
                title={`Apply ${preset.label} preset`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* Front Card Content Section */}
      <section aria-labelledby="section-content" className="space-y-3.5">
        <h2 id="section-content" className="text-xs font-semibold text-slate-900">
          Card Content
        </h2>

        <div className="space-y-1.5">
          <label htmlFor="shop-name" className="block text-xs font-medium text-slate-600">
            Shop Name
          </label>
          <input
            id="shop-name"
            type="text"
            value={shopName}
            maxLength={48}
            onChange={(e) => updateFormField('shopName', e.target.value)}
            placeholder="Willow & Loom Studio"
            className="w-full h-10 px-3 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="shop-tagline" className="block text-xs font-medium text-slate-600">
            Tagline
          </label>
          <input
            id="shop-tagline"
            type="text"
            value={tagline}
            maxLength={64}
            onChange={(e) => updateFormField('tagline', e.target.value)}
            placeholder="Small-Batch Linen & Ceramic Goods"
            className="w-full h-10 px-3 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="card-message" className="block text-xs font-medium text-slate-600">
              Card Message
            </label>
            <span className="text-[11px] text-slate-400 font-tabular">
              {message.length}/220
            </span>
          </div>
          <textarea
            id="card-message"
            rows={3}
            value={message}
            maxLength={220}
            onChange={(e) => updateFormField('message', e.target.value)}
            placeholder="Thank you for supporting our small shop..."
            className="w-full px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors resize-none leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5 min-w-0">
            <label htmlFor="discount-code" className="block text-xs font-medium text-slate-600">
              Discount Code
            </label>
            <input
              id="discount-code"
              type="text"
              value={discountCode}
              maxLength={32}
              onChange={(e) => updateFormField('discountCode', e.target.value)}
              placeholder="THANKYOU15"
              className="min-w-0 w-full h-10 px-3 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5 min-w-0">
            <label htmlFor="social-handle" className="block text-xs font-medium text-slate-600">
              Social Handle
            </label>
            <input
              id="social-handle"
              type="text"
              value={socialHandle}
              maxLength={40}
              onChange={(e) => updateFormField('socialHandle', e.target.value)}
              placeholder="@willowandloom"
              className="min-w-0 w-full h-10 px-3 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Optional Vector QR Code Inputs */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="qr-url" className="block text-xs font-medium text-slate-600">
              QR Code URL <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            {qrUrl.trim() ? (
              <span className="text-[11px] text-slate-500 font-tabular">
                {qrByteLength > MAX_QR_BYTES ? 'Trimmed to fit' : 'Vector QR active'}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">Leave blank to hide</span>
            )}
          </div>
          <input
            id="qr-url"
            type="url"
            value={qrUrl}
            maxLength={160}
            onChange={(e) => updateFormField('qrUrl', e.target.value)}
            placeholder="https://yourshop.com"
            className="w-full h-10 px-3 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors"
          />
        </div>

        {qrUrl.trim() ? (
          <div className="space-y-1.5">
            <label htmlFor="qr-label" className="block text-xs font-medium text-slate-600">
              QR Caption
            </label>
            <input
              id="qr-label"
              type="text"
              value={qrLabel}
              maxLength={24}
              onChange={(e) => updateFormField('qrLabel', e.target.value)}
              placeholder="Scan to Shop"
              className="w-full h-10 px-3 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors"
            />
          </div>
        ) : null}
      </section>

      <div className="border-t border-slate-100" />

      {/* Print Sides & Optional Back Care Instructions */}
      <section aria-labelledby="section-sides" className="space-y-3.5">
        <h2 id="section-sides" className="text-xs font-semibold text-slate-900">
          Card Sides & Care Back
        </h2>

        <div
          role="group"
          aria-label="Card sides"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {(
            [
              { id: 'single', label: 'Single-Sided' },
              { id: 'double', label: 'Double-Sided' },
            ] as const
          ).map((option) => {
            const isSelected = cardSides === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateFormField('cardSides', option.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {cardSides === 'double' ? (
          <div className="space-y-3 pt-1">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Page 2 prints Care Instructions on the exact symmetric grid for clean front-and-back duplex alignment.
            </p>

            <div className="space-y-1.5">
              <label htmlFor="care-title" className="block text-xs font-medium text-slate-600">
                Care Heading
              </label>
              <input
                id="care-title"
                type="text"
                value={careTitle}
                maxLength={48}
                onChange={(e) => updateFormField('careTitle', e.target.value)}
                placeholder="Care & Handling"
                className="w-full h-10 px-3 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="care-steps" className="block text-xs font-medium text-slate-600">
                  Care Steps <span className="font-normal text-slate-400">(1 per line)</span>
                </label>
                <span className="text-[11px] text-slate-400 font-tabular">
                  {careSteps.length}/260
                </span>
              </div>
              <textarea
                id="care-steps"
                rows={4}
                value={careSteps}
                maxLength={260}
                onChange={(e) => updateFormField('careSteps', e.target.value)}
                placeholder={'Hand wash gently in cool water.\nAir dry flat away from sunlight.'}
                className="w-full px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors resize-none leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="care-footer" className="block text-xs font-medium text-slate-600">
                Care Footer Note
              </label>
              <input
                id="care-footer"
                type="text"
                value={careFooter}
                maxLength={64}
                onChange={(e) => updateFormField('careFooter', e.target.value)}
                placeholder="Questions? hello@yourshop.com"
                className="w-full h-10 px-3 text-base lg:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-slate-900 focus:outline-none transition-colors"
              />
            </div>
          </div>
        ) : null}
      </section>

      <div className="border-t border-slate-100" />

      {/* Sheet Layout & Trimming Section */}
      <section aria-labelledby="section-layout" className="space-y-4">
        <h2 id="section-layout" className="text-xs font-semibold text-slate-900">
          Sheet Setup
        </h2>

        {/* Paper Size Toggle */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-600">Paper Size</span>
          <div
            role="group"
            aria-label="Paper size"
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
              const cfg = PAPER_CONFIGS[sizeKey];
              const isSelected = paperSize === sizeKey;
              return (
                <button
                  key={sizeKey}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateFormField('paperSize', sizeKey)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cfg.shortLabel}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 font-tabular">
            {paper.label} · {paper.marginPt} pt safe margin
          </p>
        </div>

        {/* Multi-Up Layout Selector */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-600">Card Layout</span>
          <div
            role="group"
            aria-label="Multi-up card layout"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(['4-up', '6-up', '8-up'] as CardLayoutId[]).map((layoutKey) => {
              const spec = LAYOUT_SPECS[layoutKey];
              const isSelected = layout === layoutKey;
              return (
                <button
                  key={layoutKey}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateFormField('layout', layoutKey)}
                  className={`min-h-[36px] px-2 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {spec.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 font-tabular">
            {layoutSpec.gridLabel} grid · {layoutSpec.cardsPerSheet} cards/sheet · {cardSizeLabel} each
          </p>
        </div>

        {/* Show Vector Crop Marks Toggle */}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <div className="min-w-0">
            <label
              htmlFor="toggle-crop-marks"
              className="block text-xs font-medium text-slate-700 cursor-pointer"
            >
              Show Vector Crop Marks
            </label>
            <p className="text-[11px] text-slate-500">
              Hairline corner guides for paper trimmers
            </p>
          </div>
          <button
            id="toggle-crop-marks"
            type="button"
            role="switch"
            aria-checked={showCropMarks}
            onClick={() => updateFormField('showCropMarks', !showCropMarks)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              showCropMarks
                ? 'bg-slate-900 border-slate-900'
                : 'bg-slate-200 border-slate-200'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                showCropMarks ? 'translate-x-6' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* Theme Switcher Section */}
      <section aria-labelledby="section-theme" className="space-y-2.5">
        <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
          Print Theme
        </h2>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateFormField('themeId', option.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                    {option.description}
                  </p>
                </div>

                {/* Flat Vector Swatch Strip */}
                <div className="flex items-center shrink-0 border border-slate-200 rounded overflow-hidden">
                  {option.swatchClasses.map((bgClass, idx) => (
                    <span
                      key={idx}
                      className={`w-3.5 h-5 block ${bgClass}`}
                      aria-hidden="true"
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 active:bg-slate-950 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span>Download Vector PDF</span>
    </button>
  );

  const devFooter = showDevTierToggle ? (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-slate-500 whitespace-nowrap">
        Standalone Tier
      </span>
      <div
        role="group"
        aria-label="Simulate host tier"
        className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md"
      >
        {(['free', 'pro'] as const).map((tierValue) => {
          const active = effectiveTier === tierValue;
          return (
            <button
              key={tierValue}
              type="button"
              aria-pressed={active}
              onClick={() => setDevTierOverride(tierValue)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                active
                  ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tierValue}
            </button>
          );
        })}
      </div>
    </div>
  ) : undefined;

  return (
    <WorkspaceLayout
      toolTitle="Thank-You & Care Card Maker"
      toolSubtitle="Multi-up 100% vector printable sheets"
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      primaryAction={primaryAction}
      devFooter={devFooter}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <CardSheetCanvas
          shopName={shopName}
          tagline={tagline}
          message={message}
          discountCode={discountCode}
          socialHandle={socialHandle}
          qrUrl={qrUrl}
          qrLabel={qrLabel}
          cardSides={cardSides}
          careTitle={careTitle}
          careSteps={careSteps}
          careFooter={careFooter}
          paper={paper}
          layout={layout}
          showCropMarks={showCropMarks}
          themeId={themeId}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
