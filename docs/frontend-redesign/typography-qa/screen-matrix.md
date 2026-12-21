# PMwaypoint typography browser audit: full route sweep (pre-final News prose retest)

Local synthetic fixture; no deployment, production DB or credential access. Font files served from local production build. Figures use CSS pixels and role-based typography, not image recognition.

- 234 unique screen/access/width combinations; Counter({200: 232, 403: 2}). The feature-gated PMP sample is expected to return 403 when included.
- 230 Growth-branded HTTP 200 combinations. 5030 representative text elements, {'"Space Grotesk", "Noto Sans Bengali", sans-serif': 5030} computed font stacks and 5030 linked to centralized font by in-browser mutation.
- Browser page errors: 0; screen combinations with horizontal overflow: 0. Admin sign-in probe excluded from Growth scope.
- 1440/390; Desktop is on left. [name] describes the responsive canonical token whose temporary independent runtime mutation changes the element. [no size link] means this element did not respond to semantic size token perturbation; it may use a legacy token, fixed value or unrelated rule. Heading roles are visual, so semantic h2 may be a card-H3; numeric metrics and CTAs use their own roles.
- CDP glyph inspection on the Home/Challenge/News/AI shells loaded local Space Grotesk for Latin and local Noto Sans Bengali for Bengali glyphs in mixed content. Professional document paper/export fonts and third-party images are out of scope.

| Role | Path | Desktop primary visible H1 | Phone primary visible H1 | Desktop/phone first prose candidate | Desktop/phone first visible H2 |
|---|---|---|---|---|---|
| guest | / | 46px [hero] | 32px [hero] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /about | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /admin/login | 49.6px [no size link] | 32px [no size link] | 17px [no size link] / 16px [no size link] | – / – |
| guest | /ai-resume-assistant?view=builder | 46px [hero] | 32px [hero] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /community | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| guest | /contact | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /contact?view=support | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| guest | /daily-challenge | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| guest | /dashboard?view=community | 46px [hero] | 32px [hero] | 16px [body] / 16px [body] | – / – |
| guest | /discover-pm | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /events | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /exam-simulator/pmp/details | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /explore-ai | 86.4px [ai-campaign] | 38.4px [ai-campaign] | 20px [subhead,body] / 16px [body] | 32px [h2] / 24px [h2] |
| guest | /forgot-password | 46px [hero] | 32px [hero] | 16px [body] / 16px [body] | – / – |
| guest | /help-center | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| guest | /how-to-purchase | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| guest | /insights | 40px [h1] | 28px [h1] | 13.12px [no size link] / 13.12px [no size link] | 32px [h2] / 24px [h2] |
| guest | /insights/green-sustainable-projects | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| guest | /learning | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| guest | /learning/courses/pmp-exam-preparation | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| guest | /login | 46px [hero] | 32px [hero] | 16px [body] / 16px [body] | – / – |
| guest | /members | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | – / – |
| guest | /members/1 | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| guest | /newsroom | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| guest | /newsroom/qa-archive25-news | 40px [h1] | 28px [h1] | 18px [reader] / 17px [reader] | 32px [h2] / 24px [h2] |
| guest | /posts/1 | – | – | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| guest | /pricing | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /pricing?view=membership | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| guest | /privacy | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| guest | /refund-policy | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| guest | /register | 46px [hero] | 32px [hero] | 16px [body] / 16px [body] | – / – |
| guest | /scenarios/qa-challenge-long | 40px [h1] | 28px [h1] | 18px [reader] / 17px [reader] | 32px [h2] / 24px [h2] |
| guest | /search | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| guest | /simulators | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| guest | /simulators/capm | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | – / – |
| guest | /simulators/scrum | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | – / – |
| guest | /terms | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| guest | /terms?view=browser-data | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| guest | /terms?view=policies | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | / | – | – | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /about | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /activity-log | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /ai-resume-assistant?view=builder | 46px [hero] | 32px [hero] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /community | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /contact | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /contact?view=support | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /daily-challenge | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /daily-challenge?view=my-responses | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /dashboard | – | – | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /dashboard/daily-challenge | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /dashboard/daily-challenge/qa-challenge-long | 40px [h1] | 28px [h1] | 18px [reader] / 17px [reader] | 32px [h2] / 24px [h2] |
| member | /dashboard/features/achievements | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /dashboard/features/notifications | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /dashboard/learning | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /dashboard/learning/certificates | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /dashboard/learning/courses/pmp-exam-preparation/lessons/1 | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /dashboard/learning/my-learning | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /dashboard/learning/my-learning?tab=completed | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /dashboard/learning/my-learning?tab=highlights | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /dashboard/resume-assistant | 46px [hero] | 32px [hero] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /dashboard?growth=milestones | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /dashboard?growth=overview | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /dashboard?growth=progress | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /dashboard?growth=saved | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /dashboard?view=community | – | – | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /discover-pm | 40px [h1] | 28px [h1] | 12px [caption] / 12px [caption] | 32px [h2] / 24px [h2] |
| member | /events | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /events/create | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /exam-simulator/pmp/details | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /exams/pmp | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /exams/pmp/sample | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /exams/scrum | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /explore-ai | 86.4px [ai-campaign] | 38.4px [ai-campaign] | 20px [subhead,body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /help-center | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /help-center/contact | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /help-center/guides | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /help-center/requests | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | – / – |
| member | /how-to-purchase | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /insights | 40px [h1] | 28px [h1] | 13.12px [no size link] / 13.12px [no size link] | 32px [h2] / 24px [h2] |
| member | /insights/green-sustainable-projects | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /interview-preparation | 46px [no size link] | 32px [no size link] | 20px [no size link] / 18px [no size link] | 32px [no size link] / 24px [no size link] |
| member | /interview-preparation/results | 46px [no size link] | 32px [no size link] | 20px [no size link] / 18px [no size link] | 32px [no size link] / 24px [no size link] |
| member | /learning | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /learning/certificates | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /learning/courses/pmp-exam-preparation | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /learning/skills-check | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /learning/starting-point-result | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /learning?view=guided | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /members | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | – / – |
| member | /members/1 | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /members/1?tab=learning | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /membership | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /membership?view=billing | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /membership?view=usage | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /newsroom | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /newsroom/qa-archive25-news | 40px [h1] | 28px [h1] | 18px [reader] / 17px [reader] | 32px [h2] / 24px [h2] |
| member | /posts/1 | – | – | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /pricing | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /pricing?view=membership | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /privacy | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /refund-policy | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /saved-courses | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /saved-posts | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /scenarios/qa-challenge-long | 40px [h1] | 28px [h1] | 18px [reader] / 17px [reader] | 32px [h2] / 24px [h2] |
| member | /search | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /settings/account | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /settings/appearance | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /settings/profile/setup | – | – | – / – | 32px [h2] / 24px [h2] |
| member | /settings/profile?tab=edit | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /settings/profile?view=owner | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /settings/security | 40px [h1] | 28px [h1] | 20px [subhead] / 18px [subhead] | 32px [h2] / 24px [h2] |
| member | /simulators | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 32px [h2] / 24px [h2] |
| member | /simulators/capm | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /simulators/scrum | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | – / – |
| member | /terms | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /terms?view=browser-data | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
| member | /terms?view=policies | 40px [h1] | 28px [h1] | 16px [body] / 16px [body] | 24px [h3] / 20px [h3] |
