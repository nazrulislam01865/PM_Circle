<?php

use App\Http\Controllers\Settings\ProfileController;
use App\Http\Controllers\Settings\AccountSettingsController;
use App\Http\Controllers\Settings\ProfileEntryController;
use App\Http\Controllers\Settings\SecurityController;
use Illuminate\Auth\Middleware\RequirePassword;
use App\Http\Middleware\SyncProfileCompletionReward;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'pm.member'])->group(function () {
    Route::redirect('settings', \App\Support\ApplicationPath::url('/settings/account'));
    Route::get('settings/account', [AccountSettingsController::class, 'edit'])->middleware(['verified', 'pm.onboarded'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':account')->name('account-settings.edit');
    Route::get('settings/account/payments', [AccountSettingsController::class, 'payments'])->middleware(['verified', 'pm.onboarded', 'throttle:30,1'])->name('account-settings.payments');
    Route::patch('settings/account/email', [AccountSettingsController::class, 'email'])->middleware(['verified','pm.onboarded','throttle:5,1',\App\Http\Middleware\EnforceModuleAccess::class.':account'])->name('account-settings.email');
    Route::patch('settings/account', [AccountSettingsController::class, 'update'])->middleware(['verified', 'pm.onboarded', 'throttle:20,1'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':account')->name('account-settings.update');
    Route::post('settings/account/revoke-sessions', [AccountSettingsController::class, 'revokeOtherSessions'])->middleware(['verified', 'pm.onboarded', 'throttle:5,1'])->name('account-settings.revoke-sessions');

    Route::get('settings/profile', [ProfileController::class, 'edit'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile')->name('profile.edit');
    Route::middleware(['verified','pm.onboarded', \App\Http\Middleware\EnforceModuleAccess::class.':profile'])->group(function () {
        Route::get('settings/profile/setup', [\App\Http\Controllers\Settings\GrowthProfileSetupController::class,'show'])->name('profile.growth.setup');
        Route::patch('settings/profile/setup', [\App\Http\Controllers\Settings\GrowthProfileSetupController::class,'update'])->middleware(['throttle:30,1',SyncProfileCompletionReward::class])->name('profile.growth.setup.update');
    });
    Route::patch('settings/profile/growth/{section}', \App\Http\Controllers\Settings\GrowthProfileSectionController::class)->whereIn('section',['basic','about','experience','education','certifications','skills','links','achievements','privacy'])->middleware(['verified','pm.onboarded', 'throttle:45,1', SyncProfileCompletionReward::class, \App\Http\Middleware\EnforceModuleAccess::class.':profile'])->name('profile.growth.section');
    Route::patch('settings/profile', [ProfileController::class, 'update'])->middleware(SyncProfileCompletionReward::class)->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile')->name('profile.update');
    Route::post('settings/profile/experiences', [ProfileController::class, 'saveExperience'])->middleware(SyncProfileCompletionReward::class)->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile')->name('profile.experiences.save');
    Route::post('settings/profile/projects', [ProfileEntryController::class, 'saveProject'])->middleware(SyncProfileCompletionReward::class)->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile')->name('profile.projects.save');
    Route::delete('settings/profile/projects/{project}', [ProfileEntryController::class, 'deleteProject'])->middleware(SyncProfileCompletionReward::class)->name('profile.projects.delete');
    Route::post('settings/profile/educations', [ProfileEntryController::class, 'saveEducation'])->middleware(SyncProfileCompletionReward::class)->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile')->name('profile.educations.save');
    Route::delete('settings/profile/educations/{education}', [ProfileEntryController::class, 'deleteEducation'])->middleware(SyncProfileCompletionReward::class)->name('profile.educations.delete');
    Route::post('settings/profile/certifications', [ProfileEntryController::class, 'saveCertification'])->middleware(SyncProfileCompletionReward::class)->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile')->name('profile.certifications.save');
    Route::delete('settings/profile/certifications/{certification}', [ProfileEntryController::class, 'deleteCertification'])->middleware(SyncProfileCompletionReward::class)->name('profile.certifications.delete');
    Route::delete('settings/profile/experiences/{experience}', [ProfileController::class, 'deleteExperience'])->middleware(SyncProfileCompletionReward::class)->name('profile.experiences.delete');
    Route::post('settings/profile/cover', [ProfileController::class, 'uploadCover'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile')->name('profile.cover.upload');
    Route::post('settings/profile/avatar', [ProfileController::class, 'uploadAvatar'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile')->name('profile.avatar.upload');
    Route::delete('settings/profile/avatar', [ProfileController::class, 'removeAvatar'])->name('profile.avatar.delete');
    Route::delete('settings/profile/cover', [ProfileController::class, 'removeCover'])->name('profile.cover.delete');
    Route::post('settings/profile/resume', [ProfileController::class, 'uploadResume'])
        ->middleware('throttle:5,10')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile_import')->name('profile.resume.upload');
    Route::get('settings/profile/resume/export', [ProfileController::class, 'exportResume'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('profile.resume.export');
    Route::get('settings/profile/resume/{resume}/preview', [ProfileController::class, 'previewResume'])->name('profile.resume.preview');
    Route::delete('settings/profile/resume/{resume}', [ProfileController::class, 'removeResume'])->name('profile.resume.remove');
    Route::get('settings/profile/resume/{resume?}', [ProfileController::class, 'downloadResume'])->name('profile.resume.download');
    Route::post('settings/profile/import/start', [ProfileController::class, 'startImport'])
        ->middleware('throttle:5,10')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile_import')->name('profile.import.start');
    Route::get('settings/profile/import/{import}/status', [ProfileController::class, 'importStatus'])->name('profile.import.status');
    Route::post('settings/profile/import/{import}/retry', [ProfileController::class, 'retryImport'])
        ->middleware('throttle:3,10')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile_import')->name('profile.import.retry');
    Route::post('settings/profile/import/apply', [ProfileController::class, 'applyImport'])->middleware(SyncProfileCompletionReward::class)->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':profile_import')->name('profile.import.apply');
    Route::post('settings/profile/import/cancel', [ProfileController::class, 'cancelImport'])->name('profile.import.cancel');
});

Route::middleware(['auth', 'pm.member', 'verified'])->group(function () {
    Route::delete('settings/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    Route::get('settings/security', [SecurityController::class, 'edit'])
        ->middleware(RequirePassword::class)
        ->name('security.edit');

    Route::put('settings/password', [SecurityController::class, 'update'])
        ->middleware('throttle:6,1')
        ->name('user-password.update');

    Route::inertia('settings/appearance', 'settings/appearance')->name('appearance.edit');
});
