# Simplified AI Request Allowances — QA and admin guide

**Access:** Admin → AI Management → Request allowances, or AI usage management → Request allowances. The same allowance editor also appears for the selected member under Member usage & overrides. Access requires the existing admin quota/assignment permissions.

## The normal workflow

1. In **Free member AI allowances** choose **Module allowances**.
2. Open the **Module** dropdown. It contains the member-facing areas only:
   - All AI features combined (one additional, cross-module ceiling per member).
   - Daily Challenge Answer Review (AI scoring of the initial answer; normal comments unchanged).
   - Course (shared Course AI Assistant and starting-point requests).
   - Exam Simulator (shared PMP explanation and follow-up requests).
   - Resume Builder (shared analysis, rewrite and extraction).
   - Interview Preparation (answer evaluation).
   - Ask AI (general conversation; older lesson-scoped Ask AI usage retains its historical exact-operation accounting and also counts in the Course total).
3. Choose the reset period: Daily, Weekly (Monday) or Monthly; enter permitted responses and optional output tokens. Enter a reason and save.
4. To assign a personal allowance, use **All members** or **New members** (joined in the last seven days) and select the member. Open their Individual AI allowance. The identical primary editor and Advanced controls are available.

### Previously saved and granular rules

The **Advanced operation allowances** mode still exposes every underlying operation recognized by the server that is not already represented as a primary module. It includes legacy Standard scenario reviews, which are not advertised as an active primary module. Every stored rule is displayed under **Saved allowances**, with its existing period, maximum responses and optional tokens. Editing a rule retains its original key; selecting a module never converts, deletes or merges any existing operation policy. An unavailable legacy key remains listed and cannot be changed through an invalid server key. Removal requires explicit selection and reason.

All scopes combine: each member-specific policy replaces only the matching Free default. Other global, module and exact-operation limits continue to apply. Only one period is selected for each scope. A new module policy is an additional ceiling, not a change to the underlying operation policy, plan entitlement or wallet pricing. A quota exhaustion is an explicit hard cap (no automatic payment or overage). A response allowance does not grant feature access; the **Manage module access policy** link remains separate.

Newsroom and Insights editorial generation is staff-owned. Reading a published article is not a member AI event; the **Newsroom AI setup** link leads to the permission-protected Newsletter AI configuration. Legacy Insights, if deployment-enabled, retains its separate editorial AI workspace. No staff editorial generation is added to the member module list.

## Verification

- 13 targeted JavaScript regression checks passed (partition of module and operation keys, unfamiliar key preservation, UI contract, protected links, existing admission/order and error UX).
- PHP grouping/route tests are reported separately by backend reviewer.
- TypeScript, client build, guest CSS processing and SSR build all passed. Final compiled Chromium smoke: **12/12 checks passed**, 1440px and 390px. The seven primary choices used the shared styled dropdown; menu geometry stayed within each viewport. The existing exact Free PMP policy (weekly, 1 response, 750 output tokens) could be directly edited in Advanced and remained unchanged after saving/reloading grouped Exam Simulator and Course policies. All/New member filtering worked; personal Resume Builder cap saved/reloaded while the prior personal résumé-writing policy (monthly, 5 responses, 6,000 tokens) remained intact. Both browser widths showed no uncaught page errors. See `fallback-allowances-browser-results.json` (final build manifest hash) and the two compiled UI screenshots.

No live data, provider credentials, or billing settings were used.
