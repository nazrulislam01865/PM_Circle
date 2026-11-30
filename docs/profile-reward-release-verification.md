# Profile reward typography release verification

The 30 November source archive already applies `--text-sm` / `--line-sm` to all direct reward paragraphs in `resources/css/pm-profile-reward.css`. The shared React component and business rules are unchanged. The supplied compiled CSS also uses the correct tokens. At a 16px root font size, the centralized tokens resolve to 14px and 22.4px line height. Finalized messages retain their muted colour.

The lifecycle regression expectations have been updated to reject the old `--text-body` rule. A dependency-free build verifier checks the manifest-referenced assets, the reward CSS rule, and typography tokens.

Before upload, on the Mac (Node 22.18+ within Node 22):

```sh
composer install
npm ci
node --experimental-strip-types --test tests/Regression/profileRewardLifecycle.test.mjs
npm run types:check
npm run build
python3 tests/Regression/verifyProfileRewardBuild.py
```

On production, after uploading and before maintenance:

```sh
python3 tests/Regression/verifyProfileRewardBuild.py /root/pm-circle-release/build
```

Run this from the updated source after deployment, before restoring services. Use the same verifier against `public/build` and compare both manifests. Confirm actual served CSS and browser computed font size. Do not modify hashed assets or manifests directly. A fresh local build is required before deployment; the supplied build is retained only because the runtime source was already corrected.

Three added migrations relative to the previous supplied archive: extend community reports, lesson workspace interactions, and activity audit events. The lesson preview command is local/testing only; do not seed demo records on production. Preserve existing environment and storage. Overlay this archive into the existing local Git worktree, not production; do not replace `.git`, `.env`, or persistent storage. The ZIP omits generated Laravel caches, local session files, debug snapshots and macOS metadata. No production operations were performed.
