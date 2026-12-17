# Newsroom navigation and tab contract

## 1. Required shell

Keep the existing PMWaypoint global header and global sidebar unchanged. The Insights feature body starts within the existing content region.

Do not reproduce the Newsroom menu as a permanent left sidebar. The supplied screenshot depicts the Newsroom destinations that must become a tab navigation system in the Insights content area.

## 2. Primary Newsroom tabs

Use this exact order and wording from the supplied screenshot:

| Order | Tab label |
|---:|---|
| 1 | Dashboard |
| 2 | Create insight |
| 3 | Articles |
| 4 | Review queue |
| 5 | Generation runs |
| 6 | Publishing calendar |
| 7 | Accuracy reports |
| 8 | Monitoring |
| 9 | Configuration |
| 10 | Subscribers |
| 11 | Reported comments |

Use icons consistent with the screenshot and the project's icon library. Do not use emoji as production icons. The selected tab must have a clear active state consistent with the official design guideline.

## 3. Responsive behavior

- Desktop: show the complete tab set in a well-designed tab strip or wrapping layout only if that matches the prototype's actual geometry.
- Tablet: preserve readable labels and usable hit targets; allow horizontal tab scrolling when necessary.
- Mobile: use a horizontally scrollable tab strip or accessible compact selector. Keep the selected tab visible and do not create document-level horizontal overflow.
- Provide keyboard navigation, visible focus, `aria-current`/tab semantics as appropriate, and meaningful accessible names.
- Do not hide destinations without providing an accessible way to reach them.

## 4. Configuration second-level navigation

Within Configuration, show these nine sections in the exact order:

1. Editorial Profile
2. Topics & Article Types
3. Research & Evidence
4. AI Connections & Budgets
5. Writing & Presentation
6. Quality & Approval
7. Images & Media
8. Publishing & Access
9. Diagnostics & Monitoring

The supplied screenshot shows `Diagnostics & Monitoring` selected. Reproduce the selected state and section navigation as part of the Configuration screen. Use tabs, a secondary tab rail, or an accessible responsive equivalent that matches the screenshot/prototype. Do not turn this into a second permanent application sidebar.

Each section must render its actual body and every field from the prototype. Selecting a section must change the visible form/body, preserve unsaved edits according to an explicit save/draft contract, and provide a clear save/validation result.

## 5. Route and state behavior

- Use existing route conventions and authorization.
- Deep links should open the correct primary tab and, for Configuration, the correct secondary section.
- Browser back/forward should behave predictably.
- Refreshing a deep link must preserve the selected tab.
- Do not make tabs decorative. Each must navigate to a real implemented screen or an honest blocked/coming-soon state where backend capability is unavailable.
