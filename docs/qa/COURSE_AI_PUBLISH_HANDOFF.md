# Publishing an approved AI course
The Review Queue lists only courses explicitly sent for review and approved courses waiting to be released. Saving a brief, saving a lesson or running the test does not publish anything. Mark each finished lesson reviewed and confirm both approval checks in **Review & Preview**.

In the queue, **Open publishing** opens **Publish & Versions**; it does not immediately make the course public. A publisher selects an active catalogue category when the brief topic isn't a category, then presses **Publish to catalogue**. A successful release shows its version and learner link. An invalid category or stale course stays unpublished. Previous release snapshots and learner enrolments are preserved.

**If the queue says “View publishing status”:** the workspace shows whether the site publishing switch is off or course publishing permission is missing. Creation and publication are deliberately separate permissions: a reviewer with Courses view and publish can release a course without creating one.

## Explicit site switch
AI course publishing stays off by default. To allow approved AI courses to be published on a site, its operator may set the following in that deployment's existing environment (do not replace the .env file):

```dotenv
PMWAYPOINT_AI_COURSES_PUBLISH=true
```

Refresh cached configuration from the project root using the site's normal deployment account: `php artisan config:cache` for a cache-enabled deployment, or `php artisan config:clear` for an uncached local setup. In the same environment, `php artisan tinker --execute='dump((bool) config("pmwaypoint.ai_courses_publish"));'` should return only the boolean for this switch. Reload the workspace afterwards. This does not change the payment gateway, paid checkout, public course visibility policy or AI credentials. It never automatically publishes a queued draft. No new migration is needed for this publishing correction.

## Focused verification
`php artisan test tests/Feature/Learning/AiCourses/AiCoursePublishHandoffTest.php` exercises the author/reviewer handoff, opt-out and opt-in, invalid category, retained version, duplicate click and stale approval; use an isolated testing database.
