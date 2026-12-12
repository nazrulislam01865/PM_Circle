/** Presentation only: saved operation diagnostics take precedence over credential health. */
export type ConnectionHealth = {
    connected: boolean; pending?: boolean; code?: string | null;
    credential_health_code?: string | null; credential_checked_at?: string | null;
    checked_at?: string | null; configured?: boolean; verification?: string;
    operation?: string; message: string;
};
type Tone = 'neutral' | 'success' | 'warning' | 'error';
const rateCodes = ['PROVIDER_RATE_LIMITED', 'POST_CHECK_RATE_LIMITED', 'MODERATION_RATE_LIMITED'];
const verifiedCodes = ['OPERATION_VERIFIED', 'RUNTIME_RECOVERED', 'ACCESS_VERIFIED'];
export function connectionPresentation(connection: ConnectionHealth): { label: string; tone: Tone; summary: string } {
    const {code, credential_health_code: health} = connection;
    if (connection.pending || code === 'TEST_PENDING') return {label:'Testing…', tone:'neutral', summary:connection.message || 'The connection test is in progress.'};
    if (code === 'FEATURE_DISABLED') return {label:'Disabled', tone:'neutral', summary:'Enable the AI feature and gateway before testing.'};
    if (code === 'IMAGE_CONFIGURED') return {label:'Configured', tone:'neutral', summary:'The saved image route is configured. Test it to confirm generation.'};
    if (code === 'STATUS_LOADING') return {label:'Checking status', tone:'neutral', summary:'Loading the saved connection status.'};
    if (code === 'STATUS_UNAVAILABLE') return {label:'Status unavailable', tone:'warning', summary:'The saved connection status could not be confirmed.'};
    if (code === 'PROVIDER_NOT_CONFIGURED' || (connection.configured === false && !code)) return {label:'Not configured', tone:'warning', summary:'Select and save a compatible model and API credential.'};
    // A newer failed credential check may supersede a previous successful operation test.
    const newerHealth = health && !verifiedCodes.includes(health) && connection.credential_checked_at && (!connection.checked_at || Date.parse(connection.credential_checked_at) > Date.parse(connection.checked_at));
    const effective = (code == null || code === 'NOT_TESTED' || code === 'OPERATION_VERIFIED') && newerHealth ? health : code;
    if (effective === 'PROVIDER_COOLDOWN_ACTIVE') return {label:'Cooling down', tone:'warning', summary:'A previous provider rate limit is still active. No new provider request was sent.'};
    if (effective === 'LOCAL_AI_CAPACITY_BUSY') return {label:'Requests busy', tone:'warning', summary:'PMwaypoint is using the available provider request slots. Retry when they finish.'};
    if (effective === 'LOCAL_AI_ADMISSION_UNAVAILABLE') return {label:'Local admission unavailable', tone:'warning', summary:'Check the application cache service before testing again.'};
    if (rateCodes.includes(effective ?? '')) return {label:'Rate limited', tone:'warning', summary:'Provider rate limit reached. Retry after the provider cooldown.'};
    if (effective === 'PROVIDER_QUOTA_EXHAUSTED') return {label:'Provider quota reached', tone:'warning', summary:'Check the provider account quota or billing before retrying.'};
    if (['DAILY_AI_BUDGET_REACHED','MONTHLY_AI_BUDGET_REACHED','FEATURE_AI_BUDGET_REACHED','BUDGET_NOT_CONFIGURED'].includes(effective ?? '')) return {label:'Budget restricted', tone:'warning', summary:'Review the central AI spending limits before testing again.'};
    if (connection.configured !== false && connection.connected && (code == null || code === 'OPERATION_VERIFIED') && !newerHealth) return {label:connection.verification === 'model' ? 'Model access verified' : 'Connected', tone:'success', summary:'The saved connection passed its last verification.'};
    if (effective === 'TEST_WAIT_EXPIRED' || effective === 'TEST_STATUS_UNAVAILABLE' || effective === 'TEST_BUSY') return {label:'Test incomplete', tone:'warning', summary:connection.message};
    if (effective === 'TEST_TIMEOUT' || effective === 'QUEUE_JOB_FAILED') return {label:'Test incomplete', tone:'warning', summary:'The test did not finish. Check the AI worker before retrying.'};
    if (effective === 'NOT_TESTED' || effective === 'ACCESS_VERIFIED' || effective === 'OPERATION_VERIFIED' || effective === 'RUNTIME_RECOVERED') return {label:'Test required', tone:'neutral', summary:'The connection is assigned. Test the saved operation to confirm it works.'};
    if (effective === 'PROVIDER_STATUS_UNKNOWN') return {label:connection.operation === 'daily_challenge_review' ? 'Test incomplete' : 'Needs attention', tone:'warning', summary:'The previous test did not confirm a provider outcome. Review the connection details.'};
    if (['PROVIDER_AUTH_FAILED','PROVIDER_PERMISSION_DENIED','AUTH_OR_SCOPE_DENIED','POST_CHECK_KEY_DENIED','MODERATION_AUTH_FAILED','MODERATION_PERMISSION_DENIED'].includes(effective ?? '')) return {label:'Access denied', tone:'error', summary:'Check the saved API credential and its provider permissions.'};
    if (effective === 'PROVIDER_MODEL_NOT_FOUND') return {label:'Model unavailable', tone:'warning', summary:'The saved model is unavailable. Select an approved model that your API project can access.'};
    if (effective === 'PROVIDER_PARAMETERS_UNAVAILABLE') return {label:'Unsupported request parameters', tone:'warning', summary:connection.message};
    if (effective === 'PROVIDER_PRIVACY_UNAVAILABLE') return {label:'Privacy-compatible endpoint unavailable', tone:'warning', summary:connection.message};
    if (effective === 'MODEL_CAPABILITY_INVALID') return {label:'Model configuration required', tone:'warning', summary:connection.message};
    if (effective === 'OUTPUT_TRUNCATED' || effective === 'MODERATION_OUTPUT_TRUNCATED') return {label:'Output limit reached', tone:'warning', summary:connection.message};
    if (effective === 'INVALID_AI_RESPONSE' || effective === 'MODERATION_INVALID_RESPONSE') return {label:'Invalid structured response', tone:'warning', summary:connection.message};
    if (effective === 'PROVIDER_RESOURCE_NOT_FOUND') return {label:'API resource not found', tone:'warning', summary:'The provider returned HTTP 404. Check the endpoint and model assignment.'};
    if (['MODEL_NOT_ALLOWLISTED','MODEL_PRICE_MISSING','MODEL_NOT_CONFIGURED','PROVIDER_MODEL_UNSUPPORTED','CONFIGURATION_CHANGED','IMAGE_DIMENSIONS_INVALID'].includes(effective ?? '')) return {label:'Configuration required', tone:'warning', summary:'Review the model and connection configuration before testing.'};
    if (['PROVIDER_UNAVAILABLE','PROVIDER_FAILURE','CONNECTION_UNAVAILABLE','INVALID_RESPONSE'].includes(effective ?? '')) return {label:'Connection issue', tone:'error', summary:'The last connection check encountered a provider or connection issue.'};
    return {label:'Needs attention', tone:'warning', summary:'Review the saved connection details before testing again.'};
}
