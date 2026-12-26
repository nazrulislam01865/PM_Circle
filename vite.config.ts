import inertia from '@inertiajs/vite';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { bunny } from 'laravel-vite-plugin/fonts';
import { defineConfig, lazyPlugins } from 'vite-plus';
import { loadEnv } from 'vite';
import { i18n } from './scripts/i18n/vite-plugin.mjs';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const launchEnabled = /^(?:1|true|on|yes)$/i.test(env.COMING_SOON_ENABLED ?? (env.APP_ENV === 'testing' ? 'false' : 'true'));
    let origin = '';
    try { origin = new URL(env.APP_URL ?? '').origin; } catch { /* Browser gets the actual origin. */ }
    return {
        define: {
            'import.meta.env.VITE_PM_APPLICATION_PREFIX': JSON.stringify(launchEnabled ? '/home' : ''),
            'import.meta.env.VITE_PM_APPLICATION_ORIGIN': JSON.stringify(origin),
        },
        plugins: lazyPlugins(() => [
            laravel({
                input: ['resources/css/app.css', 'resources/js/app.tsx', 'resources/js/i18n/bn.ts'],
                refresh: true,
            
            }),
            i18n(),
            inertia(),
            react(),
            babel({
                presets: [reactCompilerPreset()],
            }),
            tailwindcss(),
            wayfinder({
                formVariants: true,
                // Frontend route generation must not require a live PostgreSQL connection.
                skipDatabase: true,
            }),
        ]),
        server: {
            watch: {
                ignored: [
                    '**/.agents/**',
                    '**/.claude/**',
                    '**/.cursor/**',
                    '**/.junie/**',
                    '**/vendor/**',
                ],
            },
        },
        lint: {
            ignorePatterns: [
                'vendor/**',
                'node_modules/**',
                'public/**',
                'bootstrap/ssr/**',
                'tailwind.config.js',
                'resources/js/actions/**',
                'resources/js/components/ui/*',
                'resources/js/routes/**',
                'resources/js/wayfinder/**',
            ],
            options: {
                denyWarnings: true,
                typeAware: true,
            },
        },
        fmt: {
            printWidth: 80,
            tabWidth: 4,
            singleQuote: true,
            semi: true,
            singleAttributePerLine: false,
            htmlWhitespaceSensitivity: 'css',
            ignorePatterns: [
                '.github/**',
                'composer.json',
                'resources/js/components/ui/*',
                'resources/views/mail/*',
            ],
            sortTailwindcss: {
                functions: ['clsx', 'cn', 'cva'],
                stylesheet: 'resources/css/app.css',
            },
        },
    };
});

