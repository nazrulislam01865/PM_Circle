# PMwaypoint · requested prototype screens

Baseline: `Archive(20261221-131627).zip` (SHA-256 `0259c3b6ca55f212b3a6bc11e7c3a446b6236f784a1ca1ad95590f8264fa9fa1`). The [published Growth prototype](https://pmwaypoint-growth-prototype.md-islam-aminul.chatgpt.site/) is the design reference. This pass only fills the named missing designs and repairs entry links. It does not replace the homepage, Challenge, Newsroom, Community, course-catalogue or AI Overview designs. No admin UI, route registrations, database schema or live services were changed.

| Requested screen | Public / member | Production destination and implementation |
| --- | --- | --- |
| My Growth | Signed-in | `/dashboard?growth=overview` with Activity, Progress, Saved and Milestones. The next lesson and saved items use owner-scoped records. |
| My Profile | Signed-in owner | `/settings/profile?view=owner` opens the existing owner profile presentation when available. Incomplete accounts can still use private profile settings. Public member visibility rules remain unchanged; account settings and inline editing keep their existing entry points. |
| My Learning | Signed-in | `/dashboard/learning/my-learning`, with Progress, Saved, Completed and Notes. Saved courses and cue cards, real progress and notes remain private. |
| AI Resume Builder | Public entry; signed-in workspace | `/ai-resume-assistant?view=builder` for the public entry; `?view=learn` for the existing descriptive content; `/dashboard/resume-assistant` for the protected builder, import/review, editor, templates/preview and existing export. |
| AI Usage | Signed-in | `/membership?view=usage`. Shows the member’s actual credits, usage and receipt history; keeps existing limits, refresh and payment access. |
| Help & Complaints | Public and signed-in | Public `/contact?view=support` and signed-in `/help-center/contact` remain distinct. Guide index and actual form or request history remain available in their original roles. |
| Policy Centre | Public | `/terms?view=policies`; linked layout for actual policy and support destinations. |
| Terms of Use | Public | `/terms`; publish-managed legal text, revision label and anchored contents. |
| Privacy Policy | Public | `/privacy`; publish-managed privacy text, revision label and anchored contents. |
| Refunds, cancellations and returns | Public | `/refund-policy`; existing policy content with prototype document layout. |
| Cookies and local data | Public | `/terms?view=browser-data`; browser data guidance rather than a simulated global-data reset. |
| Payment and access | Public guide; real transactions gated separately | `/how-to-purchase`; existing purchase/access and refill instructions in the prototype layout. Reading this page cannot trigger checkout. |

The mobile and desktop comparisons use content seeded only in local QA. Real published legal text, empty/account states, moderation, entitlements and current plan data can vary from the prototype’s sample data; no fictional records, “successful payment” screens, or demo identity switching are introduced.
