<?php

use Illuminate\Support\Facades\DB;

require_once __DIR__.'/guard.php';
phase3AssertTestDatabase();

    DB::statement(<<<'SQL'
        INSERT INTO users (id,name,email,password,status,email_verified_at,created_at,updated_at)
        SELECT 9000000+n, 'Benchmark user ' || n, 'phase12-' || n || '@example.invalid', 'disabled-benchmark-login', 'active', TIMESTAMP '2026-12-01 00:00:00', TIMESTAMP '2026-12-01 00:00:00', TIMESTAMP '2026-12-01 00:00:00'
        FROM generate_series(1,1000) AS g(n)
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO learning_courses (id,slug,title,summary,overview,category,level,minutes,thumbnail,access_tier,objectives,outline,lessons,sort_order,is_published,created_at,updated_at)
        SELECT 9100000+n, 'phase12-benchmark-' || n, 'Benchmark course ' || n, 'Synthetic summary', 'Synthetic overview', 'Project Management', 'Beginner', 30, 1, 'free', '[]', '[]', '[]', 10000+n, true, TIMESTAMP '2026-12-01 00:00:00', TIMESTAMP '2026-12-01 00:00:00'
        FROM generate_series(1,188) AS g(n)
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO learning_demo_course_enrollments (user_id,course_slug,created_at,updated_at)
        SELECT u.id,c.slug,TIMESTAMP '2026-12-01 00:00:00',TIMESTAMP '2026-12-01 00:00:00' FROM users u CROSS JOIN learning_courses c
        WHERE (u.id+c.id)%5=0 AND c.deleted_at IS NULL
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO learning_course_reviews (course_id,user_id,rating,body,is_published,created_at,updated_at)
        SELECT c.id,u.id,1+((u.id/10)%5)::integer,'Synthetic review',u.id%2=0,TIMESTAMP '2026-12-01 00:00:00',TIMESTAMP '2026-12-01 00:00:00'
        FROM learning_demo_course_enrollments e JOIN users u ON u.id=e.user_id JOIN learning_courses c ON c.slug=e.course_slug
        WHERE (u.id+c.id)%10=0
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO learning_course_recommendations (course_id,user_id,created_at)
        SELECT c.id,u.id,TIMESTAMP '2026-12-01 00:00:00' FROM learning_demo_course_enrollments e JOIN users u ON u.id=e.user_id JOIN learning_courses c ON c.slug=e.course_slug
        WHERE (u.id+c.id)%20=0
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO profiles (id,user_id,role,visibility,created_at,updated_at)
        SELECT 9200000+id-9000000,id,'Project Manager','public',now(),now() FROM users
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO posts (id,author_id,body,status,visibility,published_at,created_at,updated_at)
        SELECT 9300000+n,9000000+((n-1)%1000)+1,'Synthetic community post '||n,'published','public',
        TIMESTAMP '2026-12-01 00:00:00' + n * INTERVAL '1 second',now(),now()
        FROM generate_series(1,5000) AS g(n)
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO post_reactions (post_id,user_id,type,created_at,updated_at)
        SELECT p.id,9000000+((p.id+n)%1000)+1,CASE WHEN n%2=0 THEN 'like' ELSE 'love' END,now(),now()
        FROM posts p CROSS JOIN generate_series(1,10) AS g(n)
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO comments (post_id,author_id,body,check_status,created_at,updated_at)
        SELECT p.id,9000000+((p.id+n)%1000)+1,'Synthetic comment','approved',now(),now()
        FROM posts p CROSS JOIN generate_series(1,4) AS g(n)
        SQL);
    DB::statement(<<<'SQL'
        INSERT INTO community_events (id,slug,title,description,category,starts_at,format,host,status,created_at,updated_at)
        SELECT 9400000+n,'phase12-event-'||n,'Benchmark event '||n,'Synthetic event','Workshop',
        date_trunc('day',now()) + n * INTERVAL '1 day','online','PMwaypoint','published',now(),now()
        FROM generate_series(1,100) AS g(n)
        SQL);
    // Both variants see the same all-enabled settings. Raw SQL avoids cache events.
    DB::table('home_page_contents')->updateOrInsert(['key'=>'home'], [
        'content'=>json_encode(['homepage_v2'=>[
            'community'=>['enabled'=>true,'limit'=>8],
            'courses'=>['enabled'=>true,'limit'=>8],
            'members'=>['enabled'=>true,'featured_ids'=>[]],
            'events'=>['enabled'=>true,'limit'=>4],
        ]], JSON_THROW_ON_ERROR), 'updated_at'=>now(), 'created_at'=>now(),
    ]);
    DB::table('home_page_contents')->updateOrInsert(['key'=>'page_visibility'], [
        'content'=>'{}', 'updated_at'=>now(), 'created_at'=>now(),
    ]);
