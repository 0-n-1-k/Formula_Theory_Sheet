import type { TopicSectionRecord } from './contentParser';
import type { TermConfig } from '../termConfig';

/**
 * Shape of one per-course JSON file (for example `src/data/l1t2/eee105.json`).
 * Sections and cards match `TopicSectionRecord` / `FormulaCardRecord` directly,
 * so no HTML parsing is needed for future terms.
 */
export interface CourseCorpusPayload {
  /** Course code, e.g. 'EEE105'. Must match a code in the term's `courses` list. */
  course: string;
  fm?: TopicSectionRecord[];
  thm?: TopicSectionRecord[];
  gen?: TopicSectionRecord[];
}

export type CourseCorpusModule = CourseCorpusPayload | { default: CourseCorpusPayload };

export interface CourseCorpusLoader {
  id: string;
  load: () => Promise<CourseCorpusModule>;
}

export interface LoadedTermCorpus {
  fm: TopicSectionRecord[];
  thm: TopicSectionRecord[];
  gen: TopicSectionRecord[];
  errors: string[];
}

export const EMPTY_TERM_CORPUS: LoadedTermCorpus = Object.freeze({
  fm: [],
  thm: [],
  gen: [],
  errors: [],
}) as LoadedTermCorpus;

function unwrapCourseCorpusModule(mod: unknown): CourseCorpusPayload | null {
  if (!mod || typeof mod !== 'object') return null;
  if ('default' in mod) {
    const inner = (mod as { default?: unknown }).default;
    if (inner && typeof inner === 'object') {
      return inner as CourseCorpusPayload;
    }
    return null;
  }
  return mod as CourseCorpusPayload;
}

function normalizeSections(
  raw: unknown,
  fallbackCourse: string,
  forceCourse: boolean
): TopicSectionRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: TopicSectionRecord[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const sec = entry as Partial<TopicSectionRecord>;
    if (typeof sec.id !== 'string' || sec.id.length === 0 || !Array.isArray(sec.cards)) {
      continue;
    }
    const course = forceCourse ? fallbackCourse : sec.course || fallbackCourse;
    out.push({
      ...(sec as TopicSectionRecord),
      course,
      title: typeof sec.title === 'string' ? sec.title : sec.id,
      isOpenByDefault: Boolean(sec.isOpenByDefault),
      cards: sec.cards.map((card) => ({ ...card, course, topicId: sec.id as string })),
    });
  }
  return out;
}

/**
 * Loads every per-course JSON file declared by a lazy term, in parallel.
 * A failing file is reported in `errors` and never blocks the other courses.
 */
export async function loadCourseCorpora(
  loaders: ReadonlyArray<CourseCorpusLoader>
): Promise<LoadedTermCorpus> {
  const settled = await Promise.allSettled(loaders.map((l) => l.load()));
  const result: LoadedTermCorpus = { fm: [], thm: [], gen: [], errors: [] };
  settled.forEach((outcome, idx) => {
    const id = loaders[idx].id;
    if (outcome.status === 'rejected') {
      const reason = outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason);
      result.errors.push(`Course data (${id}): ${reason}`);
      return;
    }
    const payload = unwrapCourseCorpusModule(outcome.value);
    if (!payload || typeof payload.course !== 'string' || payload.course.length === 0) {
      result.errors.push(`Course data (${id}): missing "course" code`);
      return;
    }
    // GEN sections always keep the shared 'GEN' course code.
    result.fm.push(...normalizeSections(payload.fm, payload.course, true));
    result.thm.push(...normalizeSections(payload.thm, payload.course, true));
    result.gen.push(...normalizeSections(payload.gen, 'GEN', true));
  });
  return result;
}

/** Whether a term declares per-course lazy JSON data instead of the bundled HTML corpus. */
export function isLazyJsonTerm(termConfig: TermConfig): boolean {
  return termConfig.corpus?.kind === 'lazy-json';
}

export async function loadTermCorpus(termConfig: TermConfig): Promise<LoadedTermCorpus> {
  if (termConfig.corpus?.kind !== 'lazy-json') return EMPTY_TERM_CORPUS;
  const loaders = await termConfig.corpus.loadCourseLoaders();
  return loadCourseCorpora(loaders);
}
