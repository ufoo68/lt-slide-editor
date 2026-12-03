# Agent Operations

## Scope

This repository supports LT Slide Editor development and external Codex skill integration. The production app is available at:

```text
https://lt-slide-editor.ufoo68.com
```

Use `http://localhost:3000` only for local development.

## External Skill Flow

External Codex skills should not use Firebase user authentication. Use a deck-scoped token instead.

1. Save the target deck in LT Slide Editor.
2. Open the deck editor AI panel.
3. Issue a Deck token.
4. Pass that token to the external Codex workflow as `Authorization: Bearer ltsd.DECK_ID.SECRET`.
5. Call `GET /api/ai/deck-agent?deckId=DECK_ID` to load the current deck.
6. Generate the complete Markdown in Codex.
7. Call `PUT /api/ai/deck-agent` to save that Markdown directly to the deck.

Before saving, call `POST /api/ai/deck-agent/render` with `deckId`, complete candidate `markdown`, and a 1-based `slide` number for every slide. The default JSON response includes actual rendered element coordinates, overlap candidates, clipping and media/Mermaid errors. Request `format: "png"` to visually inspect the same slide. Adjust media percentage coordinates or simplify/split content and render again. Save the exact checked Markdown, then verify saved slides via `GET /api/ai/deck-agent/render?deckId=DECK_ID&slide=1`. See `skills/lt-slide-editor/SKILL.md` for the complete render contract and limitations.

Deck tokens are scoped to a single deck. If a token appears in logs, chat, or a PR, revoke it from the AI panel and issue a new one.

## API Contract

Production endpoint:

```text
GET https://lt-slide-editor.ufoo68.com/api/ai/deck-agent?deckId=DECK_ID
PUT https://lt-slide-editor.ufoo68.com/api/ai/deck-agent
```

Typical request body:

```json
{
  "deckId": "DECK_ID",
  "markdown": "# Codex-generated complete deck",
  "notes": "Created directly in Codex"
}
```

The external skill must generate the Markdown itself. Do not route external Codex requests through the Gemini-backed POST endpoint.

## Local Validation

Before opening a PR, run:

```bash
npm run typecheck
npm run lint
npm run build
```

For UI changes, start the app with:

```bash
npm run dev:local
```

Then verify `http://localhost:3000` responds.

## Completion and Production Deployment

For implementation and fix requests in this repository, the default scope includes production deployment. After implementing the requested changes, run the required checks, publish and merge a PR into `master`, wait for the Cloud Run deployment workflow to succeed, and verify the changed behavior or assets at `https://lt-slide-editor.ufoo68.com` before reporting completion. Do not stop at a local change, commit, or draft PR, and do not ask for an additional deployment confirmation: the user has authorized this workflow by default. If the user explicitly requests local-only work, a draft, review-only work, or no deployment, follow that narrower scope.

Keep unrelated uncommitted work out of the deployment. Use a clean worktree based on the latest `origin/master` when necessary. Report any failed check or deployment blocker clearly; do not claim production reflection until deployment and verification succeed.

## Publishing Changes

Use the GitHub CLI (`gh`) from the beginning for all GitHub authentication, repository, issue, check, and pull-request operations. Do not try a GitHub app or connector first and then fall back to `gh`.

Before publishing changes, verify the CLI and authentication:

```bash
gh --version
gh auth status
gh repo view --json nameWithOwner,defaultBranchRef
```

Use a branch named `agent/<short-description>` from `master`.

Stage only intentional files. Do not include generated Next.js changes such as transient `next-env.d.ts` rewrites unless they are part of the requested work.

PR descriptions should include:

- what changed
- why it changed
- user/developer impact
- validation commands run

For the default implementation-to-production workflow, create a ready-for-review PR, wait for its required checks, and merge it to trigger deployment. Open a draft PR only when the user requests a draft or the work is explicitly incomplete. When the PR body is multiline, write it to a temporary Markdown file and pass it with `--body-file`.
