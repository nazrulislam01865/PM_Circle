#!/usr/bin/env bash
# Read-only frontend checks; never resets a database or changes .env.
set -euo pipefail
cd "$(dirname "$0")/../.."
if command -v brew >/dev/null 2>&1 && [ -x "$(brew --prefix node@22 2>/dev/null)/bin/node" ]; then
    export PATH="$(brew --prefix node@22)/bin:$PATH"
fi
node -e 'const [major,minor]=process.versions.node.split(".").map(Number); if (!(major===22&&minor>=18||major>=24)) throw new Error("Use Node 22.18+ or a supported Node 24+ release"); console.log("Node",process.version)'
[ -f vendor/autoload.php ] || { echo 'Composer dependencies are required for Wayfinder and SSR builds.'; exit 1; }
if ! node --input-type=module -e 'import fs from "node:fs"; const p=JSON.parse(fs.readFileSync("package.json")); const l=JSON.parse(fs.readFileSync("package-lock.json")); if (p.devDependencies["vite-plus"]!=="1.9.0"||p.dependencies.vite!=="npm:@voidzero-dev/vite-plus-core@8.4.0"||p.overrides.vite!==p.dependencies.vite||l.packages[""].devDependencies["vite-plus"]!==p.devDependencies["vite-plus"]||l.packages[""].dependencies.vite!==p.dependencies.vite||l.packages["node_modules/vite-plus"].version!=="1.9.0"||l.packages["node_modules/vite"].version!=="8.4.0") process.exit(1)'; then
    echo 'Lockfile does not match the approved security versions. Repairing lockfile only.'
    if [ -f package-lock.json ]; then backup=$(mktemp -d "${HOME}/pmwaypoint-phase4-lock.XXXXXX"); cp package-lock.json "$backup/"; echo "Lock backup: $backup"; fi
    npm install --package-lock-only --ignore-scripts --no-audit
    node --input-type=module -e 'import fs from "node:fs"; const l=JSON.parse(fs.readFileSync("package-lock.json")); if(l.packages["node_modules/vite-plus"].version!=="1.9.0"||l.packages["node_modules/vite"].version!=="8.4.0") throw new Error("Unexpected lockfile versions")'
fi
npm ci
result=0
check() { echo "===== $1 ====="; shift; if "$@"; then echo 'PASS'; else echo 'FAIL'; result=1; fi; }
check 'NPM AUDIT' npm audit --audit-level=high
check 'TARGETED FRONTEND REGRESSION' node --experimental-strip-types --test \
    tests/Regression/{pageVisibility,publicHomepageV2,memberProfileAccess,profilePrivacyPrototype,publicHomeCardParity,publicFullWidthHomepage,homepageFullControl,memberHomeNavigation,courseCardActivityNotifications,courseCardMobilePublicNavigation,courseSavedActions,guestHomeHeaderEverywhere,mobileResponsiveActions,mobileSharedComponentConsistency,postAuthorActivityPolish,touchNavigationCompatibility,phase4Frontend}.test.mjs
check 'TYPESCRIPT' npm run types:check
if npm run build; then
    check 'MANIFEST AND ASSET BUDGET' node scripts/phase4/assets.mjs
    check 'SSR BUILD' npm exec -- vp build --ssr
    if [ "${PHASE4_BROWSER:-0}" = 1 ]; then
        check 'BROWSER PARITY (LOCAL READ ONLY)' node scripts/phase4/browser-smoke.mjs
    else
        echo 'G4_BROWSER_RUNTIME PENDING: browser test requires two isolated local URLs and Playwright (see docs).'
    fi
else
    echo 'CLIENT BUILD FAILED'; result=1
fi
if [ "${PHASE4_FULL_REGRESSION:-0}" = 1 ]; then
    check 'FULL SOURCE REGRESSION (includes known baseline failures)' node --experimental-strip-types --test tests/Regression/*.test.mjs
fi
echo "PHASE4_AUTOMATED_EXIT=$result"
echo 'G4 release still requires browser/SSR runtime evidence, budget compliance or approved exception, and existing Phase 3 gates.'
exit "$result"
