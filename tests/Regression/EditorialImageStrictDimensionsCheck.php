<?php

require __DIR__.'/../../app/Support/Admin/EditorialImageRatio.php';
require __DIR__.'/../../app/Domain/AI/Services/EditorialImageConnection.php';

use App\Domain\AI\Services\EditorialImageConnection as ImageConnection;

$checks = 0;
function verify(bool $condition, string $message): void {
    global $checks;
    if (! $condition) throw new RuntimeException($message);
    $checks++;
}
$root = __DIR__.'/../Fixtures/editorial-image-dimensions/';
$cases = ['1536x864'=>'16:9', '864x1536'=>'9:16', '1024x1024'=>'1:1', '1536x1024'=>'3:2', '2048x1152'=>'16:9'];
foreach ($cases as $size => $ratio) {
    $bytes = file_get_contents($root.$size.'.webp');
    verify(ImageConnection::ratio($size) === $ratio, 'Incorrect derived ratio: '.$size);
    verify(ImageConnection::ratioMatches($size, $ratio), 'Ratio rejected: '.$size);
    verify(ImageConnection::ratioMatches($size, 'custom'), 'Custom size rejected');
    verify(ImageConnection::actualSize($bytes) === $size, 'Incorrect encoded dimensions');
    foreach ($cases as $expected => $unused) {
        verify(ImageConnection::validImage($bytes, $expected) === ($size === $expected), 'Wrong-size image accepted or correct image rejected: '.$size.' / '.$expected);
    }
    foreach (['gpt-image-2.5-flare', 'gpt-6-luna'] as $model) {
        [$endpoint, $payload] = ImageConnection::request($model, 'test', $size);
        verify(($endpoint === '/responses' ? $payload['tools'][0]['size'] : $payload['size']) === $size, 'Saved dimensions lost in request');
    }
}
verify(!ImageConnection::ratioMatches('1536x864', '1:1'), 'Mismatched ratio accepted');
verify(!ImageConnection::ratioMatches('1536x864', '9:16'), 'Reversed ratio accepted');
verify(!ImageConnection::ratioMatches('1536x864', 'garbage'), 'Invalid ratio accepted');
verify(ImageConnection::ratioMatches('1536x864', '32:18'), 'Equivalent ratio rejected');
verify(!ImageConnection::validImage(file_get_contents($root.'1536x864.png'), '1536x864'), 'Wrong format accepted');
verify(!ImageConnection::validImage(false, '1536x864'), 'Missing image accepted');
verify(!ImageConnection::validImage('not an image', '1536x864'), 'Invalid image accepted');
verify(!ImageConnection::validImage(str_repeat('x', 8000001), '1536x864'), 'Oversized image accepted');
echo "$checks strict dimension and real image assertions passed.\n";
