# Trends shared comment presentation

- Use `CommentThreadHeading` and `CommentThreadEntry` in Trends and the existing community post detail thread. Keep `CommentComposer` shared.
- Reuse the standard avatar, author, relative timestamp, comment text and responsive thread styling. Remove the old report-specific comment card CSS.
- Community post actions and nested replies remain connected to their original authorized endpoints. Trends still uses its existing browser-local comment storage; it does not call post reaction, deletion, or reply endpoints. Server-backed Trends discussions and moderation are outside this presentation-only update.
- No database migrations or new dependencies. Rebuild the frontend after applying the patch.

Validation: three new source-contract tests passed. Combined targeted suite: 22/24 passed, with the same two pre-existing legacy Trends prototype assertions failing on the baseline. Community media static contract passed. TypeScript transpilation diagnostics passed on the four changed TSX files. Full frontend build and live browser testing not performed.
