import test from 'node:test';
import assert from 'node:assert/strict';
import type { FormulaCardRecord } from './formulaSearch.ts';
import { isTheoremCard, normalizeCardPresentation } from './theoremCardModel.ts';

function makeCard(overrides: Partial<FormulaCardRecord>): FormulaCardRecord {
  return {
    id: 'eee105-01-01',
    course: 'EEE105',
    topicId: 'eee105-01',
    topicTitle: 'Three-Phase Circuits',
    title: 'Sample Card',
    keywords: 'sample',
    rawLatex: 'P = VI\\cos\\theta',
    bodyText: 'V is RMS voltage, I is RMS current.',
    useText: 'Use for average AC power.',
    ...overrides,
  };
}

test('Formula cards keep PARAMETERS / APPLICATION pods and standard htmlContent', () => {
  const card = makeCard({ htmlContent: '<p>Reference table</p>' });
  assert.equal(isTheoremCard(card), false);

  const model = normalizeCardPresentation(card);
  assert.equal(model.isTheorem, false);
  assert.equal(model.statementContent, null);
  assert.equal(model.formulaHtmlContent, '<p>Reference table</p>');
  assert.deepEqual(
    model.footerPods.map((p) => p.label),
    ['PARAMETERS', 'APPLICATION']
  );
});

test('L1-T2 theorem card promotes bodyText to statement and deduplicates prefixes', () => {
  const card = makeCard({
    id: 'eee105-thm-01-02',
    topicId: 'eee105-thm-01',
    badge: 'DERIVATION',
    bodyText: 'Statement: Instantaneous three-phase power is constant in time.',
    useText: 'Physical significance: Produces uniform mechanical torque.',
  });

  const model = normalizeCardPresentation(card);
  assert.equal(model.isTheorem, true);
  assert.equal(model.statementEyebrow, 'STATEMENT');
  assert.equal(model.statementLeadIn, null);
  assert.equal(model.statementContent, 'Instantaneous three-phase power is constant in time.');
  assert.equal(model.footerPods.length, 1);
  assert.equal(model.footerPods[0].label, 'SIGNIFICANCE');
  assert.equal(model.footerPods[0].content, 'Produces uniform mechanical torque.');
});

test('L1-T2 theorem card preserves named lead-in like Blondel Theorem without redundant eyebrow', () => {
  const card = makeCard({
    id: 'eee105-thm-01-03',
    topicId: 'eee105-thm-01',
    badge: 'THEOREM',
    bodyText: "Blondel's Theorem: In an $N$-wire polyphase system, $(N-1)$ wattmeters suffice.",
    useText: 'When 3 wattmeters are required: In a 3-phase 4-wire unbalanced load.',
  });

  const model = normalizeCardPresentation(card);
  assert.equal(model.isTheorem, true);
  assert.equal(model.statementEyebrow, null);
  assert.equal(model.statementLeadIn, "Blondel's Theorem:");
  assert.equal(model.statementContent, 'In an $N$-wire polyphase system, $(N-1)$ wattmeters suffice.');
  assert.equal(model.footerPods.length, 1);
  assert.equal(model.footerPods[0].label, 'APPLICATION');
});

test('L1-T1 theorem card keeps htmlContent in statement block and labels footer CONDITIONS / APPLICATION', () => {
  const card = makeCard({
    id: 't-eee1:0',
    topicId: 't-eee1',
    badge: 'LAW',
    htmlContent: '<p><b>Kirchhoff\'s Current Law:</b> Sum of currents at a node is zero.</p>',
    bodyText: 'Conditions: Lumped-parameter circuit.',
    useText: 'Exam Application: Use KCL at non-reference nodes.',
  });

  const model = normalizeCardPresentation(card);
  assert.equal(model.isTheorem, true);
  assert.equal(model.statementEyebrow, null);
  assert.equal(model.statementLeadIn, null);
  assert.equal(model.statementContent, card.htmlContent);
  assert.deepEqual(
    model.footerPods.map((p) => ({ label: p.label, content: p.content })),
    [
      { label: 'CONDITIONS', content: 'Lumped-parameter circuit.' },
      { label: 'APPLICATION', content: 'Use KCL at non-reference nodes.' },
    ]
  );
});

test('Explicit card.statement takes precedence over bodyText and preserves CONDITIONS pod', () => {
  const card = makeCard({
    badge: 'THEOREM',
    statement: 'Theorem: Every linear two-terminal network has a Thevenin equivalent.',
    bodyText: 'Linear bilateral network with no external coupling.',
    useText: 'Simplifies variable load analysis.',
  });

  const model = normalizeCardPresentation(card);
  assert.equal(model.isTheorem, true);
  assert.equal(model.statementEyebrow, 'THEOREM');
  assert.equal(model.statementContent, 'Every linear two-terminal network has a Thevenin equivalent.');
  assert.deepEqual(
    model.footerPods.map((p) => p.label),
    ['CONDITIONS', 'APPLICATION']
  );
});

test('Formula cards strip redundant Parameters: and Application: prefixes cleanly', () => {
  const card = makeCard({
    bodyText: 'Parameters: $Z_s$ is series impedance.',
    useText: 'Application: Use iteratively for ladder networks.',
  });

  const model = normalizeCardPresentation(card);
  assert.equal(model.isTheorem, false);
  assert.deepEqual(
    model.footerPods.map((p) => ({ label: p.label, content: p.content })),
    [
      { label: 'PARAMETERS', content: '$Z_s$ is series impedance.' },
      { label: 'APPLICATION', content: 'Use iteratively for ladder networks.' },
    ]
  );
});
