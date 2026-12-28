<?php

namespace Tests\Feature\Community;

use App\Domain\Community\Actions\PublishPost;
use App\Domain\Community\Queries\FeedQuery;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class OnlyMePostTest extends TestCase
{
    use RefreshDatabase;

    private function member(): User
    {
        return User::factory()->create(['onboarding_step' => 3, 'status' => 'active', 'email_verified_at' => now()]);
    }

    public function test_owner_only_post_is_returned_in_both_owner_tabs_and_not_exposed_to_another_member_or_guest(): void
    {
        Queue::fake();
        Storage::fake('public'); Storage::fake('local');
        $owner = $this->member(); $other = $this->member();
        $body = str_repeat('a', 4994).'OnlyMe';
        $this->actingAs($owner)->post(route('posts.store'), ['topic'=>'From my project','body'=>$body,
            'visibility'=>'private','image'=>UploadedFile::fake()->image('keep.jpg')])->assertRedirect(route('dashboard',['tab'=>'private']));
        $post = Post::query()->sole();
        $this->assertSame('published', $post->status);
        $this->assertSame('private', $post->visibility);
        $this->assertSame([], Storage::disk('public')->allFiles());
        $media = $post->image_path;
        $this->get($media)->assertOk()->assertHeader('Cache-Control','no-store, private');
        foreach (['private','mine'] as $tab) {
            $this->get(route('community.index',['tab'=>$tab]))->assertOk()->assertHeader('Cache-Control','no-store, private')->assertInertia(fn ($p)=>$p
                ->where('posts.data.0.id',$post->id)->where('posts.data.0.visibility','private')
                ->where('postChecks.private_count',1));
        }
        $this->get(route('posts.show',$post))->assertOk()->assertHeader('Cache-Control','no-store, private');
        foreach ([$owner,$other] as $viewer) foreach (['all','saved','following','hidden'] as $tab) {
            $this->assertSame([],app(FeedQuery::class)->page($tab,'All','OnlyMe',$viewer)['data']);
        }
        $this->actingAs($other)->get(route('community.index',['tab'=>'private']))->assertOk()->assertInertia(fn ($p)=>$p->has('posts.data',0)->where('postChecks.private_count',0));
        foreach ([route('posts.show',$post), $media, route('posts.reactions.users',$post),route('posts.comments.preview',$post)] as $url) {
            $this->get($url)->assertNotFound()->assertDontSee($body);
        }
        foreach ([['posts.save',[]],['posts.reactions',['type'=>'like']],['posts.comments',['body'=>'A reply']],['posts.hide',[]]] as [$route,$payload]) {
            $this->postJson(route($route,$post),$payload)->assertNotFound();
        }
        $this->patchJson(route('posts.update',$post),['body'=>'Different owner'])->assertForbidden();
        auth()->logout();
        $this->get(route('posts.show',$post))->assertNotFound();
        $this->get($media)->assertNotFound();
        $this->get(route('community.index',['search'=>'OnlyMe']))->assertOk()->assertInertia(fn($p)=>$p->has('posts.data',0));
    }

    public function test_switching_a_public_poll_private_rehomes_image_and_preserves_saved_poll_data(): void
    {
        Queue::fake();
        Storage::fake('public'); Storage::fake('local');
        $owner = $this->member(); $reader = $this->member();
        $this->actingAs($owner)->post(route('posts.store'),['topic'=>'Poll','title'=>'Retrospective','body'=>'Choose an option','growth_topic'=>'Agile',
            'poll_options'=>['Earlier','Later'],'image'=>UploadedFile::fake()->image('cover.jpg')])->assertSessionHasNoErrors();
        $p=Post::query()->sole(); $original=$p->image_path;
        $path='post-images/'.basename($original);
        $variants=app(\App\Domain\Community\Media\CommunityImageVariants::class);
        Storage::disk('public')->put($variants->variantPath($path,320),'old variant');
        $option=DB::table('post_poll_options')->where('post_id',$p->id)->min('id');
        $this->actingAs($reader)->postJson(route('posts.poll-vote',$p),['option_id'=>$option])->assertOk();
        $this->postJson(route('posts.save',$p))->assertOk();
        $comment=$p->comments()->create(['author_id'=>$reader->id,'body'=>'Before privacy change']);
        $this->actingAs($owner)->patchJson(route('posts.update',$p),['visibility'=>'private','body'=>'**Private** notes'])->assertOk()->assertJsonPath('visibility','private');
        $p->refresh(); $private=$p->image_path;
        $this->assertSame('Retrospective',$p->title); $this->assertSame(['Agile'],$p->tags);
        $this->assertDatabaseHas('post_poll_votes',['post_id'=>$p->id,'option_id'=>$option,'user_id'=>$reader->id]);
        Storage::disk('public')->assertMissing($path); Storage::disk('public')->assertMissing($variants->variantPath($path,320));
        $this->get($original)->assertNotFound(); $this->get($private)->assertOk();
        $this->actingAs($reader)->get($private)->assertNotFound();
        $this->deleteJson(route('comments.destroy',[$p,$comment]))->assertNotFound();
        $this->assertDatabaseHas('comments',['id'=>$comment->id,'deleted_at'=>null]);
        $this->get(route('saved-posts.index'))->assertInertia(fn($page)=>$page->has('posts.data',0));
        $this->postJson(route('posts.poll-vote',$p),['option_id'=>$option])->assertNotFound();
        $this->actingAs($owner)->patchJson(route('posts.update',$p),['visibility'=>'members','body'=>'Group notes'])->assertOk();
        $this->actingAs($reader)->get($private)->assertOk();
        auth()->logout(); $this->get($private)->assertNotFound();
    }

    public function test_anonymous_private_draft_cannot_be_released_publicly_without_review(): void
    {
        $author=$this->member();
        $post=app(PublishPost::class)->execute($author,['visibility'=>'private','is_anonymous'=>true,'topic'=>'General Post','body'=>'Private notes','save_as_draft'=>true]);
        $post=app(PublishPost::class)->execute($author,['draft_id'=>$post->id,'is_anonymous'=>true,'topic'=>'General Post','body'=>'My private notes']);
        $this->assertSame('private',$post->visibility); $this->assertSame('published',$post->status);
        $this->actingAs($author)->patchJson(route('posts.update',$post),['visibility'=>'public','body'=>$post->body])->assertOk()->assertJsonPath('status','pending_review');
        $this->actingAs($this->member())->get(route('posts.show',$post))->assertNotFound();
    }

    public function test_private_feed_preserves_separate_restricted_cards_without_including_public_or_other_members_posts(): void
    {
        $owner=$this->member(); $other=$this->member();
        $make=fn ($user,$status,$visibility)=>$user->posts()->create(['visibility'=>$visibility,'status'=>$status,
            'published_at'=>$status==='published'?now():null,'topic'=>'General Post','body'=>'Status and visibility separation']);
        $note=$make($owner,'published','private'); $hold=$make($owner,'restricted','public');
        $make($owner,'published','public'); $make($other,'published','private'); $make($other,'restricted','public');
        $this->actingAs($owner)->get(route('community.index',['tab'=>'private']))->assertInertia(fn($p)=>$p
            ->has('posts.data',1)->where('posts.data.0.id',$note->id)->has('postChecks.posts',1)
            ->where('postChecks.posts.0.id',$hold->id)->where('postChecks.private_count',2)->where('postChecks.restricted_count',1));
        $this->get(route('community.index',['tab'=>'all']))->assertInertia(fn($p)=>$p->has('posts.data',1)->where('posts.data.0.visibility','public'));
    }

    public function test_private_cursor_is_member_bound_and_cannot_be_reused_from_another_tab(): void
    {
        $author=$this->member(); $other=$this->member();
        for($i=0;$i<22;$i++) $author->posts()->create(['visibility'=>'private','status'=>'published','published_at'=>now()->subSeconds($i),'topic'=>'From my project','body'=>'My notes '.$i]);
        foreach (['community','dashboard'] as $context) {
            $cursor=app(FeedQuery::class)->page('private','All',null,$author,includeSaved:$context==='dashboard')['next_cursor'];
            $options=['tab'=>'private','context'=>$context,'cursor'=>$cursor];
            $this->actingAs($author)->getJson(route('community.feed-page',$options))->assertOk()->assertJsonCount(2,'data')->assertJsonPath('data.0.visibility','private');
            $this->actingAs($other)->getJson(route('community.feed-page',$options))->assertUnprocessable();
            $this->actingAs($author)->getJson(route('community.feed-page',[...$options,'tab'=>'all']))->assertUnprocessable();
        }
    }
}
