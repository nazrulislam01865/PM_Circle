<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

final class ErrorPagesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['app.debug' => false]);
        Route::get('/_test-error-pages/{status}', static function (int $status): void {
            abort($status, 'INTERNAL_TEST_DETAIL', $status === 429 ? ['Retry-After' => '60'] : []);
        });
    }

    public function test_browser_status_and_safe_copy_are_preserved(): void
    {
        foreach ([403, 404, 405, 419, 429, 500, 502, 503, 504] as $status) {
            $this->get('/_test-error-pages/'.$status)
                ->assertStatus($status)
                ->assertSee('data-pm-error-page="'.$status.'"', false)
                ->assertDontSee('INTERNAL_TEST_DETAIL');
        }
    }

    public function test_inertia_uses_a_minimal_error_page_and_keeps_retry_header(): void
    {
        $this->withHeaders(['X-Inertia' => 'true', 'Accept' => 'text/html, application/xhtml+xml'])
            ->get('/_test-error-pages/429')
            ->assertStatus(429)
            ->assertHeader('X-Inertia', 'true')
            ->assertHeader('Retry-After', '60')
            ->assertJsonPath('component', 'errors/Status')
            ->assertJsonPath('props.errorPage.status', 429)
            ->assertJsonMissingPath('props.auth');
    }

    public function test_json_error_remains_json(): void
    {
        $this->getJson('/_test-error-pages/403')->assertForbidden()->assertJsonStructure(['message'])
            ->assertHeaderMissing('X-Inertia');
    }

    public function test_unknown_url_returns_custom_404(): void
    {
        $this->get('/_test-error-page-missing-unique')->assertNotFound()->assertSee('Page Not Found');
    }
}
