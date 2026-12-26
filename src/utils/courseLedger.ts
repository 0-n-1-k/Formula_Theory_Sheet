import type { TermConfig } from '../termConfig';
import { CURRENT_TERM_CONFIG } from '../termConfig';

export const CANONICAL_COURSE_ORDER = ['EEE', 'M157', 'M159', 'PHY', 'CSE', 'GEN'] as const;

export interface CourseLedgerMeta {
  code: string;
  displayCode: string;
  fullTitle: string;
  isReference: boolean;
}

const COURSE_LEDGER_LABELS: Readonly<Record<string, { displayCode: string; fullTitle: string }>> = {
  EEE: { displayCode: 'EEE 101', fullTitle: 'Electrical Circuits I' },
  M157: { displayCode: 'MATH 157', fullTitle: 'Calculus I & II' },
  M159: { displayCode: 'MATH 159', fullTitle: 'Complex & Vector Analysis' },
  PHY: { displayCode: 'PHY 121', fullTitle: 'Waves, Optics & Thermodynamics' },
  CSE: { displayCode: 'CSE 109', fullTitle: 'C & C++ Programming' },
  GEN: { displayCode: 'GEN MATH', fullTitle: 'General Math & Constants' },
};

export interface GroupableSectionItem {
  section: {
    id: string;
    course: string;
  };
  visibleCards: ReadonlyArray<{ isLearned: boolean }>;
  learnedInTopic: number;
  sectionHidden: boolean;
}

export interface CourseLedgerGroup<T extends GroupableSectionItem> {
  course: string;
  meta: CourseLedgerMeta;
  items: T[];
  topicCount: number;
  totalVisibleCards: number;
  learnedVisibleCards: number;
  pct: number;
}

export function getCourseLedgerMeta(
  courseCode: string,
  termConfig: TermConfig = CURRENT_TERM_CONFIG
): CourseLedgerMeta {
  const known = COURSE_LEDGER_LABELS[courseCode];
  if (known) {
    return {
      code: courseCode,
      displayCode: known.displayCode,
      fullTitle: known.fullTitle,
      isReference: courseCode === 'GEN',
    };
  }
  const fromTerm = termConfig.courses.find((c) => c.code === courseCode);
  return {
    code: courseCode,
    displayCode: (fromTerm?.badge || courseCode).toUpperCase(),
    fullTitle: fromTerm?.label || `${courseCode} Module`,
    isReference: courseCode === 'GEN',
  };
}

/**
 * Groups visible topic section descriptors by course in canonical course order
 * (`EEE`, `M157`, `M159`, `PHY`, `CSE`, `GEN`), omitting hidden sections and
 * computing per-course visible card mastery stats.
 */
export function groupVisibleSectionsByCourse<T extends GroupableSectionItem>(
  items: ReadonlyArray<T>,
  termConfig: TermConfig = CURRENT_TERM_CONFIG
): CourseLedgerGroup<T>[] {
  const buckets = new Map<string, T[]>();

  for (const item of items) {
    if (item.sectionHidden) continue;
    const code = item.section.course;
    let list = buckets.get(code);
    if (!list) {
      list = [];
      buckets.set(code, list);
    }
    list.push(item);
  }

  // Active term configured courses first, then canonical L1-T1 courses, then
  // dynamic/future-semester courses in encounter order, with GEN always last.
  const orderedCodes: string[] = [];
  for (const cfgCourse of termConfig.courses) {
    if (cfgCourse.code !== 'GEN' && buckets.has(cfgCourse.code) && !orderedCodes.includes(cfgCourse.code)) {
      orderedCodes.push(cfgCourse.code);
    }
  }
  for (const canonical of CANONICAL_COURSE_ORDER) {
    if (canonical !== 'GEN' && buckets.has(canonical) && !orderedCodes.includes(canonical)) {
      orderedCodes.push(canonical);
    }
  }
  for (const extra of buckets.keys()) {
    if (extra !== 'GEN' && !orderedCodes.includes(extra)) {
      orderedCodes.push(extra);
    }
  }
  if (buckets.has('GEN')) {
    orderedCodes.push('GEN');
  }

  return orderedCodes.map((course) => {
    const groupItems = buckets.get(course)!;
    const meta = getCourseLedgerMeta(course, termConfig);
    let totalVisibleCards = 0;
    let learnedVisibleCards = 0;

    for (const entry of groupItems) {
      totalVisibleCards += entry.visibleCards.length;
      if (!meta.isReference) {
        for (const vc of entry.visibleCards) {
          if (vc.isLearned) learnedVisibleCards += 1;
        }
      }
    }

    const pct =
      !meta.isReference && totalVisibleCards > 0
        ? Math.round((learnedVisibleCards / totalVisibleCards) * 100)
        : 0;

    return {
      course,
      meta,
      items: groupItems,
      topicCount: groupItems.length,
      totalVisibleCards,
      learnedVisibleCards,
      pct,
    };
  });
}
