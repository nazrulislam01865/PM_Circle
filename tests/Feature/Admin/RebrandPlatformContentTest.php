<?php

namespace Tests\Feature\Admin;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class RebrandPlatformContentTest extends TestCase
{
    use RefreshDatabase;

    public function test_existing_course_fields_are_selected_and_rebranded_idempotently(): void
    {
        $id = DB::table('learning_courses')->insertGetId([
            'slug' => 'brand-migration-fixture',
            'title' => 'PM Circle course', 'summary' => 'PM Circle summary', 'overview' => 'PM Circle overview',
            'category' => 'Project management', 'level' => 'Beginner', 'minutes' => 30,
            'objectives' => json_encode(['Learn with PM Circle']),
            'outline' => json_encode([['title' => 'PM Circle introduction']]),
            'lessons' => json_encode([['title' => 'PM Circle lesson', 'url' => 'https://example.com/PM-Circle']]),
            'presentation' => json_encode(['provider_name' => 'PM Circle by ITQAN']),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $migration = require database_path('migrations/2026_11_30_000101_rebrand_platform_content.php');
        $migration->up();
        $course = DB::table('learning_courses')->find($id);
        $this->assertSame('PMWaypoint course', $course->title);
        $this->assertSame('PMWaypoint summary', $course->summary);
        $this->assertSame('PMWaypoint overview', $course->overview);
        $this->assertSame(['Learn with PMWaypoint'], json_decode($course->objectives, true));
        $this->assertSame('PMWaypoint introduction', json_decode($course->outline, true)[0]['title']);
        $this->assertSame('PMWaypoint lesson', json_decode($course->lessons, true)[0]['title']);
        $this->assertSame('https://example.com/PM-Circle', json_decode($course->lessons, true)[0]['url']);
        $this->assertSame('PMWaypoint by ITQAN', json_decode($course->presentation, true)['provider_name']);
        $migration->up();
        $this->assertEquals($course, DB::table('learning_courses')->find($id));
    }
}
