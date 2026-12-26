import type { CourseCorpusLoader, CourseCorpusPayload } from '../../utils/courseCorpus';

/**
 * L1-T2 per-course corpus index.
 *
 * Drop one JSON file per course into this folder (for example `eee105.json`,
 * `math257.json`, `chem101.json`, `hum277.json`). Each file must match
 * `CourseCorpusPayload`:
 *
 *   {
 *     "course": "EEE105",
 *     "fm":  [ { "id": "...", "course": "EEE105", "title": "...", "isOpenByDefault": false, "cards": [ ... ] } ],
 *     "thm": [ ... ],
 *     "gen": [ ... ]
 *   }
 *
 * `import.meta.glob` is lazy: each file becomes its own chunk and nothing here
 * is fetched until the app runs with the L1-T2 term active. With no JSON files
 * present the corpus is simply empty.
 */
const courseModules = import.meta.glob<CourseCorpusPayload>('./*.json', {
  import: 'default',
});

export const L1T2_COURSE_LOADERS: ReadonlyArray<CourseCorpusLoader> = Object.entries(
  courseModules
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, load]) => ({
    id: path.replace(/^\.\//, '').replace(/\.json$/, ''),
    load,
  }));
