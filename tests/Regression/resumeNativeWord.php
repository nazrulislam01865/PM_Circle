<?php

require __DIR__.'/../../app/Domain/Identity/Services/ResumeDocument.php';
require __DIR__.'/../../app/Services/Resume/ResumeTemplateParser.php';
require __DIR__.'/../../app/Services/Resume/NativeWordTemplate.php';

use App\Services\Resume\NativeWordTemplate;

if (!class_exists(DOMDocument::class) || !class_exists(ZipArchive::class) || !function_exists('mb_substr')) {
    fwrite(STDERR, "SKIPPED: PHP DOM, ZIP and mbstring required.\n");
    exit(77);
}
function checkNative(bool $condition, string $message): void { if (!$condition) throw new RuntimeException($message); echo "PASS: $message\n"; }
$engine = new NativeWordTemplate();
$result = $engine->analyze(__DIR__.'/../../public/downloads/pmwaypoint-resume-template.docx', 'Example');
checkNative($result['definition']['style'] === 'native-word', 'Native design selected, not Oxford');
checkNative($result['definition']['sections'] === ['experience','projects','education','skills','certifications'], 'Exact marker sections detected');
$filled = $engine->fill($result['parts'], ['name'=>'Test & <Person>', 'email'=>'test@example.com', 'summary'=>'Sample'], ['headline'=>'Engineer','experience'=>[['title'=>'Company A','subtitle'=>'Developer','description'=>"Line 1\nLine 2"],['title'=>'Company B','subtitle'=>'Manager','description'=>'Literal {{name}}']], 'education'=>[['title'=>'University','subtitle'=>'BSc']]]);
$xml = $filled['word/document.xml'];
checkNative(str_contains($xml,'Test &amp; &lt;Person&gt;'), 'XML safe escaping');
checkNative(str_contains($xml,'Company A') && str_contains($xml,'Company B'), 'Repeating native entry blocks');
checkNative(str_contains($xml,'Literal {{name}}'), 'Member literal text is not reinterpreted as a variable');
checkNative(str_contains($xml,'<w:br'), 'Native Word line breaks');
checkNative(!str_contains($xml,'{{experience.'), 'Template markers removed');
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
if (isset($argv[1])) {
    try { $engine->analyze($argv[1], 'Third-party source'); throw new LogicException('Unsupported complex source unexpectedly accepted'); }
    catch (InvalidArgumentException $e) { checkNative(str_contains($e->getMessage(),'Floating text boxes') && str_contains($e->getMessage(),'Additional non-resume'), 'Complex source reports floating layout and non-resume content together'); }
}
