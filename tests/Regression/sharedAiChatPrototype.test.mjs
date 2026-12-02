import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('both real AI chats reuse the prototype transcript and show typing beside the AI icon', () => {
    const component = read('resources/js/components/ai/AiChatTranscript.tsx');
    for (const path of ['learning/LessonAiAssistant.tsx', 'exam/PmpQuestionAiChat.tsx']) {
        const source = read(`resources/js/components/${path}`);
        assert.match(source, /<AiChatTranscript/);
        assert.match(source, /<AiChatMessage[^>]*role="assistant" typing/);
        assert.match(source, /accepted_max_credits:/);
    }
    assert.match(component, /\[0, 1, 2\]\.map/);
    assert.match(component, /scrollTop = transcript\.current\.scrollHeight/);
    assert.match(read('resources/css/pm-ai-chat.css'), /prefers-reduced-motion: reduce/);
    assert.match(read('resources/css/app.css'), /@import '\.\/pm-ai-chat\.css'/);
});

test('scenario media is constrained to its grid cell and error messages are in flow', () => {
    const css = read('resources/css/pm-daily-challenge.css');
    assert.match(css, /\.pm-challenge-image \{[^}]*align-self: start;[^}]*width: 100%;[^}]*max-width: 100%/);
    assert.match(css, /\.pm-scenario-engagement \.pm-home-reaction-error \{ position: static;/);
});
