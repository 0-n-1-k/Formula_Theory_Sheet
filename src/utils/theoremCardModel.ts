import type { FormulaCardRecord } from './formulaSearch';

export type CardVariant = 'formula' | 'theorem';

export interface NormalizedFooterPod {
  podClassName: 'fmw-pod' | 'fmu-pod';
  contentClassName: 'fmw' | 'fmu';
  label: string;
  content: string;
}

export interface NormalizedCardPresentation {
  isTheorem: boolean;
  /** Statement text/HTML rendered in the matte theorem statement block above .fmm */
  statementContent: string | null;
  /** Quiet mono eyebrow (e.g. STATEMENT, THEOREM, LAW) when no named inline lead-in is present */
  statementEyebrow: string | null;
  /** Optional named lead-in extracted from plain-text statements (e.g. "Blondel's Theorem:") */
  statementLeadIn: string | null;
  /** Standard formula htmlContent (tables, lists) for non-theorem cards */
  formulaHtmlContent: string | null;
  /** Coherent footer pods for the bottom context strip */
  footerPods: NormalizedFooterPod[];
}

const THEOREM_BADGES = new Set([
  'THEOREM',
  'LAW',
  'DERIVATION',
  'DEFINITION',
  'METHOD',
  'COMPARISON',
  'PROOF',
  'RULE',
  'AXIOM',
  'PRINCIPLE',
]);

const GENERIC_STATEMENT_PREFIX_RE =
  /^(statement|theorem|law|definition|derivation|proof|principle|rule|axiom)\s*:\s*/i;

const NAMED_LEAD_IN_RE = /^([A-Z][^:$<>]{2,56}?)\s*:\s+([\s\S]+)$/;

const CONDITIONS_PREFIX_RE = /^(?:conditions?|assumptions?)\s*:\s*/i;
const APPLICATION_PREFIX_RE = /^(?:exam\s+application|application|when\s+to\s+use|usage)\s*:\s*/i;
const SIGNIFICANCE_PREFIX_RE = /^(?:physical\s+significance|significance)\s*:\s*/i;
const FORMULA_PARAMS_PREFIX_RE = /^(?:parameters?|where)\s*:\s*/i;

export function isTheoremCard(
  card: FormulaCardRecord,
  cardVariant?: CardVariant
): boolean {
  if (cardVariant === 'theorem') return true;
  if (cardVariant === 'formula') return false;
  if (card.statement && card.statement.trim().length > 0) return true;
  if (card.badge && THEOREM_BADGES.has(card.badge.trim().toUpperCase())) {
    return true;
  }
  const key = card.topicId || card.id;
  return /^(?:t-|.*-thm(?:-|$))/i.test(key);
}

function defaultStatementEyebrow(badge?: string): string {
  const clean = badge?.trim().toUpperCase();
  if (clean && THEOREM_BADGES.has(clean)) {
    return clean === 'DERIVATION' ? 'STATEMENT' : clean;
  }
  return 'STATEMENT';
}

function parsePlainStatement(
  raw: string,
  badge?: string
): { eyebrow: string | null; leadIn: string | null; content: string } {
  const trimmed = raw.trim();
  const genericMatch = trimmed.match(GENERIC_STATEMENT_PREFIX_RE);
  if (genericMatch) {
    const prefixWord = genericMatch[1].toUpperCase();
    const rest = trimmed.slice(genericMatch[0].length).trim();
    const eyebrow =
      prefixWord === 'STATEMENT'
        ? defaultStatementEyebrow(badge)
        : prefixWord;
    return {
      eyebrow,
      leadIn: null,
      content: rest || trimmed,
    };
  }

  const namedMatch = trimmed.match(NAMED_LEAD_IN_RE);
  if (namedMatch) {
    return {
      eyebrow: null,
      leadIn: `${namedMatch[1].trim()}:`,
      content: namedMatch[2].trim(),
    };
  }

  return {
    eyebrow: defaultStatementEyebrow(badge),
    leadIn: null,
    content: trimmed,
  };
}

function htmlStartsWithNamedLeadIn(html: string): boolean {
  return /^\s*(?:<p[^>]*>\s*)?<(?:b|strong)\b/i.test(html);
}

function buildTheoremUsePod(rawUse: string): NormalizedFooterPod {
  const trimmed = rawUse.trim();
  if (SIGNIFICANCE_PREFIX_RE.test(trimmed)) {
    return {
      podClassName: 'fmu-pod',
      contentClassName: 'fmu',
      label: 'SIGNIFICANCE',
      content: trimmed.replace(SIGNIFICANCE_PREFIX_RE, '').trim() || trimmed,
    };
  }
  return {
    podClassName: 'fmu-pod',
    contentClassName: 'fmu',
    label: 'APPLICATION',
    content: trimmed.replace(APPLICATION_PREFIX_RE, '').trim() || trimmed,
  };
}

/**
 * Normalizes FormulaCardRecord into a coherent visual model for both Formula
 * and Theorem cards across L1-T1 HTML corpora, L1-T2 JSON corpora, and future
 * cards with explicit `statement` fields.
 */
export function normalizeCardPresentation(
  card: FormulaCardRecord,
  cardVariant?: CardVariant
): NormalizedCardPresentation {
  const theorem = isTheoremCard(card, cardVariant);

  if (!theorem) {
    const footerPods: NormalizedFooterPod[] = [];
    if (card.bodyText && card.bodyText.trim().length > 0) {
      const cleanedParams =
        card.bodyText.trim().replace(FORMULA_PARAMS_PREFIX_RE, '').trim() || card.bodyText;
      footerPods.push({
        podClassName: 'fmw-pod',
        contentClassName: 'fmw',
        label: 'PARAMETERS',
        content: cleanedParams,
      });
    }
    if (card.useText && card.useText.trim().length > 0) {
      const cleanedUse =
        card.useText.trim().replace(APPLICATION_PREFIX_RE, '').trim() || card.useText;
      footerPods.push({
        podClassName: 'fmu-pod',
        contentClassName: 'fmu',
        label: 'APPLICATION',
        content: cleanedUse,
      });
    }
    return {
      isTheorem: false,
      statementContent: null,
      statementEyebrow: null,
      statementLeadIn: null,
      formulaHtmlContent: card.htmlContent || null,
      footerPods,
    };
  }

  // Theorem card: resolve statement source in priority order:
  // 1) explicit card.statement (future schema)
  // 2) card.htmlContent (L1-T1 theorem cards)
  // 3) promote card.bodyText (L1-T2 theorem cards without htmlContent)
  const footerPods: NormalizedFooterPod[] = [];
  let statementContent: string | null = null;
  let statementEyebrow: string | null = null;
  let statementLeadIn: string | null = null;
  let promotedBodyText = false;

  if (card.statement && card.statement.trim().length > 0) {
    const parsed = parsePlainStatement(card.statement, card.badge);
    statementContent = parsed.content;
    statementEyebrow = parsed.eyebrow;
    statementLeadIn = parsed.leadIn;
  } else if (card.htmlContent && card.htmlContent.trim().length > 0) {
    statementContent = card.htmlContent;
    statementEyebrow = htmlStartsWithNamedLeadIn(card.htmlContent)
      ? null
      : defaultStatementEyebrow(card.badge);
    statementLeadIn = null;
  } else if (card.bodyText && card.bodyText.trim().length > 0) {
    const parsed = parsePlainStatement(card.bodyText, card.badge);
    statementContent = parsed.content;
    statementEyebrow = parsed.eyebrow;
    statementLeadIn = parsed.leadIn;
    promotedBodyText = true;
  }

  if (!promotedBodyText && card.bodyText && card.bodyText.trim().length > 0) {
    const cleanedConditions =
      card.bodyText.trim().replace(CONDITIONS_PREFIX_RE, '').trim() || card.bodyText;
    footerPods.push({
      podClassName: 'fmw-pod',
      contentClassName: 'fmw',
      label: 'CONDITIONS',
      content: cleanedConditions,
    });
  }

  if (card.useText && card.useText.trim().length > 0) {
    footerPods.push(buildTheoremUsePod(card.useText));
  }

  return {
    isTheorem: true,
    statementContent,
    statementEyebrow,
    statementLeadIn,
    formulaHtmlContent: null,
    footerPods,
  };
}
