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
        return $this->publishLegacy($user, $data);
    }

    private function publishLegacy(User $user, array $data): Post
    {
        $anonymous = ! empty($data['is_anonymous']);
        $image = $data['image'] ?? null;
        $storedPath = null;
        if ($image instanceof UploadedFile) {
            $private = ($data['visibility'] ?? 'public') === 'members';
            $storedPath = $image->store($anonymous ? 'post-check-images' : ($private ? 'post-images-private' : 'post-images'), ($anonymous || $private) ? 'local' : 'public');
            if (! is_string($storedPath) || $storedPath === '') {
                throw new RuntimeException('The post image could not be stored.');
            }
        }

        try {
            return DB::transaction(function () use ($user, $data, $storedPath, $anonymous): Post {
                $post = $user->posts()->create([
                    'body' => trim((string) ($data['body'] ?? '')),
                    'topic' => $data['topic'],
                    'title' => $data['title'] ?? null,
                    'tags' => isset($data['growth_topic']) ? [$data['growth_topic']] : null,
                    'is_anonymous' => (bool) ($data['is_anonymous'] ?? false),
                    'image_path' => $storedPath && ! $anonymous && ($data['visibility'] ?? 'public') !== 'members' ? '/post-media/'.basename($storedPath) : null,
                    'visibility' => $data['visibility'] ?? 'public',
                    'status' => $anonymous ? 'pending_review' : 'published',
                    'published_at' => $anonymous ? null : now(),
                    'ai_generated' => false,
                ]);
                if ($storedPath && $anonymous) {
                    $post->image_path = '/posts/'.$post->id.'/check-media/'.basename($storedPath);
                    $post->save();
                } elseif ($storedPath && $post->visibility === 'members') {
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
                if ($storedPath && ! $anonymous) {
                    $disk = $post->visibility === 'members' ? 'local' : 'public';
                    DB::afterCommit(static fn () => app(CommunityImageVariants::class)->queue($disk, $storedPath));
                }
                if ($post->status === 'published' && \App\Domain\Notifications\ActivityPreferences::topicEnabled($user->account_preferences ?? [], 'communityNotify')) {
                    DB::afterCommit(static fn () => app(\App\Domain\Notifications\ActivityNotifier::class)->forOwnPublishedPost($post));
                }
                return $post;
            });
        } catch (Throwable $exception) {
            if ($storedPath) {
                Storage::disk(($anonymous || ($data['visibility'] ?? 'public') === 'members') ? 'local' : 'public')->delete($storedPath);
            }

            throw $exception;
        }
    }
}
