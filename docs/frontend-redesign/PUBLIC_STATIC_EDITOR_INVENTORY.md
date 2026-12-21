# Public page CMS editor inventory

Each listed section was opened as an authenticated administrator and saved through its actual HTTP endpoint with its default payload. Each successful save incremented the page revision; separate tests cover upload limits/access/conflicts. These counts cover the generic public-page editor, not the dedicated Home, legal document, course catalogue, event, footer/branding, PMP detail, promotion or launch schedule editors.

| Editor key | Count | Verified section keys |
|---|---:|---|
| launch-content | 9 | banner, journey, countdown, modules, challenge, news, community, closing, footer |
| simulator-catalog | 16 | banner, listing, filters, reward, pmp, csm, pba, capm, acp, spotlight, reviews, review-1, review-2, review-3, review-4, review-5 |
| simulator-previews | 5 | project, business-analysis, capm, pmi-acp, scrum |
| help-guides | 6 | account, learning, exams, ai, community, payments |
| explore-menu | 13 | banner, discover, practice, connect, courses, my-learning, my-growth, resume, interview, usage, plans, help, ai |
| daily-challenge | 10 | banner, featured, practice, week, progress, library, filters, detail, response, discussion |
| newsroom | 8 | banner, editorial, filters, features, listing, practice, reader, reader-practice |
| community-public | 7 | banner, filters, feed, reader, guidelines, related, sidebar |
| public-search | 3 | banner, filters, results |
| member-directory | 10 | banner, filters, listing, empty, unavailable, profileHeader, profileOverview, profileBackground, profileSidebar, profileDialogs |
| discover-pm-public | 21 | banner, navigation, intro, about, explore, findings, practice, next, career-shared, career-1, career-2, career-3, career-4, career-5, career-6, career-7, career-8, sample, review, platform, decision |
| policy-centre | 8 | banner, terms, privacy, refunds, browser-data, payment-help, support, navigation |
| browser-data | 4 | banner, storage, clear, account |
| how-to-purchase | 8 | banner, purchase, activation, receipts, guide, membership, refill, faq |
| public-support | 10 | banner, complaints, form, contactCards, chat, questions, helpCentre, guideReader, helpContact, memberForm |
| about | 4 | banner, intro, features, company |
| insights | 5 | banner, listing, detail, feed, reader |
| compare-plans | 14 | banner, comparison, community, learning, career, actions, notes, profile-import, exams, ai-support, growth-banner, growth-tiers, growth-comparison, growth-links |
| refund-policy | 6 | banner, navigation, monthly-plan-payments, cancel-your-plan, payment-and-access-issues, consumer-rights |
| explore-ai | 9 | banner, features, cta, notes, philosophy, journey, capabilities, experiences, trust |
| ai-resume-assistant | 6 | banner, experience, steps, examples, cta, entry |

## Ownership boundaries

- Catalogue and reader copy belongs in section editors. Challenge and Insights generation, editorial approval/publication, Newsroom issues, reports and authored media remain owned by their modules. A changed heading cannot create or publish a record.
- Course descriptions, each course’s Who Is It For, cover images and course-level settings stay with the course and catalogue administration. Membership prices, discounts, grants, credits and access stay in their source modules. The simulator listing contains independent presentation copy, not an exam bank, eligibility definition or score configuration.
- Existing Terms/Privacy retain their legal-document version and publishing workflow. Support forms, identity, user profiles, signed-in workspaces and private data retain application authorization. Error responses, authentication flows, API/media endpoints and direct redirects are not editable static public pages.
- The main launch screen has editorial copy plus its separate launch setting, and unreleased simulator previews have separate section editors. Production deployment still needs the normal public storage link for uploaded assets.
