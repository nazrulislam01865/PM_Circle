<?php

namespace App\Services\Learning;

use App\Http\Requests\Admin\SaveLearningCourseRequest;
use App\Models\LearningCourse;
use App\Support\Admin\CourseMasterData;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use JsonException;

final class CourseBulkImporter
{
    public function __construct(private CourseAuthoring $authoring, private CourseSlugAllocator $slugs) {}

    public function import(UploadedFile $file, array $defaults = [], ?int $creatorId = null): int
    {
        return count($this->createDrafts($this->validateFile($file, $defaults), $creatorId));
    }

    public function validateFile(UploadedFile $file, array $defaults = []): array
    {
        $choices = CourseMasterData::values();
        $recordIds = [];
        if (strtolower($file->getClientOriginalExtension()) === 'xlsx') {
            $courses = (new CourseWorkbookMapper())->map((new CourseWorkbookReader())->read($file->getRealPath()), $choices, $defaults, $recordIds);
        } else {
            try {
                $courses = json_decode($file->get(), true, 64, JSON_THROW_ON_ERROR);
            } catch (JsonException) {
                throw ValidationException::withMessages(['file' => 'Invalid JSON. Use the downloadable course template.']);
            }
        }
        if (! is_array($courses) || ! array_is_list($courses) || count($courses) < 1 || count($courses) > 25) {
            throw ValidationException::withMessages(['file' => 'Include 1 to 25 courses per file.']);
        }
        $rules = SaveLearningCourseRequest::courseRules(null, $choices);
        unset($rules['cover_image'], $rules['lesson_images'], $rules['lesson_images.*'], $rules['lesson_image_indices'], $rules['lesson_image_indices.*']);
        $rules['lessons.*.image_path'] = ['prohibited'];
        $rules['category'][0] = 'nullable';
        $rules['access_tier'][0] = 'nullable';
        $allowed = array_filter(array_keys($rules), fn ($key) => ! str_contains($key, '.'));
        $validated = [];
        $slugs = [];
        $totalAttachments = 0;
        foreach ($courses as $index => $course) {
            $position = $index + 1;
            if (! is_array($course) || array_is_list($course) || array_diff(array_keys($course), $allowed)) {
                throw ValidationException::withMessages(['file' => "Course {$position}: invalid course object or unsupported field. Use the template."]);
            }
            $course['is_published'] = false;
            if (! array_key_exists('category', $course) || $course['category'] === null || $course['category'] === '') {
                $course['category'] = ($defaults['category'] ?? '') !== '' ? $defaults['category'] : null;
            }
            if (! array_key_exists('access_tier', $course) || $course['access_tier'] === null || $course['access_tier'] === '') {
                $course['access_tier'] = ($defaults['access_tier'] ?? '') !== '' ? $defaults['access_tier'] : null;
            }
            $validator = Validator::make($course, $rules);
            SaveLearningCourseRequest::validateRelationships($validator, $course);
            if ($validator->fails()) {
                $errors = [];
                foreach (array_slice($validator->errors()->toArray(), 0, 20, true) as $field => $messages) {
                    $errors["courses.{$index}.{$field}"] = "Course {$position} ({$field}): ".$messages[0];
                }
                throw ValidationException::withMessages($errors);
            }
            $data = $validator->validated();
            $slug = Str::slug($data['title']);
            if ($slug === '' || strlen($slug) > 100 || isset($slugs[$slug])) {
                throw ValidationException::withMessages(['file' => "Course {$position}: choose a unique title that produces a valid course link."]);
            }
            $slugs[$slug] = true;
            [$data, $attachments] = $this->authoring->prepare($data);
            foreach ($attachments as $lesson) {
                $totalAttachments += count($lesson['questions']) + count($lesson['links']);
            }
            if ($totalAttachments > 1000) {
                throw ValidationException::withMessages(['file' => 'A batch may contain at most 1,000 knowledge checks and reference links.']);
            }
            $sourceIds = [];
            foreach ($data['lessons'] as $i => $lesson) {
                if (isset($recordIds[$index][$i])) $sourceIds[$lesson['uid']] = $recordIds[$index][$i];
            }
            $validated[] = [$slug, $data, $attachments, $sourceIds];
        }
        $available = $this->slugs->available(array_keys($slugs));
        $existing = array_keys(array_filter($available, fn ($slug) => $slug === null));
        if ($existing) {
            throw ValidationException::withMessages(['file' => 'These courses already exist in the Course library (including drafts): '.implode(', ', $existing).'. Edit or delete the existing course before importing again. No courses imported.']);
        }
        foreach ($validated as &$entry) {
            $entry[0] = $available[$entry[0]];
        }
        unset($entry);

        return $validated;
    }

    public function createDrafts(array $validated, ?int $creatorId = null): array
    {
        try {
            return DB::transaction(function () use ($validated, $creatorId): array {
                $ids = [];
                foreach ($validated as [$slug, $data, $attachments]) {
                    $course = LearningCourse::query()->create([...$data, 'slug' => $slug, 'created_by' => $creatorId]);
                    $this->authoring->attach($course, $attachments);
                    $ids[] = $course->id;
                }
                return $ids;
            });
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['file' => 'A course was created concurrently with the same link. No courses imported. Refresh and retry.']);
        }
    }
}
