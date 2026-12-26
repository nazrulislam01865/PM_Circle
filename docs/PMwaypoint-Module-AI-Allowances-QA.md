# PMwaypoint | Module AI allowances
## What administrators can do
Open **Admin → AI Management → Request allowances**. In Free member AI allowances, use **All AI features combined** for a ceiling shared across member-facing AI or choose **Daily Challenge Answer Review**, **Course**, **Exam Simulator**, **Resume Builder**, **Interview Preparation** or **Ask AI** for a separate ceiling. Choose Daily, Weekly or Monthly, set the maximum replies and optional maximum output tokens, record a reason and save. Daily resets at midnight in Dhaka; weekly starts Monday and monthly starts on the first. These values are maxima, not minimum guarantees or credit gifts.

For a single member, open **All members** or **New members**, select a member, then use **Individual AI allowance**. A personal rule takes precedence only over the Free default at the same scope. The overall, module and exact-operation ceilings all apply. Previously saved detailed rules remain in **Saved allowances** and can be maintained under **Advanced operation allowances**. A rule does not activate a disabled module or fund its wallet. Each admitted metered operation keeps its existing tariff; exhausting an allowance blocks the next call and does not trigger an automatic charge.

Course combines starting-point recommendations and the learner's lesson assistant. Exam Simulator combines explanations and follow-up tutoring; it does not grant exam access. Resume Builder groups review, rewrite and extraction. Daily Challenge's original first-answer assessment remains separate from ordinary discussion. Newsroom and Insights reading consumes no member AI responses; generation belongs to staff and keeps its editorial controls. The permission-guarded Newsroom AI setup link is separate from plan access and member allowances.

## Boundaries and QA
The change protects Daily Challenge assessments from being routed through legacy standard-scenario commands. Standard scenarios still obey their own access settings and optional combined cap. Enabled legacy Insights routes obey the Newsroom module switch; disabling legacy Insights still preserves its original redirects. See the independent endpoint and eligibility report for coverage.

All checks used local synthetic fixtures. No live provider request, deployment, migration of a live database, change to real member accounts, activation of checkout or change to prices took place. There is **no new migration in this update** compared with the prior full release; retain previous migrations and follow your normal review and backup procedure if your deployment lags that release.

| Verification | Result |
| --- | --- |
| Admin workflow on compiled frontend | 12/12 module selection, saved rules, personal override and mobile/desktop checks; 13/13 separate permission, keyboard, removal, focus and narrow-width checks. Both used the packaged client manifest. |
| Member endpoints and staff separation | 9/9 boundary tests (162 assertions), 1/1 interview override test (13), 6/6 editorial preservation tests (153). Providers were simulated or blocked. |
| Reset and ceiling behavior | 8/8 quota and calendar tests (148 assertions), including 3 calendar cases (63 assertions) for daily, weekly and monthly midnight rollover, in-flight settlement and replay. |
| JavaScript regression | 1,121/1,555 passed; the same 434 tests failed in the previous release (1,117/1,551). All four additional tests passed; no previous test was omitted. |
| PHP regression | 1,098/1,151 passed, 24,202 assertions; 43 failures, 4 errors and 6 skips. Previous release: 1,093/1,146 passed, 24,086 assertions, with the same failure and error identities and skip count. The separately completed calendar tests are reported above, not added to these totals. |
| Build and package | TypeScript, production client build and SSR build passed. Previous entry points, public assets and storage placeholders are retained. The extracted archive returned HTTP 200 for nine guest pages and three compiled assets; the protected admin route redirected an unauthenticated visitor. |

**How to interpret these results:** no new failing regression test was identified. This is not a claim of a fully green platform, production readiness, or verification against your live PostgreSQL database and provider credentials. The focused real-browser run used the actual admin page and an isolated database. See `docs/qa/allowance-ui-dec26/` for the settings walkthrough, independent endpoint/role checks, reset scenarios, browser evidence, build fingerprints and comparison summaries.
