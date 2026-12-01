<?php

namespace App\Console\Commands;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use App\Services\Learning\LessonInteractions;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use RuntimeException;

final class SeedLessonWorkspacePreview extends Command
{
    protected $signature = 'learning:seed-workspace-preview {email : Exact email of an existing local test member}';

    protected $description = 'Create three local-only lesson workspace demo courses with sample discussions, reviews and study tools.';

    public function handle(CourseLessonProgress $progress, LessonInteractions $interactions): int
    {
        if (! app()->environment(['local', 'testing'])) {
            $this->error('Lesson workspace preview data is restricted to local and testing environments.');

            return self::FAILURE;
        }

        if (! Schema::hasTable('learning_lesson_annotations') || ! Schema::hasTable('learning_course_reviews')) {
            $this->error('Run php artisan migrate before creating lesson workspace preview data.');

            return self::FAILURE;
        }

        $member = User::query()->where('email', trim((string) $this->argument('email')))->first();
        if (! $member || $member->is_admin || $member->status !== 'active' || $member->onboarding_step < 3 || ! $member->hasVerifiedEmail()) {
            $this->error('Choose an existing active, verified, fully onboarded local test member (not an administrator).');

            return self::FAILURE;
        }

        $catalog = json_decode(file_get_contents(database_path('seeders/data/lesson-workspace-samples.json')), true, 512, JSON_THROW_ON_ERROR);
        try {
            DB::transaction(function () use ($member, $progress, $interactions, $catalog): void {
                foreach ($catalog as $index => $sample) {
                    $course = LearningCourse::query()->where('slug', $sample['slug'])->lockForUpdate()->first();
                    if ($course) {
                        // Never overwrite customized content, existing questions, notes or progress.
                        if ($course->title !== $sample['title'] || $course->summary !== $sample['summary'] || $course->access_tier !== 'free' || ! $course->is_published || $course->certificate_enabled) {
                            throw new RuntimeException('A preview course conflicts with existing content or settings. No changes were made.');
                        }
                    } else {
                        $course = $this->createCourse($sample, $index, $progress);
                    }
                    $enrolled = DB::table('learning_demo_course_enrollments')->insertOrIgnore([
                        'user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now(),
                    ]);
                    if ($enrolled) {
                        $this->seedStudyTools($member, $course, $progress, $interactions);
                    }
                }
            });
        } catch (RuntimeException $exception) {
            if (! in_array($exception->getMessage(), [
                'A preview course conflicts with existing content or settings. No changes were made.',
                'A preview author conflicts with an existing account. No changes were made.',
            ], true)) {
                throw $exception;
            }
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info('Three lesson workspace demo courses are available in My learning. Existing courses and progress were not overwritten.');
        foreach ($catalog as $sample) {
            $this->line($sample['title'].': /dashboard/learning/courses/'.$sample['slug'].'/lessons/1');
        }

        return self::SUCCESS;
    }

    private function createCourse(array $sample, int $index, CourseLessonProgress $progress): LearningCourse
    {
        $lessons = array_map(function (array $lesson): array {
            $content = array_diff_key($lesson, array_flip(['questions', 'resource', 'discussion', 'review']));

            return [...$content, 'uid' => (string) Str::uuid(), 'section_title' => $lesson['title'], 'topic_title' => $lesson['title']];
        }, $sample['lessons']);
        $course = LearningCourse::query()->create([
            'slug' => $sample['slug'], 'title' => $sample['title'], 'summary' => $sample['summary'], 'overview' => $sample['summary'].' Local demonstration content, not a certification course.',
            'category' => $sample['category'], 'level' => 'Beginner', 'minutes' => 15, 'thumbnail' => $sample['thumbnail'],
            'access_tier' => 'free', 'is_published' => true, 'sort_order' => 980 + $index, 'certificate_enabled' => false,
            'practice_enabled' => true, 'practice_question_count' => 3, 'practice_duration_minutes' => 5,
            'objectives' => array_column($lessons, 'learning_outcome'),
            'outline' => array_map(fn (array $lesson): array => ['title' => $lesson['section_title'], 'topics' => [$lesson['topic_title']]], $lessons),
            'lessons' => $lessons,
        ]);
        $authors = [$this->demoAuthor('workspace-preview-nadia@example.invalid', 'Nadia (Demo)'), $this->demoAuthor('workspace-preview-rafi@example.invalid', 'Rafi (Demo)')];
        foreach ($progress->lessons($course) as $i => $lesson) {
            $fixture = $sample['lessons'][$i];
            foreach ($fixture['questions'] as $j => $question) {
                $course->questions()->create([
                    ...$question, 'code' => 'WORKSPACE-'.($i + 1).'-'.($j + 1), 'section_title' => $lesson['section_title'],
                    'topic_title' => $lesson['topic_title'], 'lesson_uid' => $lesson['uid'], 'kind' => 'question', 'difficulty' => 'Easy', 'is_published' => true,
                ]);
            }
            $course->resources()->create([...$fixture['resource'], 'lesson_uid' => $lesson['uid'], 'section_title' => $lesson['section_title'], 'kind' => 'link', 'is_published' => true]);
            $this->seedDiscussion($course, $lesson, $fixture, $authors);
        }

        foreach ($authors as $i => $author) {
            DB::table('learning_demo_course_enrollments')->insertOrIgnore(['user_id' => $author->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
            $course->reviews()->create(['user_id' => $author->id, 'rating' => 5 - $i, 'body' => $sample['lessons'][0]['review'][$i], 'is_published' => true]);
        }

        return $course;
    }

    private function demoAuthor(string $email, string $name): User
    {
        $author = User::query()->firstOrNew(['email' => $email]);
        if ($author->exists) {
            if ($author->is_admin || $author->name !== $name) {
                throw new RuntimeException('A preview author conflicts with an existing account. No changes were made.');
            }
        } else {
            // Synthetic authors use reserved, undeliverable addresses and unknowable passwords.
            $author->forceFill(['name' => $name, 'password' => Str::random(64), 'email_verified_at' => now(), 'onboarding_step' => 3, 'is_admin' => false])->save();
        }

        return $author;
    }

    private function seedDiscussion(LearningCourse $course, array $lesson, array $fixture, array $authors): void
    {
        $scope = ['course_id' => $course->id, 'lesson_ref' => LessonInteractions::reference($lesson)];
        $time = now();
        $parent = null;
        foreach ($fixture['discussion'] as $i => $body) {
            $id = DB::table('learning_lesson_comments')->insertGetId([
                ...$scope, 'user_id' => $authors[$i % 2]->id, 'parent_id' => $parent, 'body' => $body,
                'status' => 'approved', 'version' => (string) Str::uuid(), 'created_at' => $time, 'updated_at' => $time,
            ]);
            $parent ??= $id;
        }
        foreach ($authors as $author) {
            $identity = [...$scope, 'user_id' => $author->id, 'created_at' => $time, 'updated_at' => $time];
            DB::table('learning_lesson_recommendations')->insert($identity);
        }
    }

    private function seedStudyTools(User $member, LearningCourse $course, CourseLessonProgress $progress, LessonInteractions $interactions): void
    {
        $lesson = $progress->lessons($course)[0] ?? null;
        if (! $lesson) {
            return;
        }
        // Seed private study examples only on first enrollment in this local demo course.
        $cards = $interactions->cards($lesson);
        foreach (array_slice($cards, 0, 2) as $i => $card) {
            $interactions->act($member, $course, $lesson, ['action' => 'cue', 'card' => $card['key'], 'result' => $i === 0 ? 'again' : 'got-it']);
        }
        $quote = trim(explode('.', $lesson['body'], 2)[0]);
        if ($quote !== '' && str_starts_with($lesson['body'], $quote)) {
            $interactions->act($member, $course, $lesson, ['action' => 'annotation', 'kind' => 'note', 'start' => 0, 'quote' => $quote, 'body' => 'Demo note: relate this idea to a project you have worked on.']);
        }
        $comment = DB::table('learning_lesson_comments')->where('course_id', $course->id)->where('lesson_ref', LessonInteractions::reference($lesson))->where('status', 'approved')->orderBy('id')->value('id');
        if ($comment) {
            $interactions->act($member, $course, $lesson, ['action' => 'annotation', 'kind' => 'discussion', 'comment' => $comment]);
        }
    }
}
