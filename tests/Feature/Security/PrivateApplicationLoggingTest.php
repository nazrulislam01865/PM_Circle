<?php

namespace Tests\Feature\Security;

use App\Support\Logging\PrivateLogContext;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

final class PrivateApplicationLoggingTest extends TestCase
{
    public function test_file_and_stack_sinks_preserve_safe_diagnostics_not_private_values(): void
    {
        $paths = [tempnam(sys_get_temp_dir(), 'pm-log-'), tempnam(sys_get_temp_dir(), 'pm-log-')];
        try {
            foreach ($paths as $i => $path) {
                unlink($path); // Only our own generated, empty fixture.
                config(['logging.channels.fixture'.$i => [
                    'driver' => 'single', 'path' => $path, 'permission' => 0640,
                    'level' => 'debug', 'tap' => [PrivateLogContext::class], 'replace_placeholders' => true,
                ]]);
            }
            config(['logging.channels.fixturestack' => [
                'driver' => 'stack', 'channels' => ['fixture0','fixture1'], 'tap' => [PrivateLogContext::class],
            ]]);
            $log = Log::channel('fixturestack');
            $log->info('Provider completed for {request_id}', [
                'request_id' => 51, 'model' => 'fixture-mini', 'http_status' => 200, 'provider_request_id' => 'req_fixture0001',
                'password' => 'private-fixture-pw', 'authorization' => 'private-fixture-bearer',
                'email' => 'person@example.invalid', 'prompt' => 'private-fixture-prompt',
                'body' => 'private-fixture-body', 'response' => ['details' => 'private-nested-body'],
            ]);
            $log->error('An exception occurred containing private-raw-message', [
                'request_id' => 51, 'exception' => new \RuntimeException('private-raw-message with private-sql-bindings'),
            ]);
            $log->warning('Unexpected bearer synthetic-secret-value reached notice@example.invalid.');
            // Exercise Laravel's default Throwable reporting pipeline, not only direct Log calls.
            Log::setDefaultDriver('fixturestack');
            report(new \RuntimeException('private-framework-exception-text'));
            foreach ($paths as $path) {
                $data = file_get_contents($path);
                foreach (['Provider completed for 51', 'fixture-mini', 'req_fixture0001', 'Application exception reported', 'RuntimeException', 'exception_line', 'request_id'] as $retained) {
                    $this->assertStringContainsString($retained, $data);
                }
                foreach (['private-fixture', 'person@example.invalid', 'private-nested-body', 'private-raw-message', 'private-sql-bindings', 'synthetic-secret-value', 'notice@example.invalid', 'private-framework-exception-text'] as $private) {
                    $this->assertStringNotContainsString($private, $data);
                }
                $this->assertSame(0640, fileperms($path) & 0777);
            }
        } finally {
            foreach ($paths as $path) if (is_file($path)) unlink($path);
        }
        foreach (['single','daily','monthly','slack','papertrail','stderr','syslog','errorlog','stack'] as $name) {
            $this->assertContains(PrivateLogContext::class, config('logging.channels.'.$name.'.tap'));
        }
    }
}
