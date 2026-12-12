import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connectionPresentation } from '../../resources/js/components/admin/ai/connection-presentation.ts';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
test('queued and running diagnostics show the actual waiting reason', () => {
    for (const message of ['Waiting for the AI queue worker to start the connection test.', 'The AI worker is executing the saved model and safety checks.']) {
        assert.equal(connectionPresentation({connected:false,pending:true,code:'TEST_PENDING',message}).summary,message);
    }
});
test('interrupted polling is not a running test or a verified connection', () => {
    for (const code of ['TEST_WAIT_EXPIRED','TEST_STATUS_UNAVAILABLE','TEST_BUSY']) {
        assert.equal(connectionPresentation({connected:false,pending:false,code,message:'Check again'}).label,'Test incomplete');
    }
});
test('both shared test controls bound the entire request and clear pending on errors', () => {
    for (const file of ['SettingsShared.tsx','ReviewConnectionTest.tsx']) {
        const s=read(`resources/js/components/admin/ai/${file}`);
        assert.match(s,/window.setTimeout\(\(\) => \{ timedOut = true;/);
        assert.match(s,/180_000/);
        assert.match(s,/pending:\s*false/);
        assert.match(s,/window.clearTimeout\(timer\)/);
        assert.match(s,/timedOut \|\| !\w+\.signal\.aborted\) finish\(\)/);
    }
});
test('diagnostics reuse existing feature queue and timeout policy', () => {
    const s=read('app/Domain/AI/Services/FeatureConnectionStatus.php');
    assert.match(s,/ExecuteAiRequest::dispatch\(\$id, ExecuteAiRequest::timeoutFor\(\$code\)\)->onQueue\(ExecuteAiRequest::queueFor\(\$code\)\)/);
    assert.match(s,/'queue_state' => \$state/);
    assert.match(s,/\$this->pending\(\$feature, \$row->model, \$uuid, \$row->status\)/);
    assert.match(s,/\$existing->lease_until && now\(\)->lt/);
});
