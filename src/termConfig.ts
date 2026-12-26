import type { CourseCorpusLoader } from './utils/courseCorpus';

export type TermId = 'l1t1' | 'l1t2' | 'l2t1' | 'l2t2';

/**
 * How a term supplies its formula corpus.
 * - `html`: the bundled L1-T1 `content-*.html` files (default when omitted).
 * - `lazy-json`: per-course JSON files, resolved by dynamic import only when
 *   the term is the active one.
 */
export type TermCorpusConfig =
  | { kind: 'html' }
  | {
      kind: 'lazy-json';
      loadCourseLoaders: () => Promise<ReadonlyArray<CourseCorpusLoader>>;
    };

export interface TermCourseConfig {
  code: string;
  badge: string;
  label: string;
}

export interface TermConfig {
  termId: TermId;
  shortCode: string;
  compactCode: string;
  emblemText: string;
  brandTitle: string;
  brandSubtitle: string;
  archiveLabel: string;
  deployedUrl?: string;
  /** Whether this term can be selected in-app at runtime. */
  isAvailable?: boolean;
  courses: ReadonlyArray<TermCourseConfig>;
  corpus?: TermCorpusConfig;
  /** Practice course tab selected first; defaults to the first course with practice modules. */
  defaultPracticeCourse?: string;
  /** Default quick search shortcuts tailored to this term's syllabus. */
  quickShortcuts?: ReadonlyArray<string>;
  /** Default finals date (`YYYY-MM-DD`) or `''` if unset for this term. */
  defaultExamDate?: string;
}

export const ACTIVE_TERM_ID: TermId = 'l1t1';

export const TERM_REGISTRY: Readonly<Record<TermId, TermConfig>> = {
  l1t1: {
    termId: 'l1t1',
    shortCode: 'L-1 // T-1',
    compactCode: 'L1 · T1',
    emblemText: 'L1 · T1',
    brandTitle: 'BUET L-1/T-1 EEE — Formula & Theorem Sheet',
    brandSubtitle: 'EEE 101 · MATH 157 · MATH 159 · PHY 121/165 · CSE 109',
    archiveLabel: 'Level 1 · Term 1 (EEE 101, MATH 157/159, PHY 121, CSE 109)',
    isAvailable: true,
    defaultPracticeCourse: 'M159',
    quickShortcuts: ['cif', 'divergence theorem', 'thevenin', 'mvt', 'shm', 'leibnitz'],
    defaultExamDate: '2026-11-15',
    courses: [
      { code: 'EEE', badge: 'EEE 101', label: 'Circuits I' },
      { code: 'M157', badge: 'MATH 157', label: 'Calculus I & II' },
      { code: 'M159', badge: 'MATH 159', label: 'Complex & Vectors' },
      { code: 'PHY', badge: 'PHY 121', label: 'Waves, Optics & Thermo' },
      { code: 'CSE', badge: 'CSE 109', label: 'C / C++ Prog.' },
      { code: 'GEN', badge: 'GEN', label: 'Math & Constants' },
    ],
  },
  l1t2: {
    termId: 'l1t2',
    shortCode: 'L-1 // T-2',
    compactCode: 'L1 · T2',
    emblemText: 'L1 · T2',
    brandTitle: 'BUET L-1/T-2 EEE — Formula & Theorem Sheet',
    brandSubtitle: 'EEE 105 · MATH 257 · PHY 165 · CHEM 101 · HUM 277',
    archiveLabel: 'Level 1 · Term 2 (EEE 105, MATH 257, PHY 165, CHEM 101, HUM 277)',
    isAvailable: true,
    quickShortcuts: ['phasor', 'resonance', 'three-phase', 'laplace', 'gibbs', 'nernst'],
    defaultExamDate: '',
    courses: [
      { code: 'EEE105', badge: 'EEE 105', label: 'Electrical Circuits II' },
      { code: 'MATH257', badge: 'MATH 257', label: 'Ordinary & Partial Differential Equations' },
      { code: 'PHY165', badge: 'PHY 165', label: 'Electricity, Magnetism & Modern Physics' },
      { code: 'CHEM101', badge: 'CHEM 101', label: 'Chemistry I' },
      { code: 'HUM277', badge: 'HUM 277', label: 'Fundamentals of Economics' },
      { code: 'GEN', badge: 'GEN', label: 'Math & Constants' },
    ],
    corpus: {
      kind: 'lazy-json',
      loadCourseLoaders: () => import('./data/l1t2').then((m) => m.L1T2_COURSE_LOADERS),
    },
  },
  l2t1: {
    termId: 'l2t1',
    shortCode: 'L-2 // T-1',
    compactCode: 'L2 · T1',
    emblemText: 'L2 · T1',
    brandTitle: 'BUET L-2/T-1 EEE — Formula & Theorem Sheet',
    brandSubtitle: 'EEE 201 · EEE 203 · EEE 205 · MATH 257 · GEN',
    archiveLabel: 'Level 2 · Term 1 (EEE 201, EEE 203, EEE 205, MATH 257)',
    courses: [
      { code: 'EEE201', badge: 'EEE 201', label: 'Electronic Circuits I' },
      { code: 'EEE203', badge: 'EEE 203', label: 'Energy Conversion I' },
      { code: 'EEE205', badge: 'EEE 205', label: 'Signals & Linear Systems' },
      { code: 'MATH257', badge: 'MATH 257', label: 'PDE & Fourier / Laplace' },
      { code: 'GEN', badge: 'GEN', label: 'Math & Constants' },
    ],
  },
  l2t2: {
    termId: 'l2t2',
    shortCode: 'L-2 // T-2',
    compactCode: 'L2 · T2',
    emblemText: 'L2 · T2',
    brandTitle: 'BUET L-2/T-2 EEE — Formula & Theorem Sheet',
    brandSubtitle: 'EEE 207 · EEE 209 · EEE 211 · MATH 259 · GEN',
    archiveLabel: 'Level 2 · Term 2 (EEE 207, EEE 209, EEE 211, MATH 259)',
    courses: [
      { code: 'EEE207', badge: 'EEE 207', label: 'Electronic Circuits II' },
      { code: 'EEE209', badge: 'EEE 209', label: 'Energy Conversion II' },
      { code: 'EEE211', badge: 'EEE 211', label: 'Continuous Signals' },
      { code: 'MATH259', badge: 'MATH 259', label: 'Probability & Statistics' },
      { code: 'GEN', badge: 'GEN', label: 'Math & Constants' },
    ],
  },
};

export const CURRENT_TERM_CONFIG: TermConfig = TERM_REGISTRY[ACTIVE_TERM_ID];

export const ACTIVE_TERM_STORAGE_KEY = 'buet_eee_active_term_id';

export function isSelectableTermId(value: unknown): value is TermId {
  if (typeof value !== 'string') return false;
  const candidate = TERM_REGISTRY[value as TermId];
  return Boolean(candidate && candidate.isAvailable);
}

export function resolveInitialTermId(): TermId {
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlTerm = params.get('term')?.trim().toLowerCase();
      if (isSelectableTermId(urlTerm)) {
        return urlTerm;
      }
    } catch {
      // Ignore malformed search params
    }
    try {
      const stored = window.localStorage.getItem(ACTIVE_TERM_STORAGE_KEY)?.trim().toLowerCase();
      if (isSelectableTermId(stored)) {
        return stored;
      }
    } catch {
      // Ignore restricted storage access
    }
  }
  return ACTIVE_TERM_ID;
}

export function formatCompactTermCode(shortCode: string): string {
  return shortCode.replace(/L-(\d+)\s*\/\/\s*T-(\d+)/i, 'L$1 · T$2');
}

export function buildEffectiveCoursePills(
  termConfig: TermConfig = CURRENT_TERM_CONFIG,
  discoveredCourseCodes: Iterable<string> = []
): ReadonlyArray<TermCourseConfig> {
  const configuredWithoutGen = termConfig.courses.filter((c) => c.code !== 'GEN');
  const genEntry = termConfig.courses.find((c) => c.code === 'GEN') || {
    code: 'GEN',
    badge: 'GEN',
    label: 'Math & Constants',
  };

  const knownCodes = new Set<string>(['ALL', 'GEN', ...configuredWithoutGen.map((c) => c.code)]);
  const autoDiscovered: TermCourseConfig[] = [];

  for (const rawCode of discoveredCourseCodes) {
    const code = (rawCode || '').trim();
    if (!code || knownCodes.has(code)) continue;
    knownCodes.add(code);
    autoDiscovered.push({
      code,
      badge: code,
      label: `${code} Module`,
    });
  }

  return [
    { code: 'ALL', badge: 'ALL', label: 'All Courses' },
    ...configuredWithoutGen,
    ...autoDiscovered,
    genEntry,
  ];
}

export function buildTermMetaDescription(termConfig: TermConfig = CURRENT_TERM_CONFIG): string {
  const termCode = termConfig.shortCode.replace(/\s*\/\/\s*/g, '/');
  return `BUET ${termCode} EEE formula, theorem, and code reference sheet.`.slice(0, 60);
}

export function syncDocumentMetaForTerm(
  termConfig: TermConfig = CURRENT_TERM_CONFIG,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): void {
  if (!doc) return;
  doc.title = termConfig.brandTitle;
  const desc = buildTermMetaDescription(termConfig);

  const setMeta = (selector: string, content: string) => {
    const el = doc.querySelector<HTMLMetaElement>(selector);
    if (el) {
      el.setAttribute('content', content);
    }
  };

  setMeta('meta[name="description"]', desc);
  setMeta('meta[property="og:title"]', termConfig.brandTitle);
  setMeta('meta[property="og:description"]', desc);
  setMeta('meta[name="twitter:title"]', termConfig.brandTitle);
  setMeta('meta[name="twitter:description"]', desc);
}

