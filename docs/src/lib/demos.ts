import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

// Display order on the demo index; a category with no demos is not shown.
export const CATEGORIES = [
  { id: 'sports', label: 'Sports' },
  { id: 'home', label: 'Home & utility' },
  { id: 'sky', label: 'Sky & nature' },
  { id: 'art', label: 'Art & play' },
] as const;

export const STATUSES = [
  { id: 'built', label: 'Built', description: 'Hardware, firmware and flaps working' },
  { id: 'in-progress', label: 'In progress', description: 'Being built now' },
  { id: 'future', label: 'Future', description: 'Flap plan and demo only, no hardware yet' },
] as const;

export type Category = (typeof CATEGORIES)[number]['id'];
export type Status = (typeof STATUSES)[number]['id'];

export interface Demo {
  slug: string;
  title: string;
  description: string;
  category: Category;
  status: Status;
  /** Slug of the demo this one is a variant of; variants show as tabs, not cards. */
  parent?: string;
  /** Short label for the variant tabs. */
  tab: string;
  /** GitHub Discussions number where people vote for this idea. */
  discussion?: number;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const oneOf = (list: readonly { id: string }[], value: unknown) => list.some((item) => item.id === value);

function readDemo(directory: string, slug: string): Demo {
  if (!SLUG.test(slug)) throw new Error('Invalid demo slug: ' + slug);
  const fail = (problem: string) => { throw new Error('Demo ' + slug + ': ' + problem); };
  const manifest = JSON.parse(readFileSync(join(directory, slug, 'manifest.json'), 'utf8'));
  if (typeof manifest.title !== 'string' || typeof manifest.description !== 'string') fail('needs a title and description');
  if (!existsSync(join(directory, slug, 'app.js'))) fail('needs an app.js');
  if (!oneOf(CATEGORIES, manifest.category)) fail('category must be one of ' + CATEGORIES.map((c) => c.id).join(', '));
  if (!oneOf(STATUSES, manifest.status)) fail('status must be one of ' + STATUSES.map((s) => s.id).join(', '));
  if (manifest.parent !== undefined && (typeof manifest.parent !== 'string' || !SLUG.test(manifest.parent))) fail('invalid parent');
  if (manifest.parent === slug) fail('a demo cannot be its own parent');
  if (manifest.tab !== undefined && typeof manifest.tab !== 'string') fail('tab must be text');
  if (manifest.discussion !== undefined && !(Number.isInteger(manifest.discussion) && manifest.discussion > 0)) {
    fail('discussion must be a GitHub Discussions number');
  }
  return {
    slug, title: manifest.title, description: manifest.description, category: manifest.category,
    status: manifest.status, parent: manifest.parent, tab: manifest.tab ?? manifest.title, discussion: manifest.discussion,
  };
}

export function getDemos(): Demo[] {
  // npm runs Astro from docs/; import.meta.url moves when Astro bundles server modules.
  const directory = resolve('public/demo');
  const demos = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(directory, entry.name, 'manifest.json')))
    .map((entry) => readDemo(directory, entry.name))
    .sort((a, b) => a.title.localeCompare(b.title));
  for (const demo of demos) {
    if (!demo.parent) continue;
    const parent = demos.find((other) => other.slug === demo.parent);
    if (!parent || parent.parent) throw new Error('Demo ' + demo.slug + ': parent must be a top-level demo');
  }
  return demos;
}

/** Top-level demos grouped by category, in CATEGORIES order. */
export function getCatalogue() {
  // Within a category: built first, then in progress, then future; alphabetical within each.
  const rank = (demo: Demo) => STATUSES.findIndex((status) => status.id === demo.status);
  const demos = getDemos().filter((demo) => !demo.parent).sort((a, b) => rank(a) - rank(b));
  return CATEGORIES.map((category) => ({ ...category, demos: demos.filter((demo) => demo.category === category.id) }))
    .filter((group) => group.demos.length > 0);
}

export const DISCUSSIONS_URL = 'https://github.com/DrewFerg11/split-flap/discussions/';

/**
 * Upvotes per discussion number, written by scripts/fetch-votes.mjs before every build; empty when it
 * hasn't run. A corrupt or wrongly shaped file fails the build rather than showing zero votes everywhere.
 */
export function getVotes(): Record<string, number> {
  const file = resolve('src/generated/votes.json');
  if (!existsSync(file)) return {};
  const votes = JSON.parse(readFileSync(file, 'utf8'));
  const valid = votes && typeof votes === 'object' && !Array.isArray(votes) &&
    Object.entries(votes).every(([number, count]) => /^[1-9]\d*$/.test(number) && Number.isInteger(count) && (count as number) >= 0);
  if (!valid) throw new Error(file + ' is not a map of discussion numbers to vote counts');
  return votes;
}

/** A demo and its variants, main demo first; a single entry when there are no variants. */
export function getFamily(demos: Demo[], demo: Demo): Demo[] {
  const root = demo.parent ?? demo.slug;
  const main = demos.filter((other) => other.slug === root);
  return [...main, ...demos.filter((other) => other.parent === root)];
}
