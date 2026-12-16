# Velora production source

**Do not deploy from `main`.** It has a separate history and does not match the live site. For example, it does not include the Cloudflare Pages function that renders listing metadata for link previews.

As of 2026-12-16, the production source is in the private backup repository:

- Branch: `source-recovered-2026-12-09`
- Release tag: `velora-prod-2026-12-16-cache-fix`
- Exact commit: `a5b07aa30c73fb97955d3ff1337e8742b8ec562c`

Use the tagged commit, not the branch tip, to reproduce this release. The matching Cloudflare Pages deployment is https://098c9845.velora-q4w.pages.dev. For Firebase, the release changed Hosting only, not Firestore rules or data.

For the next production release, verify the source against the live site, then update this pointer and pin a new release tag. Do not merge the two histories as part of a deploy or rollback.
