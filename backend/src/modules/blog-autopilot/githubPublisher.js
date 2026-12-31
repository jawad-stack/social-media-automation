import { BadRequestError, ServiceUnavailableError } from '../../utils/errors.js';

const GITHUB_API_BASE = 'https://api.github.com';

function buildGithubHeaders(token) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'linkedin-autopilot-blog-publisher',
  };
}

function classifyGithubError(status, message) {
  const err = new Error(message || `GitHub API returned HTTP ${status}`);
  err.statusCode = status;
  err.isPermanent = status === 401 || status === 403 || status === 404 || status === 422;
  return err;
}

/**
 * Verify that the configured token can read/write the target GitHub repository.
 */
export async function verifyGithubRepoAccess(
  { owner, repo, branch = 'master', token },
  fetchImpl = fetch
) {
  if (!token) {
    throw new BadRequestError('GitHub token is required to verify repository access.', 'GITHUB_TOKEN_MISSING');
  }

  const repoRes = await fetchImpl(`${GITHUB_API_BASE}/repos/${owner}/${repo}`, {
    headers: buildGithubHeaders(token),
  });
  const repoPayload = await repoRes.json().catch(() => ({}));
  if (!repoRes.ok) {
    throw classifyGithubError(
      repoRes.status,
      repoPayload?.message || `Unable to access ${owner}/${repo}`
    );
  }

  const branchRes = await fetchImpl(
    `${GITHUB_API_BASE}/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`,
    { headers: buildGithubHeaders(token) }
  );
  if (!branchRes.ok) {
    const branchPayload = await branchRes.json().catch(() => ({}));
    throw classifyGithubError(
      branchRes.status,
      branchPayload?.message || `Branch "${branch}" not found in ${owner}/${repo}`
    );
  }

  return {
    fullName: repoPayload.full_name,
    defaultBranch: repoPayload.default_branch,
    canPush: Boolean(repoPayload.permissions?.push),
    private: Boolean(repoPayload.private),
  };
}

function encodeGithubPath(filePath) {
  return String(filePath)
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Atomically upsert a blog post entry into the portfolio repo's JSON feed via GitHub Contents API.
 * Retries once automatically on 409 SHA conflicts.
 */
export async function publishPostToPortfolioRepo(
  { owner, repo, branch = 'master', postsFilePath, token, postEntry },
  fetchImpl = fetch
) {
  if (!token) {
    throw new ServiceUnavailableError(
      'GitHub repository token is not configured for Personal Blog publishing.',
      'GITHUB_TOKEN_MISSING'
    );
  }

  const encodedPath = encodeGithubPath(postsFilePath);
  const contentsUrl = `${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${encodedPath}`;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const getRes = await fetchImpl(`${contentsUrl}?ref=${encodeURIComponent(branch)}`, {
      headers: buildGithubHeaders(token),
    });

    let existingSha;
    let existingPosts = [];

    if (getRes.status === 404) {
      existingPosts = [];
    } else if (getRes.ok) {
      const fileData = await getRes.json();
      existingSha = fileData.sha;
      const decoded = Buffer.from(String(fileData.content || '').replace(/\n/g, ''), 'base64').toString(
        'utf8'
      );
      try {
        const parsed = JSON.parse(decoded);
        if (Array.isArray(parsed)) {
          existingPosts = parsed;
        }
      } catch {
        throw classifyGithubError(
          422,
          `Existing ${postsFilePath} in ${owner}/${repo} is not valid JSON`
        );
      }
    } else {
      const errBody = await getRes.json().catch(() => ({}));
      throw classifyGithubError(getRes.status, errBody?.message);
    }

    // Idempotent upsert by slug: newest first
    const filtered = existingPosts.filter(
      (item) => String(item?.slug || '').toLowerCase() !== String(postEntry.slug).toLowerCase()
    );
    const nextPosts = [postEntry, ...filtered].sort(
      (a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
    );

    const nextContentBase64 = Buffer.from(
      `${JSON.stringify(nextPosts, null, 2)}\n`,
      'utf8'
    ).toString('base64');

    const putBody = {
      message: `chore(blog): publish "${postEntry.title.slice(0, 72)}"`,
      content: nextContentBase64,
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    };

    const putRes = await fetchImpl(contentsUrl, {
      method: 'PUT',
      headers: {
        ...buildGithubHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(putBody),
    });

    const putPayload = await putRes.json().catch(() => ({}));
    if (putRes.ok) {
      return {
        commitSha: putPayload?.commit?.sha || null,
        commitUrl: putPayload?.commit?.html_url || null,
        totalPosts: nextPosts.length,
      };
    }

    if (putRes.status === 409 && attempt === 1) {
      continue;
    }

    throw classifyGithubError(putRes.status, putPayload?.message);
  }

  throw classifyGithubError(409, 'Failed to commit blog post after SHA conflict retry');
}
