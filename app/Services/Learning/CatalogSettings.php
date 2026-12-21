<?php

namespace App\Services\Learning;

use App\Support\RequestMemo;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

final class CatalogSettings
{
    private const CACHE_KEY = 'pmwaypoint:learning-catalog-settings:v2';

    public const DEFAULTS = [
        'title' => 'Learn in small steps',
        'description' => 'Short, reading-first courses with practical checks you can finish at your own pace.',
        'starting_enabled' => true,
        'starting_title' => 'Find Your Starting Point',
        'starting_description' => 'Find courses that match your learning goals, available study time and access preferences.',
        'starting_button' => 'Find my starting point',
        'topics_enabled' => true,
        'search_placeholder' => 'Agile, risk or stakeholder',
        'detail_button' => 'View details',
        'empty_title' => 'No matching courses',
        'empty_description' => 'Try changing your search or filters.',
        'filter_search' => 'Search',
        'filter_topic' => 'Topic',
        'filter_all_topics' => 'All topics',
        'filter_plan' => 'Plan',
        'filter_any_plan' => 'Any plan',
        'filter_level' => 'Level',
        'filter_all_levels' => 'All levels',
        'filter_apply' => 'Apply filters',
        'filter_reset' => 'Reset',
        'card_continue' => 'Continue learning',
        'card_free' => 'Start free course',
        'card_view' => 'View course',
        'card_saved' => 'Saved ✓',
        'card_save' => 'Save course',
        'tools_title' => 'More learning tools',
        'tools_guided' => 'Guided course finder',
        'tools_paths' => 'Learning paths',
        'tools_practice' => 'Practice & quiz',
        'tools_exams' => 'Exam simulators',
        'fallback_cover' => '',
        'fallback_icon' => '',
        'filter_title' => 'Find a course',
        'catalogue_title' => 'Course catalogue',
        'continue_eyebrow' => 'Pick up where you left off',
        'continue_title' => 'My Learning',
        'continue_button' => 'Continue learning',
        'outcomes_title' => 'What you’ll learn',
        'audience_title' => 'Who it’s for',
        'syllabus_title' => 'Course syllabus',
        'syllabus_empty' => 'No lessons have been published yet.',
        'access_title' => 'Start learning',
        'progress_title' => 'Your progress',
        'certificate_title' => 'Completion certificate',
        'certificate_description' => 'Complete the course requirements to earn a PMwaypoint course completion certificate, not a professional credential.',
        'feedback_title' => 'Course feedback',
        'extras_title' => 'Reviews, resources and course details',
        'detail_overview' => 'About this course',
        'detail_curriculum' => 'Course curriculum',
        'detail_provider' => 'Course provider',
        'detail_practice' => 'Practice & Exams',
        'detail_reviews' => 'Learner reviews',
        'detail_questions' => 'Q&A',
        'detail_resources' => 'Resources',
    ];

    public const SECTION_GROUPS = [
        'Catalogue · filter labels and actions' => ['filter_search', 'filter_topic', 'filter_all_topics', 'filter_plan', 'filter_any_plan', 'filter_level', 'filter_all_levels', 'filter_apply', 'filter_reset'],
        'Catalogue · card actions' => ['card_continue', 'card_free', 'card_view', 'card_saved', 'card_save'],
        'Catalogue · more learning tools' => ['tools_title', 'tools_guided', 'tools_paths', 'tools_practice', 'tools_exams'],

        'Catalogue · filters and results' => ['filter_title', 'catalogue_title'],
        'Catalogue · continue learning (enrolled members)' => ['continue_eyebrow', 'continue_title', 'continue_button'],
        'Course details · outcomes and syllabus' => ['outcomes_title', 'audience_title', 'syllabus_title', 'syllabus_empty'],
        'Course details · access, certificate and feedback' => ['access_title', 'progress_title', 'certificate_title', 'certificate_description', 'feedback_title'],
        'Course details · expanded sections' => ['extras_title', 'detail_overview', 'detail_curriculum', 'detail_provider', 'detail_practice', 'detail_reviews', 'detail_questions', 'detail_resources'],
    ];

    public function get(): array
    {
        return RequestMemo::remember(self::CACHE_KEY, fn () => \App\Support\Home\PublicHomepageCache::configuration(self::CACHE_KEY, 3600, static function (): array {
            $stored = DB::table('learning_catalog_settings')->where('id', 1)->value('content');
            $settings = array_replace(self::DEFAULTS, array_intersect_key(json_decode($stored ?? '{}', true) ?: [], self::DEFAULTS));
            if (in_array($settings['starting_description'], [
                'Answer three questions to get a course recommendation from this catalog.',
                'Get a suggested course based on your goals and available study time.',
                'Find courses that match your career level, topic and access preferences.',
            ], true)) {
                $settings['starting_description'] = self::DEFAULTS['starting_description'];
            }
            return $settings;
        }));
    }

    public function save(array $data): void
    {
        $now = now();
        DB::table('learning_catalog_settings')->upsert([['id' => 1, 'content' => json_encode($data, JSON_THROW_ON_ERROR), 'created_at' => $now, 'updated_at' => $now]], ['id'], ['content', 'updated_at']);
        DB::afterCommit(static function (): void {
            RequestMemo::forget(self::CACHE_KEY);
            Cache::forget(self::CACHE_KEY);
        });
    }
}
