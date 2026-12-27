# PMwaypoint — AI course-cover generation and lesson review

## Cause and correction
The original Course AI generated structured lesson text and a lesson outline, but it did not call a separate image provider or create a course cover. The publisher already supported the standard course-library image field; it had no generated cover to attach. This release adds the missing workflow without replacing existing Course AI text generation or Daily Challenge/Newsroom image settings.

## Configure course covers
1. Open Admin → AI Management → AI Setup / Course AI settings → Course generation and the new course-cover section. The actual URL in the mounted deployment is `/home/pmwayadmin/ai/course-assistant-settings#course-generation`.
2. Select an active, registered image-capable API credential, an approved and priced image model, a valid image size and optional course-cover visual guidance. Keep the existing course text model/key unchanged. The course image route is independent of Daily Challenge and Newsroom configuration. No key is hardcoded.
3. Test the exact connection. It is a metered request using the configured central budgets; the test image is not saved as a course cover. Save and enable the course cover after successful testing. Rotating the credential or changing the model, dimensions or endpoint invalidates the prior verification and requires a new test.
4. Generate a course outline. Once the saved outline is ready, the course image is separately queued when the setting is enabled. A cover prompt is grounded in the course title, topic, description, audience, outcomes, constraints, work context and actual outline. Contact details and URLs are excluded. A human reviewer still determines whether the resulting image is visually relevant and accurate; the system does not claim an AI output is semantically perfect.
5. The course workspace shows cover status and a private preview. If required, a missing, failed or stale cover must be generated and reviewed before approval and publication. For an uncertain provider result, reconcile the earlier request before retrying. No automatic paid retry is performed.
6. Review the lessons and cover, bind approval to the exact reviewed image, then use the existing publish action. The generated image is copied to the standard course-library public cover field on a successful publication. A failed release cannot silently replace a published cover.

## Existing AI-generated courses
Open the prior draft from Courses → Create course by AI → All courses. For an editable draft with a saved outline, choose Generate cover. For an approved/published draft without a cover, use **Reopen to add a cover**, generate it explicitly, review and republish. Reopening does not alter the existing released course or learner enrollment records. No old courses are bulk-generated or charged automatically. Previous released images are retained. Ordinary/manual cover upload remains available.

## Lesson review
In Review & Preview, the separate review action at the right of each lesson row uses the same existing lesson validation endpoint while the lesson stays collapsed. Opening the lesson to inspect its full content remains available. Overall review, facts/learner confirmations, stage locks and publish permissions are unchanged.

## Deployment notes
This release adds the additive migration `database/migrations/2026_12_27_030000_add_ai_course_cover_generation.php`. Back up the production database and current application files before deploying; preserve `.env`, storage and user data. Run `php artisan migrate:status` and `php artisan migrate --force` through the existing deployment procedure, checking all earlier pending migrations as well. Deploy matching client and SSR builds; rebuild config/route cache and restart PHP and existing queue workers under their established service accounts. The cover job uses the existing configured editorial queue (`ai-editorial` by default); make sure the worker serves it. Keep `COMING_SOON_ENABLED=true` to retain `/home` and the existing `/home/pmwayadmin` admin prefix. Do not deploy credentials from a ZIP. This package does not execute production migration, queue jobs or deployment automatically.

## Post reaction counter
Opening a reaction counter previously could show a temporary generic loading overlay before replacing it with the roster. The actual reaction dialog now opens directly, with its loading state inside the same surface. Roster data is still fetched on demand, not preloaded for every post. Changing tabs aborts obsolete requests and resets pagination so stale content cannot briefly replace the selected reaction list. Existing reactions, counter values, permissions and focus behavior are retained.
