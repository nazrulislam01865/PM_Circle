<?php

namespace App\Http\Requests\Learning;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class LessonInteractionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'lessonKey' => ['required','string','size:64'],
            'action' => ['required', Rule::in(['cue','recommend','comment','review','annotation','edit-note','remove-note','discussion','reviews','retry'])],
            ...match ($this->input('action')) {
                'cue' => ['card' => ['required','string','size:64'], 'result' => ['required',Rule::in(['tried','again','got-it'])]],
                'recommend' => ['recommended' => ['required','boolean']],
                'comment' => ['body' => ['required','string','max:2000'], 'parent' => ['nullable','integer','min:1']],
                'review' => ['rating' => ['required','integer','between:1,5'], 'body' => ['nullable','string','max:2000']],
                'annotation' => ['kind' => ['required',Rule::in(['highlight','note','discussion'])], 'start' => ['required_unless:kind,discussion','nullable','integer','min:0','max:20000'], 'quote' => ['required_unless:kind,discussion','nullable','string','max:20000'], 'body' => ['nullable','string','max:10000'], 'comment' => ['required_if:kind,discussion','nullable','integer','min:1']],
                'edit-note' => ['id' => ['required','integer','min:1'], 'body' => ['nullable','string','max:10000']],
                'remove-note' => ['id' => ['required','integer','min:1']],
                'discussion','reviews' => ['after' => ['nullable','integer','min:0'], 'focus' => ['nullable','integer','min:1']],
                'retry' => ['kind' => ['required',Rule::in(['comment','review'])], 'id' => ['required','integer','min:1']],
                default => [],
            },
        ];
    }
}
