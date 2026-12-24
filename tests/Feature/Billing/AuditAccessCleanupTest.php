<?php

namespace Tests\Feature\Billing;

use App\Models\User;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class AuditAccessCleanupTest extends TestCase
{
    use RefreshDatabase;

    public function test_explicit_manifest_detects_visible_items_and_never_modifies_any_records(): void
    {
        config(['pmwaypoint.release_stage'=>'free','newsletter.enabled'=>true]);
        // The repair migration is SQLite-specific; keep the manifest audit portable.
        if (DB::connection()->getDriverName() === 'sqlite') {
            $repair=require database_path('migrations/2026_12_24_000212_restore_sqlite_homepage_cache_triggers.php');
            $this->assertSame(6,DB::table('sqlite_master')->where('type','trigger')->whereIn('tbl_name',['learning_courses','users'])->where('name','like','pm_homepage_generation_%')->count());
            $repair->up();
            $this->assertSame(6,DB::table('sqlite_master')->where('type','trigger')->whereIn('tbl_name',['learning_courses','users'])->where('name','like','pm_homepage_generation_%')->count());
        }
        $member=User::factory()->create(['onboarding_step'=>3]);
        $checkVersion=DB::table('homepage_cache_generations')->where('scope','identity')->value('version');
        DB::table('users')->where('id',$member->id)->update(['status'=>'suspended']);
        $this->assertSame((int)$checkVersion+1,(int)DB::table('homepage_cache_generations')->where('scope','identity')->value('version'));
        DB::table('users')->where('id',$member->id)->update(['status'=>'active']);
        $code=Artisan::call('release:audit-access-cleanup',['--template'=>true]);
        $this->assertSame(0,$code);
        $m=json_decode(Artisan::output(),true,512,JSON_THROW_ON_ERROR);
        $m['approved_by']='Synthetic fixture only';
        $m['approved_at']='2026-12-24';
        $m['complete_review_confirmed']=true;
        $m['post_targets_reviewed']=true;
        $hidden=['/ai-resume-assistant','/simulators','/simulators/project','/simulators/business-analysis','/simulators/capm','/simulators/pmi-acp','/how-to-purchase','/interview-preparation','/dashboard/features/simulations','/exams/pmp'];
        foreach(['guest_visibility','free_visibility'] as $list)
            foreach(array_keys($m[$list]) as $path) $m[$list][$path]=!in_array($path,$hidden,true);
        $actual=app(MemberFeatureAccess::class)->forPlan('free');
        foreach(array_keys($m['free_capabilities']) as $feature) $m['free_capabilities'][$feature]=$actual[$feature];
        for($i=0;$i<3;$i++){
            $slug='qa-review-course-'.$i;
            $id=DB::table('learning_courses')->insertGetId(['slug'=>$slug,'title'=>'Fixture','summary'=>'QA','overview'=>'QA','category'=>'QA','level'=>'Beginner','minutes'=>1,
                'objectives'=>'[]','outline'=>'[]','lessons'=>'[]','is_published'=>true,'created_at'=>now(),'updated_at'=>now()]);
            DB::table('learning_demo_course_enrollments')->insert(['user_id'=>$member->id,'course_slug'=>$slug,'created_at'=>now(),'updated_at'=>now()]);
            $m['courses'][$i]=['id'=>$id,'slug'=>$slug,'enrollments_before'=>1];
        }
        $post=\App\Models\Post::create(['author_id'=>$member->id,'body'=>'QA synthetic content','status'=>'published','visibility'=>'public','published_at'=>now()]);
        $m['post_ids']=[$post->id];
        foreach(DB::table('homepage_cache_generations')->whereIn('scope',['courses','posts'])->get() as $row) $m['previous_generations'][$row->scope]=$row->epoch.':'.$row->version;
        $file=tempnam(sys_get_temp_dir(),'pm-audit-');
        try {
            $this->assertNotSame(0,Artisan::call('release:audit-access-cleanup'));
            file_put_contents($file,json_encode($m,JSON_THROW_ON_ERROR));
            $this->assertNotSame(0,Artisan::call('release:audit-access-cleanup',['--manifest'=>$file]));
            $out=json_decode(Artisan::output(),true,512,JSON_THROW_ON_ERROR);
            $this->assertSame(3,$out['courses']['visible']);
            $this->assertSame(1,$out['posts']['not_archived']);
            $this->assertSame(0,$out['courses']['archived']);
            $this->assertStringNotContainsString($m['courses'][1]['slug'],Artisan::output());
            $this->assertSame(3,DB::table('learning_courses')->whereIn('id',array_column($m['courses'],'id'))->whereNull('deleted_at')->count());
            $this->assertNull($post->fresh()->deleted_at);
            // Separate, authorized synthetic fixture changes only; the command itself has zero writes.
            $courseVersion=(int)DB::table('homepage_cache_generations')->where('scope','courses')->value('version');
            DB::table('learning_courses')->whereIn('id',array_column($m['courses'],'id'))->update(['deleted_at'=>now(),'is_published'=>false]);
            $this->assertSame($courseVersion+3,(int)DB::table('homepage_cache_generations')->where('scope','courses')->value('version'));
            $post->delete();
            $before=[DB::table('learning_courses')->count(), DB::table('posts')->count(),DB::table('learning_demo_course_enrollments')->count(),
                DB::table('homepage_cache_generations')->get()->toArray()];
            $result=Artisan::call('release:audit-access-cleanup',['--manifest'=>$file]);
            $report=Artisan::output();
            $this->assertSame(0,$result,$report);
            $out=json_decode($report,true,512,JSON_THROW_ON_ERROR);
            $this->assertSame(3,$out['courses']['archived']);
            $this->assertSame(3,$out['courses']['enrollment_counts_retained']);
            $this->assertSame(1,$out['posts']['archived']);
            $this->assertEquals($before,[DB::table('learning_courses')->count(), DB::table('posts')->count(),DB::table('learning_demo_course_enrollments')->count(),
                DB::table('homepage_cache_generations')->get()->toArray()]);
            $m['guest_visibility']['/community']=false;
            file_put_contents($file,json_encode($m,JSON_THROW_ON_ERROR));
            $this->assertNotSame(0,Artisan::call('release:audit-access-cleanup',['--manifest'=>$file]));
            $this->assertFalse(json_decode(Artisan::output(),true,512,JSON_THROW_ON_ERROR)['checks']['guest_visibility']);
        } finally { unlink($file); }
    }
}
