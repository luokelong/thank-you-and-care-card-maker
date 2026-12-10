export interface ShopPreset {
  id: string;
  label: string;
  shopName: string;
  tagline: string;
  message: string;
  discountCode: string;
  socialHandle: string;
  qrUrl: string;
  qrLabel: string;
  careTitle: string;
  careSteps: string;
  careFooter: string;
}

export const SHOP_PRESETS: ShopPreset[] = [
  {
    id: 'handmade-goods',
    label: 'Handmade Goods',
    shopName: 'Willow & Loom Studio',
    tagline: 'Small-Batch Linen & Ceramic Goods',
    message:
      'Thank you for supporting our independent studio. Every piece is crafted by hand and packed with care. Enjoy 15% off your next order.',
    discountCode: 'THANKYOU15',
    socialHandle: '@willowandloom',
    qrUrl: 'https://willowandloom.shop',
    qrLabel: 'Scan to Shop',
    careTitle: 'Care & Handling',
    careSteps:
      'Hand wash gently in cool water with mild soap.\nAir dry flat away from direct sunlight.\nAvoid abrasive scrubbers to preserve the finish.\nDesigned for everyday use and lasting patina.',
    careFooter: 'Questions? hello@willowandloom.shop',
  },
  {
    id: 'candles-apothecary',
    label: 'Candles & Wax',
    shopName: 'Cedar & Wax Co.',
    tagline: 'Hand-Poured Botanical Soy Candles',
    message:
      'We are so grateful for your order. Each candle is poured in small batches with 100% soy wax and pure botanical oils. Take 10% off your next refill.',
    discountCode: 'GLOW10',
    socialHandle: '@cedarandwax',
    qrUrl: 'https://cedarandwax.co',
    qrLabel: 'Reorder & Care',
    careTitle: 'Candle Burn Care',
    careSteps:
      'Trim cotton wick to 1/4 inch before every lighting.\nBurn for 2–3 hours on the first light to prevent tunneling.\nNever burn for more than 4 hours at a time.\nKeep away from drafts, children, and pets.',
    careFooter: 'Refill program · cedarandwax.co',
  },
  {
    id: 'artisan-jewelry',
    label: 'Artisan Jewelry',
    shopName: 'Lumen Atelier',
    tagline: 'Handcrafted Demi-Fine Jewelry',
    message:
      'Thank you for choosing a piece made to be worn and cherished. Share your look by tagging us and enjoy 15% off your next treasure.',
    discountCode: 'LUMEN15',
    socialHandle: '@lumenatelier',
    qrUrl: 'https://lumenatelier.com',
    qrLabel: 'Shop New Drops',
    careTitle: 'Jewelry Care Guide',
    careSteps:
      'Remove before swimming, showering, or workouts.\nApply lotions and perfumes prior to wearing.\nPolish gently with a dry microfiber cloth.\nStore flat in the included pouch when not worn.',
    careFooter: 'Care support · care@lumenatelier.com',
  },
];

/**
 * Deterministic word-wrapping helper for pure SVG <text> rendering.
 * Preserves explicit line breaks and prevents overflow beyond maxLines.
 */
export function wrapSvgLines(
  text: string,
  maxCharsPerLine: number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized || maxLines <= 0) return [];

  const paragraphs = normalized.split('\n');
  const lines: string[] = [];

  for (const rawParagraph of paragraphs) {
    const paragraph = rawParagraph.trim();
    if (!paragraph) continue;

    const words = paragraph.split(/\s+/);
    let current = '';

    for (const word of words) {
      if (!current) {
        if (word.length <= maxCharsPerLine) {
          current = word;
        } else {
          current = word.slice(0, Math.max(1, maxCharsPerLine - 1)) + '…';
        }
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        if (lines.length === maxLines) {
          return finalizeTruncatedLines(lines, maxCharsPerLine);
        }
        current =
          word.length <= maxCharsPerLine
            ? word
            : word.slice(0, Math.max(1, maxCharsPerLine - 1)) + '…';
      }
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        return finalizeTruncatedLines(lines, maxCharsPerLine);
      }
    }
  }

  return lines.slice(0, maxLines);
}

function finalizeTruncatedLines(lines: string[], maxCharsPerLine: number): string[] {
  const result = lines.slice();
  const lastIdx = result.length - 1;
  if (lastIdx >= 0 && !result[lastIdx].endsWith('…')) {
    const trimmed = result[lastIdx].trimEnd();
    if (trimmed.length >= maxCharsPerLine) {
      result[lastIdx] = `${trimmed.slice(0, Math.max(1, maxCharsPerLine - 1)).trimEnd()}…`;
    }
  }
  return result;
}

/**
 * Parse newline-separated care steps into crisp bullet items for Page 2.
 */
export function parseCareSteps(rawSteps: string, maxSteps: number): string[] {
  const lines = rawSteps
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^[\s•\-*]+/, '').trim())
    .filter(Boolean);
  return lines.slice(0, maxSteps);
}

/**
 * Clamp single-line SVG copy gracefully with ellipsis.
 */
export function clampSingleLine(text: string, maxChars: number): string {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

/**
 * Derive a refined 1-2 character monogram from the shop name for the Modern Luxe theme.
 */
export function deriveMonogram(shopName: string): string {
  const cleaned = shopName
    .replace(/&/g, ' ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  if (!cleaned) return 'TY';

  const stopWords = new Set(['the', 'and', 'co', 'studio', 'shop', 'inc', 'llc']);
  const words = cleaned.split(/\s+/).filter(Boolean);
  const significant = words.filter((w) => !stopWords.has(w.toLowerCase()));
  const pool = significant.length >= 2 ? significant : words;

  if (pool.length >= 2) {
    return `${pool[0][0]}${pool[1][0]}`.toUpperCase();
  }
  return pool[0].slice(0, 2).toUpperCase();
}
