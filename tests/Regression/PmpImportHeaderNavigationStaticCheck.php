<?php

$root = dirname(__DIR__, 2);
$contents = static fn (string $name): string => file_get_contents($root.'/'.$name) ?: '';
$mustContain = [
    'app/Http/Controllers/Admin/PmpExamBankController.php' => ["resource_path('templates/pmp-question-import.xlsx')", 'PMwaypoint_PMP_Question_Bank.xlsx'],
    'app/Http/Requests/Admin/ImportPmpExamQuestionsRequest.php' => ['mimes:csv,txt,xlsx'],
    'app/Services/Exam/PmpQuestionImporter.php' => ["'xlsx' =>", "'csv' =>", 'DB::transaction', 'count($rows) > 1001'],
    'resources/js/pages/admin/PmpQuestionBank.tsx' => ['Download Excel template', 'pm-pmp-import-drop', 'Choose file', '.xlsx,.csv'],
    'resources/js/components/dashboard/MemberHomeHeader.tsx' => ['pm-member-home-nav-home', 'aria-label="Home"', 'Community menu', '>Feed</Link>', '>Members</Link>', 'pm-member-home-utility-submenu', '>Careers</Link>'],
    'resources/css/pm-header-prototype.css' => ['is-navigation-open', 'position: static', 'max-height: calc(100dvh - var(--header-height)'],
    'resources/css/pm-member-shell.css' => ['grid-template-rows: minmax(var(--pm-member-home-header-height), max-content)'],
];
foreach ($mustContain as $file => $needles) {
    $value = $contents($file);
    foreach ($needles as $needle) {
        if (! str_contains($value, $needle)) {
            fwrite(STDERR, "FAIL: {$file} missing {$needle}\n");
            exit(1);
        }
    }
}
if (str_contains($contents('app/Services/Exam/PmpQuestionImporter.php'), "'docx' =>") ||
    str_contains($contents('app/Http/Requests/Admin/ImportPmpExamQuestionsRequest.php'), 'docx')) {
    fwrite(STDERR, "FAIL: DOCX remains enabled as a question import format\n");
    exit(1);
}
if (! is_file($root.'/resources/templates/pmp-question-import.xlsx')) {
    fwrite(STDERR, "FAIL: XLSX template is missing\n");
    exit(1);
}
// The drop area is separate from the activation and submit footer, with progress and errors between them.
$importPage = $contents('resources/js/pages/admin/PmpQuestionBank.tsx');
$importCss = $contents('resources/css/pm-admin.css');
if (! str_contains($importPage, 'onDrop=') || ! preg_match('/<div className="pm-pmp-import-footer">.*?<button type="submit".*?<\/button>/s', $importPage) ||
    ! str_contains($importPage, 'checked={activateAll}') ||
    ! str_contains($importPage, "onProgress: progress =>") ||
    ! str_contains($importPage, 'Validating and saving questions') ||
    ! str_contains($importCss, '.pm-pmp-import-footer { display: flex;') ||
    ! str_contains($importCss, '.pm-pmp-import-activation, .pm-pmp-import-progress { grid-column: 1 / -1; }') ||
    ! str_contains($importCss, '.pm-pmp-bank-import, .pm-pmp-bank-filters { grid-template-columns: minmax(0, 1fr); }') ||
    str_contains($importPage, 'pmp-import-guidance')) {
    fwrite(STDERR, "FAIL: PMP import picker, action, approval or progress is missing\n");
    exit(1);
}
echo "PASS: XLSX template, Excel/CSV-only imports, accessible picker and responsive header routes\n";
