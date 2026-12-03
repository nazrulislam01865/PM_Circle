<?php

namespace Illuminate\Database\Migrations { abstract class Migration {} }

namespace {
    $migration = require __DIR__.'/../../database/migrations/2026_12_03_000109_normalize_pmwaypoint_brand_spelling.php';
    $text = new \ReflectionMethod($migration, 'renameText');
    $json = new \ReflectionMethod($migration, 'renameJson');
    $cases = [
        ['PMWaypoint', 'PMwaypoint'],
        ['PM Waypoint and PMWay point', 'PMwaypoint and PMwaypoint'],
        ['PM Circle by ITQAN', 'PMwaypoint by ITQAN'],
        ['PMwaypoint', 'PMwaypoint'],
        ['PMWaypointness', 'PMWaypointness'],
        ['Visit https://example.com/PMWaypoint and PMWaypoint', 'Visit https://example.com/PMWaypoint and PMwaypoint'],
        ['<a href="/PMWaypoint">PMWaypoint</a>', '<a href="/PMWaypoint">PMwaypoint</a>'],
        ['PMWaypoint@example.com', 'PMWaypoint@example.com'],
    ];
    foreach ($cases as [$input, $expected]) {
        if ($text->invoke($migration, $input) !== $expected) throw new \RuntimeException('Text normalization failed: '.$input);
    }
    $input = ['title'=>'PMWaypoint', 'image_caption'=>'PMWaypoint', 'image'=>'/PMWaypoint.png', 'href'=>'/PMWaypoint', 'api_secret'=>'PMWaypoint', 'cards'=>[['label'=>'PM Waypoint','imageUrl'=>'/PMWaypoint.png']]];
    $expected = ['title'=>'PMwaypoint', 'image_caption'=>'PMwaypoint', 'image'=>'/PMWaypoint.png', 'href'=>'/PMWaypoint', 'api_secret'=>'PMWaypoint', 'cards'=>[['label'=>'PMwaypoint','imageUrl'=>'/PMWaypoint.png']]];
    if ($json->invoke($migration, $input) !== $expected) throw new \RuntimeException('JSON normalization failed');
    if ($json->invoke($migration, $expected) !== $expected) throw new \RuntimeException('Normalization not idempotent');
    echo "10 brand normalization checks passed\n";
}
