<?php

namespace App\Support\Logging;

use Illuminate\Log\Logger;
use Monolog\LogRecord;
use Throwable;

/** Protect application log sinks, including stack and external channels. */
final class PrivateLogContext
{
    public function __invoke(Logger $logger): void
    {
        $logger->getLogger()->pushProcessor(self::sanitize(...));
    }

    public static function sanitize(LogRecord $record): LogRecord
    {
        $context = self::fields($record->context);
        $exception = $record->context['exception'] ?? null;
        // Laravel's default exception message can contain SQL bindings, request
        // headers or a provider body. Keep diagnostic location, not raw text or
        // argument-bearing traces, even when APP_DEBUG is enabled.
        if ($exception instanceof Throwable) {
            $context['exception_class'] = $exception::class;
            $context['exception_file'] = basename($exception->getFile());
            $context['exception_line'] = $exception->getLine();
            if ($exception instanceof \App\Domain\AI\Support\AiFailure) {
                $context['code'] = self::metadata($exception->safeCode);
            }
        }

        return $record->with(
            message: $exception instanceof Throwable ? 'Application exception reported' : self::cleanMessage($record->message),
            context: $context,
            extra: self::fields($record->extra),
        );
    }

    private static function fields(array $fields): array
    {
        $safe = [];
        foreach ($fields as $key => $value) {
            $key = (string) $key;
            if (! preg_match('/^[a-z_][a-z0-9_]*$/iD', $key)) {
                continue;
            }
            if (in_array($key, ['exception','exception_type','error_type','exception_class','exception_file','exception_line'], true)) {
                if (is_string($value) || is_int($value)) $safe[$key] = self::metadata($value);
                continue;
            }
            // No arbitrary bodies, names, emails, keywords, authorization,
            // diagnostic text, uploaded content, or nested objects reach sinks.
            if (preg_match('/^(?:[a-z_]+_)?(?:id|ids|count|seconds|status|code|limit|ms|line|uuid)$/D', $key)
                || in_array($key, ['scope','feature','reason','stage','cause','model','requested_model','actual_model','provider','operation','outcome','host','retry_at','sqlstate','parameter_category','locally_blocked','remediation_required','fetched','accepted','rejected','updated','inserted','skipped'], true)) {
                if (is_array($value) && str_ends_with($key, '_ids')) {
                    $safe[$key] = array_slice(array_values(array_filter($value, 'is_int')), 0, 100);
                } elseif (is_int($value) || is_float($value) || is_bool($value) || $value === null) {
                    $safe[$key] = $value;
                } elseif (is_string($value)) {
                    if (str_ends_with($key, '_id') && ! preg_match('/^(?:[0-9]{1,18}|req_[A-Za-z0-9_-]{1,100}|[a-f0-9-]{36})$/D', $value)) {
                        $safe[$key] = '[redacted]';
                    } else {
                        $safe[$key] = self::metadata($value);
                    }
                }
            }
        }
        return $safe;
    }

    private static function metadata(string|int $value): string|int
    {
        if (is_int($value)) return $value;
        if (strlen($value) > 128 || ! preg_match('~^[A-Za-z0-9_.: /+\\\\-]+$~D', $value)
            || str_contains($value, ' ') || self::cleanMessage($value) !== $value) {
            return '[redacted]';
        }
        return $value;
    }

    private static function cleanMessage(string $message): string
    {
        // Defense in depth for otherwise safe, unstructured application notices.
        // Exception details are removed above; direct notices should be fixed
        // event text with separately validated operational context.
        $message = preg_replace('~[\\x00-\\x1f\\x7f]+~', ' ', $message) ?? '[redacted]';
        return preg_replace([
            '~\\b(?:bearer|basic)\\s+[A-Za-z0-9+/=_:.-]{4,}~i',
            '~\\b(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35})\\b~',
            '~[A-Za-z0-9._%+\-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}~',
        ], '[redacted]', $message) ?? '[redacted]';
    }
}
