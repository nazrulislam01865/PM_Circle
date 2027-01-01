<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Moves existing community posts, and any customised topic list, to the new topic names. */
return new class extends Migration
{
    private const RENAMED = [
        'Project Management' => 'Project & Program Management',
        'Business Analysis' => 'Business Analysis & Requirements',
        'Agile' => 'Agile & Scrum',
        'Leadership' => 'Leadership & People Management',
        'Career Growth' => 'Career & Professional Development',
        'Communication' => 'Communication & Stakeholder Management',
        'AI & Technology' => 'Technology, AI & Innovation',
    ];

    private const TOPICS = [
        'Project & Program Management',
        'Business Analysis & Requirements',
        'Product Management',
        'Agile & Scrum',
        'Leadership & People Management',
        'Workplace Challenges',
        'Career & Professional Development',
        'Communication & Stakeholder Management',
        'Technology, AI & Innovation',
        'Business & Entrepreneurship',
        'Certifications & Professional Exams',
        'Learning & Knowledge Sharing',
        'Job Opportunities & Career Advice',
        'Productivity & Personal Development',
        'Industry Trends & Insights',
        'Ethics & Professional Practices',
        'General Discussion',
        'Other',
    ];

    private const CATEGORY = 'community_growth_topic';

    public function up(): void
    {
        $this->renameTags(self::RENAMED);

        // Without Master Data rows the built-in list applies, so there is nothing more to change.
        $rows = DB::table('master_data_options')->where('category', self::CATEGORY);
        if (! (clone $rows)->exists()) return;
        (clone $rows)->whereIn('label', array_keys(self::RENAMED))->update(['is_active' => false, 'updated_at' => now()]);
        $order = (int) (clone $rows)->max('sort_order');
        foreach (self::TOPICS as $label) {
            if ((clone $rows)->where('label', $label)->exists()) continue;
            DB::table('master_data_options')->insert(['category' => self::CATEGORY, 'value' => Str::slug($label), 'label' => $label,
                'sort_order' => ++$order, 'is_active' => true, 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        $this->renameTags(array_flip(self::RENAMED));
    }

    private function renameTags(array $names): void
    {
        DB::table('posts')->whereNotNull('tags')->select('id', 'tags')->chunkById(500, function ($posts) use ($names): void {
            foreach ($posts as $post) {
                $tags = json_decode((string) $post->tags, true);
                if (! is_array($tags)) continue;
                $renamed = array_map(fn ($tag) => is_string($tag) ? ($names[$tag] ?? $tag) : $tag, $tags);
                if ($renamed !== $tags) DB::table('posts')->where('id', $post->id)->update(['tags' => json_encode($renamed)]);
            }
        });
    }
};
