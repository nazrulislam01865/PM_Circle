/** Selection and health are independent: a failed diagnostic must not hide a repairable key. */
export type AssistantCredentialOption = { value: string; label: string; verified: boolean; disabled?: boolean; issue?: string };
type Credential = { id: string; name: string; provider: string; provider_name: string; provider_status: string; source: string; slot: string; enabled: boolean; legacy_image_only?: boolean; health_code: string | null; selection_issues?: Record<string, string | null> };
type Feature = { code: string; compatible_slots?: string[] };
type Model = { code: string; provider: string; compatible_features?: string[] };

export function assistantCredentialOptions(feature: Feature, model: string | null | undefined, keys: Credential[], models: Model[], includeUnavailable = false): AssistantCredentialOption[] {
    return keys.filter(key => key.source === 'registry').flatMap(key => {
        const structuralIssue = key.selection_issues && Object.hasOwn(key.selection_issues, feature.code)
            ? key.selection_issues[feature.code]
            : !key.enabled ? 'Credential disabled' : key.provider_status !== 'Active' ? 'Provider profile not active'
                : key.legacy_image_only ? 'Image-only credential' : !feature.compatible_slots?.includes(key.slot) ? 'Different routing pool' : null;
        const issue = structuralIssue ?? (model && !models.some(candidate => candidate.code === model && candidate.provider === key.provider && candidate.compatible_features?.includes(feature.code)) ? 'Incompatible with selected model' : null);
        if (issue && !includeUnavailable) return [];
        const verified = !issue && key.health_code === 'OPERATION_VERIFIED';
        return [{value: String(key.id), label: `${key.name} · ${key.provider_name ?? key.provider}${issue ? ` · ${issue}` : verified ? '' : ' · Test required'}`, verified, ...(issue ? {disabled: true, issue} : {})}];
    });
}
