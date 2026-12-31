<?php

namespace Tests\Concerns;

use App\Domain\Learning\Versions\CourseEdits;
use App\Models\LearningCourse;
use Illuminate\Testing\TestResponse;

/** Changes to a live course wait until an admin publishes them as one update. */
trait PublishesCourseUpdates
{
    protected function publishCourseUpdate(LearningCourse $course, array $answers = []): TestResponse
    {
        $course = $course->fresh();

        return $this->post("/pmwayadmin/learning/courses/{$course->id}/update", ['revision' => CourseEdits::revision($course, CourseEdits::pending($course)), ...$answers]);
    }
}
