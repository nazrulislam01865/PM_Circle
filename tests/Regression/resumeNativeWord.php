<?php

require __DIR__.'/../../app/Domain/Identity/Services/ResumeDocument.php';
require __DIR__.'/../../app/Domain/Identity/Services/ResumeExport.php';
require __DIR__.'/../../app/Services/Resume/ResumeTemplateParser.php';
require __DIR__.'/../../app/Services/Resume/NativeWordTemplate.php';

use App\Services\Resume\NativeWordTemplate;

if (!class_exists(DOMDocument::class) || !class_exists(ZipArchive::class) || !function_exists('mb_substr')) {
    fwrite(STDERR, "SKIPPED: PHP DOM, ZIP and mbstring required.\n");
    exit(77);
}
function checkNative(bool $condition, string $message): void { if (!$condition) throw new RuntimeException($message); echo "PASS: $message\n"; }
$engine = new NativeWordTemplate();
$resolver = new ReflectionMethod(NativeWordTemplate::class, 'internalTarget');
checkNative($resolver->invoke($engine, '_rels/.rels', '/word/document.xml') === 'word/document.xml', 'Package-root document references resolve');
checkNative($resolver->invoke($engine, 'word/_rels/document.xml.rels', '/word/styles.xml') === 'styles.xml', 'Package-root style references resolve');
checkNative($resolver->invoke($engine, 'word/_rels/document.xml.rels', '../word/styles.xml') === 'styles.xml', 'Internal parent references resolve within the package');
foreach (['../../outside.xml', 'file:///etc/passwd', '//server/share', '%2e%2e/outside', 'C:\\outside.xml'] as $unsafeTarget) {
    try { $resolver->invoke($engine, 'word/_rels/document.xml.rels', $unsafeTarget); throw new LogicException('Invalid reference accepted'); }
    catch (InvalidArgumentException $exception) { checkNative(str_contains($exception->getMessage(), 'Save As'), 'Invalid reference includes recovery guidance'); }
}
$result = $engine->analyze(__DIR__.'/../../public/downloads/pmwaypoint-resume-template.docx', 'Example');
checkNative($result['source_sha256'] === hash_file('sha256', __DIR__.'/../../public/downloads/pmwaypoint-resume-template.docx'), 'Source hash is recorded from exact upload bytes');
checkNative($result['report']['paragraphs'] > 0 && array_key_exists('tables', $result['report']) && array_key_exists('table_rows', $result['report']), 'Structural analysis reports paragraphs and table structure');
checkNative($result['manifest']['source']['sha256'] === $result['source_sha256'] && count($result['manifest']['mappings']) > 0, 'Versioned manifest is tied to the source hash and mappings');
$engine->validateManifest($result['parts'], $result['manifest'], $result['source_sha256']);
checkNative(true, 'Manifest anchors resolve against the working template');
try { $invalidManifest = $result['manifest']; $invalidManifest['source']['sha256'] = str_repeat('0', 64); $engine->validateManifest($result['parts'], $invalidManifest, $result['source_sha256']); throw new LogicException('Invalid manifest unexpectedly accepted'); }
catch (InvalidArgumentException $e) { checkNative(str_contains($e->getMessage(), 'manifest'), 'Invalid manifest is rejected safely'); }
checkNative($result['definition']['style'] === 'native-word', 'Native design selected, not Oxford');
checkNative($result['definition']['sections'] === ['experience','projects','education','skills','certifications'], 'Exact marker sections detected');
$filled = $engine->fill($result['parts'], ['name'=>'Test & <Person>', 'email'=>'test@example.com', 'summary'=>'Sample'], ['headline'=>'Engineer','experience'=>[['title'=>'Company A','subtitle'=>'Developer','description'=>"Line 1\nLine 2"],['title'=>'Company B','subtitle'=>'Manager','description'=>'Literal {{name}}']], 'education'=>[['title'=>'University','subtitle'=>'BSc']]]);
$xml = $filled['word/document.xml'];
checkNative(str_contains($xml,'Test &amp; &lt;Person&gt;'), 'XML safe escaping');
checkNative(str_contains($xml,'Company A') && str_contains($xml,'Company B'), 'Repeating native entry blocks');
checkNative(str_contains($xml,'Literal {{name}}'), 'Member literal text is not reinterpreted as a variable');
checkNative(str_contains($xml,'<w:br'), 'Native Word line breaks');
checkNative(!str_contains($xml,'{{experience.'), 'Template markers removed');
$empty = $engine->fill($result['parts'], ['name'=>'Empty Candidate'], ['experience'=>[]]);
checkNative(!str_contains($empty['word/document.xml'], '{{experience.'), 'Empty repeat sections render without unresolved anchors');
foreach (['headline', 'role'] as $slot) {
    $parts = $result['parts'];
    $parts['word/document.xml'] = str_replace('{{headline}}', '{{'.$slot.'}}', $parts['word/document.xml']);
    $withTitles = $engine->fill($parts, ['role'=>'Platform Engineer'], ['headline'=>'Reliable software delivery']);
    $titleXml = $withTitles['word/document.xml'];
    checkNative(str_contains($titleXml, 'Reliable software delivery</w:t><w:br/><w:t xml:space="preserve">Platform Engineer'), 'Both title fields appear when only '.$slot.' is available');
}
// Use the existing supported Word sample, not a third-party template, for positive tests.
$source = $engine->read(__DIR__.'/../../public/downloads/pmwaypoint-resume-template.docx');
$relNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
$wordNs = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
$officeNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
$withRelationship = function (array $parts, string $type, string $target) use ($relNs, $officeNs): array {
    $rels = new DOMDocument();
    $rels->loadXML($parts['word/_rels/document.xml.rels']);
    $rel = $rels->createElementNS($relNs, 'Relationship');
    foreach (['Id'=>'rIdRegressionExternal', 'Type'=>$officeNs.'/'.$type, 'Target'=>$target, 'TargetMode'=>'External'] as $key=>$value) $rel->setAttribute($key, $value);
    $rels->documentElement->appendChild($rel);
    $parts['word/_rels/document.xml.rels'] = $rels->saveXML();
    return $parts;
};
$withHyperlink = function (array $parts) use ($wordNs, $officeNs): array {
    $doc = new DOMDocument();
    $doc->loadXML($parts['word/document.xml']);
    $xp = new DOMXPath($doc);
    $xp->registerNamespace('w', $wordNs);
    $run = $xp->query('//w:r[w:t[contains(., "{{email}}")]]')->item(0);
    if (!$run) throw new RuntimeException('Missing sample contact field');
    $link = $doc->createElementNS($wordNs, 'w:hyperlink');
    $link->setAttributeNS($officeNs, 'r:id', 'rIdRegressionExternal');
    $run->parentNode->insertBefore($link, $run);
    $link->appendChild($run);
    $parts['word/document.xml'] = $doc->saveXML();
    return $parts;
};
$temp = tempnam(sys_get_temp_dir(), 'pm-link-test-');
try {
    foreach (['https://example.invalid/contact', 'mailto:sample@example.invalid', 'file:///etc/passwd'] as $target) {
        $engine->write($withHyperlink($withRelationship($source, 'hyperlink', $target)), $temp);
        $linked = $engine->analyze($temp, 'Linked sample');
        checkNative($linked['definition']['style'] === 'native-word' && in_array('email', $linked['definition']['basicFields'], true), 'Hyperlinked field is still detected');
        checkNative(!str_contains($linked['parts']['word/document.xml'], 'rIdRegressionExternal') && !str_contains($linked['parts']['word/_rels/document.xml.rels'], 'rIdRegressionExternal'), 'External hyperlink and its reference removed');
        $linkedFilled = $engine->fill($linked['parts'], ['name'=>'Test Name', 'email'=>'member@example.test'], []);
        checkNative(str_contains($linkedFilled['word/document.xml'], 'member@example.test'), 'Visible hyperlink text remains bindable');
    }
    foreach (['attachedTemplate'=>'Unsupported external resource', 'oleObject'=>'Unsupported external resource'] as $type=>$message) {
        $engine->write($withRelationship($source, $type, 'https://example.invalid/resource'), $temp);
        try { $engine->read($temp); throw new LogicException('External resource unexpectedly accepted'); }
        catch (InvalidArgumentException $e) { checkNative(str_contains($e->getMessage(), $message), 'External '.$type.' rejected without fetching'); }
    }
    // Native layout with a decorative embedded PNG and optional external fallback.
    $withPicture = function (array $parts, bool $fallback, bool $decorative = true) use ($wordNs, $officeNs, $relNs): array {
        $rels = new DOMDocument(); $rels->loadXML($parts['word/_rels/document.xml.rels']);
        if ($fallback) {
            $rel = $rels->createElementNS($relNs, 'Relationship');
            foreach (['Id'=>'rIdDecorative', 'Type'=>$officeNs.'/image', 'Target'=>'media/decorative.png'] as $key=>$value) $rel->setAttribute($key, $value);
            $rels->documentElement->appendChild($rel);
            $parts['word/media/decorative.png'] = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAFElEQVR4nGNkj93MgBsw4ZEbwdIAXGEBKwpCeZ4AAAAASUVORK5CYII=');
            $types = new DOMDocument(); $types->loadXML($parts['[Content_Types].xml']);
            $found = false;
            foreach ($types->getElementsByTagName('Default') as $type) if ($type->getAttribute('Extension') === 'png') $found = true;
            if (!$found) {
                $default = $types->createElementNS('http://schemas.openxmlformats.org/package/2006/content-types', 'Default');
                $default->setAttribute('Extension', 'png'); $default->setAttribute('ContentType', 'image/png');
                $types->documentElement->appendChild($default);
            }
            $parts['[Content_Types].xml'] = $types->saveXML();
        }
        $parts['word/_rels/document.xml.rels'] = $rels->saveXML();
        $doc = new DOMDocument(); $doc->loadXML($parts['word/document.xml']);
        $xp = new DOMXPath($doc); $xp->registerNamespace('w', $wordNs);
        $body = $xp->query('//w:body')->item(0);
        $picture = new DOMDocument();
        $description = $decorative ? 'decorative' : 'Candidate portrait';
        $embed = $fallback ? ' r:embed="rIdDecorative"' : '';
        $picture->loadXML('<w:p xmlns:w="'.$wordNs.'" xmlns:r="'.$officeNs.'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:r><w:drawing><wp:inline><wp:extent cx="12700" cy="12700"/><wp:docPr id="100" name="Decoration" descr="'.$description.'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="Decoration"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip'.$embed.' r:link="rIdRegressionExternal"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12700" cy="12700"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>');
        $body->insertBefore($doc->importNode($picture->documentElement, true), $body->firstChild);
        $parts['word/document.xml'] = $doc->saveXML();
        return $parts;
    };
    $linkedImage = $withRelationship($source, 'image', 'https://example.invalid/picture.png');
    $engine->write($withPicture($linkedImage, true), $temp);
    $decorated = $engine->analyze($temp, 'Decorated flow template');
    checkNative($decorated['definition']['style'] === 'native-word', 'Decorated native layout is not converted');
    checkNative(isset($decorated['parts']['word/media/decorative.png']), 'Embedded decorative fallback retained');
    checkNative(!str_contains($decorated['parts']['word/document.xml'], 'rIdRegressionExternal') && !str_contains($decorated['parts']['word/_rels/document.xml.rels'], 'example.invalid'), 'Linked image destination and reference removed without a network fetch');
    $decoratedFilled = $engine->fill($decorated['parts'], ['name'=>'Member Name'], []);
    checkNative(str_contains($decoratedFilled['word/document.xml'], 'rIdDecorative') && isset($decoratedFilled['word/media/decorative.png']), 'Decoration survives member binding and export package');
    $engine->write($decorated['parts'], $temp);
    checkNative(isset($engine->read($temp)['word/media/decorative.png']), 'Published native document can be reopened');
    foreach ([[false, true, 'no supported embedded fallback'], [true, false, 'Candidate portraits']] as [$fallback, $decorative, $message]) {
        $engine->write($withPicture($linkedImage, $fallback, $decorative), $temp);
        try { $engine->analyze($temp, 'Unsafe picture'); throw new LogicException('Unsupported picture unexpectedly accepted'); }
        catch (InvalidArgumentException $e) { checkNative(str_contains($e->getMessage(), $message), 'Unsupported image gets actionable feedback'); }
    }
    $floating = $withPicture($linkedImage, true);
    $floating['word/document.xml'] = str_replace(['<wp:inline>', '</wp:inline>'], ['<wp:anchor>', '</wp:anchor>'], $floating['word/document.xml']);
    $engine->write($floating, $temp);
    try { $engine->read($temp); throw new LogicException('Floating object unexpectedly accepted'); }
    catch (InvalidArgumentException $e) { checkNative(str_contains($e->getMessage(), 'Floating text boxes') && str_contains($e->getMessage(), 'Pictures must be inline'), 'All layout blockers reported together'); }
    $invalid = $withRelationship($source, 'hyperlink', 'https://example.invalid/resource');
    $invalid['word/document.xml'] = str_replace('<w:body>', '<w:body><w:p r:id="rIdRegressionExternal"/>', $invalid['word/document.xml']);
    $engine->write($invalid, $temp);
    try { $engine->read($temp); throw new LogicException('Unexpected relationship reference accepted'); }
    catch (InvalidArgumentException $e) { checkNative(str_contains($e->getMessage(), 'unsupported Word object'), 'Unexpected external hyperlink references are rejected'); }
} finally { @unlink($temp); }
// --- Phase 3: Adapted template end-to-end (preview, approve, publish flow) ---
$adapted = __DIR__.'/../../resume-template-compatible-v2.docx';
if (is_file($adapted)) {
    $sourceHash = hash_file('sha256', $adapted);
    $result = $engine->analyze($adapted, 'Adapted Template');
    checkNative($result['source_sha256'] === $sourceHash, 'Adapted: source hash recorded');
    checkNative($result['mode'] === 'native-detected', 'Adapted: detected mode (no explicit markers)');
    checkNative($result['definition']['style'] === 'native-word', 'Adapted: native-word style');
    checkNative(count($result['definition']['sections']) >= 2, 'Adapted: at least 2 sections detected');
    checkNative(in_array('name', $result['definition']['basicFields'], true), 'Adapted: name field mapped');
    checkNative($result['manifest']['source']['sha256'] === $sourceHash, 'Adapted: manifest tied to source hash');
    checkNative(count($result['manifest']['mappings']) > 0, 'Adapted: mappings generated');
    $engine->validateManifest($result['parts'], $result['manifest'], $sourceHash);
    checkNative(true, 'Adapted: manifest anchors resolve');

    // Source immutability after analysis
    checkNative(hash_file('sha256', $adapted) === $sourceHash, 'Adapted: source unchanged after analysis');

    // Fill with short data
    $shortFilled = $engine->fill($result['parts'], ['name' => 'A', 'email' => 'a@b.c'], ['experience' => [['title' => 'X', 'subtitle' => 'Y']]]);
    checkNative(str_contains($shortFilled['word/document.xml'], '>A<'), 'Adapted: short name renders');

    // Fill with long data
    $longDesc = str_repeat('Detailed responsibilities including project management. ', 20);
    $longFilled = $engine->fill($result['parts'], ['name' => 'Alexandra Konstantinopoulou-Richardson', 'email' => 'alexandra.konstantinopoulou@example.com', 'role' => 'Senior Director of Engineering and Product Strategy'], [
        'experience' => [['title' => 'Very Long Company Name International Corporation Ltd', 'subtitle' => 'Vice President of Operations and Strategic Planning', 'period' => 'January 2018 – Present', 'description' => $longDesc]],
        'education' => [['title' => 'Massachusetts Institute of Technology', 'subtitle' => 'Master of Business Administration', 'period' => '2014 – 2018']],
    ]);
    checkNative(str_contains($longFilled['word/document.xml'], 'Konstantinopoulou'), 'Adapted: long name renders');

    // Fill with multiple entries per section
    $multiDoc = ['experience' => [], 'education' => []];
    for ($i = 1; $i <= 5; $i++) $multiDoc['experience'][] = ['title' => 'Company '.$i, 'subtitle' => 'Role '.$i, 'period' => (2020+$i).' – Present', 'description' => 'Work at company '.$i];
    for ($i = 1; $i <= 3; $i++) $multiDoc['education'][] = ['title' => 'University '.$i, 'subtitle' => 'Degree '.$i, 'period' => (2015+$i).' – '.(2019+$i)];
    $multiFilled = $engine->fill($result['parts'], ['name' => 'Multi Entry'], $multiDoc);
    $multiXml = $multiFilled['word/document.xml'];
    checkNative(str_contains($multiXml, 'Company 1') && str_contains($multiXml, 'Company 5'), 'Adapted: 5 experience entries cloned');
    checkNative(str_contains($multiXml, 'University 1') && str_contains($multiXml, 'University 3'), 'Adapted: 3 education entries cloned');
    checkNative(!preg_match('/\{\{[a-z]/', $multiXml), 'Adapted: no unresolved markers after multi-entry fill');

    // Fill with empty sections
    $emptyFilled = $engine->fill($result['parts'], ['name' => 'Empty Sections'], ['experience' => [], 'education' => []]);
    checkNative(!preg_match('/\{\{[a-z]/', $emptyFilled['word/document.xml']), 'Adapted: empty sections have no unresolved markers');

    // Validate generated DOCX is a valid package
    $tempAdapted = tempnam(sys_get_temp_dir(), 'pm-adapted-');
    try {
        $engine->write($multiFilled, $tempAdapted);
        $reopened = $engine->read($tempAdapted);
        checkNative(isset($reopened['word/document.xml']), 'Adapted: generated DOCX is valid OOXML');
        checkNative(str_contains($reopened['word/document.xml'], 'Company 3'), 'Adapted: cloned entries survive write/read cycle');
    } finally { @unlink($tempAdapted); }

    // Source immutability after fill and write
    checkNative(hash_file('sha256', $adapted) === $sourceHash, 'Adapted: source unchanged after fill and write');

    // Manifest hash mismatch blocks rendering
    try {
        $badManifest = $result['manifest'];
        $badManifest['source']['sha256'] = str_repeat('a', 64);
        $engine->validateManifest($result['parts'], $badManifest, $sourceHash);
        throw new LogicException('Mismatched manifest accepted');
    } catch (InvalidArgumentException $e) {
        checkNative(str_contains($e->getMessage(), 'manifest'), 'Adapted: hash mismatch blocks validation');
    }

    // XML special characters in candidate data
    $xmlFilled = $engine->fill($result['parts'], ['name' => 'O\'Brien & <Associates>'], ['experience' => [['title' => 'Firm "Alpha"', 'subtitle' => 'Analyst']]]);
    checkNative(str_contains($xmlFilled['word/document.xml'], 'O\'Brien &amp; &lt;Associates&gt;'), 'Adapted: XML entities escaped in candidate data');

    echo "--- Phase 3 adapted template: all tests passed ---\n";
} else {
    echo "SKIP: resume-template-compatible-v2.docx not found\n";
}

if (isset($argv[1])) {
    try { $engine->analyze($argv[1], 'Third-party source'); throw new LogicException('Unsupported complex source unexpectedly accepted'); }
    catch (InvalidArgumentException $e) { checkNative(str_contains($e->getMessage(),'Floating text boxes') && str_contains($e->getMessage(),'Additional non-resume'), 'Complex source reports floating layout and non-resume content together'); }
}
