<?php

require __DIR__.'/../../app/Support/Admin/EditorialImageRatio.php';

use App\Support\Admin\EditorialImageRatio;

$cases = [
    '16:9' => '16:9', '9:16' => '9:16', '1536:1024' => '3:2',
    '1024:1024' => '1:1', '32:18' => '16:9', '4:1' => '4:1',
    '1080x1920' => null, '1080X1920' => null, '0:9' => null,
    '9:0' => null, '-1:2' => null, '1.5:1' => null, 'custom' => null,
    '1234567:1' => null,
];
foreach ($cases as $value => $expected) {
    if (EditorialImageRatio::normalize($value) !== $expected) {
        throw new RuntimeException('Unexpected ratio normalization: '.$value);
    }
}
echo count($cases)." ratio normalization assertions passed.\n";
