<?php

namespace App\Http\Requests\Community;

use Illuminate\Foundation\Http\FormRequest;

final class UpdatePostRequest extends FormRequest
{
    public function authorize(): bool
    {
        $post = $this->route('post');

        return $post && (int) $post->author_id === (int) $this->user()?->id
            && $post->status === 'published' && $this->user()?->hasVerifiedEmail();
    }

    public function rules(): array
    {
        return [
            'visibility' => ['sometimes', \Illuminate\Validation\Rule::in(['public', 'members', 'private'])],
            'title' => ['sometimes', 'nullable', 'string', 'max:120'],
            'topic' => ['sometimes', \Illuminate\Validation\Rule::in(array_unique([...\App\Domain\Community\Queries\GrowthConversations::FORMATS, ...\App\Domain\Community\Queries\GrowthConversations::LEGACY, $this->route('post')->topic])),
                function ($attr,$value,$fail) { if (($this->route('post')->topic === 'Poll') !== ($value === 'Poll')) $fail('A poll cannot be converted to or from another format.'); }],
            'growth_topic' => ['sometimes','nullable','string','max:80',function ($attr,$value,$fail) { if (! in_array($value,[...\App\Domain\Community\Queries\GrowthConversations::topics(), ...($this->route('post')->tags ?? [])],true)) $fail('Choose an available topic.'); }],
            // Preserve editability of older long posts.
            'body' => ['nullable', 'string', 'max:'.max(5000, mb_strlen((string) $this->route('post')->body))],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', new \App\Rules\SafeMemberUploadName, 'max:5120'],
            'remove_image' => ['sometimes', 'boolean'],
        ];
    }
}
