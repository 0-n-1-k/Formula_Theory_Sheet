import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDefinitionBadge, type FormulaCardRecord } from './formulaSearch.ts';
import { normalizeCardPresentation } from './theoremCardModel.ts';

interface CourseJsonSection {
  id: string;
  course: string;
  title: string;
  freqBadge?: string;
  cards: FormulaCardRecord[];
}

interface CourseJsonFile {
  course?: string;
  fm?: CourseJsonSection[];
  thm?: CourseJsonSection[];
}

const VALID_FREQ_RE = /^(?:(?:Freq:\s*)?[1-5]\/5|0\/5(?:\s*\(\d+\/\d+\))?)$/;
const RECOGNIZED_THEOREM_BADGES = new Set([
  'THEOREM',
  'LAW',
  'DERIVATION',
  'DEFINITION',
  'CONCEPT',
  'THEORY',
  'METHOD',
  'COMPARISON',
  'PROOF',
  'RULE',
  'AXIOM',
  'PRINCIPLE',
]);

function discoverCourseJsonFiles(): string[] {
  const dataRoot = path.resolve('src/data');
  if (!fs.existsSync(dataRoot)) return [];
  const files: string[] = [];
  for (const entry of fs.readdirSync(dataRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const termDir = path.join(dataRoot, entry.name);
    for (const file of fs.readdirSync(termDir)) {
      if (file.endsWith('.json')) {
        files.push(path.join(termDir, file));
      }
    }
  }
  return files.sort();
}

test('All modular semester course JSONs conform to frequency, badge, definition, and theorem-normalizer contracts', () => {
  const files = discoverCourseJsonFiles();
  assert.ok(files.length >= 5, `Expected at least 5 modular course JSON files under src/data/*/, found ${files.length}`);

  for (const filePath of files) {
    const rel = path.relative(process.cwd(), filePath);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8')) as CourseJsonFile;
    const fmSections = data.fm ?? [];
    const thmSections = data.thm ?? [];

    let defCount = 0;

    for (const section of [...fmSections, ...thmSections]) {
      assert.ok(section.id && section.id.trim().length > 0, `${rel}: section missing id`);
      assert.ok(section.title && section.title.trim().length > 0, `${rel} (${section.id}): section missing title`);
      assert.ok(
        section.freqBadge && VALID_FREQ_RE.test(section.freqBadge.trim()),
        `${rel} (${section.id}): invalid freqBadge "${section.freqBadge}"`
      );
      assert.ok(Array.isArray(section.cards) && section.cards.length > 0, `${rel} (${section.id}): empty cards array`);

      const isThmSection = thmSections.includes(section);
      for (const card of section.cards) {
        assert.ok(card.id && card.id.trim().length > 0, `${rel} (${section.id}): card missing id`);
        assert.ok(card.title && card.title.trim().length > 0, `${rel} (${card.id}): card missing title`);
        assert.ok(
          (card.bodyText && card.bodyText.trim().length > 0) ||
            (card.statement && card.statement.trim().length > 0) ||
            (card.htmlContent && card.htmlContent.trim().length > 0),
          `${rel} (${card.id}): card has no bodyText, statement, or htmlContent`
        );

        if (isThmSection) {
          const badge = (card.badge || '').trim().toUpperCase();
          assert.ok(
            RECOGNIZED_THEOREM_BADGES.has(badge),
            `${rel} (${card.id}): unrecognized theorem badge "${card.badge}"`
          );
          if (isDefinitionBadge(card.badge)) {
            defCount += 1;
          }
          const normalized = normalizeCardPresentation(card, 'theorem');
          assert.equal(normalized.isTheorem, true, `${rel} (${card.id}): should normalize as theorem`);
          assert.ok(
            normalized.statementContent && normalized.statementContent.trim().length > 0,
            `${rel} (${card.id}): theorem card normalized with empty statementContent`
          );
        }
      }
    }

    if (thmSections.length > 0) {
      assert.ok(
        defCount > 0,
        `${rel}: Definitions filter would be empty (0 DEFINITION/CONCEPT cards across ${thmSections.length} theorem sections)`
      );
    }
  }
});
