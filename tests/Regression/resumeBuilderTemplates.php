<?php
require __DIR__.'/../../app/Domain/Identity/Services/ResumeDocument.php';
require __DIR__.'/../../app/Domain/Identity/Services/ResumeBuilderTemplates.php';
require __DIR__.'/../../app/Domain/Identity/Services/ResumeExport.php';
require __DIR__.'/../../app/Domain/Identity/Services/ResumeWordDocument.php';
require __DIR__.'/../../app/Domain/Identity/Services/ResumeLayout.php';
use App\Domain\Identity\Services\{ResumeBuilderTemplates, ResumeDocument, ResumeExport, ResumeWordDocument};
function expect(bool $condition, string $message): void { if (!$condition) throw new RuntimeException($message); }
$document = ['headline'=>'Engineer','experience'=>[['title'=>'Company','subtitle'=>'Engineer','employment_type'=>'Full-time','soft'=>'Private soft skills']], 'research'=>[['title'=>'Private research']], 'projects'=>[['title'=>'Project','team'=>'Private team']]];
$original = $document;
foreach (ResumeBuilderTemplates::catalog() as $template) {
    expect(!array_diff($template['sections'], array_keys(ResumeDocument::SECTIONS)), 'Unknown section');
    foreach ((array) $template['hiddenFields'] as $section => $fields) expect(!array_diff($fields, ResumeDocument::SECTIONS[$section]), 'Unknown field');
    $visible = ResumeBuilderTemplates::project($document, $template);
    $sections = array_replace(array_fill_keys($template['sections'], ''), array_intersect_key(ResumeExport::SECTIONS, array_flip($template['sections'])));
    $parts = ResumeWordDocument::parts(['name'=>'Example', 'role'=>'Platform Developer'], $visible, 'DEC 2026', $sections, $template['style'], $template['design'] ?? []);
    $xml = $parts['word/document.xml'];
    expect(str_contains($xml, 'w:pStyle w:val="Headline"') && str_contains($xml, '>Engineer<'), 'Headline renders on its own line');
    expect(str_contains($xml, 'w:pStyle w:val="Role"') && str_contains($xml, '>Platform Developer<'), 'Current role renders on its own line');
    if (isset($template['design']['sidebar'])) {
        expect(str_contains($xml, 'w:fill="'.substr($template['design']['sidebar'], 1).'"'), 'Sidebar uses the template color');
    }
    if (($template['design']['font'] ?? null) === 'serif') {
        expect(str_contains($parts['word/styles.xml'], 'w:ascii="Georgia"'), 'Word styles use the selected serif font');
    }
    expect(str_contains($xml,'Private research')===in_array('research',$template['sections'],true), 'Research visibility');
    expect(str_contains($xml,'Private soft skills')===(!in_array('soft', ((array)$template['hiddenFields'])['experience'] ?? [],true)), 'Soft skills visibility');
    expect(str_contains($xml,'Full-time'), 'Employment type is rendered');
    expect($original===$document, 'Input is unchanged');
    if (class_exists(DOMDocument::class)) foreach($parts as $name=>$part) if(str_ends_with($name,'.xml')||str_ends_with($name,'.rels')) { $dom=new DOMDocument(); expect($dom->loadXML($part, LIBXML_NONET), 'Invalid XML '.$name); }
    if (in_array('--xml', $argv, true)) $allParts[] = $parts;
}
expect(ResumeBuilderTemplates::get('unknown')['id']===ResumeBuilderTemplates::DEFAULT, 'Default fallback');
if (in_array('--xml', $argv, true)) echo json_encode($allParts, JSON_THROW_ON_ERROR);
else echo 'Six template projections and Word content passed'.(class_exists(DOMDocument::class) ? '; XML parsed' : '; DOM extension unavailable').PHP_EOL;

$uploaded = [
    'id' => 'custom-delivery-v1', 'name' => 'Delivery Manager', 'category' => 'Professional',
    'description' => 'Experience-first CV', 'style' => 'modern',
    'sections' => ['experience', 'projects'], 'hiddenFields' => ['experience' => ['soft']],
];
$validated = ResumeBuilderTemplates::validateDefinition($uploaded);
$projected = ResumeBuilderTemplates::project($document, $validated);
expect(array_keys($projected) === ['headline', 'experience', 'projects'], 'Uploaded template section order');
expect(!isset($projected['experience'][0]['soft']) && isset($document['experience'][0]['soft']), 'Uploaded template preserves hidden draft fields');
foreach ([
    ['id' => 'oxford-classic'], ['style' => 'arbitrary-html'], ['sections' => ['unknown']],
    ['sections' => ['experience', 'experience']], ['hiddenFields' => ['experience' => ['title']]],
    ['hiddenFields' => ['experience' => ['subtitle']]], ['hiddenFields' => ['experience' => ['invalid']]],
    ['hiddenFields' => ['research' => ['description']]], ['name' => '<script>'], ['html' => '<script>'],
] as $bad) {
    $rejected = false;
    try { ResumeBuilderTemplates::validateDefinition(array_replace($uploaded, $bad)); } catch (InvalidArgumentException) { $rejected = true; }
    expect($rejected, 'Reject unsafe or unsupported configuration: '.json_encode($bad));
}
if (!in_array('--xml', $argv, true)) echo "Uploaded template validation and projection passed\n";
