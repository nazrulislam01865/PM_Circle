<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\Learning\Versions\CourseContentReferences;
use App\Domain\Learning\Versions\CourseVersions;
use App\Domain\Learning\Versions\LearnerRecords;
use App\Domain\Learning\Versions\LibraryMerge;
use App\Http\Requests\Admin\SaveLearningCourseRequest;
use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use App\Models\AiCourseRelease;
use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseAuthoring;
use App\Services\Learning\CourseSlugAllocator;
use App\Services\Learning\CourseWorkbookMapper;
use App\Support\Admin\CourseMasterData;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Publishes an approved draft to the learner catalogue. Blocked unless PMWAYPOINT_AI_COURSES_PUBLISH
 * is on (Free-launch rule: only tested, approved, non-AI courses). A republish updates the same
 * learning_courses row so enrolled learners keep the course.
 */
final class CoursePublisher
{
    public const DISABLED = 'Publishing AI-generated courses is switched off for the Free launch. Only tested, approved, non-AI courses can be published until PMWAYPOINT_AI_COURSES_PUBLISH is turned on.';

    public function __construct(private readonly CourseAuthoring $authoring, private readonly CourseSlugAllocator $slugs, private readonly CourseVersions $versions) {}

    public const CATEGORY_ERROR = 'Choose a catalogue category before publishing. The course topic is not one of the active course categories.';

    /**
     * The catalogue category this draft would publish under: the one chosen at publish time (kept in the brief),
     * otherwise the topic when it is itself an active course category, otherwise null.
     */
    public static function category(AiCourseDraft $draft): ?string
    {
        $active = CourseMasterData::values()['course_category'];
        foreach ([$draft->brief['category'] ?? null, $draft->topic] as $candidate) {
            if (is_string($candidate) && in_array($candidate, $active, true)) {
                return $candidate;
            }
        }

        return null;
    }

    /**
     * What learners would see after publishing this draft, including the parts that stay as the Course library has them.
     *
     * @return array{state: array<string, mixed>, kept: list<string>, conflicts: list<string>}
     */
    public function candidate(AiCourseDraft $draft, LearningCourse $course, ?string $category = null, bool $replace = false): array
    {
        $choices = CourseMasterData::values();
        $live = CourseVersions::state($course);
        $data = $this->courseData($draft, array_values($draft->lessons()->get()->all()), AiCourseOptions::TIER_ACCESS[$draft->tier] ?? $course->access_tier,
            $category ?? self::category($draft) ?? $course->category, $choices['course_takeaway_type'] ?? []);
        $release = $draft->releases()->orderByDesc('revision')->first();
        $merged = $release ? LibraryMerge::merge($this->produced($release), $live, $data, $replace) : ['data' => $data, 'kept' => [], 'conflicts' => []];
        $state = [...$live, ...array_intersect_key($merged['data'], array_flip(CourseVersions::FIELDS)), 'cover_path' => $course->cover_path];
        foreach ($data['lessons'] as $lesson) {
            $change = LibraryMerge::questions($release ? $this->checks($release, $lesson['uid']) : [], $lesson['knowledge_checks']);
            $state['questions'][$lesson['uid']] = [...array_filter($live['questions'][$lesson['uid']] ?? [], fn (array $question): bool => ! in_array($question['prompt'], $change['remove'], true)), ...array_map(CourseVersions::question(...), $change['add'])];
        }
        foreach ($state['lessons'] as $index => $lesson) {
            unset($state['lessons'][$index]['knowledge_checks']);
        }
        $bytes = $release && $draft->cover_image_path !== null ? CourseCoverAsset::bytes($draft) : null;
        if ($bytes !== null && ! hash_equals($this->coverDigest($release), hash('sha256', $bytes))) {
            $state['cover_path'] = 'new cover';
            if ($this->libraryCover($release, $course)) $merged[$replace ? 'kept' : 'conflicts'][] = 'Course cover';
        }

        return ['state' => $state, 'kept' => $merged['kept'], 'conflicts' => $merged['conflicts']];
    }

    /** The course as this release wrote it, before anything from the library was kept. Older releases recorded only the lessons. */
    private function produced(AiCourseRelease $release): array
    {
        return $release->snapshot['produced'] ?? ['title' => $release->title, 'lessons' => $release->snapshot['course_lessons'] ?? []];
    }

    /** @return list<array<string, mixed>> the knowledge checks this release published for one lesson */
    private function checks(AiCourseRelease $release, string $uid): array
    {
        $lesson = collect($release->snapshot['lessons'] ?? [])->firstWhere('uid', $uid);

        return $lesson ? array_map(CourseKnowledgeChecks::bankShape(...), CourseKnowledgeChecks::stored($lesson['content'] ?? [])) : [];
    }

    private function coverDigest(AiCourseRelease $release): string
    {
        $path = $release->snapshot['cover_path'] ?? null;

        return (string) ($release->snapshot['cover_digest'] ?? ($path && Storage::disk('public')->exists($path) ? hash('sha256', (string) Storage::disk('public')->get($path)) : ''));
    }

    /** Somebody replaced the cover in the Course library after this release. */
    private function libraryCover(AiCourseRelease $release, LearningCourse $course): bool
    {
        return $course->cover_path !== null && $course->cover_path !== ($release->snapshot['cover_path'] ?? null);
    }

    /**
     * @param  string|null  $category  catalogue category chosen on Publish & Versions; the free-text topic stays the AI brief topic
     * @param  array{note?: string|null, notify?: bool, override?: string|null, library?: string|null}  $update  what learners are told, a super admin's reason, and which side wins (keep or replace) where the library was changed too
     */
    public function publish(AiCourseDraft $draft, User $user, ?string $category = null, array $update = []): AiCourseRelease
    {
        if (! CourseAccess::publishEnabled()) {
            throw ValidationException::withMessages(['publish' => self::DISABLED]);
        }

        // This invocation owns its new immutable public file. Never replace/delete a previous release's cover.
        $newPath = CourseCoverAsset::RELEASE_DIRECTORY.Str::uuid().'.webp';
        $didWrite = false;
        try {
            return DB::transaction(function () use ($draft, $user, $category, $update, $newPath, &$didWrite): AiCourseRelease {
                return $this->publishLocked($draft, $user, $category, $update, $newPath, $didWrite);
            }, 3);
        } catch (\Throwable $error) {
            if ($didWrite) {
                // A lost database acknowledgement can leave the commit outcome uncertain.
                // Prefer an orphan over deleting a cover still attached to a real release.
                try {
                    if (! LearningCourse::withTrashed()->where('cover_path', $newPath)->exists()) {
                        Storage::disk('public')->delete($newPath);
                    }
                } catch (\Throwable $cleanupError) {
                    report($cleanupError);
                }
            }

            throw $error;
        }
    }

    private function publishLocked(AiCourseDraft $draft, User $user, ?string $category, array $update, string $newPath, bool &$didWrite): AiCourseRelease
    {
        $draft = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
        $lessons = $draft->lessons()->lockForUpdate()->get();
        if ($draft->stage !== 'approved' || $lessons->isEmpty() || $lessons->contains(fn (AiCourseLesson $lesson): bool => $lesson->reviewed_at === null)) {
            throw ValidationException::withMessages(['publish' => 'Only an approved course with every lesson reviewed can be published.']);
        }
        if (CourseStage::progress($draft, $lessons)['maxStep'] < 5) {
            throw ValidationException::withMessages(['publish' => 'This approval is no longer current. Reopen the draft, run the structure test and approve the current lessons before publishing.']);
        }
        if ($draft->releases()->count() >= AiCourseOptions::MAX_RELEASES) {
            throw ValidationException::withMessages(['publish' => 'Release storage for this course is full.']);
        }
        $choices = CourseMasterData::values();
        $access = AiCourseOptions::TIER_ACCESS[$draft->tier] ?? null;
        $category = $category !== null && trim($category) !== '' ? trim($category) : self::category($draft);
        if ($category === null || ! in_array($category, $choices['course_category'], true)) {
            throw ValidationException::withMessages(['publish' => self::CATEGORY_ERROR]);
        }
        if (! in_array($access, array_intersect($choices['course_access'], ['free', 'paid', 'pro']), true)) {
            throw ValidationException::withMessages(['publish' => "The {$draft->tier} access plan is not an active course membership option."]);
        }
        $course = $draft->learning_course_id ? LearningCourse::withTrashed()->whereKey($draft->learning_course_id)->lockForUpdate()->first() : null;
        if ($course?->trashed()) {
            throw ValidationException::withMessages(['publish' => 'The course published from this draft was deleted from the course library. Restore it or start a new draft.']);
        }
        $data = $this->courseData($draft, array_values($lessons->all()), $access, $category, $choices['course_takeaway_type'] ?? []);
        // The certificate is an administrator's decision: a republish never switches it off.
        $data['certificate_enabled'] = (bool) $course?->certificate_enabled;
        $validator = Validator::make($data, SaveLearningCourseRequest::courseRules($course, $choices));
        SaveLearningCourseRequest::validateRelationships($validator, $data);
        if ($validator->fails()) {
            throw ValidationException::withMessages(['publish' => 'This course cannot be published yet: '.$validator->errors()->first()]);
        }
        $validated = $validator->validated();
        // Keep the authoring lesson UIDs as the course lesson UIDs, on the first publish and on every republish.
        [$data, $attachments] = $this->authoring->prepare($validated, [...(is_array($existing = $course?->getAttribute('lessons')) ? $existing : []), ...$validated['lessons']]);
        $coverBytes = $coverDigest = null;
        $produced = array_diff_key($data, ['is_published' => 0, 'certificate_enabled' => 0]);
        $last = $course ? $draft->releases()->orderByDesc('revision')->first() : null;
        $approvedCover = $draft->qa['approved_cover_version'] ?? null;
        if (CourseCoverWorkflow::required($draft) || $approvedCover !== null || $draft->cover_image_path !== null) {
            if (CourseCoverWorkflow::state($draft) !== 'ready' || ($coverBytes = CourseCoverAsset::bytes($draft)) === null) {
                throw ValidationException::withMessages(['publish' => CourseCoverAsset::NOT_READY]);
            }
            if (! is_string($approvedCover) || ! hash_equals($approvedCover, CourseCoverAsset::version($draft))
                || ! hash_equals((string) ($draft->qa['approved_cover_digest'] ?? ''), hash('sha256', $coverBytes))) {
                throw ValidationException::withMessages(['publish' => 'The course cover has changed since approval. Reopen the course and review its current cover.']);
            }
            $coverDigest = hash('sha256', $coverBytes);
            if ($last !== null && $course->cover_path !== null && hash_equals($this->coverDigest($last), $coverDigest)) {
                // The same cover as before: the live one stays, also when it was replaced in the Course library.
                $coverBytes = null;
            } elseif ($last !== null && $this->libraryCover($last, $course) && ($update['library'] ?? null) !== 'replace') {
                if (($update['library'] ?? null) !== 'keep') $this->chooseLibrary();
                $coverBytes = null;
            } else {
                $data['cover_path'] = $newPath;
            }
        }
        if ($course === null) {
            // Learners can practise with the generated questions straight away. Later changes in the course library are kept.
            $questions = array_sum(array_map(fn (array $row): int => count($row['questions']), $attachments));
            if ($questions > 0) {
                $data += ['practice_enabled' => true, 'practice_question_count' => min(20, $questions), 'practice_duration_minutes' => max(5, min(20, $questions) * 2)];
            }
            // Long titles keep a readable link: cut at a word, leaving room for a "-2" style suffix.
            $base = Str::slug($draft->title);
            if (strlen($base) > 90) {
                $base = rtrim(substr($base, 0, (int) (strrpos(substr($base, 0, 91), '-') ?: 90)), '-');
            }
            $slug = $base !== '' && strlen($base) <= 100 ? $this->slugs->available([$base])[$base] : null;
            if ($slug === null) {
                throw ValidationException::withMessages(['publish' => 'A course with this link already exists. Change the course title before publishing.']);
            }
            $course = LearningCourse::query()->create([...$data, 'slug' => $slug, 'created_by' => $draft->created_by ?? $user->id]);
        } else {
            if (CourseVersions::available()) $this->versions->sync($course);
            $before = CourseVersions::state($course);
            if ($last !== null) {
                $merged = LibraryMerge::merge($this->produced($last), $before, $data, ($update['library'] ?? null) === 'replace');
                if ($merged['conflicts'] !== [] && ! in_array($update['library'] ?? null, ['keep', 'replace'], true)) $this->chooseLibrary();
                $data = $merged['data'];
                CourseContentReferences::lessons($course, $data, release: true);
                foreach ($attachments as $index => $lesson) {
                    $change = LibraryMerge::questions($this->checks($last, $lesson['uid']), $lesson['questions']);
                    // Earlier questions are unpublished, not deleted, so learner answers keep their question. The unchanged ones stay as they are.
                    if ($change['remove'] !== []) {
                        DB::table('learning_course_questions')->where('course_id', $course->id)->where('lesson_uid', $lesson['uid'])->whereIn('prompt', $change['remove'])
                            ->where('is_published', true)->update(['is_published' => false, 'updated_at' => now()]);
                    }
                    $attachments[$index]['questions'] = $change['add'];
                }
            }
            $course->update($data);
        }
        // Lesson pictures are private to the draft until now. The course gets its own copies.
        $lessonsWithPictures = LessonPictures::publish($data['lessons'], $draft, $course->id, $user->id);
        if ($lessonsWithPictures !== $data['lessons']) {
            $data['lessons'] = $lessonsWithPictures;
            $course->update(['lessons' => $lessonsWithPictures]);
        }
        $this->authoring->attach($course, $attachments);
        $revision = (int) $draft->releases()->max('revision') + 1;
        $draft->releases()->whereNull('archived_at')->update(['archived_at' => now(), 'archived_by' => $user->id, 'updated_at' => now()]);
        $release = AiCourseRelease::query()->create([
            'draft_id' => $draft->id, 'revision' => $revision, 'learning_course_id' => $course->id,
            'title' => $draft->title, 'tier' => $draft->tier, 'level' => $draft->level, 'lesson_count' => $lessons->count(),
            'snapshot' => [
                'topic' => $draft->topic, 'category' => $category, 'audience' => $draft->audience, 'blurb' => $draft->blurb, 'brief' => $draft->brief,
                'lessons' => $lessons->map(fn (AiCourseLesson $lesson): array => [
                    'uid' => $lesson->uid, 'title' => $lesson->title, 'module' => $lesson->module, 'outcome' => $lesson->outcome,
                    'minutes' => $lesson->minutes, 'content' => $lesson->content,
                ])->values()->all(),
                'fingerprint' => CourseStructureCheck::fingerprint($draft, $lessons),
                // The learner lesson shape of this version, used for per-version lesson analytics.
                'course_lessons' => $data['lessons'],
                // What this draft wrote, so the next publish can tell changes made in the Course library apart.
                'produced' => $produced,
                'cover_digest' => $coverDigest,
                'cover_path' => str_starts_with((string) $course->cover_path, CourseCoverAsset::RELEASE_DIRECTORY) ? $course->cover_path : null,
            ],
            'published_by' => $user->id,
        ]);
        // Remember the category so a republish uses it without asking again.
        $draft->forceFill(['brief' => [...($draft->brief ?? []), 'category' => $category], 'stage' => 'published', 'learning_course_id' => $course->id, 'published_release_id' => $release->id])->save();
        if (! CourseVersions::available()) {
            if (isset($before)) app(LearnerRecords::class)->carry($course->id, $before['lessons'] ?? [], $course->lessons ?? []);
        } elseif (isset($before)) {
            $this->versions->publish($course, $before, [...$update, 'source' => 'ai', 'user' => $user, 'release_id' => $release->id]);
        } else {
            $this->versions->sync($course);
        }
        DB::table('activity_audit_events')->insert([
            'actor_id' => $user->id, 'member_id' => $user->id, 'event' => 'ai_course_published', 'subject_id' => $release->id, 'occurred_at' => now(),
        ]);

        // Do not place the private draft on the public disk until every release and authoring check passed.
        if ($coverBytes !== null) {
            $didWrite = true;
            if (! Storage::disk('public')->put($newPath, $coverBytes)) {
                throw ValidationException::withMessages(['publish' => 'Could not save the course cover. The course was not published.']);
            }
        }

        return $release;
    }

    private function chooseLibrary(): never
    {
        throw ValidationException::withMessages(['library' => 'Some parts were changed both here and in the Course library. Choose which version learners should get.']);
    }

    /** Remove a release from the catalogue. Existing enrolments, progress and learner records are kept. */
    public function archive(AiCourseRelease $release, User $user): void
    {
        DB::transaction(function () use ($release, $user): void {
            $release = AiCourseRelease::query()->whereKey($release->id)->lockForUpdate()->firstOrFail();
            if ($release->archived_at !== null) {
                throw ValidationException::withMessages(['release' => 'This version is already archived.']);
            }
            $release->forceFill(['archived_at' => now(), 'archived_by' => $user->id])->save();
            // The course row is shared by every release of a draft: take it out of the catalogue only when no live release remains.
            $live = AiCourseRelease::query()->where('learning_course_id', $release->learning_course_id)->whereNull('archived_at')->exists();
            if ($release->learning_course_id && ! $live) {
                LearningCourse::query()->whereKey($release->learning_course_id)->update(['is_published' => false, 'updated_at' => now()]);
            }
            DB::table('activity_audit_events')->insert([
                'actor_id' => $user->id, 'member_id' => $user->id, 'event' => 'ai_course_archived', 'subject_id' => $release->id, 'occurred_at' => now(),
            ]);
        }, 3);
    }

    /**
     * Map the draft to the learner course shape accepted by the course editor (SaveLearningCourseRequest::courseRules).
     *
     * @param  list<AiCourseLesson>  $lessons
     * @param  list<string>  $takeawayTypes  active takeaway types from master data
     * @return array<string, mixed>
     */
    private function courseData(AiCourseDraft $draft, array $lessons, string $access, string $category, array $takeawayTypes): array
    {
        $brief = $draft->brief ?? [];
        $bangla = ($brief['language'] ?? '') === 'Bangla';
        $details = CourseDetails::published($draft, $lessons);
        $references = array_values($brief['references'] ?? []);
        $outline = [];
        foreach ($lessons as $lesson) {
            $module = self::fit($lesson->module, 200);
            $outline[$module] ??= ['title' => $module, 'topics' => [], 'summary' => self::fit($details['modules'][$lesson->module] ?? '', 10000)];
            $outline[$module]['topics'][] = self::fit($lesson->title, 200);
        }
        $objectives = array_map(fn (string $goal): string => self::fit($goal, 300), array_slice($brief['goals'] ?? [], 0, 30));
        if ($objectives === []) {
            $objectives = array_values(array_filter(array_map(fn (AiCourseLesson $lesson): string => self::fit($lesson->outcome, 300), array_slice($lessons, 0, 3))));
        }

        return [
            // The AI brief has no length limit; the Course library does, so long text is shortened here. The draft keeps the full text.
            'title' => self::fit($draft->title, 180),
            'summary' => self::fit($draft->blurb, 5000),
            'overview' => self::fit($details['overview'], 10000),
            'category' => $category,
            'level' => AiCourseOptions::LEVEL_MAP[$draft->level] ?? $draft->level,
            'minutes' => max(1, array_sum(array_map(fn (AiCourseLesson $lesson): int => $lesson->minutes, $lessons))),
            'access_tier' => $access,
            'is_published' => true,
            'presentation' => [
                'type' => 'Professional development', 'tags' => $details['tags'], 'faq' => $details['faq'], 'practice_examples' => [],
                'provider_name' => 'PMwaypoint by ITQAN', 'provider_description' => 'Project management learning and exam preparation resources.',
                'audience' => self::fit($draft->audience, 10000), 'language' => $brief['language'] ?? 'English',
                'source_attribution' => self::fit(CourseDetails::citationText(CourseDetails::citations($references)), 10000),
                'course_note' => self::fit($details['note'], 10000),
            ],
            'objectives' => $objectives,
            'outline' => array_values($outline),
            'lessons' => array_map(function (AiCourseLesson $lesson) use ($references, $takeawayTypes, $bangla): array {
                $content = $lesson->content ?? [];
                $sections = array_map(fn (array $block): array => ['heading' => $block['title'],
                    // A main heading would start a new section in the library editor, so it stays a subheading.
                    'body' => CourseRichFigures::withoutSuggestions(preg_replace('/^## /m', '### ', $block['text']) ?? $block['text'])], $content['blocks'] ?? []);
                $quiz = $content['quiz'] ?? ['q' => '', 'options' => [], 'correct' => 0, 'why' => ''];
                $letters = ['A', 'B', 'C'];
                $lettered = [];
                foreach (array_values($quiz['options']) as $index => $option) {
                    $lettered[] = ($letters[$index] ?? '?').'. '.$option;
                }
                $options = implode("\n", $lettered);

                $quizCard = ['question' => trim($quiz['q']."\n\n".$options), 'answer' => trim(($letters[$quiz['correct']] ?? 'A').'. '.($quiz['options'][$quiz['correct']] ?? '')."\n\n".$quiz['why'])];
                $scenario = is_array($content['scenario'] ?? null) && trim((string) ($content['scenario']['question'] ?? '')) !== '' && trim((string) ($content['scenario']['answer'] ?? '')) !== ''
                    ? ['question' => (string) $content['scenario']['question'], 'answer' => (string) $content['scenario']['answer']] : null;
                $pairs = fn (string $key, string $a, string $b): array => array_values(array_map(fn (array $row): array => [$a => (string) ($row[$a] ?? ''), $b => (string) ($row[$b] ?? '')], array_filter(is_array($content[$key] ?? null) ? $content[$key] : [], 'is_array')));

                $takeaways = array_values(array_filter(array_map('trim', $content['takeaways'] ?? [])));
                $example = trim((string) ($content['example'] ?? ''));
                $when = trim((string) ($content['when_to_apply'] ?? ''));
                $citations = self::lessonCitations($references, $content['references'] ?? []);

                return [
                    'uid' => $lesson->uid,
                    'section_title' => self::fit($lesson->module, 200),
                    'topic_title' => self::fit($lesson->title, 200),
                    'title' => self::fit($lesson->title, 200),
                    'lesson_type' => 'reading',
                    'learning_outcome' => self::fit($lesson->outcome, 10000),
                    'read_minutes' => $lesson->minutes,
                    'reading_sections' => $sections,
                    'body' => CourseWorkbookMapper::readingBody($sections),
                    // Headings, lists, highlights and callouts are shown as formatted text.
                    'reading_formatted' => true,
                    'reading_heading' => self::fit((string) ($content['reading_heading'] ?? ''), 200),
                    'takeaway' => implode("\n", $takeaways),
                    'example' => $example,
                    'when_to_apply' => $when,
                    'application' => $content['prompt'] ?? '',
                    ...self::takeawayRows($takeaways, $example, (string) ($content['prompt'] ?? ''), $when, $takeawayTypes, $bangla),
                    'references' => CourseDetails::citationText($citations),
                    'reference_citations' => $citations,
                    // The three-option lesson quiz stays with the lesson as a second recall card: the question bank needs four options.
                    'cue_cards' => [['question' => $content['cue']['front'] ?? '', 'answer' => $content['cue']['back'] ?? ''], $quizCard],
                    // Drafts saved before practice scenarios existed keep the quiz as their practice scenario.
                    'practice_scenario' => $scenario ?? $quizCard,
                    'glossary' => $pairs('glossary', 'term', 'meaning'),
                    'faq' => $pairs('faq', 'question', 'answer'),
                    // Written to learning_course_questions with this lesson's uid by CourseAuthoring.
                    'knowledge_checks' => array_map(fn (array $check): array => self::feedback(CourseKnowledgeChecks::bankShape($check), $sections, $bangla), CourseKnowledgeChecks::stored($content)),
                ];
            }, $lessons),
        ];
    }

    /**
     * One labelled row per takeaway. Types that are switched off in master data are not used.
     *
     * @param  list<string>  $takeaways
     * @param  list<string>  $active
     * @return array{takeaway_rows?: list<array{type: string, topic: string, remember: string}>}
     */
    private static function takeawayRows(array $takeaways, string $example, string $practice, string $when, array $active, bool $bangla): array
    {
        $type = fn (string ...$wanted): ?string => array_values(array_intersect($wanted, $active))[0] ?? null;
        $rows = array_map(fn (string $text): array => [$type('idea', 'definition'), '', $text], $takeaways);
        $rows[] = [$type('example', 'idea'), '', $example];
        $rows[] = [$type('practical_implication', 'idea'), '', $practice];
        $whenType = $type('when_to_apply', 'idea');
        $rows[] = [$whenType, $whenType === 'when_to_apply' ? '' : ($bangla ? 'কখন ব্যবহার করবেন' : 'When to apply'), $when];
        $rows = array_values(array_filter($rows, fn (array $row): bool => trim($row[2]) !== ''));
        // Without the needed types the library builds its table from the separate fields, as before.
        if ($rows === [] || in_array(null, array_column($rows, 0), true)) {
            return [];
        }

        return ['takeaway_rows' => array_map(fn (array $row): array => ['type' => $row[0], 'topic' => $row[1], 'remember' => $row[2]], $rows)];
    }

    /**
     * The author's references this lesson uses, or all of them when none was picked. Never adds a source.
     *
     * @param  list<string>  $references
     * @param  list<int>  $numbers
     * @return list<array{source_title: string, source_locator: string}>
     */
    private static function lessonCitations(array $references, array $numbers): array
    {
        $picked = array_values(array_filter(array_map(fn (int $number): ?string => $references[$number - 1] ?? null, array_filter($numbers, 'is_int'))));
        $rows = CourseDetails::citations($picked ?: $references);
        while ($rows !== [] && mb_strlen(CourseDetails::citationText($rows)) > 5000) {
            array_pop($rows);
        }

        return $rows;
    }

    /** @param  list<array{heading: string, body: string}>  $sections */
    private static function feedback(array $check, array $sections, bool $bangla): array
    {
        $heading = $sections[($check['revisit_section_order'] ?? 0) - 1]['heading'] ?? null;
        if ($heading === null) {
            unset($check['revisit_section_order']);

            return $check;
        }

        return $check + ['incorrect_feedback' => $bangla ? "ঠিক হয়নি। পাঠের “{$heading}” অংশটি আবার দেখে চেষ্টা করুন।" : "Not quite. Read “{$heading}” again, then try once more."];
    }

    /** Shorten text to a Course library field limit at a word boundary, marking the cut with an ellipsis. */
    private static function fit(string $text, int $limit): string
    {
        $text = trim($text);
        if (mb_strlen($text) <= $limit) {
            return $text;
        }
        $cut = mb_substr($text, 0, $limit - 1);
        $space = mb_strrpos($cut, ' ');

        return rtrim($space !== false && $space > $limit * 0.8 ? mb_substr($cut, 0, $space) : $cut).'…';
    }
}
