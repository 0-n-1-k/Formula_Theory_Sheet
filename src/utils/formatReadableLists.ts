const ROMAN_SEQUENCE = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'] as const;

interface Span {
  start: number;
  end: number;
  protected: boolean;
}

/**
 * Splits text into protected (LaTeX math / HTML tags) and plain-prose spans
 * so inline list detection never splits inside `$...$` or `$$...$$`.
 */
function findProtectedRanges(input: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    // Display math $$...$$
    if (input[i] === '$' && input[i + 1] === '$') {
      const close = input.indexOf('$$', i + 2);
      if (close !== -1) {
        ranges.push({ start: i, end: close + 2 });
        i = close + 2;
        continue;
      }
    }
    // Inline math $...$ (ignoring escaped \$)
    if (input[i] === '$' && (i === 0 || input[i - 1] !== '\\')) {
      let j = i + 1;
      while (j < len) {
        if (input[j] === '$' && input[j - 1] !== '\\') {
          ranges.push({ start: i, end: j + 1 });
          i = j + 1;
          break;
        }
        j += 1;
      }
      if (j < len) continue;
    }
    // HTML tag <...>
    if (input[i] === '<') {
      const close = input.indexOf('>', i + 1);
      if (close !== -1) {
        ranges.push({ start: i, end: close + 1 });
        i = close + 1;
        continue;
      }
    }
    i += 1;
  }

  return ranges;
}

function isInsideProtected(pos: number, ranges: ReadonlyArray<{ start: number; end: number }>): boolean {
  for (const r of ranges) {
    if (pos >= r.start && pos < r.end) return true;
    if (r.start > pos) break;
  }
  return false;
}

interface MarkerMatch {
  index: number;
  endIndex: number;
  ordinal: number;
}

function collectSequentialMarkers(
  input: string,
  protectedRanges: ReadonlyArray<{ start: number; end: number }>,
  kind: 'paren-num' | 'paren-roman' | 'right-paren-num'
): MarkerMatch[] {
  const regex =
    kind === 'paren-num'
      ? /(?:^|[\s;:,—–-])\((\d{1,2})\)\s+/g
      : kind === 'paren-roman'
        ? /(?:^|[\s;:,—–-])\((i|ii|iii|iv|v|vi|vii|viii|ix|x)\)\s+/g
        : /(?:^|[\s;:])(\d{1,2})\)\s+/g;

  const matches: MarkerMatch[] = [];
  let expected = 1;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(input)) !== null) {
    const full = m[0];
    const token = m[1];
    // Anchor at the actual '(' or digit, excluding leading whitespace/punctuation
    const offsetInFull = kind === 'right-paren-num' ? full.indexOf(token) : full.indexOf('(');
    const markerStart = m.index + Math.max(0, offsetInFull);
    if (isInsideProtected(markerStart, protectedRanges)) continue;

    const ordinal =
      kind === 'paren-roman'
        ? ROMAN_SEQUENCE.indexOf(token as (typeof ROMAN_SEQUENCE)[number]) + 1
        : Number.parseInt(token, 10);

    if (ordinal === expected) {
      matches.push({
        index: markerStart,
        endIndex: m.index + full.length,
        ordinal,
      });
      expected += 1;
    }
  }

  return matches.length >= 2 ? matches : [];
}

function cleanListItemText(raw: string, isLast: boolean): string {
  let text = raw.trim();
  if (!isLast) {
    text = text.replace(/[,;]\s*(?:and|or)?\s*$/i, '').trim();
  }
  // Highlight short named lead-in prefix (outside math) like "Boyle-van't Hoff law:"
  if (!/^<(?:b|strong)\b/i.test(text) && !text.startsWith('$')) {
    const leadMatch = text.match(/^([A-Z][^:$<>]{2,48}?)\s*:\s+([\s\S]+)$/);
    if (leadMatch) {
      return `<strong class="fm-reader-item-lead">${leadMatch[1].trim()}:</strong> ${leadMatch[2].trim()}`;
    }
  }
  return text;
}

/**
 * Converts inline sequential enumerations such as `(1) ... (2) ...`,
 * `(i) ... (ii) ...`, or `1) ... 2) ...` (strictly outside LaTeX `$...$` math)
 * into structured `<ol class="fm-reader-list">` markup for the Focus Reader Modal.
 */
export function formatReadableLists(input: string): string {
  if (!input || input.trim().length === 0) return input;
  // Leave strings that already contain structured HTML lists untouched
  if (/<(?:ol|ul)\b/i.test(input)) return input;

  const protectedRanges = findProtectedRanges(input);

  const parenNums = collectSequentialMarkers(input, protectedRanges, 'paren-num');
  const parenRomans =
    parenNums.length === 0
      ? collectSequentialMarkers(input, protectedRanges, 'paren-roman')
      : [];
  const rightParenNums =
    parenNums.length === 0 && parenRomans.length === 0
      ? collectSequentialMarkers(input, protectedRanges, 'right-paren-num')
      : [];

  const chosen =
    parenNums.length >= 2
      ? { markers: parenNums, listType: null as string | null }
      : parenRomans.length >= 2
        ? { markers: parenRomans, listType: 'i' }
        : rightParenNums.length >= 2
          ? { markers: rightParenNums, listType: null as string | null }
          : null;

  if (!chosen) return input;

  const { markers, listType } = chosen;
  const intro = input.slice(0, markers[0].index).trim();
  const items: string[] = [];

  for (let i = 0; i < markers.length; i++) {
    const start = markers[i].endIndex;
    const end = i + 1 < markers.length ? markers[i + 1].index : input.length;
    const rawItem = input.slice(start, end);
    const cleaned = cleanListItemText(rawItem, i === markers.length - 1);
    if (cleaned.length > 0) {
      items.push(`<li>${cleaned}</li>`);
    }
  }

  if (items.length < 2) return input;

  const listOpen = listType
    ? `<ol class="fm-reader-list" type="${listType}">`
    : '<ol class="fm-reader-list">';
  const introHtml = intro.length > 0 ? `<p class="fm-reader-intro">${intro}</p>` : '';

  return `${introHtml}${listOpen}${items.join('')}</ol>`;
}

export type { Span };
