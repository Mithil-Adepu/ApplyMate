# Host shared Gemini drafting

One group owner runs these steps. Friends install the normal Chrome extension and connect with individual invites. Local autofill, semantic search and the bundled writer work independently.

## Before you deploy

- Use a Cloudflare account with Workers and a workers.dev subdomain enabled, and a [Google AI Studio key](https://aistudio.google.com/apikey). Review [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing), [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [data terms](https://ai.google.dev/gemini-api/terms) and [Workers limits](https://developers.cloudflare.com/workers/platform/limits/). For a zero-cost setup stay on free plans with billing disabled. Availability varies. The script checks model access, not pricing.
- The Worker name defaults to `applymate-ai`. If that name is already in use in your account, change `name` in [wrangler.json](../wrangler.json) before deploying to avoid replacing another service.
- Use Node.js 24 and npm in a private checkout. Keep your Gemini key, private invites and Cloudflare credentials off GitHub and out of chat.

## Guided setup

With [Node.js 24](https://nodejs.org/) installed, open a terminal in the extracted project folder and run `npm run setup`. The wizard installs dependencies if needed, asks for optional friend aliases, opens Cloudflare authorization and prompts for the Gemini key with typing hidden. It checks the selected model, deploys the Worker and verifies the owner invite against the live session endpoint. This check does not send an application to Google.

Use the same folder for future runs to retain invitations. Keep `.private/invites.json` private. Run `npm run setup -- --dry-run` to test packaging without signing in or publishing.

## Keep your key in Cloudflare

For a remote workspace, run `npx wrangler login --device --browser=false` and approve the displayed code using your own signed-in browser. Then run `npm run deploy -- --dashboard-key me friend1` with the complete list of aliases. This skips the local Gemini key check, deploys invitation hashes and leaves an existing Gemini secret unchanged. A new Worker will return a setup error until you add the key.

Open Cloudflare Workers & Pages → applymate-ai → Settings → Variables and Secrets. Add a **Secret** named `GEMINI_API_KEY`, paste the key directly in Cloudflare and deploy the change. Keep your key out of chat. Verify with one synthetic test question before inviting others.

## Manual setup

From the repository root, install dependencies and sign in to your Cloudflare account.

```sh
npm ci
npx wrangler login
npm run deploy -- --dry-run me friend1 friend2
```

Create a plain text file called `.env` in the repository root beside package.json. Add the following line with your real key in place of the placeholder.

```dotenv
GEMINI_API_KEY=replace_with_your_key
```

The default model is `gemini-3.1-flash-lite`. If unavailable or outside the free tier for your project, set `GEMINI_MODEL` in the same file to an available free-tier Gemini text model. For unattended deployments you can supply `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `GEMINI_API_KEY` through private environment variables instead of browser login and a file.

Run the following command with one alias for each member including yourself.

```sh
npm run deploy -- me friend1 friend2
```

This checks model availability, publishes the Worker with its secret bindings and creates **`.private/invites.json`** on the owner's machine. Share only each person's value privately. Anyone with a code can spend its quota. Never distribute the full checkout with private files. Friends should download from GitHub.

## Connect and verify

1. In **My profile → Answer intelligence**, choose **Shared Gemini**. Paste your individual invite, read the privacy notice, check consent and click **Connect invite**. Chrome asks for access to that specific Worker hostname. Save your profile.
2. Try an application with an unfamiliar, non-sensitive text question. **Gemini draft** indicates a successful response. Review it before using it. A successful invite check alone only confirms authentication.
3. Use **Disconnect** to remove the code from this Chrome profile and restore local drafting. The owner can revoke a code server-side.

## Manage the group

Every deploy replaces the entire allowed member list. Use the same private checkout. Retained aliases keep their tokens from `.private/invites.json`. To remove friend2, run `npm run deploy -- me friend1`. To rotate a leaked invite, replace the affected alias with a new one and privately distribute the replacement. Losing the private file means the next deployment will generate new codes.

Limits default to four requests per member per minute, 20 per member per UTC day and 100 per group per UTC day. Edit [wrangler.json](../wrangler.json) and redeploy to change them. Each request carries up to eight questions. Failed provider attempts count. These limits cannot guarantee zero cost.

## Data flow and testing

The extension sends only eligible unresolved questions, character limits, the job excerpt and selected professional fields. The Worker and Google process this data. Email addresses, URLs and long numbers are filtered on a best-effort basis. Personal details in free text may remain. Never enter sensitive or confidential material. The Worker keeps quota counters keyed by invitation hashes in one SQLite-backed Durable Object. It stores neither prompts nor answers. The host controls the deployed code and can see traffic. Google's independent processing terms apply.

Run `npm test` for the extension tests and Worker tests using a simulated Gemini response. Run `npm run test:worker` for just the Worker. No live accounts are needed for these tests.
