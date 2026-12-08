<?php

namespace Tests\Unit;

use Tests\TestCase;

final class AppLayoutCompilationTest extends TestCase
{
    public function test_stylesheet_initialization_compiles_as_executable_php(): void
    {
        $compiled = app('blade.compiler')->compileString(file_get_contents(resource_path('views/app.blade.php')));
        $php = '';

        foreach (token_get_all($compiled) as $token) {
            if (is_array($token) && $token[0] === T_INLINE_HTML) {
                self::assertStringNotContainsString('$homepageCssUrl', $token[1]);
                self::assertStringNotContainsString('SiteBranding::load()', $token[1]);
                continue;
            }

            $php .= is_array($token) ? $token[1] : $token;
        }

        self::assertStringContainsString('$homepageCssUrl = null;', $php);
        self::assertStringContainsString('$branding = \\App\\Support\\Admin\\SiteBranding::load();', $php);
    }
}
