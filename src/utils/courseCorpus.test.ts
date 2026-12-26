import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadCourseCorpora,
  type CourseCorpusLoader,
  type CourseCorpusPayload,
} from './courseCorpus.ts';
import type { FormulaCardRecord } from './formulaSearch.ts';

function makeCard(id: string, latex: string): FormulaCardRecord {
  return {
    id,
    course: 'EEE105',
    topicId: 'eee105-ac',
    topicTitle: 'Sinusoidal Steady-State',
    title: 'Impedance',
    keywords: 'impedance reactance phasor',
    rawLatex: latex,
    bodyText: 'Impedance formula',
  };
}

test('loadCourseCorpora handles both default-exported JSON modules and direct payloads without mutating IDs or LaTeX', async () => {
  const rawLatexA = 'Z(\\omega) = R + j\\left(\\omega L - \\frac{1}{\\omega C}\\right)';
  const rawLatexB = '\\Delta G^{\\circ} = -nFE^{\\circ}_{\\text{cell}}';

  const payloadDirect: CourseCorpusPayload = {
    course: 'EEE105',
    fm: [
      {
        id: 'eee105-ac',
        course: 'EEE105',
        title: 'AC Steady-State',
        isOpenByDefault: true,
        cards: [makeCard('eee105-ac:0', rawLatexA)],
      },
    ],
  };

  const payloadWrapped: CourseCorpusPayload = {
    course: 'CHEM101',
    thm: [
      {
        id: 'chem101-electro',
        course: 'CHEM101',
        title: 'Electrochemistry',
        isOpenByDefault: false,
        cards: [makeCard('chem101-electro:0', rawLatexB)],
      },
    ],
  };

  const loaders: CourseCorpusLoader[] = [
    { id: 'eee105', load: async () => payloadDirect },
    { id: 'chem101', load: async () => ({ default: payloadWrapped }) },
  ];

  const loaded = await loadCourseCorpora(loaders);
  assert.deepEqual(loaded.errors, []);
  assert.equal(loaded.fm.length, 1);
  assert.equal(loaded.thm.length, 1);
  assert.equal(loaded.fm[0].cards[0].id, 'eee105-ac:0');
  assert.equal(loaded.fm[0].cards[0].rawLatex, rawLatexA);
  assert.equal(loaded.thm[0].course, 'CHEM101');
  assert.equal(loaded.thm[0].cards[0].id, 'chem101-electro:0');
  assert.equal(loaded.thm[0].cards[0].rawLatex, rawLatexB);
});

test('loadCourseCorpora isolates failing loaders without blocking valid course payloads', async () => {
  const loaders: CourseCorpusLoader[] = [
    {
      id: 'broken',
      load: async () => {
        throw new Error('Chunk fetch failed');
      },
    },
    {
      id: 'eee105',
      load: async () => ({
        default: {
          course: 'EEE105',
          fm: [
            {
              id: 'eee105-phasors',
              course: 'EEE105',
              title: 'Phasors',
              isOpenByDefault: false,
              cards: [makeCard('eee105-phasors:0', '\\mathbf{V} = V_m\\angle\\phi')],
            },
          ],
        },
      }),
    },
  ];

  const loaded = await loadCourseCorpora(loaders);
  assert.equal(loaded.fm.length, 1);
  assert.equal(loaded.errors.length, 1);
  assert.match(loaded.errors[0], /Course data \(broken\): Chunk fetch failed/);
});
