import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Upvote counts for the demos' idea discussions, read once per build and shown on the demo cards.
// Discussions are GraphQL-only, which needs a token: CI passes GITHUB_TOKEN; a local build without
// one (or any failure) writes no counts and the cards show just the vote link. Never fails the build.
const demoDir = new URL('../public/demo/', import.meta.url);
const outDir = new URL('../src/generated/', import.meta.url);
const repository = process.env.GITHUB_REPOSITORY || 'DrewFerg11/split-flap';
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

const numbers = readdirSync(demoDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(new URL(entry.name + '/manifest.json', demoDir)))
  .map((entry) => JSON.parse(readFileSync(new URL(entry.name + '/manifest.json', demoDir), 'utf8')).discussion)
  .filter((number) => Number.isInteger(number) && number > 0);

async function fetchVotes() {
  if (numbers.length === 0) return {};
  if (!token) {
    console.log('fetch-votes: no GITHUB_TOKEN, building without vote counts');
    return {};
  }
  const [owner, name] = repository.split('/');
  const fields = numbers.map((number) => `d${number}: discussion(number: ${number}) { upvoteCount }`).join('\n');
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: 'bearer ' + token, 'content-type': 'application/json', 'user-agent': 'split-flap-docs' },
    body: JSON.stringify({ query: `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${fields} } }`,
      variables: { owner, name } }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok || !result.data?.repository) throw new Error(JSON.stringify(result.errors ?? result).slice(0, 300));
  if (result.errors) console.warn('fetch-votes: ' + JSON.stringify(result.errors).slice(0, 300));
  const votes = {};
  for (const number of numbers) {
    const discussion = result.data.repository['d' + number];
    if (discussion) votes[number] = discussion.upvoteCount;
  }
  return votes;
}

let votes = {};
try {
  votes = await fetchVotes();
} catch (error) {
  console.warn('fetch-votes: building without vote counts: ' + error.message);
}
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL('votes.json', outDir), JSON.stringify(votes, null, 2) + '\n');
