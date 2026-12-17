<?php

namespace App\Services\Resume;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

/** Native documents never pass through the preset HTML renderer. */
final class NativeWordRender
{
    public function __construct(private NativeWordTemplate $engine) {}

    private function workspace(callable $callback): mixed
    {
        $dir = rtrim(sys_get_temp_dir(), '/').'/pm-native-'.bin2hex(random_bytes(16));
        if (!mkdir($dir, 0700)) throw new \RuntimeException('Unable to prepare a private Word workspace.');
        try { return $callback($dir); } finally { File::deleteDirectory($dir); }
    }

    private function convert(string $dir, bool $thumbnail): array
    {
        $runner = config('resume-native.renderer');
        if (!is_string($runner) || !is_executable($runner)) throw new \RuntimeException('Native Word rendering is not configured. Contact your administrator.');
        // Shared lock prevents concurrent LibreOffice instances from overwhelming the app server.
        $lock = Cache::lock('pm.resume-native.renderer', 65);
        if (!$lock->get()) throw new \RuntimeException('The Word renderer is busy. Please try again shortly.');
        try {
            $process = new Process([$runner, $dir, $thumbnail ? 'sample' : 'pdf'], null, ['HOME'=>$dir], null, 40);
            $process->disableOutput();
            $process->run();
            if (!$process->isSuccessful()) throw new \RuntimeException('Word rendering failed. Check the document or contact your administrator.');
            $pdf = $this->output($dir.'/resume.pdf', 10*1024*1024, '%PDF-');
            return ['pdf'=>$pdf, 'thumbnail'=>$thumbnail ? $this->output($dir.'/thumbnail.png', 1024*1024, "\x89PNG\r\n\x1a\n") : null];
        } catch (\Symfony\Component\Process\Exception\ProcessTimedOutException) {
            throw new \RuntimeException('Word rendering timed out. Try a simpler template.');
        } finally { $lock->release(); }
    }

    private function output(string $path, int $limit, string $magic): string
    {
        if (!is_file($path) || is_link($path) || filesize($path)>$limit) throw new \RuntimeException('Word renderer returned no valid document.');
        $bytes = file_get_contents($path);
        if (!is_string($bytes) || !str_starts_with($bytes, $magic)) throw new \RuntimeException('Word renderer returned invalid document data.');
        return $bytes;
    }

    public function sample(array $analysis): array
    {
        $fields = ['name'=>'Samira Rahman', 'role'=>'Project Coordinator', 'email'=>'samira@example.com', 'location'=>'Dhaka, Bangladesh', 'summary'=>'Project coordinator supporting delivery planning and stakeholder communication.'];
        $doc = ['headline'=>'Project Coordinator', 'phone'=>'+880 1000 000000', 'linkedin'=>'linkedin.com/in/sample', 'github'=>'github.com/sample', 'portfolio'=>'example.com'];
        foreach (\App\Domain\Identity\Services\ResumeDocument::SECTIONS as $section=>$keys) {
            $doc[$section] = [array_intersect_key(['title'=>match($section){'education'=>'Example University','experience'=>'Example Digital Services','skills'=>'Professional skills','languages'=>'English',default=>'Example '.ucfirst($section)},'subtitle'=>match($section){'education'=>'BBA','experience'=>'Project Coordinator',default=>'Example organization'},'period'=>'2023 – Present','location'=>'Dhaka, Bangladesh','description'=>'Supported planning, communication and delivery activities.','technical'=>'Jira, reporting','soft'=>'Communication','courses'=>'Project management','team'=>'Delivery team','employment_type'=>'Full-time'],array_flip($keys))];
        }
        return $this->workspace(function ($dir) use ($analysis,$fields,$doc) {
            $this->engine->write($analysis['parts'], $dir.'/template.docx');
            $this->engine->write($this->engine->fill($analysis['parts'],$fields,$doc), $dir.'/resume.docx');
            $this->engine->read($dir.'/resume.docx');
            return ['template'=>$this->output($dir.'/template.docx',20*1024*1024,'PK'), ...$this->convert($dir,true)];
        });
    }

    public function export(array $template, array $fields, array $doc, string $format): string
    {
        return $this->workspace(function ($dir) use ($template,$fields,$doc,$format) {
            $disk = Storage::disk('local'); $key = $this->key($template['id']);
            $source = $key.'/source.docx';
            $sourceBytes = $disk->exists($source) ? $disk->get($source) : null;
            if (is_string($sourceBytes)) {
                if (!hash_equals((string)($template['source_sha256'] ?? ''), hash('sha256', $sourceBytes))) throw new \RuntimeException('The original Word template failed its integrity check.');
                if (!empty($template['manifest_path']) && !$disk->exists($template['manifest_path'])) throw new \RuntimeException('The published template manifest is unavailable.');
                if (!empty($template['manifest_path'])) {
                    $manifest = json_decode((string)$disk->get($template['manifest_path']), true);
                    if (!is_array($manifest) || ($manifest['source']['sha256'] ?? '') !== hash('sha256', $sourceBytes)) throw new \RuntimeException('The published template manifest failed its integrity check.');
                }
            } elseif (!$disk->exists($key.'/template.docx')) {
                throw new \RuntimeException('The original Word template is unavailable.');
            }
            $workingBytes = $disk->exists($key.'/template.docx') ? $disk->get($key.'/template.docx') : $sourceBytes;
            if (!is_string($workingBytes) || file_put_contents($dir.'/template.docx', $workingBytes) === false) throw new \RuntimeException('Unable to prepare the Word template.');
            $parts = $this->engine->read($dir.'/template.docx');
            if (!empty($manifest)) $this->engine->validateManifest($parts, $manifest, is_string($sourceBytes) ? hash('sha256', $sourceBytes) : null);
            $this->engine->write($this->engine->fill($parts,$fields,$doc), $dir.'/resume.docx');
            $this->engine->read($dir.'/resume.docx');
            return $format==='word' ? $this->output($dir.'/resume.docx',20*1024*1024,'PK') : $this->convert($dir,false)['pdf'];
        });
    }

    public function key(string $id): string
    {
        if (!preg_match('/^custom-[a-f0-9]{24}$/D',$id)) throw new \InvalidArgumentException('Invalid native template identifier.');
        return 'resume-native/'.$id;
    }
}
