# Local lesson workspace samples

The optional preview command creates three clearly labeled **Workspace Demo** courses in a local/testing database, and enrolls only the selected existing test member. No existing catalog courses, paid access rules, existing progress, or certificates are overwritten. It is not included in the default database seeder and refuses production execution.

## Setup

From your project root, preserve the existing `.env`, run `php artisan migrate`, `php artisan optimize:clear`, then `npm run types:check` and `npm run build`. With an active, verified, fully onboarded local member account, run:

```bash
php artisan learning:seed-workspace-preview "your-test-member@example.com"
```

Replace the example address with the email you already use to sign in locally. Sign in and open **Learn & practise → My learning → Continue learning**. The command prints direct lesson links.

| Course | Lessons | Content |
| --- | --- | --- |
| Project Management Foundations (Workspace Demo) | Project management foundations; Stakeholder scenarios | First lesson has a bundled 15-second silent educational MP4 and transcript; second is reading-only. |
| Agile & Scrum Fundamentals (Workspace Demo) | Agile values and principles; Scrum team and events | Reading-only, with linked Agile Manifesto and Scrum Guide references. |
| Risk Management in Projects (Workspace Demo) | Identify and assess risk; Plan risk responses | Reading-only, including risk-register and response examples. |

Each first lesson includes six cue cards in two sets, three knowledge checks, two recommendations, one discussion thread with two replies, two sample reviews (5 and 4 stars), and first-enrollment private note and saved discussion examples. Two cards are marked tried for the selected test member; one is immediately due and one is scheduled seven days later. Second lessons include three cue cards and three questions, discussions and reviews. All knowledge checks begin unanswered. No lesson is automatically completed and demo certificates are disabled. Standard completion/achievement behavior still applies if the tester manually completes the demo courses.

Discussion and review content is fictional and authored by clearly named Demo accounts with reserved `example.invalid` addresses and random passwords. Pre-approved sample fixtures are only inserted in local/testing; actual member submissions continue through the existing moderation service. The seed command preserves existing demo records and does not restore user-deleted notes on reruns. Conflicting course or demo-author identities cause the transaction to roll back. The original `learning:seed-preview` command remains unchanged.

The demo MP4 is bundled at `public/demo/learning/delivery-approaches.mp4`, so there is no external video hosting requirement. It is a non-sensitive public sample clip; the lesson workspace continues to enforce enrollment. The relative media path exception is limited to this exact clip and course, and the admin validation exception is limited to local/testing. All other lesson video URLs still require HTTPS.

## Verification

`php artisan test --filter=SeedLessonWorkspacePreviewTest` covers sample counts, enrollment scope, lesson projection, preservation of existing data, repeat runs and production refusal. Full test execution requires installed Composer dependencies and a configured test database. The new sample data does not require an additional migration beyond the previous lesson workspace migration.
