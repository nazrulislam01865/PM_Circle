<?php

namespace Tests\Feature\Security;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class MemberMediaChecksTest extends TestCase
{
    use RefreshDatabase;

    public function test_cover_rejects_mismatched_extension_content_size_and_nested_name(): void
    {
        $disk = Storage::fake('public');
        $member = User::factory()->create(['onboarding_step' => 3]);
        $bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP9sAAAAASUVORK5CYII=');
        $upload = function (string $name, string $data) {
            $path = tempnam(sys_get_temp_dir(), 'pm-upload-check-');
            file_put_contents($path, $data);
            try {
                return $this->post(route('profile.cover.upload'), [
                    'cover_photo' => new UploadedFile($path, $name, null, UPLOAD_ERR_OK, true),
                ]);
            } finally {
                @unlink($path);
            }
        };
        $this->actingAs($member);
        foreach ([
            ['report.txt', $bytes], ['mismatch.jpg', $bytes], ['picture.png', 'plain harmless text'],
            ['sample.exe', 'inert text only'], ['large.png', $bytes.str_repeat(' ', 5121 * 1024)],
            ['nested/picture.png', $bytes],
        ] as [$name, $body]) {
            $upload($name, $body)->assertSessionHasErrors('cover_photo');
        }
        $this->assertSame([], $disk->allFiles());
        $upload('picture.png', $bytes)->assertSessionHasNoErrors();
        $this->assertCount(1, $disk->allFiles());
    }
}
