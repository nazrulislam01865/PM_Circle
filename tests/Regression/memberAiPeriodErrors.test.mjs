import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const api = read('app/Http/Controllers/AI/AiRequestController.php');
const serverMessage = api.match(/'MEMBER_PERIOD_LIMIT_REACHED'\s*=>\s*'([^']+)'/)?.[1];

for (const [area, path, pattern] of [
    ['PMP', 'resources/js/components/exam/PmpQuestionAiChat.tsx', /MEMBER_PERIOD_LIMIT_REACHED:\s*'([^']+)'/],
    ['Course', 'resources/js/components/learning/LessonAiAssistant.tsx', /if \(code === 'MEMBER_PERIOD_LIMIT_REACHED'\) return '([^']+)'/],
]) {
    test(area + ' distinguishes a member allowance from a provider outage or depleted wallet', () => {
        assert.ok(serverMessage?.includes('allowance'));
        assert.equal(read(path).match(pattern)?.[1], serverMessage);
    });
}
