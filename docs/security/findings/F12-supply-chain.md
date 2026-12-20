# F12 · Actions pinned by tag

| | |
|---|---|
| Severity | Low |
| Status | Fixed in code on 2026-12-18. The first run of the workflow is unchecked |
| Threat model | 5, hostile code in the page |
| Evidence | Code reading |
| Size | Small |

## What was done

- The actions are pinned to full commit hashes, read from the action repositories on 2026-12-18, with the version beside each: `actions/checkout` v7.0.1 and `actions/setup-node` v7.2.0.
- `.github/dependabot.yml` proposes updates weekly, so the pins do not rot.

The workflow has no tests. Watch its first run.

## What is wrong

Whoever can change what gets built or deployed can serve a page that records everything. The workflow trusted names that can be moved.

- **GitHub Actions by tag.** `.github/workflows/deploy.yml` used `actions/checkout@v7` and `actions/setup-node@v7`. A tag can be moved to different code by whoever controls that repository.

What already helps: the workflow has `contents: read` and no job asks for more; installs use `npm ci` against the lockfile.

What to keep in mind: the deploy uses a stored key, the `CLOUDFLARE_API_TOKEN` repository secret. Whoever can run code in the `cloudflare` job can read it. Keep the token scoped to this one Worker and its zone.

## Where

| File | What it did |
|---|---|
| `.github/workflows/deploy.yml` | Actions by major tag |

## Fix

**Pin each action to a full commit hash**, with the version beside it. Let Dependabot propose updates, so pins do not rot.

## Done when

- No `uses:` line in the workflow ends in a tag.

## Not checked

- The first run of the workflow.
- What the deploy token may do in the Cloudflare account.
