<?php

namespace App\Services\Learning;

use Illuminate\Validation\ValidationException;

/** Normalize the original eight-sheet workbook and the extended blank template. */
final class CourseWorkbookMapper
{
    public const HEADERS = [
        'Courses' => ['course_id','course_title','course_description','audience','level','language','course_outcomes'],
        'Modules' => ['module_id','course_id','module_order','module_title','module_summary'],
        'Lessons' => ['lesson_id','module_id','lesson_order','lesson_title','lesson_type','learning_outcomes','video_url','video_seconds','transcript'],
        'Reading' => ['lesson_id','section_order','heading','body'],
        'Takeaways' => ['lesson_id','takeaway_order','category','takeaway_text'],
        'Cue_Cards' => ['lesson_id','card_order','question','answer'],
        'Knowledge_Check' => ['lesson_id','question_order','question','option_a','option_b','option_c','option_d','correct_option','correct_feedback','incorrect_feedback'],
        'References' => ['lesson_id','reference_order','source_title','source_locator','source_url'],
    ];
    public const EXTRA = [
        'Courses' => ['course_summary','category','access_tier','duration_minutes','overview','course_type','tags','provider_name','provider_description','certificate_enabled','practice_enabled','practice_question_count','practice_duration_minutes','sort_order','source_attribution','course_note'],
        'Lessons' => ['reading_minutes','reading_heading','when_to_apply'],
        'Takeaways' => ['topic_text','what_to_remember'],
        'Knowledge_Check' => ['revisit_section_order','difficulty','kind','question_type','scenario_text','scenario_video_url','option_a_explanation','option_b_explanation','option_c_explanation','option_d_explanation'],
        'Practice_Scenarios' => ['lesson_title'],
        'Practice_Examples' => ['answer','kind','difficulty','question_type','scenario_text','scenario_video_url','option_a','option_b','option_c','option_d','correct_option','correct_feedback','incorrect_feedback','option_a_explanation','option_b_explanation','option_c_explanation','option_d_explanation'],
    ];
    public const OPTIONAL = [
        'Glossary' => ['lesson_id','term_order','term','meaning'],
        'Lesson_QA' => ['lesson_id','item_order','question','answer'],
        'Course_FAQ' => ['course_id','item_order','question','answer'],
        'Practice_Examples' => ['course_id','item_order','question'],
        'Practice_Scenarios' => ['lesson_id','practice_scenario_question','sample_answer'],
        'Resources' => ['lesson_id','resource_order','title','description','url'],
    ];

    public function map(array $sheets, array $choices, array $defaults = [], ?array &$recordIds = null): array
    {
        $data = [];
        foreach (self::HEADERS + self::OPTIONAL as $sheet => $required) {
            if (! isset($sheets[$sheet]) && isset(self::OPTIONAL[$sheet])) { $data[$sheet] = []; continue; }
            $rows = $sheets[$sheet] ?? [];
            $headers = $rows[1] ?? [];
            $takeawayTable = $sheet === 'Takeaways' && in_array('what_to_remember', $headers, true);
            if ($takeawayTable) {
                $required = ['lesson_id', 'takeaway_order', 'category', 'topic_text', 'what_to_remember'];
            }
            if (array_diff($required, $headers) || array_diff($headers, [...$required, ...(self::EXTRA[$sheet] ?? [])]) || count($headers) !== count(array_unique($headers))) $this->fail($sheet, 1, 'Invalid headers. Use the course template.');
            if ($sheet === 'Knowledge_Check') {
                $explanationHeaders = ['option_a_explanation','option_b_explanation','option_c_explanation','option_d_explanation'];
                if (array_intersect($explanationHeaders, $headers) && array_diff($explanationHeaders, $headers)) {
                    $this->fail($sheet, 1, 'Include all four option explanation columns, or use the complete legacy template.');
                }
            }
            unset($rows[1]);
            foreach ($rows as $line => $row) {
                if (count($row) > count($headers)) $this->fail($sheet, $line, 'Unexpected column.');
                $data[$sheet][$line] = array_combine($headers, array_pad($row, count($headers), ''));
            }
            $data[$sheet] ??= [];
        }
        $courses = $this->index($data['Courses'], 'Courses', 'course_id');
        if (count($courses) < 1 || count($courses) > 25) $this->fail('Courses', 1, 'Include 1 to 25 course rows.');
        $modules = $this->index($data['Modules'], 'Modules', 'module_id');
        $lessons = $this->index($data['Lessons'], 'Lessons', 'lesson_id');
        $moduleGroups = $this->group($data['Modules'], 'Modules', 'course_id', 'module_order', $courses);
        $lessonGroups = $this->group($data['Lessons'], 'Lessons', 'module_id', 'lesson_order', $modules);
        $groups = [];
        foreach (['Reading'=>'section_order','Takeaways'=>'takeaway_order','Cue_Cards'=>'card_order','Glossary'=>'term_order','Lesson_QA'=>'item_order','Knowledge_Check'=>'question_order','References'=>'reference_order','Resources'=>'resource_order'] as $sheet=>$order) $groups[$sheet] = $this->group($data[$sheet], $sheet, 'lesson_id', $order, $lessons);
        foreach (['Course_FAQ', 'Practice_Examples'] as $sheet) $groups[$sheet] = $this->group($data[$sheet], $sheet, 'course_id', 'item_order', $courses);
        $scenarios = [];
        foreach ($data['Practice_Scenarios'] as $line => $row) {
            $id = $row['lesson_id'];
            if (! isset($lessons[$id]) || isset($scenarios[$id])) $this->fail('Practice_Scenarios', $line, 'Unknown or duplicate lesson ID. Use one practice scenario per lesson.');
            if (isset($row['lesson_title']) && $row['lesson_title'] !== '' && $row['lesson_title'] !== $lessons[$id][1]['lesson_title']) $this->fail('Practice_Scenarios', $line, 'Lesson title must match the Lessons sheet.');
            if ($row['practice_scenario_question'] === '' || $row['sample_answer'] === '') $this->fail('Practice_Scenarios', $line, 'Provide a practice question and sample answer.');
            $scenarios[$id] = ['question' => $row['practice_scenario_question'], 'answer' => $row['sample_answer']];
        }
        $attribution = '';
        if (count($courses) === 1) foreach ($sheets['Start_Here'] ?? [] as $row) if (($row[0] ?? '') === 'Attribution') $attribution = $row[1] ?? '';
        $output = [];
        $recordIds = [];
        foreach ($courses as $id => [$line, $course]) {
            $categoryValue = trim($course['category'] ?? '');
            if ($categoryValue === '') $categoryValue = trim($defaults['category'] ?? '');
            $category = $categoryValue === '' ? null : $this->choice($categoryValue, '', $choices['course_category'], 'Courses', $line, 'category');
            $accessValue = trim($course['access_tier'] ?? '');
            if ($accessValue === '') $accessValue = trim($defaults['access_tier'] ?? '');
            $access = $accessValue === '' ? null : $this->choice($accessValue, '', array_intersect($choices['course_access'], ['free','paid','pro']), 'Courses', $line, 'access_tier');
            $level = $this->choice($course['level'], '', $choices['course_level'], 'Courses', $line, 'level');
            $outline = []; $content = []; $minutes = 0; $records = [];
            foreach ($moduleGroups[$id] ?? [] as $module) {
                $section = ['module_id'=>$module['module_id'], 'title'=>$module['module_title'],'topics'=>[], 'summary'=>$module['module_summary']];
                foreach ($lessonGroups[$module['module_id']] ?? [] as $item) {
                    $lid = $item['lesson_id'];
                    $type = strtolower($item['lesson_type']);
                    if (! in_array($type, ['reading','video','mixed','video+reading','video & reading'], true)) $this->fail('Lessons', $lessons[$lid][0], 'Unknown lesson_type.');
                    if ($type !== 'reading' && $item['video_url'] === '') $this->fail('Lessons', $lessons[$lid][0], 'A video or mixed lesson needs a video URL.');
                    if ($item['video_url'] === '' && ($item['video_seconds'] !== '' || $item['transcript'] !== '')) $this->fail('Lessons', $lessons[$lid][0], 'Video duration and transcript require a video URL.');
                    $reading = array_map(fn ($r)=>['heading'=>$r['heading'],'body'=>$r['body']], array_values($groups['Reading'][$lid] ?? []));
                    if (! $reading) $this->fail('Lessons', $lessons[$lid][0], 'Add at least one Reading row for each lesson.');
                    $body = self::readingBody($reading);
                    $section['topics'][] = $item['lesson_title'];
                    $lesson = ['lesson_id'=>$lid, 'module_id'=>$module['module_id'], 'lesson_type'=>($type === 'reading' && $item['video_url'] !== '') || in_array($type, ['video+reading','video & reading'], true) ? 'mixed' : $type, 'section_title'=>$module['module_title'],'topic_title'=>$item['lesson_title'],'title'=>$item['lesson_title'],'body'=>$body,'reading_sections'=>$reading,'reading_heading'=>$item['reading_heading'] ?? '', 'learning_outcome'=>$item['learning_outcomes'],'read_minutes'=>$this->number($item['reading_minutes'] ?? '', 'Lessons', $lessons[$lid][0], 'reading_minutes'), 'video_url'=>$item['video_url'] ?: null,'video_seconds'=>$this->number($item['video_seconds'], 'Lessons', $lessons[$lid][0], 'video_seconds'), 'transcript'=>$item['transcript'], 'when_to_apply'=>$item['when_to_apply'] ?? '', 'cue_cards'=>[], 'knowledge_checks'=>[], 'reference_links'=>[]];
                    $minutes += ($lesson['read_minutes'] ?? max(1, (int) ceil(str_word_count($body)/200))) + (int) ceil(($lesson['video_seconds'] ?? 0)/60);
                    $types = ['definition'=>'takeaway','example'=>'example','practical_implication'=>'application'];
                    $lesson['takeaway_order'] = [];
                    $takeawayRows = $groups['Takeaways'][$lid] ?? [];
                    if (in_array('what_to_remember', $sheets['Takeaways'][1], true)) {
                        $lesson['takeaway_rows'] = [];
                        if (count($takeawayRows) > 40) $this->fail('Takeaways', end($takeawayRows)['_row'], 'Use at most 40 takeaways per lesson.');
                        foreach ($takeawayRows as $row) {
                            $takeawayCategory = $this->choice($row['category'], '', $choices['course_takeaway_type'] ?? [], 'Takeaways', $row['_row'], 'takeaway category');
                            if ($row['what_to_remember'] === '') $this->fail('Takeaways', $row['_row'], 'Provide what to remember.');
                            if (mb_strlen($row['topic_text']) > 10000 || mb_strlen($row['what_to_remember']) > 10000) $this->fail('Takeaways', $row['_row'], 'Topic and what to remember must not exceed 10,000 characters each.');
                            $lesson['takeaway_rows'][] = ['type'=>$takeawayCategory, 'topic'=>$row['topic_text'], 'remember'=>$row['what_to_remember']];
                        }
                        if ($lesson['when_to_apply'] !== '') {
                            if (count($lesson['takeaway_rows']) >= 40) $this->fail('Lessons', $lessons[$lid][0], 'Use at most 40 takeaways per lesson, including when to apply.');
                            $takeawayCategory = $this->choice('idea', '', $choices['course_takeaway_type'] ?? [], 'Lessons', $lessons[$lid][0], 'takeaway category for legacy when_to_apply');
                            $lesson['takeaway_rows'][] = ['type'=>$takeawayCategory, 'topic'=>'When to apply', 'remember'=>$lesson['when_to_apply']];
                        }
                    } else {
                        foreach ($takeawayRows as $row) {
                            $takeawayCategory = $this->choice($row['category'], '', $choices['course_takeaway_type'] ?? [], 'Takeaways', $row['_row'], 'takeaway category');
                            $key = $types[$takeawayCategory] ?? null;
                            if (! $key || isset($lesson[$key]) || $row['takeaway_text'] === '') $this->fail('Takeaways', $row['_row'], 'Use each supported category once per lesson, with text.');
                            $lesson[$key] = $row['takeaway_text'];
                            $lesson['takeaway_order'][] = $key;
                        }
                    }
                    $glossaryRows = $groups['Glossary'][$lid] ?? [];
                    if (count($glossaryRows) > 60) $this->fail('Glossary', end($glossaryRows)['_row'], 'Use at most 60 glossary entries per lesson.');
                    if ($glossaryRows) {
                        $lesson['glossary'] = [];
                        foreach ($glossaryRows as $row) {
                            if (trim($row['term']) === '' || trim($row['meaning']) === '') $this->fail('Glossary', $row['_row'], 'Provide both term and meaning.');
                            if (mb_strlen($row['term']) > 200 || mb_strlen($row['meaning']) > 10000) $this->fail('Glossary', $row['_row'], 'Term must not exceed 200 characters and meaning must not exceed 10,000 characters.');
                            $lesson['glossary'][] = ['term' => $row['term'], 'meaning' => $row['meaning']];
                        }
                    }
                    foreach ($groups['Cue_Cards'][$lid] ?? [] as $row) $lesson['cue_cards'][] = ['question'=>$row['question'],'answer'=>$row['answer']];
                    $faqRows = $groups['Lesson_QA'][$lid] ?? [];
                    if (count($faqRows) > 20) $this->fail('Lesson_QA', end($faqRows)['_row'], 'Use at most 20 questions and answers per lesson.');
                    if ($faqRows) {
                        $lesson['faq'] = [];
                        foreach ($faqRows as $row) {
                            if (trim($row['question']) === '' || trim($row['answer']) === '') $this->fail('Lesson_QA', $row['_row'], 'Provide both question and answer.');
                            if (mb_strlen($row['question']) > 10000 || mb_strlen($row['answer']) > 10000) $this->fail('Lesson_QA', $row['_row'], 'Question and answer must not exceed 10,000 characters each.');
                            $lesson['faq'][] = ['question'=>$row['question'], 'answer'=>$row['answer']];
                        }
                    }
                    foreach ($groups['Knowledge_Check'][$lid] ?? [] as $row) {
                        $revisit = $this->number($row['revisit_section_order'] ?? '', 'Knowledge_Check', $row['_row'], 'revisit_section_order');
                        if ($revisit !== null && ! isset($groups['Reading'][$lid][$revisit])) $this->fail('Knowledge_Check', $row['_row'], 'Revisit section does not exist in this lesson.');
                        $reasons = [];
                        $questionType = $this->choice($row['question_type'] ?? '', 'single_choice', $choices['question_type'] ?? [], 'Knowledge_Check', $row['_row'], 'question type');
                        if (QuestionAnswers::choices($questionType) && array_key_exists('option_a_explanation', $row)) {
                            foreach ($questionType === 'true_false' ? ['A','B'] : ['A','B','C','D'] as $letter) {
                                $reasons[$letter] = $row['option_'.strtolower($letter).'_explanation'] ?? '';
                            }
                        }
                        $lesson['knowledge_checks'][] = [...($reasons ? ['option_explanations'=>$reasons] : []), 'kind'=>$this->choice($row['kind'] ?? '', 'question', $choices['course_question_kind'], 'Knowledge_Check', $row['_row'], 'kind'), 'difficulty'=>$this->choice($row['difficulty'] ?? '', 'Moderate', $choices['course_question_difficulty'], 'Knowledge_Check', $row['_row'], 'difficulty'), 'question_type'=>$questionType,'prompt'=>$row['question'],'options'=>['A'=>$row['option_a'],'B'=>$row['option_b'],'C'=>$row['option_c'],'D'=>$row['option_d']], 'correct_option'=>$row['correct_option'],'explanation'=>$row['correct_feedback'],'incorrect_feedback'=>$row['incorrect_feedback'] ?: null,'revisit_section_order'=>$revisit,'scenario_text'=>($row['scenario_text'] ?? '') ?: null,'scenario_video_url'=>($row['scenario_video_url'] ?? '') ?: null];
                    }
                    $references = [];
                    $lesson['reference_citations'] = [];
                    foreach ($groups['References'][$lid] ?? [] as $row) {
                        if ($row['source_title'] === '') $this->fail('References', $row['_row'], 'Source title is required.');
                        if ($row['source_url'] !== '') $lesson['reference_links'][] = ['title'=>$row['source_title'],'description'=>$row['source_locator'],'url'=>$row['source_url']];
                        else {
                            $lesson['reference_citations'][] = ['source_title'=>$row['source_title'], 'source_locator'=>$row['source_locator']];
                            $references[] = $row['source_title'].($row['source_locator'] !== '' ? ' — '.$row['source_locator'] : '');
                        }
                    }
                    $lesson['references'] = implode("\n", $references);
                    $lesson['resource_links'] = array_map(fn ($row) => ['title'=>$row['title'], 'description'=>$row['description'], 'url'=>$row['url']], array_values($groups['Resources'][$lid] ?? []));
                    if (isset($scenarios[$lid])) $lesson['practice_scenario'] = $scenarios[$lid];
                    $content[] = $lesson;
                    $records[] = ['lessonId' => $lid, 'moduleId' => $module['module_id']];
                }
                if (! $section['topics']) $this->fail('Modules', $module['_row'], 'Add at least one lesson.');
                $outline[] = $section;
            }
            $pairs = fn ($sheet) => array_map(fn ($r)=>['question'=>$r['question'],'answer'=>$r['answer']], array_values($groups[$sheet][$id] ?? []));
            $recordIds[] = $records;
            $summary = $course['course_description'];
            $overview = $course['overview'] ?? '';
            // Older workbooks contain only one description. Preserve the full
            // text in the overview and derive a reviewable card preview.
            if (array_key_exists('course_summary', $course)) {
                if (array_key_exists('overview', $course)) $this->fail('Courses', $line, 'Use course_summary and course_description, or the legacy overview format, not both.');
                $overview = $course['course_description'];
                $summary = $course['course_summary'];
            } elseif ($overview === '') {
                $overview = $summary;
                $summary = $this->shortPreview($summary);
            }
            $output[] = ['title'=>$course['course_title'],'summary'=>$summary,'overview'=>$overview,'category'=>$category,'level'=>$level,'access_tier'=>$access,'minutes'=>$this->number($course['duration_minutes'] ?? '', 'Courses', $line, 'duration_minutes') ?? max(1,$minutes),'objectives'=>$this->lines($course['course_outcomes']),'outline'=>$outline,'lessons'=>$content,'is_published'=>false,'certificate_enabled'=>$this->boolean($course['certificate_enabled'] ?? '', $line),'practice_enabled'=>$this->boolean($course['practice_enabled'] ?? '', $line),'practice_question_count'=>$this->number($course['practice_question_count'] ?? '', 'Courses', $line, 'practice_question_count') ?? 10,'practice_duration_minutes'=>$this->number($course['practice_duration_minutes'] ?? '', 'Courses', $line, 'practice_duration_minutes') ?? 15,'sort_order'=>$this->number($course['sort_order'] ?? '', 'Courses', $line, 'sort_order') ?? 999,'presentation'=>['source_course_id'=>$id,'type'=>($course['course_type'] ?? '') ?: 'Professional development','tags'=>$this->lines($course['tags'] ?? ''),'provider_name'=>($course['provider_name'] ?? '') ?: 'PMwaypoint by ITQAN','provider_description'=>($course['provider_description'] ?? '') ?: 'Project management learning and exam preparation resources.','audience'=>$course['audience'],'language'=>$course['language'],'source_attribution'=>($course['source_attribution'] ?? '') ?: $attribution,'course_note'=>$course['course_note'] ?? '','faq'=>$pairs('Course_FAQ'),'practice_examples'=>array_map(fn ($row) => $this->publicExample($row, $choices), array_values($groups['Practice_Examples'][$id] ?? []))]];
        }
        return $output;
    }

    private function publicExample(array $row, array $choices): array
    {
        $type = $row['question_type'] ?? '';
        if ($type === '') {
            if (($row['answer'] ?? '') === '') $this->fail('Practice_Examples', $row['_row'], 'Select a question type and provide its answer, or use the legacy answer column.');
            return ['question' => $row['question'], 'answer' => $row['answer']];
        }
        if (($row['answer'] ?? '') !== '') $this->fail('Practice_Examples', $row['_row'], 'Use correct_option for typed questions; do not duplicate it in the legacy answer column.');
        if (! in_array($type, $choices['question_type'] ?? [], true)) $this->fail('Practice_Examples', $row['_row'], 'Unknown question type.');
        $example = ['question' => $row['question'], 'question_type' => $type,
            'kind' => $this->choice($row['kind'] ?? '', 'question', $choices['course_question_kind'], 'Practice_Examples', $row['_row'], 'kind'),
            'difficulty' => $this->choice($row['difficulty'] ?? '', 'Moderate', $choices['course_question_difficulty'], 'Practice_Examples', $row['_row'], 'difficulty'),
            'scenario_text' => ($row['scenario_text'] ?? '') ?: null, 'scenario_video_url' => ($row['scenario_video_url'] ?? '') ?: null,
            'correct_option' => $row['correct_option'] ?? '', 'explanation' => ($row['correct_feedback'] ?? '') ?: null,
            'incorrect_feedback' => ($row['incorrect_feedback'] ?? '') ?: null, 'options' => [], 'option_explanations' => null];
        if (QuestionAnswers::choices($type)) {
            $example['option_explanations'] = [];
            foreach ($type === 'true_false' ? ['A','B'] : ['A','B','C','D'] as $key) {
                $example['options'][$key] = $type === 'true_false' ? ($key === 'A' ? 'True' : 'False') : ($row['option_'.strtolower($key)] ?? '');
                $example['option_explanations'][$key] = $row['option_'.strtolower($key).'_explanation'] ?? '';
            }
        }
        return $example;
    }

    private function shortPreview(string $description): string
    {
        $compact = preg_replace('/\s+/u', ' ', trim($description)) ?? $description;
        // Match Unicode characters rather than bytes; keep short input intact.
        if (! preg_match('/\A(.{299}).{2}/us', $compact, $match)) {
            return $compact;
        }

        $atWord = preg_replace('/\s+\S*$/u', '', $match[1]) ?? $match[1];
        $preview = preg_match('/\A.{240}/us', $atWord) ? $atWord : $match[1];

        return rtrim($preview).'…';
    }

    public static function readingBody(array $sections): string
    {
        return implode("\n\n", array_map(fn ($row) => $row['heading']."\n".$row['body'], $sections));
    }

    private function index(array $rows, string $sheet, string $key): array
    {
        $out = [];
        foreach ($rows as $line=>$row) {
            $id = $row[$key];
            if ($id === '' || strlen($id)>100 || isset($out[$id])) $this->fail($sheet,$line,'Missing or duplicate ID.');
            $out[$id]=[$line,$row];
        }
        return $out;
    }

    private function group(array $rows, string $sheet, string $parent, string $order, array $parents): array
    {
        $out = [];
        foreach ($rows as $line=>$row) {
            $id = $row[$parent];
            $position = $this->number($row[$order],$sheet,$line,$order);
            if (! isset($parents[$id]) || $position === null || $position < 1 || isset($out[$id][$position])) $this->fail($sheet,$line,'Unknown parent ID or missing/duplicate order.');
            $out[$id][$position] = [...$row, '_row'=>$line];
        }
        foreach ($out as &$items) {
            ksort($items);
            if (array_keys($items) !== range(1,count($items))) $this->fail($sheet,reset($items)['_row'],'Order must start at 1 and be consecutive for each parent.');
        }
        return $out;
    }

    private function number(string $value, string $sheet, int $line, string $field): ?int
    {
        if ($value === '') return null;
        if (! ctype_digit($value) || strlen($value)>8) $this->fail($sheet,$line,"{$field} must be a whole number.");
        return (int) $value;
    }
    private function boolean(string $value,int $line): bool
    {
        $value = strtolower($value);
        if (! in_array($value,['','yes','no','1','0','true','false'],true)) $this->fail('Courses',$line,'Use yes or no for boolean settings.');
        return in_array($value,['yes','1','true'],true);
    }
    private function choice(string $value,string $default,array $allowed,string $sheet,int $line,string $field): string
    {
        $value = $value !== '' ? $value : $default;
        if (in_array($value,$allowed,true)) return $value;
        $matches = array_values(array_filter($allowed,fn ($choice)=>strcasecmp($choice,$value)===0));
        if (count($matches)===1) return $matches[0];
        $this->fail($sheet,$line,"Choose an active {$field} value (or the import default if blank).");
    }
    private function lines(string $value): array
    {
        return array_values(array_filter(array_map('trim',preg_split('/\R/u',$value)),fn($v)=>$v!==''));
    }
    private function fail(string $sheet,int $line,string $message): never
    {
        throw ValidationException::withMessages(['file'=>"{$sheet}, row {$line}: {$message}"]);
    }
}
