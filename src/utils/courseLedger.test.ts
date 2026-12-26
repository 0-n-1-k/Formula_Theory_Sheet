import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCourseLedgerMeta,
  groupVisibleSectionsByCourse,
  type GroupableSectionItem,
} from './courseLedger';
import { TERM_REGISTRY } from '../termConfig';

function makeItem(
  id: string,
  course: string,
  learnedFlags: boolean[],
  sectionHidden = false
): GroupableSectionItem {
  return {
    section: { id, course },
    visibleCards: learnedFlags.map((isLearned) => ({ isLearned })),
    learnedInTopic: learnedFlags.filter(Boolean).length,
    sectionHidden,
  };
}

test('groupVisibleSectionsByCourse orders visible courses canonically and omits hidden sections', () => {
  const input = [
    makeItem('gen-1', 'GEN', [false, false]),
    makeItem('phy-1', 'PHY', [true, false]),
    makeItem('eee-hidden', 'EEE', [], true),
    makeItem('eee-1', 'EEE', [true, true, false]),
    makeItem('m159-1', 'M159', [false]),
    makeItem('cse-1', 'CSE', [true]),
    makeItem('m157-1', 'M157', [false, true]),
    makeItem('eee-2', 'EEE', [false, false]),
  ];

  const groups = groupVisibleSectionsByCourse(input);
  assert.deepEqual(
    groups.map((g) => g.course),
    ['EEE', 'M157', 'M159', 'PHY', 'CSE', 'GEN']
  );

  const eee = groups[0];
  assert.equal(eee.topicCount, 2);
  assert.equal(eee.totalVisibleCards, 5);
  assert.equal(eee.learnedVisibleCards, 2);
  assert.equal(eee.pct, 40);
  assert.equal(eee.meta.displayCode, 'EEE 101');
  assert.equal(eee.meta.fullTitle, 'Electrical Circuits I');

  const gen = groups[5];
  assert.equal(gen.meta.isReference, true);
  assert.equal(gen.meta.displayCode, 'GEN MATH');
  assert.equal(gen.totalVisibleCards, 2);
  assert.equal(gen.learnedVisibleCards, 0);
  assert.equal(gen.pct, 0);
});

test('groupVisibleSectionsByCourse omits empty courses and returns single group when filtered', () => {
  const input = [
    makeItem('eee-1', 'EEE', [true, false], false),
    makeItem('phy-1', 'PHY', [false], true),
  ];

  const groups = groupVisibleSectionsByCourse(input);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].course, 'EEE');
  assert.equal(groups[0].pct, 50);
});

test('getCourseLedgerMeta provides fallback for future term courses', () => {
  const meta = getCourseLedgerMeta('EEE201');
  assert.equal(meta.displayCode, 'EEE201');
  assert.equal(meta.isReference, false);
});

test('groupVisibleSectionsByCourse places GEN after dynamic future-semester courses', () => {
  const input = [
    makeItem('gen-1', 'GEN', [false]),
    makeItem('hum-1', 'HUM', [false]),
    makeItem('eee105-1', 'EEE105', [true]),
    makeItem('math257-1', 'MATH257', [false]),
  ];

  const groups = groupVisibleSectionsByCourse(input);
  assert.deepEqual(
    groups.map((g) => g.course),
    ['HUM', 'EEE105', 'MATH257', 'GEN']
  );
});

test('groupVisibleSectionsByCourse follows L1-T2 configured course order with GEN last', () => {
  const input = [
    makeItem('gen-1', 'GEN', [false]),
    makeItem('chem101-1', 'CHEM101', [true, false]),
    makeItem('math257-1', 'MATH257', [false, true]),
    makeItem('eee105-1', 'EEE105', [true]),
  ];

  const groups = groupVisibleSectionsByCourse(input, TERM_REGISTRY.l1t2);
  assert.deepEqual(
    groups.map((g) => g.course),
    ['EEE105', 'MATH257', 'CHEM101', 'GEN']
  );
  assert.equal(groups[0].meta.displayCode, 'EEE 105');
  assert.equal(groups[0].meta.fullTitle, 'Electrical Circuits II');
  assert.equal(groups[1].meta.displayCode, 'MATH 257');
  assert.equal(groups[1].meta.fullTitle, 'Ordinary & Partial Differential Equations');
  assert.equal(groups[2].meta.displayCode, 'CHEM 101');
  assert.equal(groups[2].meta.fullTitle, 'Chemistry I');
});
