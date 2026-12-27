import test from 'node:test';
import assert from 'node:assert/strict';
import { formatReadableLists } from './formatReadableLists.ts';

test('Formats inline (1) (2) (3) enumerations with intro and preserves inline LaTeX math', () => {
  const input =
    "Three Laws: (1) Boyle-van't Hoff law: at constant $T$, $\\Pi \\propto C$; (2) Charles law: at constant $C$, $\\Pi \\propto T$; and (3) Avogadro law: equimolar solutions have equal $\\Pi$.";
  const out = formatReadableLists(input);

  assert.match(out, /^<p class="fm-reader-intro">Three Laws:<\/p><ol class="fm-reader-list">/);
  assert.ok(out.includes('<strong class="fm-reader-item-lead">Boyle-van\'t Hoff law:</strong> at constant $T$, $\\Pi \\propto C$</li>'));
  assert.ok(out.includes('<strong class="fm-reader-item-lead">Charles law:</strong> at constant $C$, $\\Pi \\propto T$</li>'));
  assert.ok(out.includes('<strong class="fm-reader-item-lead">Avogadro law:</strong> equimolar solutions have equal $\\Pi$.</li>'));
});

test('Formats inline Roman (i) (ii) (iii) enumerations with type="i"', () => {
  const input = 'Find: (i) maximum power delivered, (ii) maximum power extracted, and (iii) net energy at $t = 30\\text{ s}$.';
  const out = formatReadableLists(input);

  assert.ok(out.includes('<p class="fm-reader-intro">Find:</p>'));
  assert.ok(out.includes('<ol class="fm-reader-list" type="i">'));
  assert.ok(out.includes('<li>maximum power delivered</li>'));
  assert.ok(out.includes('<li>maximum power extracted</li>'));
  assert.ok(out.includes('<li>net energy at $t = 30\\text{ s}$.</li>'));
});

test('Never splits (1) or (2) inside LaTeX math expressions', () => {
  const input = 'Evaluate $f(1) + f(2) = 0$ for any smooth function $f$.';
  assert.equal(formatReadableLists(input), input);
});

test('Leaves single (1) without sequential (2) untouched', () => {
  const input = 'Only one note (1) appears in this sentence.';
  assert.equal(formatReadableLists(input), input);
});

test('Passes through existing HTML <ol> or <ul> lists untouched', () => {
  const input = '<ol><li>First</li><li>Second</li></ol>';
  assert.equal(formatReadableLists(input), input);
});
