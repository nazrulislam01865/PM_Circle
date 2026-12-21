# Signed-in Learning navigation cleanup

Base: `PMwaypoint-Member-Navigation.zip`, SHA-256 `148918404dd62deb0b5782f696109239f6ac7b60a66f7db34601f58b30c64872`.

- On My Learning and Saved Courses, removed the redundant three-link Courses row for members with a sidebar. The single Library row keeps In progress, Saved courses, Completed and Highlights & notes, with the active state.
- On the default signed-in Browse Courses screen, removed the local navigation row that duplicated the shared sidebar. Course filters, catalogue, save controls and learning tools remain.
- Removed stacked top padding below the breadcrumb on those screens only. Preserved the shared header, sidebar/drawer, and footer. Guest layouts, Community, course details and lesson readers were not redesigned.
- No backend, editorial generation, route, permission, or data change. Nothing deployed.

## Regression comparison

| Suite | Baseline | Updated |
| --- | --- | --- |
| 7 relevant JavaScript files | 21/30 | 21/30, same 9 legacy failures |
| 3 relevant Laravel suites | 9/12, 421 assertions | 9/12, 421 assertions, same 3 legacy failures |

The inherited Laravel failures are the two course completion/certificate tests and the deleted-course enrollment audit; none of their underlying paths were changed.

## Final browser and production checks

- Production client/SSR build and TypeScript passed. Client manifest SHA-256: `cf8df3c0be0ac0409d6561d23e2f46fe499fbb9e413f7f761fc99e9d2dd7e895`.
- All 16 screen checks (eight route states at 390 and 1440 px) passed on the updated build. The three affected layouts and their tested aliases now have 16 px from the breadcrumb to the heading, down from 64 px on phone and 128 px on desktop. Guided catalogue and certificate spacing stayed unchanged. Header geometry and member destinations matched the baseline; no viewport overflow.
- On phone and desktop, tested all four Library states, active links, sidebar → Browse Courses, catalogue filter and reset, real course save and unsave, guest access gating, and guest course navigation.

[Desktop before/after](learning-navigation-qa/desktop.webp) · [Phone before/after](learning-navigation-qa/phone.webp). Screenshots use synthetic account and course data.

The four changed code files are CoursePrototype.tsx, MyLearningBody.tsx, PrototypeCourseCatalog.tsx and pm-course-prototype.css. The remaining changes are this report, the audit and coverage pointers, and screenshots.

All 16 Learning screens were rerun successfully on the final combined client manifest listed in the [release QA](PUBLIC_LAYOUT_AND_COMMUNITY_QA.md).
