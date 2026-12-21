# Public layout, Community cards, and Milestones

Combined with [the signed-in Learning layout fix](LEARNING_NAVIGATION_QA.md). Exact baseline: `PMwaypoint-Member-Navigation.zip` (SHA-256 `148918404dd62deb0b5782f696109239f6ac7b60a66f7db34601f58b30c64872`).

- **Public Courses:** used the News & Insights heading scale, subtitle typography, heading spacing, and content rail on its default public catalogue only. Kept the wording, course data, filters, and controls.
- **Public AI at PMwaypoint:** removed excess space above the hero. Kept the existing campaign font, size, line breaks, copy, buttons, artwork and horizontal geometry.
- **Public Community:** removed an extra nested gutter so the heading and banner use the existing News & Insights rail. Left the feed logic and signed-in Community layout intact.
- **Dashboard Community feed:** adopted the public card’s compact byline, visible post format chip, aligned body and card borders. Shared format normalization means existing “I learned” and “From my project” posts display “Experience”. The signed-in dashboard still uses its existing comments, reaction, save and permissions implementation. Follow and Following are unchanged on Community.
- **Milestones:** the existing private My Growth view is now discoverable from a direct member sidebar link. Preserved page visibility and existing entitlement behavior; no separate page, new route, or bypass.
- No changes to Community data, editorial generation, API endpoints or production systems.

## Verification

- Production client/SSR and TypeScript passed. Final client manifest SHA-256: `4688109515bf95faf9392890c5f125bde90e076e257966daa7b341acd3a43bf6`.
- 54 before/after browser loads passed at 390, 820, and 1440 px, with no overflow or JS exceptions. Courses matches the reference title's 28/40/40 px sizes and 48 px header-relative offset. Public Community heading starts on the same rail as News & Insights (16/36/80 px). News, guided Courses, course details, and signed-in AI and Community retained their measured layouts.
- AI header-to-title gap on desktop changed from 167.1 px to 49.6 px. At all tested widths, the AI headline, subtitle, CTA and artwork had the same measured typography, text and horizontal dimensions. The capabilities CTA still focuses its destination.
- 12 real browser checks passed across phone and desktop: guest milestone redirect, AI action, public/dashboard post metadata, dashboard body/card alignment, Follow → Following → Follow, and direct sidebar navigation to Milestones with the correct active view.
- 11 focused Laravel checks passed (373 assertions). The expanded JavaScript comparison found the same 13 legacy failures out of 34 on baseline and updated build; newly added presentation/navigation rule checks passed. See the Learning report for its separate regression comparison.
- [Public layout and dashboard card samples](learning-navigation-qa/public-layout-and-card.webp) use synthetic records. No deployment.
