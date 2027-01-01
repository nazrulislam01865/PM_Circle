<?php

namespace App\Domain\Newsletter\Services;

/** Safe administrator wording for stored codes. Raw provider errors are never shown. */
final class NewsletterMessages
{
    private const TEXT = [
        'NEWSLETTER_DISABLED' => 'Newsletter generation is switched off for this environment. Set NEWSLETTER_ENABLED to turn it on.',
        'FEATURE_DISABLED' => 'AI or editorial AI is switched off for this environment. Set PM_AI_ENABLED and PM_AI_EDITORIAL_ENABLED.',
        'NEWSLETTER_AI_OFF' => 'Newsletter AI is switched off. Open AI Setup, test the connection and switch it on.',
        'MODEL_NOT_ALLOWLISTED' => 'Choose an approved model for the newsletter features in AI Management.',
        'MODEL_PRICE_NOT_CONFIGURED' => 'Publish a price for the newsletter model in AI Management.',
        'PROMPT_NOT_PUBLISHED' => 'Publish the newsletter prompt in AI Management.',
        'PROVIDER_NOT_CONFIGURED' => 'Connect a working AI credential in AI Management.',
        'PROVIDER_STATUS_UNKNOWN' => 'The AI provider did not confirm the result. The request was not sent again, to avoid paying twice.',
        'INVALID_AI_RESPONSE' => 'The AI answer was incomplete after the allowed retries.',
        'INVALID_PROVIDER_RESPONSE' => 'The AI provider returned an unreadable answer.',
        'INCOMPLETE_AI_RESPONSE' => 'The AI stopped before the answer was complete. Choose a shorter word range or raise the output limit in AI Management.',
        'OUTPUT_TRUNCATED' => 'The article did not fit the output limit. Choose a shorter word range or raise the output limit in AI Management.',
        'EDITORIAL_DAILY_BUDGET_REACHED' => 'The shared daily editorial AI budget is reached.',
        'CONTENT_REJECTED' => 'The safety check rejected this content.',
        'MESSAGE_TOO_LONG' => 'The brief was too long for the configured model limit.',
        'BUDGET_NOT_CONFIGURED' => 'Set the AI budgets in AI Management before generating.',
        'NEWSLETTER_MONTHLY_BUDGET_REACHED' => 'The newsletter monthly cost cap is reached.',
        'MONTHLY_AI_BUDGET_REACHED' => 'The shared monthly AI budget is reached.',
        'DAILY_AI_BUDGET_REACHED' => 'The shared daily AI budget is reached.',
        'FEATURE_AI_BUDGET_REACHED' => 'The daily budget for this newsletter feature is reached.',
        'DAILY_CAP_REACHED' => 'The daily post limit is already used.',
        'AUTOMATION_PAUSED' => 'Automation was paused before this run started.',
        'NO_FRESH_STORY' => 'No fresh story passed the checks.',
        'RUN_INTERRUPTED' => 'The run stopped before it finished.',
        'QUEUE_NOT_RUNNING' => 'The run was never picked up. Check that the editorial queue worker is running.',
        'PIPELINE_ERROR' => 'An unexpected error stopped the run. Details are in the application log.',
        'MANUAL_MODE' => 'Paused because the mode was changed to Manual.',
        'ADMIN' => 'Paused by an administrator.',
        'MONTHLY_CAP' => 'Paused because the monthly cost cap is reached.',
        'REPEATED_FAILURES' => 'Paused because several scheduled runs failed in a row.',
        'IMAGE_PROVIDER_NOT_CONFIGURED' => 'The shared editorial image connection is not ready.',
        'IMAGE_PROVIDER_STATUS_UNKNOWN' => 'The image provider did not confirm the result.',
        'IMAGE_FINGERPRINT_UNAVAILABLE' => 'The image uniqueness check was unavailable. No new cover was attached; the normal fallback policy applied.',
        'DUPLICATE_COVER_IMAGE' => 'The image provider returned an identical previous generated cover. No new cover was attached; the normal fallback policy applied.',
        'IMAGE_RATIO_NOT_SUPPORTED' => 'The image could not be made at 16:9. Try again, and if it fails again, choose a newer image model in AI setup.',
    ];

    public static function describe(?string $code): string
    {
        return self::TEXT[$code] ?? ($code ? 'The AI service could not complete the request ('.$code.').' : '');
    }
}
