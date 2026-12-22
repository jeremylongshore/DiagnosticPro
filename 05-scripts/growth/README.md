# Organic acquisition measurements

Run from the DiagnosticPro repository root. Measurement output belongs in a private operator directory. The public repository contains no customer records.

## Website visits and paid report delivery

Run `python3 05-scripts/growth/umami.py --days 30` with the existing Umami token or password in the environment. The query uses the production hostname and complete UTC−6 calendar days. AI referral visits come from the five exact referrer domains. Missing referrers stay unknown. Compare the acquisition sources on submitted orders separately; those may also include ChatGPT's source tag.

Inside the backend container run `node scripts/organic-orders.js 30` with the existing Stripe and database configuration. This read-only report checks the rolling window of Checkout sessions against SQLite, screens discounts and refunds and counts a successful full PDF response once per submission. Keep staff receipt IDs in the private EXCLUDE_SUBMISSIONS environment variable when testing with personal addresses. Review the delivered candidates for genuine external demand. Older orders lack a recorded source or delivery timestamp. HTTPS transfer completion does not establish that someone read the PDF.

## Assistant visibility

The 75 en-US questions in prompts.csv are paraphrases of publicly posted owner problems. The source column links each individual discussion. The first cohort covers vehicle repair, with limited evidence for other equipment categories. Keep the question IDs stable across observations.

Run `python3 05-scripts/growth/visibility.py /private/window.jsonl --workers 2` for Grok Build headless. It makes independent search-enabled requests without cross-session memory, stores cited URLs and an answer digest, and skips completed rows when rerun with the same file. Use a new file for each measurement window. Search was requested in the prompt; links in the final answer are the observable citation signal. The script makes no claim to have seen every retrieved page.

For ChatGPT or Claude, export observed answers as JSONL with id, assistant, mode, observed_at, answer and citations (a list of actual citation URLs). Import with `python3 05-scripts/growth/visibility.py /private/window.jsonl --import-answers /private/answers.jsonl`. Use separate assistant and mode labels for consumer chats and API surfaces. Calculate mention and citation rates among observed answers and report coverage against 75. Quota failures remain unavailable.

## HTTP verification

After deployment, inspect `curl -fsS https://diagnosticpro.io/robots.txt`, `curl -fsS https://diagnosticpro.io/sitemap.xml`, and the main text and canonical in raw responses for the homepage, policies and equipment routes. The Caddy site block adds compressed responses and logs declared OAI-SearchBot, Claude-SearchBot and Claude-User requests to the existing Caddy journal under http.log.access.diagnosticpro_retrieval. Read with `journalctl -u caddy --since "7 days ago" -o cat` and filter JSON records by that exact logger. Its filtered JSON omits the request object and response headers. Group the crawler field and status within the desired timestamp window. Counts reflect user-agent claims. Verify any OpenAI origin claim against its published address ranges before stripping IPs if provenance is required.
