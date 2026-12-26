<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use Illuminate\Support\Facades\Storage;
use App\Support\Admin\PublicPageContent;

final class UpdatePublicPageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->is_admin === true;
    }

    public static function linkRule(): \Closure
    {
        return static function (string $attribute, mixed $value, \Closure $fail): void {
            if (! is_string($value) || strpbrk($value, '()') !== false || preg_match('~[\s\\\\\x00-\x1f]~', $value)) { $fail('Enter a safe page path or HTTPS URL.'); return; }
            if (preg_match('~^/(?!/)[a-zA-Z0-9/_-]*(?:\?[a-zA-Z0-9_=&%-]+)?(?:#[a-zA-Z0-9_-]+)?$~D', $value)) return;
            $url = parse_url($value);
            if (! filter_var($value, FILTER_VALIDATE_URL) || ($url['scheme'] ?? '') !== 'https' || empty($url['host']) || isset($url['user']) || isset($url['pass'])) $fail('Enter a safe page path or HTTPS URL.');
        };
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($this->route('page') !== 'refund-policy' || $validator->errors()->isNotEmpty()) return;
            foreach ($this->input('content.paragraphs', []) as $index => $paragraph) {
                $label = $paragraph['linkLabel'] ?? null;
                if ($label !== null && $label !== '' && substr_count($paragraph['text'], $label) !== 1) {
                    $validator->errors()->add("content.paragraphs.$index.linkLabel", 'The link text must occur exactly once in the paragraph.');
                }
            }
        }];
    }

    public function rules(): array
    {
        $page = $this->route('page') === 'insights' ? 'trends' : $this->route('page');
        $section = $this->route('section');
        $text = ['required', 'string', 'max:180'];
        $body = ['required', 'string', 'max:4000'];
        $link = ['required', 'string', 'max:2048', self::linkRule()];
        $enabled = ['required', 'boolean'];
        $rules = ['version' => ['required', 'integer', 'min:0']];
        $shape = PublicPageContent::scalarSection($page, $section);
        $fields = $shape !== null ? $this->scalarRules($shape) : (in_array($page, ['explore-ai', 'ai-resume-assistant'], true)
            ? $this->aiPageRules($page, $section)
            : match ($page.':'.$section) {
            'about:banner' => ['title' => $text, 'description' => $body, 'image' => ['sometimes','nullable','string','max:2048', self::managedMediaRule()], 'imageAlt' => ['sometimes','nullable','string','max:250']],
            'trends:banner' => ['title' => $text, 'description' => $body],
            'about:intro' => ['enabled' => $enabled, 'title' => $text, 'description' => $body],
            'about:company' => ['enabled' => $enabled, 'title' => $text, 'description' => $body, 'linkLabel' => $text, 'href' => $link],
            'about:features' => ['enabled' => $enabled, 'title' => $text, 'cards' => ['present', 'array', 'max:12'], 'cards.*' => ['required', 'array:title,description,linkLabel,href,iconImage'], 'cards.*.iconImage' => ['sometimes','nullable','string','max:2048', self::managedMediaRule()], 'cards.*.title' => $text, 'cards.*.description' => $body, 'cards.*.linkLabel' => $text, 'cards.*.href' => $link],
            'trends:listing' => ['searchLabel' => $text, 'searchPlaceholder' => $text, 'topicLabel' => $text, 'allTopics' => $text, 'searchAction' => $text, 'clearAction' => $text, 'emptyText' => $text],
            'trends:detail' => ['noticeTitle' => $text, 'sourceTitle' => $text, 'sampleNoticeTitle' => $text, 'sampleNoticeText' => $body, 'noticeText' => $body, 'relatedTitle' => $text, 'allReportsLabel' => $text, 'relatedEnabled' => $enabled, 'commentsEnabled' => $enabled, 'saveEnabled' => $enabled, 'shareEnabled' => $enabled],
            'compare-plans:banner', 'compare-plans:comparison', 'compare-plans:actions', 'compare-plans:notes', 'compare-plans:profile-import', 'refund-policy:banner', 'refund-policy:navigation' => collect(PublicPageContent::defaults($page)[$section])->mapWithKeys(fn ($value, $key) => [
                $key => PublicPageContent::isMediaField($key, $value) ? ['sometimes', 'nullable', 'string', 'max:2048', self::managedMediaRule()]
                    : (is_bool($value) ? $enabled : ($value === null ? ['sometimes','nullable','string','max:250'] : (in_array($key, ['description', 'notice', 'privacyNote', 'billingNote', 'note', 'dialogDescription', 'dialogBody'], true) ? $body : $text))),
            ])->all(),
            'compare-plans:community', 'compare-plans:learning', 'compare-plans:career', 'compare-plans:exams', 'compare-plans:ai-support' => [
                'enabled' => $enabled, 'title' => $text, 'rows' => ['present', 'array', 'list', 'max:25'],
                'rows.*' => ['required', 'array:label,description,icon,free,plus,pro,plan_values'],
                'rows.*.label' => $text, 'rows.*.description' => ['nullable', 'string', 'max:500'],
                'rows.*.icon' => ['required', Rule::in(['BookOpen', 'BrainCircuit', 'BriefcaseBusiness', 'ChartNoAxesColumnIncreasing', 'FileText', 'IdCard', 'Link2', 'MessageCircle', 'RefreshCw', 'Settings', 'Shield', 'Trophy', 'UserRound', 'UsersRound', 'Eye', 'Target'])],
                'rows.*.plan_values' => ['sometimes', 'array', function ($attribute, $values, $fail) {
                    if (is_array($values) && array_diff(array_keys($values), $this->comparisonCodes())) $fail('Use only registered custom plan codes.');
                }],
                'rows.*.plan_values.*' => ['nullable','string','max:180'],
                'rows.*.free' => $text, 'rows.*.plus' => $text, 'rows.*.pro' => $text,
            ],
            'refund-policy:monthly-plan-payments', 'refund-policy:cancel-your-plan', 'refund-policy:payment-and-access-issues', 'refund-policy:consumer-rights' => [
                'title' => $text, 'navigationTitle' => $text,
                'paragraphs' => ['required', 'array', 'list', 'min:1', 'max:12'],
                'paragraphs.*' => ['required', 'array:text,linkLabel,href'], 'paragraphs.*.text' => $body,
                'paragraphs.*.linkLabel' => ['nullable', 'required_with:content.paragraphs.*.href', 'string', 'max:180'],
                'paragraphs.*.href' => ['nullable', 'required_with:content.paragraphs.*.linkLabel', 'string', 'max:2048', self::linkRule()],
            ],
            default => abort(404),
        });
        $top = array_filter(array_keys($fields), fn ($key) => ! str_contains($key, '.'));
        $rules['content'] = ['required', 'array:'.implode(',', $top)];
        foreach ($fields as $key => $rule) $rules['content.'.$key] = $rule;
        return $rules;
    }

    private ?array $comparisonCodes = null;

    private function comparisonCodes(): array
    {
        return $this->comparisonCodes ??= \App\Models\Plan::query()->whereNotIn('code', \App\Domain\Billing\Queries\MembershipCatalog::BUILT_INS)->pluck('code')->all();
    }

    private function scalarRules(array $shape): array
    {
        return collect($shape)->mapWithKeys(function ($default, string $key): array {
            if (PublicPageContent::isMediaField($key, $default)) {
                return [$key => ['sometimes', 'nullable', 'string', 'max:2048', self::managedMediaRule()]];
            }
            if (is_bool($default)) return [$key => ['required', 'boolean']];
            if ($key === 'href' || str_ends_with($key, 'Href')) return [$key => [$default === '' || $default === null ? 'nullable' : 'required', 'string', 'max:2048', self::linkRule()]];
            $required = $default === '' || $default === null ? ['sometimes', 'nullable'] : ['required'];
            return [$key => [...$required, 'string', 'max:'.(preg_match('/description|body|notice|message|paragraph|text/i', $key) ? 4000 : 250)]];
        })->all();
    }

    private static function managedMediaRule(): \Closure
    {
        return static function (string $attribute, mixed $value, \Closure $fail): void {
            $disk = Storage::disk('public');
            $prefix = $disk->url('homepage/');
            if (! is_string($value) || ! str_starts_with($value, $prefix)) {
                $fail('Use the image or icon upload control.');
                return;
            }
            $name = substr($value, strlen($prefix));
            if (! preg_match('~^[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g)$~D', $name) || ! $disk->exists('homepage/'.$name)) {
                $fail('The uploaded image or icon could not be found.');
            }
        };
    }

    private function aiPageRules(string $page, string $section): array
    {
        $shape = PublicPageContent::defaults($page)[$section] ?? abort(404);
        $link = static function (string $attribute, mixed $value, \Closure $fail): void {
            // Permit local anchors and simple query strings without permitting protocol-relative URLs.
            if (is_string($value) && preg_match('~^#[a-zA-Z0-9_-]+$~D', $value)) return;
            if (is_string($value) && preg_match('~^/(?!/)[a-zA-Z0-9/_-]*\?[a-zA-Z0-9_=&%-]+(?:#[a-zA-Z0-9_-]+)?$~D', $value)) return;
            self::linkRule()($attribute, $value, $fail);
        };
        $image = static function (string $attribute, mixed $value, \Closure $fail): void {
            if (! is_string($value)) { $fail('Choose a valid image.'); return; }
            if (preg_match('~^/images/(?:home/(?:explore-ai|prototype)|resume)/[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g)$~D', $value) && is_file(public_path(ltrim($value, '/')))) return;
            $prefix = Storage::disk('public')->url('homepage/');
            if (str_starts_with($value, $prefix) && preg_match('~^[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g)$~D', substr($value, strlen($prefix))) && Storage::disk('public')->exists('homepage/'.substr($value, strlen($prefix)))) return;
            $fail('Choose an existing page image or upload a PNG, JPG or WebP image.');
        };
        $fields = [];
        $walk = function (array $shape, string $prefix = '') use (&$walk, &$fields, $link, $image): void {
            foreach ($shape as $key => $value) {
                $path = $prefix.$key;
                if (is_bool($value)) {
                    $fields[$path] = ['required', 'boolean'];
                } elseif ($key === 'help') {
                    $fields[$path] = ['required', 'array', 'list', 'min:1', 'max:12'];
                    $fields[$path.'.*'] = ['required', 'string', 'max:1000'];
                } elseif (is_array($value)) {
                    $fields[$path] = ['present', 'array', 'list', 'max:'.($key === 'featureCards' ? 16 : 12)];
                    $fields[$path.'.*'] = ['required', 'array:'.implode(',', array_keys($value[0]))];
                    $walk($value[0], $path.'.*.');
                } elseif ($key === 'id') {
                    $fields[$path] = ['required', 'string', 'max:48', 'regex:/^(?!(?:trigger|panel)-)[a-z][a-z0-9-]*$/D', 'distinct:strict'];
                } elseif ($key !== 'image' && PublicPageContent::isMediaField($key, $value)) {
                    $fields[$path] = ['sometimes', 'nullable', 'string', 'max:2048', self::managedMediaRule()];
                } elseif ($key === 'icon') {
                    $fields[$path] = ['required', Rule::in(['BookOpen', 'CalendarDays', 'ChartNoAxesColumnIncreasing', 'ClipboardCheck', 'FileText', 'MessageSquare', 'Mic'])];
                } elseif ($key === 'initiallyOpen') {
                    $fields[$path] = ['required', Rule::in(['yes', 'no'])];
                } elseif ($key === 'image') {
                    $fields[$path] = ['present', 'nullable', 'string', 'max:2048', $image];
                } elseif ($key === 'sourceLabel' || $key === 'sourceHref') {
                    $other = $prefix.($key === 'sourceLabel' ? 'sourceHref' : 'sourceLabel');
                    $fields[$path] = ['present', 'nullable', 'required_with:content.'.$other, 'string', 'max:'.($key === 'sourceHref' ? 2048 : 180)];
                    if ($key === 'sourceHref') $fields[$path][] = $link;
                } elseif ($key === 'parentHref') {
                    $fields[$path] = ['required', 'string', 'max:2048', 'regex:~^/(?!/)[a-zA-Z0-9/_-]*$~D'];
                } elseif ($key === 'href' || str_ends_with($key, 'Href')) {
                    $fields[$path] = $key === 'memberHref' ? ['present', 'nullable', 'string', 'max:2048', $link] : ['required', 'string', 'max:2048', $link];
                } else {
                    $fields[$path] = ['required', 'string', 'max:'.(in_array($key, ['description', 'text', 'why', 'prompt', 'next', 'original', 'rewrite', 'note'], true) ? 4000 : 180)];
                }
            }
        };
        $walk($shape);

        return $fields;
    }

}
