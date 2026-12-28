<?php

namespace App\Domain\Community\Actions;

use App\Models\Post;
use App\Domain\Community\Media\CommunityImageVariants;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class PublishPost
{
    /** @param array<string, mixed> $data */
    public function execute(User $user, array $data): Post
    {
        if (! empty($data['draft_id'])) return $this->saveDraft($user, $data);
        return $this->publishLegacy($user, $data);
    }

    /** Update the member's own draft, publishing it unless it is being saved again. Draft images stay private until then. */
    private function saveDraft(User $user, array $data): Post
    {
        $asDraft = ! empty($data['save_as_draft']);
        $anonymous = ! empty($data['is_anonymous']);
        $image = $data['image'] ?? null;
        $upload = $image instanceof UploadedFile ? $image->store('post-check-images', 'local') : null;
        if ($image instanceof UploadedFile && ! $upload) throw new RuntimeException('The post image could not be stored.');

        try {
            return DB::transaction(function () use ($user, $data, $asDraft, $anonymous, $upload): Post {
                $post = $user->posts()->where('status', 'draft')->whereKey($data['draft_id'])->lockForUpdate()->firstOrFail();
                $old = $post->getRawOriginal('image_path') ? 'post-check-images/'.basename($post->getRawOriginal('image_path')) : null;
                $file = $upload ?? (empty($data['remove_image']) ? $old : null);
                $body = trim((string) ($data['body'] ?? ''));
                if ($body === '' && ! $file) throw ValidationException::withMessages(['body' => 'Add text or an image.']);
                $post->fill([
                    'body' => $body, 'topic' => $data['topic'], 'title' => $data['title'] ?? null,
                    'tags' => isset($data['growth_topic']) ? [$data['growth_topic']] : null,
                    'is_anonymous' => $anonymous, 'visibility' => $data['visibility'] ?? $post->visibility,
                    'status' => $asDraft ? 'draft' : ($anonymous && ($data['visibility'] ?? $post->visibility) !== 'private' ? 'pending_review' : 'published'),
                    'published_at' => $asDraft || ($anonymous && ($data['visibility'] ?? $post->visibility) !== 'private') ? null : now(),
                    'image_path' => $file ? '/posts/'.$post->id.'/check-media/'.basename($file) : null,
                ]);
                if ($file && $post->status === 'published') {
                    $disk = $post->visibility !== 'public' ? 'local' : 'public';
                    $target = ($disk === 'local' ? 'post-images-private/' : 'post-images/').basename($file);
                    if (! Storage::disk($disk)->put($target, Storage::disk('local')->get($file))) throw new RuntimeException('The post image could not be stored.');
                    $post->image_path = $disk === 'local' ? '/posts/'.$post->id.'/media/'.basename($file) : '/post-media/'.basename($file);
                    DB::afterCommit(static function () use ($disk, $target, $file): void {
                        Storage::disk('local')->delete($file);
                        app(CommunityImageVariants::class)->queue($disk, $target);
                    });
                }
                $post->save();
                if ($old && $old !== $file) DB::afterCommit(static fn () => Storage::disk('local')->delete($old));
                if ($post->status === 'published') $this->announce($user, $post);
                return $post;
            });
        } catch (Throwable $exception) {
            if ($upload) Storage::disk('local')->delete($upload);
            throw $exception;
        }
    }

    private function announce(User $user, Post $post): void
    {
        if (\App\Domain\Notifications\ActivityPreferences::topicEnabled($user->account_preferences ?? [], 'communityNotify')) {
            DB::afterCommit(static fn () => app(\App\Domain\Notifications\ActivityNotifier::class)->forOwnPublishedPost($post));
        }
    }

    private function publishLegacy(User $user, array $data): Post
    {
        $anonymous = ! empty($data['is_anonymous']);
        $draft = ! empty($data['save_as_draft']);
        // Drafts share the unpublished image store used for posts awaiting review.
        $review = $anonymous && ($data['visibility'] ?? 'public') !== 'private';
        $held = $review || $draft;
        $image = $data['image'] ?? null;
        $storedPath = null;
        if ($image instanceof UploadedFile) {
            $private = ($data['visibility'] ?? 'public') !== 'public';
            $storedPath = $image->store($held ? 'post-check-images' : ($private ? 'post-images-private' : 'post-images'), ($held || $private) ? 'local' : 'public');
            if (! is_string($storedPath) || $storedPath === '') {
                throw new RuntimeException('The post image could not be stored.');
            }
        }

        try {
            return DB::transaction(function () use ($user, $data, $storedPath, $review, $draft, $held): Post {
                $post = $user->posts()->create([
                    'body' => trim((string) ($data['body'] ?? '')),
                    'topic' => $data['topic'],
                    'title' => $data['title'] ?? null,
                    'tags' => isset($data['growth_topic']) ? [$data['growth_topic']] : null,
                    'is_anonymous' => (bool) ($data['is_anonymous'] ?? false),
                    'image_path' => $storedPath && ! $held && ($data['visibility'] ?? 'public') === 'public' ? '/post-media/'.basename($storedPath) : null,
                    'visibility' => $data['visibility'] ?? 'public',
                    'status' => $draft ? 'draft' : ($review ? 'pending_review' : 'published'),
                    'published_at' => $held ? null : now(),
                    'ai_generated' => false,
                ]);
                if ($storedPath && $held) {
                    $post->image_path = '/posts/'.$post->id.'/check-media/'.basename($storedPath);
                    $post->save();
                } elseif ($storedPath && $post->visibility !== 'public') {
                    $post->image_path = '/posts/'.$post->id.'/media/'.basename($storedPath);
                    $post->save();
                }
                if ($post->topic === 'Poll') {
                    foreach (array_values($data['poll_options'] ?? []) as $position => $label) {
                        DB::table('post_poll_options')->insert([
                            'post_id' => $post->id, 'label' => trim($label), 'position' => $position,
                        ]);
                    }
                }
                if ($storedPath && ! $held) {
                    $disk = $post->visibility !== 'public' ? 'local' : 'public';
                    DB::afterCommit(static fn () => app(CommunityImageVariants::class)->queue($disk, $storedPath));
                }
                if ($post->status === 'published') $this->announce($user, $post);
                return $post;
            });
        } catch (Throwable $exception) {
            if ($storedPath) {
                Storage::disk(($held || ($data['visibility'] ?? 'public') !== 'public') ? 'local' : 'public')->delete($storedPath);
            }

            throw $exception;
        }
    }
}
