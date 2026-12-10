import React, { useMemo } from 'react';
import type {
  CardLayoutId,
  CardSides,
  HostTier,
  PaperConfig,
  ThemeId,
  ThemeOption,
} from '../types/print';
import {
  clampSingleLine,
  deriveMonogram,
  parseCareSteps,
  wrapSvgLines,
} from '../utils/cardText';
import { extractQrRectRuns, generateQrMatrix, type QrRectRun } from '../utils/qrCode';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Minimalist boutique typography on crisp white',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#111111]', 'bg-[#6B7280]'],
  },
  {
    id: 'boho-handmade',
    name: 'Boho Handmade',
    description: 'Warm Kraft flat border & botanical line art',
    isPro: true,
    swatchClasses: ['bg-[#F6EFE6]', 'bg-[#B5654B]', 'bg-[#6E7A61]'],
  },
  {
    id: 'modern-luxe',
    name: 'Modern Luxe',
    description: 'Serif monogram crest & muted gold accents',
    isPro: true,
    swatchClasses: ['bg-[#FDFCFA]', 'bg-[#18181B]', 'bg-[#A6894F]'],
  },
  {
    id: 'pastel-arch',
    name: 'Pastel Arch',
    description: 'Creamy blush card with rounded arch & star crest',
    isPro: true,
    swatchClasses: ['bg-[#FDF4F2]', 'bg-[#C98C88]', 'bg-[#3E2A2D]'],
  },
];

export interface LayoutSpec {
  id: CardLayoutId;
  label: string;
  gridLabel: string;
  cols: number;
  rows: number;
  cardsPerSheet: number;
}

export const LAYOUT_SPECS: Record<CardLayoutId, LayoutSpec> = {
  '4-up': {
    id: '4-up',
    label: '4-up',
    gridLabel: '2 × 2',
    cols: 2,
    rows: 2,
    cardsPerSheet: 4,
  },
  '6-up': {
    id: '6-up',
    label: '6-up',
    gridLabel: '2 × 3',
    cols: 2,
    rows: 3,
    cardsPerSheet: 6,
  },
  '8-up': {
    id: '8-up',
    label: '8-up',
    gridLabel: '2 × 4',
    cols: 2,
    rows: 4,
    cardsPerSheet: 8,
  },
};

interface ThemePalette {
  cardFill: string;
  borderStroke: string | null;
  borderWidth: number;
  innerBorderStroke: string | null;
  accentStroke: string;
  secondaryAccent: string;
  headingFill: string;
  bodyFill: string;
  mutedFill: string;
  codeFill: string;
  qrDarkFill: string;
  qrBgFill: string;
  titleFont: string;
  bodyFont: string;
  monoFont: string;
}

const THEME_PALETTES: Record<ThemeId, ThemePalette> = {
  'ink-saver': {
    cardFill: '#FFFFFF',
    borderStroke: '#D4D4D8',
    borderWidth: 0.5,
    innerBorderStroke: null,
    accentStroke: '#111111',
    secondaryAccent: '#52525B',
    headingFill: '#111111',
    bodyFill: '#3F3F46',
    mutedFill: '#71717A',
    codeFill: '#111111',
    qrDarkFill: '#111111',
    qrBgFill: '#FFFFFF',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    monoFont: '"Courier", monospace',
  },
  'boho-handmade': {
    cardFill: '#F6EFE6',
    borderStroke: '#B5654B',
    borderWidth: 1.1,
    innerBorderStroke: '#D8C3AE',
    accentStroke: '#B5654B',
    secondaryAccent: '#6E7A61',
    headingFill: '#3B2C24',
    bodyFill: '#59463B',
    mutedFill: '#7D6759',
    codeFill: '#9A4F38',
    qrDarkFill: '#3B2C24',
    qrBgFill: '#FBF7F2',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    monoFont: '"Courier", monospace',
  },
  'modern-luxe': {
    cardFill: '#FDFCFA',
    borderStroke: '#A6894F',
    borderWidth: 0.8,
    innerBorderStroke: '#D9CBAE',
    accentStroke: '#A6894F',
    secondaryAccent: '#18181B',
    headingFill: '#18181B',
    bodyFill: '#3F3F46',
    mutedFill: '#71717A',
    codeFill: '#18181B',
    qrDarkFill: '#18181B',
    qrBgFill: '#FFFFFF',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Times", Georgia, serif',
    monoFont: '"Courier", monospace',
  },
  'pastel-arch': {
    cardFill: '#FDF4F2',
    borderStroke: '#C98C88',
    borderWidth: 0.9,
    innerBorderStroke: '#E6CFCB',
    accentStroke: '#C98C88',
    secondaryAccent: '#B57470',
    headingFill: '#3E2A2D',
    bodyFill: '#563F43',
    mutedFill: '#7D5C60',
    codeFill: '#9B5653',
    qrDarkFill: '#3E2A2D',
    qrBgFill: '#FFFFFF',
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    monoFont: '"Courier", monospace',
  },
};

interface DensityMetrics {
  padX: number;
  padY: number;
  inset: number;
  titleSize: number;
  taglineSize: number;
  kickerSize: number;
  bodySize: number;
  bodyLineHeight: number;
  bodyMaxChars: number;
  bodyMaxLines: number;
  codeSize: number;
  codeLabelSize: number;
  socialSize: number;
  qrBoxSize: number;
  qrLabelSize: number;
  ornamentScale: number;
  careTitleSize: number;
  careStepSize: number;
  careLineHeight: number;
  careMaxChars: number;
  careMaxSteps: number;
  careFooterSize: number;
}

const DENSITY_METRICS: Record<CardLayoutId, DensityMetrics> = {
  '4-up': {
    padX: 22,
    padY: 22,
    inset: 7,
    titleSize: 16,
    taglineSize: 8.2,
    kickerSize: 7.2,
    bodySize: 9.2,
    bodyLineHeight: 14,
    bodyMaxChars: 34,
    bodyMaxLines: 5,
    codeSize: 11.5,
    codeLabelSize: 6.4,
    socialSize: 8.5,
    qrBoxSize: 54,
    qrLabelSize: 6.6,
    ornamentScale: 1,
    careTitleSize: 14.5,
    careStepSize: 8.8,
    careLineHeight: 13.5,
    careMaxChars: 33,
    careMaxSteps: 5,
    careFooterSize: 7.8,
  },
  '6-up': {
    padX: 18,
    padY: 15,
    inset: 5.5,
    titleSize: 13.5,
    taglineSize: 7.3,
    kickerSize: 6.4,
    bodySize: 8.1,
    bodyLineHeight: 11.8,
    bodyMaxChars: 39,
    bodyMaxLines: 4,
    codeSize: 9.8,
    codeLabelSize: 5.8,
    socialSize: 7.6,
    qrBoxSize: 42,
    qrLabelSize: 5.8,
    ornamentScale: 0.78,
    careTitleSize: 12.5,
    careStepSize: 7.8,
    careLineHeight: 11.2,
    careMaxChars: 38,
    careMaxSteps: 4,
    careFooterSize: 7,
  },
  '8-up': {
    padX: 14,
    padY: 11,
    inset: 4.5,
    titleSize: 11.4,
    taglineSize: 6.6,
    kickerSize: 5.8,
    bodySize: 7.3,
    bodyLineHeight: 10.2,
    bodyMaxChars: 43,
    bodyMaxLines: 3,
    codeSize: 8.8,
    codeLabelSize: 5.4,
    socialSize: 7,
    qrBoxSize: 36,
    qrLabelSize: 5.3,
    ornamentScale: 0.64,
    careTitleSize: 10.8,
    careStepSize: 6.9,
    careLineHeight: 9.6,
    careMaxChars: 42,
    careMaxSteps: 4,
    careFooterSize: 6.4,
  },
};

export interface CardSheetCanvasProps {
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
  paper: PaperConfig;
  layout: CardLayoutId;
  showCropMarks: boolean;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

interface QrEncodedData {
  size: number;
  runs: QrRectRun[];
}

function renderBotanicalSprig(
  cx: number,
  cy: number,
  scale: number,
  stemColor: string,
  leafColor: string
) {
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
      {/* Delicate horizontal olive/eucalyptus stem */}
      <path
        d="M -28 2 Q -14 -2 0 0 Q 14 2 28 -2"
        fill="none"
        stroke={stemColor}
        strokeWidth={0.85}
        strokeLinecap="round"
      />
      {/* Left pair of vector leaves */}
      <path
        d="M -17 0 Q -21 -6 -13 -7 Q -11 -2 -17 0 Z"
        fill="none"
        stroke={leafColor}
        strokeWidth={0.75}
      />
      <path
        d="M -11 0 Q -14 6 -6 6 Q -5 1 -11 0 Z"
        fill="none"
        stroke={leafColor}
        strokeWidth={0.75}
      />
      {/* Center bud */}
      <circle cx={0} cy={0} r={1.6} fill={stemColor} />
      {/* Right pair of vector leaves */}
      <path
        d="M 11 0 Q 14 -6 6 -6 Q 5 -1 11 0 Z"
        fill="none"
        stroke={leafColor}
        strokeWidth={0.75}
      />
      <path
        d="M 17 0 Q 21 6 13 7 Q 11 2 17 0 Z"
        fill="none"
        stroke={leafColor}
        strokeWidth={0.75}
      />
    </g>
  );
}

function renderCornerBotanical(
  cardW: number,
  inset: number,
  scale: number,
  leafColor: string,
  stemColor: string
) {
  const s = scale * 0.85;
  return (
    <g>
      {/* Top-left subtle sprig */}
      <g transform={`translate(${inset + 6}, ${inset + 6}) scale(${s})`}>
        <path
          d="M 0 14 Q 3 4 14 0"
          fill="none"
          stroke={stemColor}
          strokeWidth={0.8}
          strokeLinecap="round"
        />
        <path
          d="M 4 8 Q -1 3 5 1 Q 7 5 4 8 Z"
          fill="none"
          stroke={leafColor}
          strokeWidth={0.7}
        />
        <path
          d="M 8 4 Q 12 8 15 3 Q 11 1 8 4 Z"
          fill="none"
          stroke={leafColor}
          strokeWidth={0.7}
        />
      </g>
      {/* Top-right mirrored subtle sprig */}
      <g transform={`translate(${cardW - inset - 6}, ${inset + 6}) scale(${-s}, ${s})`}>
        <path
          d="M 0 14 Q 3 4 14 0"
          fill="none"
          stroke={stemColor}
          strokeWidth={0.8}
          strokeLinecap="round"
        />
        <path
          d="M 4 8 Q -1 3 5 1 Q 7 5 4 8 Z"
          fill="none"
          stroke={leafColor}
          strokeWidth={0.7}
        />
        <path
          d="M 8 4 Q 12 8 15 3 Q 11 1 8 4 Z"
          fill="none"
          stroke={leafColor}
          strokeWidth={0.7}
        />
      </g>
    </g>
  );
}

function renderMonogramCrest(
  cx: number,
  cy: number,
  radius: number,
  monogram: string,
  palette: ThemePalette
) {
  const innerR = radius - 2.4;
  return (
    <g>
      <polygon
        points={`${cx},${cy - radius} ${cx + radius},${cy} ${cx},${cy + radius} ${cx - radius},${cy}`}
        fill={palette.cardFill}
        stroke={palette.accentStroke}
        strokeWidth={0.85}
      />
      <polygon
        points={`${cx},${cy - innerR} ${cx + innerR},${cy} ${cx},${cy + innerR} ${cx - innerR},${cy}`}
        fill="none"
        stroke={palette.innerBorderStroke ?? palette.accentStroke}
        strokeWidth={0.4}
      />
      <text
        x={cx}
        y={cy + radius * 0.27}
        fill={palette.headingFill}
        fontFamily={palette.titleFont}
        fontSize={radius * 0.72}
        fontWeight={700}
        letterSpacing={0.6}
        textAnchor="middle"
        dominantBaseline="alphabetic"
      >
        {monogram}
      </text>
    </g>
  );
}

function renderQrBlock(
  qrData: QrEncodedData,
  x: number,
  y: number,
  boxSize: number,
  caption: string,
  captionSize: number,
  palette: ThemePalette
) {
  const quietModules = 2;
  const totalModules = qrData.size + quietModules * 2;
  const cell = boxSize / totalModules;
  const originX = x + quietModules * cell;
  const originY = y + quietModules * cell;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={boxSize}
        height={boxSize}
        fill={palette.qrBgFill}
        stroke={palette.innerBorderStroke ?? '#E4E4E7'}
        strokeWidth={0.45}
      />
      {qrData.runs.map((run) => (
        <rect
          key={`${run.row}-${run.col}`}
          x={originX + run.col * cell}
          y={originY + run.row * cell}
          width={run.width * cell + 0.04}
          height={cell + 0.04}
          fill={palette.qrDarkFill}
        />
      ))}
      {caption ? (
        <text
          x={x + boxSize / 2}
          y={y + boxSize + captionSize + 2.5}
          fill={palette.mutedFill}
          fontFamily={palette.bodyFont}
          fontSize={captionSize}
          fontWeight={400}
          letterSpacing={0.35}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          {caption}
        </text>
      ) : null}
    </g>
  );
}

function renderStarburstCrest(
  cx: number,
  cy: number,
  radius: number,
  accentColor: string,
  secondaryColor: string
) {
  const pinch = radius * 0.27;
  const starPath = [
    `M ${cx} ${cy - radius}`,
    `Q ${cx + pinch * 0.35} ${cy - pinch * 0.35} ${cx + radius} ${cy}`,
    `Q ${cx + pinch * 0.35} ${cy + pinch * 0.35} ${cx} ${cy + radius}`,
    `Q ${cx - pinch * 0.35} ${cy + pinch * 0.35} ${cx - radius} ${cy}`,
    `Q ${cx - pinch * 0.35} ${cy - pinch * 0.35} ${cx} ${cy - radius}`,
    'Z',
  ].join(' ');
  const dotOffset = radius + 6.5;
  const miniOffset = radius + 12.5;
  const dotR = Math.max(0.85, radius * 0.14);

  return (
    <g>
      <path d={starPath} fill={accentColor} />
      <circle cx={cx - dotOffset} cy={cy} r={dotR} fill={secondaryColor} />
      <circle cx={cx + dotOffset} cy={cy} r={dotR} fill={secondaryColor} />
      <line
        x1={cx - miniOffset - 5}
        y1={cy}
        x2={cx - miniOffset}
        y2={cy}
        stroke={accentColor}
        strokeWidth={0.5}
      />
      <line
        x1={cx + miniOffset}
        y1={cy}
        x2={cx + miniOffset + 5}
        y2={cy}
        stroke={accentColor}
        strokeWidth={0.5}
      />
    </g>
  );
}

function buildArchPath(
  x: number,
  y: number,
  w: number,
  h: number,
  archRy: number
): string {
  const rx = w / 2;
  const ry = Math.min(archRy, h * 0.42);
  const cx = x + rx;
  const right = x + w;
  const bottom = y + h;
  const arcStartY = y + ry;
  const k = 0.55228475;
  const cRx = rx * k;
  const cRy = ry * k;
  return [
    `M ${x} ${bottom}`,
    `L ${x} ${arcStartY}`,
    `C ${x} ${arcStartY - cRy} ${cx - cRx} ${y} ${cx} ${y}`,
    `C ${cx + cRx} ${y} ${right} ${arcStartY - cRy} ${right} ${arcStartY}`,
    `L ${right} ${bottom}`,
    'Z',
  ].join(' ');
}

function renderCardShell(
  cardW: number,
  cardH: number,
  inset: number,
  layout: CardLayoutId,
  themeId: ThemeId,
  palette: ThemePalette
) {
  const archRy = layout === '4-up' ? 52 : layout === '6-up' ? 34 : 22;

  return (
    <g>
      {/* Flat card fill */}
      <rect x={0} y={0} width={cardW} height={cardH} fill={palette.cardFill} />

      {/* Theme-specific minimal frame */}
      {themeId === 'ink-saver' ? (
        <rect
          x={0.25}
          y={0.25}
          width={cardW - 0.5}
          height={cardH - 0.5}
          fill="none"
          stroke={palette.borderStroke ?? '#D4D4D8'}
          strokeWidth={0.4}
          strokeDasharray="2 3"
        />
      ) : themeId === 'pastel-arch' ? (
        <>
          <path
            d={buildArchPath(
              inset,
              inset,
              cardW - inset * 2,
              cardH - inset * 2,
              archRy
            )}
            fill="none"
            stroke={palette.borderStroke ?? '#C98C88'}
            strokeWidth={palette.borderWidth}
          />
          <path
            d={buildArchPath(
              inset + 3.2,
              inset + 3.2,
              cardW - (inset + 3.2) * 2,
              cardH - (inset + 3.2) * 2,
              Math.max(16, archRy - 2.6)
            )}
            fill="none"
            stroke={palette.innerBorderStroke ?? '#E6CFCB'}
            strokeWidth={0.45}
          />
        </>
      ) : themeId === 'boho-handmade' ? (
        <>
          <rect
            x={inset}
            y={inset}
            width={cardW - inset * 2}
            height={cardH - inset * 2}
            fill="none"
            stroke={palette.borderStroke ?? '#B5654B'}
            strokeWidth={palette.borderWidth}
          />
          <rect
            x={inset + 3}
            y={inset + 3}
            width={cardW - (inset + 3) * 2}
            height={cardH - (inset + 3) * 2}
            fill="none"
            stroke={palette.innerBorderStroke ?? '#D8C3AE'}
            strokeWidth={0.45}
          />
        </>
      ) : (
        <>
          <rect
            x={inset}
            y={inset}
            width={cardW - inset * 2}
            height={cardH - inset * 2}
            fill="none"
            stroke={palette.borderStroke ?? '#A6894F'}
            strokeWidth={palette.borderWidth}
          />
          <rect
            x={inset + 3.2}
            y={inset + 3.2}
            width={cardW - (inset + 3.2) * 2}
            height={cardH - (inset + 3.2) * 2}
            fill="none"
            stroke={palette.innerBorderStroke ?? '#D9CBAE'}
            strokeWidth={0.45}
          />
        </>
      )}
    </g>
  );
}

function renderCropMarks(
  cols: number,
  rows: number,
  innerX: number,
  innerY: number,
  innerW: number,
  innerH: number,
  cardW: number,
  cardH: number,
  gutter: number
) {
  const strokeColor = '#8E99A8';
  const outerGap = 4;
  const outerLen = 11;
  const innerGap = 2;
  const innerLen = 3.5;

  const verticalEdges: number[] = [];
  for (let c = 0; c < cols; c++) {
    const left = innerX + c * (cardW + gutter);
    verticalEdges.push(left, left + cardW);
  }

  const horizontalEdges: number[] = [];
  for (let r = 0; r < rows; r++) {
    const top = innerY + r * (cardH + gutter);
    horizontalEdges.push(top, top + cardH);
  }

  const lines: React.ReactNode[] = [];

  // Outer sheet margin trimmer guides (top, bottom, left, right)
  verticalEdges.forEach((vx, idx) => {
    lines.push(
      <line
        key={`vt-${idx}`}
        x1={vx}
        y1={innerY - outerGap - outerLen}
        x2={vx}
        y2={innerY - outerGap}
        stroke={strokeColor}
        strokeWidth={0.5}
      />,
      <line
        key={`vb-${idx}`}
        x1={vx}
        y1={innerY + innerH + outerGap}
        x2={vx}
        y2={innerY + innerH + outerGap + outerLen}
        stroke={strokeColor}
        strokeWidth={0.5}
      />
    );
  });

  horizontalEdges.forEach((hy, idx) => {
    lines.push(
      <line
        key={`hl-${idx}`}
        x1={innerX - outerGap - outerLen}
        y1={hy}
        x2={innerX - outerGap}
        y2={hy}
        stroke={strokeColor}
        strokeWidth={0.5}
      />,
      <line
        key={`hr-${idx}`}
        x1={innerX + innerW + outerGap}
        y1={hy}
        x2={innerX + innerW + outerGap + outerLen}
        y2={hy}
        stroke={strokeColor}
        strokeWidth={0.5}
      />
    );
  });

  // Interior gutter corner registration ticks for every individual card
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const left = innerX + c * (cardW + gutter);
      const right = left + cardW;
      const top = innerY + r * (cardH + gutter);
      const bottom = top + cardH;

      // Only draw interior ticks (outer edges already have longer margin marks)
      if (c > 0) {
        lines.push(
          <line
            key={`il-t-${r}-${c}`}
            x1={left - innerGap - innerLen}
            y1={top}
            x2={left - innerGap}
            y2={top}
            stroke={strokeColor}
            strokeWidth={0.45}
          />,
          <line
            key={`il-b-${r}-${c}`}
            x1={left - innerGap - innerLen}
            y1={bottom}
            x2={left - innerGap}
            y2={bottom}
            stroke={strokeColor}
            strokeWidth={0.45}
          />
        );
      }
      if (c < cols - 1) {
        lines.push(
          <line
            key={`ir-t-${r}-${c}`}
            x1={right + innerGap}
            y1={top}
            x2={right + innerGap + innerLen}
            y2={top}
            stroke={strokeColor}
            strokeWidth={0.45}
          />,
          <line
            key={`ir-b-${r}-${c}`}
            x1={right + innerGap}
            y1={bottom}
            x2={right + innerGap + innerLen}
            y2={bottom}
            stroke={strokeColor}
            strokeWidth={0.45}
          />
        );
      }
      if (r > 0) {
        lines.push(
          <line
            key={`it-l-${r}-${c}`}
            x1={left}
            y1={top - innerGap - innerLen}
            x2={left}
            y2={top - innerGap}
            stroke={strokeColor}
            strokeWidth={0.45}
          />,
          <line
            key={`it-r-${r}-${c}`}
            x1={right}
            y1={top - innerGap - innerLen}
            x2={right}
            y2={top - innerGap}
            stroke={strokeColor}
            strokeWidth={0.45}
          />
        );
      }
      if (r < rows - 1) {
        lines.push(
          <line
            key={`ib-l-${r}-${c}`}
            x1={left}
            y1={bottom + innerGap}
            x2={left}
            y2={bottom + innerGap + innerLen}
            stroke={strokeColor}
            strokeWidth={0.45}
          />,
          <line
            key={`ib-r-${r}-${c}`}
            x1={right}
            y1={bottom + innerGap}
            x2={right}
            y2={bottom + innerGap + innerLen}
            stroke={strokeColor}
            strokeWidth={0.45}
          />
        );
      }
    }
  }

  return <g aria-hidden="true">{lines}</g>;
}

export function CardSheetCanvas({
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
  paper,
  layout,
  showCropMarks,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: CardSheetCanvasProps) {
  const palette = THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const layoutSpec = LAYOUT_SPECS[layout];
  const metrics = DENSITY_METRICS[layout];

  const { widthPt, heightPt, marginPt } = paper;
  const gutter = 12;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const innerH = heightPt - marginPt * 2;
  const cardW = (innerW - gutter * (layoutSpec.cols - 1)) / layoutSpec.cols;
  const cardH = (innerH - gutter * (layoutSpec.rows - 1)) / layoutSpec.rows;

  const qrEncoded = useMemo<QrEncodedData | null>(() => {
    const matrix = generateQrMatrix(qrUrl);
    if (!matrix) return null;
    return {
      size: matrix.size,
      runs: extractQrRectRuns(matrix.modules),
    };
  }, [qrUrl]);

  const cleanShopName = clampSingleLine(shopName || 'Your Shop Name', 32);
  const cleanTagline = clampSingleLine(tagline, 46);
  const cleanDiscount = clampSingleLine(discountCode, 22);
  const cleanSocial = clampSingleLine(socialHandle, 30);
  const cleanQrLabel = clampSingleLine(qrLabel, 20);
  const monogram = deriveMonogram(cleanShopName);

  const messageLines = useMemo(
    () => wrapSvgLines(message, metrics.bodyMaxChars, metrics.bodyMaxLines),
    [message, metrics.bodyMaxChars, metrics.bodyMaxLines]
  );

  const cleanCareTitle = clampSingleLine(careTitle || 'Care & Handling', 32);
  const cleanCareFooter = clampSingleLine(careFooter, 44);
  const parsedCareItems = useMemo(() => {
    const rawItems = parseCareSteps(careSteps, metrics.careMaxSteps);
    const maxLinesPerStep = layout === '8-up' ? 1 : 2;
    return rawItems.map((step) =>
      wrapSvgLines(step, metrics.careMaxChars, maxLinesPerStep)
    );
  }, [careSteps, metrics.careMaxChars, metrics.careMaxSteps, layout]);

  const pageCount = cardSides === 'double' ? 2 : 1;
  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  const tilePositions = useMemo(() => {
    const list: Array<{ row: number; col: number; x: number; y: number }> = [];
    for (let r = 0; r < layoutSpec.rows; r++) {
      for (let c = 0; c < layoutSpec.cols; c++) {
        list.push({
          row: r,
          col: c,
          x: innerX + c * (cardW + gutter),
          y: innerY + r * (cardH + gutter),
        });
      }
    }
    return list;
  }, [layoutSpec.rows, layoutSpec.cols, innerX, innerY, cardW, cardH, gutter]);

  const renderFrontCard = (key: string, tx: number, ty: number) => {
    const cx = cardW / 2;
    const isCompact = layout === '8-up';
    const isMedium = layout === '6-up';
    const hasQr = Boolean(qrEncoded);

    // Vertical anchor calculation tuned per layout density and theme ornament
    let headerStartY = metrics.padY;
    const ornamentNodes: React.ReactNode[] = [];

    if (themeId === 'boho-handmade') {
      if (isCompact) {
        ornamentNodes.push(
          <React.Fragment key="corner-bot">
            {renderCornerBotanical(
              cardW,
              metrics.inset,
              metrics.ornamentScale,
              palette.secondaryAccent,
              palette.accentStroke
            )}
          </React.Fragment>
        );
        headerStartY = metrics.padY + 12;
      } else {
        const sprigY = metrics.padY + (isMedium ? 8 : 16);
        ornamentNodes.push(
          <React.Fragment key="top-bot">
            {renderBotanicalSprig(
              cx,
              sprigY,
              metrics.ornamentScale,
              palette.accentStroke,
              palette.secondaryAccent
            )}
          </React.Fragment>
        );
        headerStartY = sprigY + (isMedium ? 16 : 26);
      }
    } else if (themeId === 'modern-luxe') {
      const crestRadius = isCompact ? 9 : isMedium ? 11.5 : 15;
      const crestY = metrics.padY + crestRadius + (isCompact ? 1 : 4);
      ornamentNodes.push(
        <React.Fragment key="monogram">
          {renderMonogramCrest(cx, crestY, crestRadius, monogram, palette)}
        </React.Fragment>
      );
      headerStartY = crestY + crestRadius + (isCompact ? 9 : isMedium ? 12 : 18);
    } else if (themeId === 'pastel-arch') {
      const starRadius = isCompact ? 4.8 : isMedium ? 6.2 : 8.2;
      const starY = metrics.padY + (isCompact ? 5.5 : isMedium ? 8 : 12);
      ornamentNodes.push(
        <React.Fragment key="starburst">
          {renderStarburstCrest(
            cx,
            starY,
            starRadius,
            palette.accentStroke,
            palette.secondaryAccent
          )}
        </React.Fragment>
      );
      headerStartY = starY + (isCompact ? 14.5 : isMedium ? 19 : 26);
    } else {
      // ink-saver: refined minimalist boutique kicker
      const kickerY = metrics.padY + (isCompact ? 6 : 12);
      ornamentNodes.push(
        <text
          key="kicker"
          x={cx}
          y={kickerY}
          fill={palette.mutedFill}
          fontFamily={palette.bodyFont}
          fontSize={metrics.kickerSize}
          fontWeight={400}
          letterSpacing={2.2}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          THANK YOU
        </text>
      );
      headerStartY = kickerY + (isCompact ? 13 : isMedium ? 17 : 24);
    }

    const shopNameY = headerStartY;
    const taglineY = cleanTagline ? shopNameY + metrics.taglineSize + (isCompact ? 4 : 6) : shopNameY;
    const dividerY = taglineY + (isCompact ? 7 : isMedium ? 10 : 14);

    // Bottom footer geometry
    const qrCaptionH = hasQr && cleanQrLabel ? metrics.qrLabelSize + 4 : 0;
    const footerBottomY = cardH - metrics.padY;
    const qrY = footerBottomY - metrics.qrBoxSize - qrCaptionH;
    const qrX = cardW - metrics.padX - metrics.qrBoxSize;

    const footerTopY = hasQr
      ? qrY
      : footerBottomY - (cleanDiscount && cleanSocial ? (isCompact ? 28 : 38) : 18);

    // Center message cleanly in the remaining space between dividerY and footerTopY
    const availableBodyH = Math.max(18, footerTopY - dividerY - (isCompact ? 8 : 14));
    const totalBodyH =
      messageLines.length > 0
        ? (messageLines.length - 1) * metrics.bodyLineHeight + metrics.bodySize
        : 0;
    const bodyStartY =
      dividerY +
      (isCompact ? 6 : 10) +
      Math.max(0, (availableBodyH - totalBodyH) / 2) +
      metrics.bodySize * 0.8;

    return (
      <g key={key} transform={`translate(${tx}, ${ty})`}>
        {renderCardShell(cardW, cardH, metrics.inset, layout, themeId, palette)}
        {ornamentNodes}

        {/* Shop Name */}
        <text
          x={cx}
          y={shopNameY}
          fill={palette.headingFill}
          fontFamily={palette.titleFont}
          fontSize={metrics.titleSize}
          fontWeight={700}
          letterSpacing={themeId === 'modern-luxe' ? 0.7 : 0.2}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          {cleanShopName}
        </text>

        {/* Tagline */}
        {cleanTagline ? (
          <text
            x={cx}
            y={taglineY}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={metrics.taglineSize}
            fontWeight={400}
            letterSpacing={0.4}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            {cleanTagline}
          </text>
        ) : null}

        {/* Restrained hairline accent divider */}
        <line
          x1={cx - (isCompact ? 14 : 20)}
          y1={dividerY}
          x2={cx + (isCompact ? 14 : 20)}
          y2={dividerY}
          stroke={palette.accentStroke}
          strokeWidth={0.65}
        />

        {/* Thank-You Message Lines */}
        {messageLines.map((line, lineIdx) => (
          <text
            key={lineIdx}
            x={cx}
            y={bodyStartY + lineIdx * metrics.bodyLineHeight}
            fill={palette.bodyFill}
            fontFamily={palette.bodyFont}
            fontSize={metrics.bodySize}
            fontWeight={400}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            {line}
          </text>
        ))}

        {/* Footer Zone: Discount Code, Social Handle & Optional Bottom-Right QR */}
        {hasQr && qrEncoded ? (
          <g>
            {/* Subtle top hairline separating footer only on spacious cards */}
            {!isCompact ? (
              <line
                x1={metrics.padX}
                y1={qrY - 8}
                x2={cardW - metrics.padX}
                y2={qrY - 8}
                stroke={palette.innerBorderStroke ?? '#E4E4E7'}
                strokeWidth={0.45}
              />
            ) : null}

            {/* Left column: Discount Code + Social Handle aligned cleanly beside QR */}
            {cleanDiscount ? (
              <g>
                <text
                  x={metrics.padX}
                  y={qrY + (isCompact ? 10 : 14)}
                  fill={palette.mutedFill}
                  fontFamily={palette.bodyFont}
                  fontSize={metrics.codeLabelSize}
                  fontWeight={400}
                  letterSpacing={1.1}
                  textAnchor="start"
                  dominantBaseline="alphabetic"
                >
                  USE CODE
                </text>
                <text
                  x={metrics.padX}
                  y={qrY + (isCompact ? 22 : 28)}
                  fill={palette.codeFill}
                  fontFamily={palette.monoFont}
                  fontSize={metrics.codeSize}
                  fontWeight={700}
                  letterSpacing={0.6}
                  textAnchor="start"
                  dominantBaseline="alphabetic"
                >
                  {cleanDiscount}
                </text>
              </g>
            ) : null}

            {cleanSocial ? (
              <text
                x={metrics.padX}
                y={
                  cleanDiscount
                    ? qrY + metrics.qrBoxSize - (isCompact ? 1 : 4)
                    : qrY + metrics.qrBoxSize / 2 + metrics.socialSize * 0.35
                }
                fill={palette.mutedFill}
                fontFamily={palette.bodyFont}
                fontSize={metrics.socialSize}
                fontWeight={400}
                textAnchor="start"
                dominantBaseline="alphabetic"
              >
                {cleanSocial}
              </text>
            ) : null}

            {/* Bottom-right compact vector QR matrix + short caption */}
            {renderQrBlock(
              qrEncoded,
              qrX,
              qrY,
              metrics.qrBoxSize,
              cleanQrLabel,
              metrics.qrLabelSize,
              palette
            )}
          </g>
        ) : (
          <g>
            {cleanDiscount ? (
              <g>
                <text
                  x={cx}
                  y={footerBottomY - (cleanSocial ? (isCompact ? 24 : 32) : 14)}
                  fill={palette.mutedFill}
                  fontFamily={palette.bodyFont}
                  fontSize={metrics.codeLabelSize}
                  fontWeight={400}
                  letterSpacing={1.2}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  NEXT ORDER CODE
                </text>
                <text
                  x={cx}
                  y={footerBottomY - (cleanSocial ? (isCompact ? 12 : 18) : 2)}
                  fill={palette.codeFill}
                  fontFamily={palette.monoFont}
                  fontSize={metrics.codeSize}
                  fontWeight={700}
                  letterSpacing={0.8}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  {cleanDiscount}
                </text>
              </g>
            ) : null}
            {cleanSocial ? (
              <text
                x={cx}
                y={footerBottomY - 1}
                fill={palette.mutedFill}
                fontFamily={palette.bodyFont}
                fontSize={metrics.socialSize}
                fontWeight={400}
                textAnchor="middle"
                dominantBaseline="alphabetic"
              >
                {cleanSocial}
              </text>
            ) : null}
          </g>
        )}
      </g>
    );
  };

  const renderBackCareCard = (key: string, tx: number, ty: number) => {
    const cx = cardW / 2;
    const isCompact = layout === '8-up';
    const isMedium = layout === '6-up';

    const isPastelArch = themeId === 'pastel-arch';
    const starY = metrics.padY + (isCompact ? 5.5 : isMedium ? 8 : 11);
    const kickerY = isPastelArch
      ? starY + (isCompact ? 10 : isMedium ? 13 : 17)
      : metrics.padY + (isCompact ? 8 : 14);
    const titleY = kickerY + metrics.careTitleSize + (isCompact ? 4 : 6);
    const dividerY = titleY + (isCompact ? 7 : 10);
    const stepStartY = dividerY + (isCompact ? 13 : isMedium ? 16 : 22);
    const stepGap = isCompact ? 4.5 : isMedium ? 6 : 9;
    const footerY = cardH - metrics.padY - 2;
    const numColX = metrics.padX + 2;
    const textColX = metrics.padX + (isCompact ? 16 : 20);

    let cursorY = stepStartY;
    const stepNodes: React.ReactNode[] = [];

    parsedCareItems.forEach((stepLines, stepIdx) => {
      const stepEndY = cursorY + (stepLines.length - 1) * metrics.careLineHeight;
      if (stepEndY > footerY - (cleanCareFooter ? 14 : 4)) {
        return;
      }

      stepNodes.push(
        <g key={`step-${stepIdx}`}>
          <text
            x={numColX}
            y={cursorY}
            fill={palette.accentStroke}
            fontFamily={palette.monoFont}
            fontSize={metrics.careStepSize - 0.6}
            fontWeight={700}
            textAnchor="start"
            dominantBaseline="alphabetic"
          >
            {`0${stepIdx + 1}`}
          </text>
          {stepLines.map((line, lIdx) => (
            <text
              key={lIdx}
              x={textColX}
              y={cursorY + lIdx * metrics.careLineHeight}
              fill={palette.bodyFill}
              fontFamily={palette.bodyFont}
              fontSize={metrics.careStepSize}
              fontWeight={400}
              textAnchor="start"
              dominantBaseline="alphabetic"
            >
              {line}
            </text>
          ))}
        </g>
      );

      cursorY = stepEndY + metrics.careLineHeight + stepGap;
    });

    return (
      <g key={key} transform={`translate(${tx}, ${ty})`}>
        {renderCardShell(cardW, cardH, metrics.inset, layout, themeId, palette)}

        {themeId === 'boho-handmade' ? (
          renderCornerBotanical(
            cardW,
            metrics.inset,
            metrics.ornamentScale * 0.82,
            palette.secondaryAccent,
            palette.accentStroke
          )
        ) : isPastelArch ? (
          renderStarburstCrest(
            cx,
            starY,
            isCompact ? 4.2 : isMedium ? 5.2 : 6.8,
            palette.accentStroke,
            palette.secondaryAccent
          )
        ) : null}

        {/* Subtle shop name kicker */}
        <text
          x={cx}
          y={kickerY}
          fill={palette.mutedFill}
          fontFamily={palette.bodyFont}
          fontSize={metrics.kickerSize}
          fontWeight={400}
          letterSpacing={1.8}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          {cleanShopName.toUpperCase()}
        </text>

        {/* Care Heading */}
        <text
          x={cx}
          y={titleY}
          fill={palette.headingFill}
          fontFamily={palette.titleFont}
          fontSize={metrics.careTitleSize}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="alphabetic"
        >
          {cleanCareTitle}
        </text>

        <line
          x1={cx - (isCompact ? 14 : 20)}
          y1={dividerY}
          x2={cx + (isCompact ? 14 : 20)}
          y2={dividerY}
          stroke={palette.accentStroke}
          strokeWidth={0.65}
        />

        {/* Numbered Care Instructions */}
        {stepNodes}

        {/* Subtle bottom care footer */}
        {cleanCareFooter ? (
          <text
            x={cx}
            y={footerY}
            fill={palette.mutedFill}
            fontFamily={palette.bodyFont}
            fontSize={metrics.careFooterSize}
            fontWeight={400}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            {cleanCareFooter}
          </text>
        ) : null}
      </g>
    );
  };

  const pages: Array<{ pageIndex: number; side: 'front' | 'back'; label: string }> = [
    { pageIndex: 0, side: 'front', label: 'Thank-You Front' },
  ];
  if (cardSides === 'double') {
    pages.push({ pageIndex: 1, side: 'back', label: 'Care Instructions Back' });
  }

  return (
    <>
      {pages.map((page) => (
        <div
          key={`${paper.id}-${layout}-${page.side}`}
          className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_2px_12px_rgba(15,23,42,0.08),0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/5`}
        >
          <svg
            ref={(el) => onRegisterSvg(page.pageIndex, el)}
            xmlns="http://www.w3.org/2000/svg"
            width={widthPt}
            height={heightPt}
            viewBox={`0 0 ${widthPt} ${heightPt}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-auto block"
            role="img"
            aria-label={`${cleanShopName} ${layoutSpec.label} ${page.label} - Page ${page.pageIndex + 1} of ${pageCount}`}
          >
            {/* Full crisp white sheet base */}
            <rect x={0} y={0} width={widthPt} height={heightPt} fill="#FFFFFF" />

            {/* Optional Hairline Vector Crop Marks for Paper Trimmers */}
            {showCropMarks
              ? renderCropMarks(
                  layoutSpec.cols,
                  layoutSpec.rows,
                  innerX,
                  innerY,
                  innerW,
                  innerH,
                  cardW,
                  cardH,
                  gutter
                )
              : null}

            {/* Tiled Multi-Up Card Grid */}
            {tilePositions.map((tile) =>
              page.side === 'front'
                ? renderFrontCard(`f-${tile.row}-${tile.col}`, tile.x, tile.y)
                : renderBackCareCard(`b-${tile.row}-${tile.col}`, tile.x, tile.y)
            )}

            {/* Conditional Free-Theme Centered Sheet Watermark */}
            {showFreeWatermark ? (
              <text
                x={widthPt / 2}
                y={heightPt - 9}
                fill="#999999"
                fontFamily='"Helvetica", Arial, sans-serif'
                fontSize={7.5}
                fontWeight={400}
                letterSpacing={0.4}
                textAnchor="middle"
                dominantBaseline="alphabetic"
              >
                PrintReadyTool.com
              </text>
            ) : null}
          </svg>
        </div>
      ))}
    </>
  );
}
