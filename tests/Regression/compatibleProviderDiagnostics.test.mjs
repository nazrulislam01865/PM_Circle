import test from 'node:test';
import assert from 'node:assert/strict';
import { connectionPresentation } from '../../resources/js/components/admin/ai/connection-presentation.ts';

test('operation failures remain specific even when the saved credential is verified', () => {
    const cases = {
        PROVIDER_PARAMETERS_UNAVAILABLE: 'Unsupported request parameters',
        PROVIDER_PRIVACY_UNAVAILABLE: 'Privacy-compatible endpoint unavailable',
        MODEL_CAPABILITY_INVALID: 'Model configuration required',
        OUTPUT_TRUNCATED: 'Output limit reached',
        MODERATION_OUTPUT_TRUNCATED: 'Output limit reached',
        INVALID_AI_RESPONSE: 'Invalid structured response',
        MODERATION_INVALID_RESPONSE: 'Invalid structured response',
    };
    for (const [code,label] of Object.entries(cases)) {
        const presentation = connectionPresentation({connected:false, configured:true, credential_health_code:'OPERATION_VERIFIED', code, message:'Specific safe failure'});
        assert.equal(presentation.label, label);
        assert.equal(presentation.summary, 'Specific safe failure');
        assert.equal(presentation.tone, 'warning');
    }
});
