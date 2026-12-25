<?php

namespace App\Http\Controllers\Admin\AiCourses;

use Illuminate\Http\RedirectResponse;

trait RespondsWithWarning
{
    /** Success message, plus a warning when the edit removed review progress (approved quirk fix). */
    private function saved(?string $warning, string $status): RedirectResponse
    {
        $response = back()->with('status', $status);

        return $warning ? $response->with('warning', $warning) : $response;
    }
}
