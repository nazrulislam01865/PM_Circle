<?php
require __DIR__.'/../../app/Domain/Identity/Services/ResumeExport.php';
use App\Domain\Identity\Services\ResumeExport;
$cases = [
    ['portfolio', 'Personal Portfolio https://example.com/work', 'https://example.com/work'],
    ['github', 'example-user https://github.com/example-user', 'https://github.com/example-user'],
    ['linkedin', 'example-user https://www.linkedin.com/in/example-user/', 'https://www.linkedin.com/in/example-user/'],
    ['github', 'example-user', 'example-user'],
    ['portfolio', 'Personal Portfolio', 'Personal Portfolio'],
];
foreach ($cases as [$type, $raw, $expected]) {
    if (ResumeExport::cleanContactValue($raw, $type) !== $expected) throw new RuntimeException('Contact normalization failed: '.$type);
}
$normalized = ResumeExport::normalizeImportedContacts(['name'=>'Example Name'], ['headline'=>'Example Name','github'=>$cases[1][1]]);
if (isset($normalized['headline']) || $normalized['github'] !== $cases[1][2]) throw new RuntimeException('Import normalization failed');
echo "6 regression checks passed\n";
