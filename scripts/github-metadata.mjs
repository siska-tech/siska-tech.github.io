import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../data/github-metadata.json', import.meta.url);
const headers = { Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

try {
  const projects = JSON.parse(await readFile(new URL('../data/projects.json', import.meta.url), 'utf8'));
  const wanted = new Set(projects.map(project => project.id));
  const metadata = {};
  for (let page = 1; wanted.size; page++) {
    const response = await fetch(`https://api.github.com/users/siska-tech/repos?type=public&per_page=100&page=${page}`, {
      headers,
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}`);
    const repos = await response.json();
    for (const repo of repos) {
      if (repo.private || !wanted.has(repo.name)) continue;
      if (!Number.isInteger(repo.stargazers_count) || !/^\d{4}-\d\d-\d\dT/.test(repo.pushed_at)) {
        throw new Error(`Missing metadata for ${repo.name}`);
      }
      wanted.delete(repo.name);
      metadata[repo.name] = { stars: repo.stargazers_count, updated: repo.pushed_at.slice(0, 10) };
    }
    if (repos.length < 100) break;
  }
  if (wanted.size) throw new Error('Public repository list is incomplete');
  await writeFile(file, JSON.stringify(metadata, null, 2) + '\n');
} catch (error) {
  console.warn(`Using the previous metadata snapshot: ${error.message}`);
}
