<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $groups = [
            'insight_cfg_media_style' => ['AI Recommended', 'Photorealistic', 'Editorial Photography', 'Corporate Conceptual', 'Cinematic', 'Editorial Illustration', 'Minimalist', 'Infographic', '3D Render', 'Abstract', 'Technical Diagram', 'Mixed Media'],
            'insight_cfg_media_cover_failure' => ['Hold', 'Manual upload', 'Editor may approve coverless'],
            'insight_cfg_media_cover_timing' => ['After core content passes checks', 'After draft passes human review', 'On explicit editor request'],
            'insight_cfg_media_file_types' => ['JPG', 'PNG', 'WebP'],
            'insight_cfg_media_caption_alt' => ['Alt required; caption where useful', 'Alt and caption required', 'Alt and source credit required'],
            'insight_cfg_media_composition' => ['AI Recommended', 'Centered subject', 'Rule of thirds', 'Wide environmental scene', 'Close-up detail', 'Asymmetric editorial', 'Negative space for title', 'Split comparison', 'Flat lay'],
            'insight_cfg_media_palette' => ['AI Recommended', 'PMwaypoint blue and neutral', 'Cool tones', 'Warm tones', 'Neutral / muted', 'Monochrome', 'High contrast', 'Pastel', 'Earth tones'],
            'insight_cfg_media_background' => ['AI Recommended', 'Realistic environment', 'Soft-focus environment', 'Solid neutral', 'Gradient', 'Transparent (requires supported output)', 'Abstract texture', 'Dark studio', 'Light studio'],
            'insight_cfg_media_icons' => ['Only when useful', 'No icons', 'Minimal line icons', 'Simple filled icons', 'Diagram-specific icons'],
            'insight_cfg_media_text' => ['No text unless essential', 'No embedded text', 'Short headline overlay (renderer)', 'Labels only (verified diagram)'],
            'insight_cfg_media_overlay_font' => ['System sans-serif', 'Inter-style sans-serif', 'Serif editorial', 'Bold condensed', 'Humanist sans-serif'],
            'insight_cfg_media_data_visual' => ['Renderer charts from verified data', 'Accessible comparison table', 'Diagram or timeline using verified labels', 'No infographic'],
            'insight_cfg_publishing_days' => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            'insight_cfg_publishing_timezone' => ['Asia/Dhaka', 'UTC', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Shanghai', 'Europe/London', 'America/New_York', 'America/Toronto', 'America/Los_Angeles'],
            'insight_cfg_publishing_late_approval' => ['Hold for manual reschedule', 'Move to next eligible future slot after approval', 'Notify publisher to release manually'],
            'insight_cfg_publishing_missed_slots' => ['Skip with reason', 'Hold for manual action', 'Retry generation in next eligible future slot'],
            'insight_cfg_access_default' => ['Public', 'Premium'],
            'insight_cfg_access_preview_mode' => ['Approved title + summary', 'Approved excerpt', 'Title and cover only'],
            'insight_cfg_feed_ranking' => ['Latest approved publication', 'Featured editorial item then latest', 'Latest within selected family', 'Most useful approved articles (future)'],
            'insight_cfg_feed_filters' => ['Topic', 'Type', 'Family', 'Geography', 'Search', 'Access level', 'Publication date'],
            'insight_cfg_feed_navigation' => ['Latest', 'News & trends', 'Career & learning', 'Saved', 'Featured'],
            'insight_cfg_feed_source_label' => ['Auto meaningful publisher label', 'Primary publisher only', 'Multiple sources when applicable', 'Hide card source label (article sources remain visible)'],
            'insight_cfg_notifications_channels' => ['In-app', 'Email (integration required)', 'Push (integration required)'],
            'insight_cfg_monitor_dashboard_range' => ['7 days', '30 days', '90 days'],
            'insight_cfg_monitor_audit_retention' => ['Not configured', '30 days', '90 days', '180 days', '365 days', '730 days'],
            'insight_cfg_monitor_log_level' => ['Redacted normal', 'Time-limited debug', 'Errors only (redacted)'],
        ];
        foreach ($groups as $category => $options) {
            foreach ($options as $index => $option) {
                DB::table('master_data_options')->insertOrIgnore([
                    'category' => $category, 'value' => $option, 'label' => $option,
                    'sort_order' => ($index + 1) * 10, 'is_active' => true,
                    'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        // Preserve administrator-managed options.
    }
};
