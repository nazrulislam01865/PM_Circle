<?php

namespace App\Http\Controllers\Admin\AiCourses;

use App\Domain\Learning\AiCourses\CoursePublisher;
use App\Http\Controllers\Controller;
use App\Models\AiCourseRelease;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

final class AiCourseReleaseController extends Controller
{
    public function archive(Request $request, AiCourseRelease $release, CoursePublisher $publisher): RedirectResponse
    {
        $publisher->archive($release, $request->user());

        return back()->with('status', 'Removed from the catalogue. Learner enrolments and progress are kept.');
    }
}
