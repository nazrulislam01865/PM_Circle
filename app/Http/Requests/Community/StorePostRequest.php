<?php

namespace App\Http\Requests\Community;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePostRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasVerifiedEmail() && $this->user()?->onboarding_step >= 3;
    }

    protected function prepareForValidation(): void
    {
        // A post nobody else can see has no identity to hide and needs no anonymous review.
        if ($this->input('visibility') === \App\Models\Post::ONLY_ME) $this->merge(['is_anonymous' => false]);
    }

    public function rules(): array
    {
        return [
            'title' => ['nullable', 'string', 'max:120'],
            'growth_topic' => ['nullable', 'string', 'max:80', fn ($attribute, $value, $fail) => in_array($value, \App\Domain\Community\Queries\GrowthConversations::topics(), true) ?: $fail('Choose an available topic.')],
            'body' => ['nullable', 'required_without_all:image,draft_id', 'string', 'max:3000'],
            'save_as_draft' => ['sometimes', 'boolean'],
            'draft_id' => ['sometimes', 'integer', Rule::exists('posts', 'id')->where('author_id', $this->user()?->id)->where('status', 'draft')->whereNull('deleted_at')],
            'remove_image' => ['sometimes', 'boolean'],
            'topic' => ['required', Rule::in([...\App\Domain\Community\Queries\GrowthConversations::FORMATS, ...\App\Domain\Community\Queries\GrowthConversations::LEGACY])],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', new \App\Rules\SafeMemberUploadName, 'max:5120'],
            'is_anonymous' => [
                'sometimes', 'boolean',
                Rule::prohibitedIf(function () {
                    if (! $this->boolean('is_anonymous')) return false;
                    $plan = app(CurrentMemberPlan::class)->code($this->user());
                    return ! \App\Domain\Billing\Queries\ModuleAccess::enabled($plan, 'anonymous', in_array($plan, ['plus','pro'], true));
                }),
            ],
            'visibility' => ['sometimes', Rule::in(['public', 'members', \App\Models\Post::ONLY_ME])],
            'poll_options' => ['required_if:topic,Poll', 'array', 'min:2', 'max:4'],
            'poll_options.*' => ['required', 'string', 'max:120', 'distinct'],
            'return_to' => ['sometimes', Rule::in(['dashboard', 'community'])],
        ];
    }
}
