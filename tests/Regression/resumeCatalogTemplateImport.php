<?php
require __DIR__.'/../../app/Domain/Identity/Services/ResumeDocument.php';
require __DIR__.'/../../app/Domain/Identity/Services/ResumeBuilderTemplates.php';
require __DIR__.'/../../app/Services/Resume/ResumeTemplateParser.php';
require __DIR__.'/../../app/Services/Resume/ResumeCatalogTemplateImport.php';

use App\Domain\Identity\Services\ResumeBuilderTemplates;
use App\Services\Resume\ResumeCatalogTemplateImport;

function expect(bool $condition, string $message): void { if (! $condition) throw new RuntimeException($message); }
$import = new ResumeCatalogTemplateImport();
$mapped = $import->fromText("{{name}}\nWork Experience\n{{experience.subtitle}} {{experience.title}}\n{{experience.period}}\n{{experience.description}}\nEducation\n{{education.title}} {{education.subtitle}}\n{{education.period}}", 'Example CV');
expect($mapped['mode'] === 'variables', 'Variable mode');
expect($mapped['definition']['sections'] === ['experience', 'education'], 'Source section order');
expect(in_array('soft', ((array) $mapped['definition']['hiddenFields'])['experience'], true), 'Missing optional field hidden');
expect(! in_array('period', ((array) $mapped['definition']['hiddenFields'])['experience'], true), 'Declared field visible');
$validated = $import->fromJson(json_encode($mapped['definition'], JSON_THROW_ON_ERROR));
$original = ['experience' => [['title' => 'Employer', 'subtitle' => 'Manager', 'soft' => 'Keep private', 'period' => '2021 – Present']], 'education' => [], 'projects' => [['title' => 'Keep project']]];
$projection = ResumeBuilderTemplates::project($original, $validated);
expect(!isset($projection['experience'][0]['soft']) && !isset($projection['projects']) && isset($original['experience'][0]['soft'], $original['projects']), 'Hidden data retained');
$auto = $import->fromText("Samira Rahman\nProfessional Experience\nCompany\nTechnical Skills\nJira\nEducation & Qualifications\nExample University", 'No variables');
expect($auto['mode'] === 'headings' && $auto['definition']['sections'] === ['experience', 'skills', 'education'], 'Infer known headings in order');
expect((array) $auto['definition']['hiddenFields'] === [], 'Do not guess missing individual fields in unmarked source');
expect(!str_contains(json_encode($auto), 'Samira Rahman') && !str_contains(json_encode($auto), 'Example University'), 'Source personal data not returned');
$unknown = $import->fromText("{{experience.description}}\n{{unknown}}", 'Review');
expect(count($unknown['warnings']) >= 3, 'Missing required labels and unknown variables flagged');
$empty = $import->fromText('Unrecognized source heading', 'Empty');
expect($empty['definition']['sections'] === [], 'Manual mapping required for unrecognized file');
foreach (['{}', str_repeat('x', 32769), '{"style":"javascript"}'] as $bad) {
    $rejected = false;
    try { $import->fromJson($bad); } catch (InvalidArgumentException|JsonException) { $rejected = true; }
    expect($rejected, 'Reject invalid JSON');
}
if (isset($argv[1])) {
    $sample = $import->fromText(file_get_contents($argv[1]), 'PMwaypoint sample');
    expect($sample['definition']['sections'] === ['experience', 'projects', 'education', 'skills', 'certifications'], 'Actual Word sample maps all five sections');
    $import->fromJson(json_encode($sample['definition'], JSON_THROW_ON_ERROR));
}
echo "Resume catalog import regression checks passed\n";
