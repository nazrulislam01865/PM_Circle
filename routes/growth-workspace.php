<?php

use App\Http\Controllers\Dashboard\GrowthHabitController;
use Illuminate\Support\Facades\Route;

Route::put('/dashboard/growth/habits/{habit}', GrowthHabitController::class)
    ->whereIn('habit', ['challenge', 'news', 'community'])
    ->middleware(['auth', 'pm.member', 'verified', 'pm.onboarded', 'throttle:45,1,growth-habits:'])
    ->name('growth.habits.update');
