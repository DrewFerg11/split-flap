import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Upvote counts for the demos' idea discussions, read once per build and shown on the demo cards.
// Discussions are GraphQL-only, which needs a token: CI passes GITHUB_TOKEN. Without one (a local
// build) it writes no counts and the cards show just the vote link. With a token, a failed request
// fails the build: deploying without counts would wipe them from the live site, while a failed deploy
// leaves the last good site up. A discussion the API can't resolve (deleted, wrong number) only warns.
const demoDir = new URL('../public/demo/', import.meta.url);
const outFile = new URL('../src/generated/votes.json', import.meta.url);
const repository = process.env.GITHUB_REPOSITORY || 'DrewFerg11/split-flap';
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

const numbers = readdirSync(demoDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(new URL(entry.name + '/manifest.json', demoDir)))
  .map((entry) => JSON.parse(readFileSync(new URL(entry.name + '/manifest.json', demoDir), 'utf8')).discussion)
  .filter((number) => Number.isInteger(number) && number > 0);

function write(votes) {
  mkdirSync(new URL('.', outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(votes, null, 2) + '\n');
}

function warn(message) {
  // An annotation on the Actions run, so a partial result is visible without reading the log.
  console.warn((process.env.GITHUB_ACTIONS ? '::warning::' : '') + 'fetch-votes: ' + message);
}

async function fetchVotes() {
  const [owner, name] = repository.split('/');
  const fields = numbers.map((number) => `d${number}: discussion(number: ${number}) { upvoteCount }`).join('\n');
  let response;
  try {
    response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { authorization: 'bearer ' + token, 'content-type': 'application/json', 'user-agent': 'split-flap-docs' },
      body: JSON.stringify({ query: `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${fields} } }`,
        variables: { owner, name } }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    throw new Error('request failed: ' + error.message);
  }
  let body;
  try {
    body = await response.json();
  } catch (error) {
    throw new Error('unreadable response (HTTP ' + response.status + '): ' + error.message);
  }
  if (!response.ok || !body?.data?.repository) {
    throw new Error('API error (HTTP ' + response.status + '): ' + JSON.stringify(body?.errors ?? body).slice(0, 300));
  }
  if (body.errors) warn('some discussions could not be read: ' + JSON.stringify(body.errors).slice(0, 300));
  const votes = {};
  for (const number of numbers) {
    const discussion = body.data.repository['d' + number];
    if (discussion) votes[number] = discussion.upvoteCount;
  }
  return votes;
}

if (numbers.length === 0) {
  write({});
} else if (!token) {
  console.log('fetch-votes: no GITHUB_TOKEN, building without vote counts');
  write({});
} else {
  try {
    const votes = await fetchVotes();
    write(votes);
    console.log('fetch-votes: ' + Object.keys(votes).length + ' of ' + numbers.length + ' discussions counted');
  } catch (error) {
    console.error((process.env.GITHUB_ACTIONS ? '::error::' : '') + 'fetch-votes: ' + error.message);
    process.exit(1);
  }
}
