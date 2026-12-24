# Install the Handoff and Start Claude Code

## 1. Put the pack into the PM_Circle repository

Download and extract `PMwaypoint_Frontend_Redesign_Claude_Code_Pack.zip`. Then run the following from Terminal, changing the extracted folder path if needed:

```bash
cd /Applications/XAMPP/xamppfiles/htdocs/laravel/PM_Circle

# Keep a backup of existing root instructions before merging the new ones.
[ ! -f CLAUDE.md ] || cp CLAUDE.md "CLAUDE.md.before-frontend-redesign.$(date +%Y%m%d%H%M%S)"
[ ! -f AGENTS.md ] || cp AGENTS.md "AGENTS.md.before-frontend-redesign.$(date +%Y%m%d%H%M%S)"

# Copy the new instruction pack's documentation into the repository.
# Replace /path/to/extracted-pack with the real extracted directory.
cp -R /path/to/extracted-pack/docs/frontend-redesign ./docs/

# If CLAUDE.md or AGENTS.md did not already exist, copy them directly.
[ -f CLAUDE.md ] || cp /path/to/extracted-pack/CLAUDE.md ./CLAUDE.md
[ -f AGENTS.md ] || cp /path/to/extracted-pack/AGENTS.md ./AGENTS.md

# If either root instruction already existed, merge the new project-specific rules
# into the existing file instead of overwriting your existing instructions.

git status --short
```

If the master source specification or screenshot references are already in your repository, compare them with the copies in `docs/frontend-redesign/reference/` before replacing anything.

## 2. Start Claude Code

```bash
cd /Applications/XAMPP/xamppfiles/htdocs/laravel/PM_Circle
claude
```

## 3. First delivery: Home + Daily Challenge only

The current authorized scope is **Home and Daily Challenge**. Read `docs/frontend-redesign/05_FIRST_DELIVERY_HOME_AND_DAILY_CHALLENGE.md` and execute only Phases 0–3 from `docs/frontend-redesign/04_EXECUTION_AND_QA_GATES.md`: discovery, minimum shared shell, Home, then Daily Challenge. Complete each exit gate before moving on.

After both pages pass QA, stop and report. Do not implement News & Insights or Community in this delivery. Those pages are deferred until explicitly authorized.

Do not start implementation before `PROJECT_AUDIT.md` and `PAGE_COVERAGE_MATRIX.md` are complete. Do not skip a failed exit gate.

## 4. Final commands (after implementation)

```bash
npm run check
npm run types:check
npm run build
php artisan route:list --path=daily-challenge
php artisan route:list --path=newsroom
php artisan route:list --path=community
php artisan route:list --path=insights
git diff --check
git status --short
```

Use the focused backend/frontend tests listed in `04_EXECUTION_AND_QA_GATES.md`, based on the test files present in the live branch.
