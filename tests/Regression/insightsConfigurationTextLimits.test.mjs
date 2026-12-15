import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('Insights configuration text supports 10000 characters in the editor and request', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    const request = read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php');
    assert.match(page, /const CONFIG_TEXT_MAX_LENGTH = 10000;/);
    assert.match(page, /maxLength=\{key==='template_article_body'\|\|key==='template_key_takeaway'\?undefined:CONFIG_TEXT_MAX_LENGTH\}/);
    for (const field of ['rss_urls', 'preferred_domains', 'report_guidance', 'quality_instructions', 'cover_prompt', 'keywords', 'preferred_tags', 'excluded_topics', 'template_title', 'template_tone', 'template_summary', 'template_body']) {
        assert.match(request, new RegExp(`'${field}' => \\[[^\\n]*'max:10000'\\]`));
    }
    assert.match(request, /'template_article_body' => \['sometimes', 'required', 'string'\]/);
    assert.match(request, /'template_key_takeaway' => \['sometimes', 'nullable', 'string'\]/);
    assert.match(request, /default => \['sometimes', 'required', 'string', 'max:10000'\]/);
    assert.match(request, /'max:160', 'distinct:ignore_case'/);
    assert.match(request, /'min:50','max:100'/);
    assert.match(page, /id="insight-topics" rows=\{5\} value=/);
});
