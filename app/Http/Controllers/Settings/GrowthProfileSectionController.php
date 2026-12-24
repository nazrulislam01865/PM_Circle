<?php

namespace App\Http\Controllers\Settings;

use App\Concerns\ProfileValidationRules;
use App\Domain\Identity\Services\ContactPhone;
use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Patch one owned section at a time. Unedited CV fields and verified records survive. */
final class GrowthProfileSectionController extends Controller
{
    use ProfileValidationRules;

    public function __invoke(Request $request, string $section): RedirectResponse
    {
        $user = $request->user();
        $rules = match ($section) {
            'basic' => ['name'=>$this->nameRules(),'email'=>['sometimes','string',Rule::in([$user->email])],'headline'=>['nullable','string','max:180'],'location'=>['nullable','string','max:241'],'phone'=>ContactPhone::rules(),'timezone'=>ContactPhone::timezoneRules()],
            'about' => ['about'=>['present','nullable','string','max:2000']],
            'skills' => ['skills'=>['present','array','list','max:100'],'skills.*'=>['required','string','distinct','max:50'],'interests'=>['present','array','list','max:40'],'interests.*'=>['required','distinct','string','max:80']],
            'links' => ['links'=>['present','list','array','max:40'],'links.*'=>['required','url:http,https','distinct','max:500']],
            'achievements' => ['badge'=>['required','string','max:100'],'audience'=>['required',Rule::in(['public','community','private'])]],
            'privacy' => ['visibility'=>['required',Rule::in(['public','members_only','private'])], ...ProfileFieldPrivacy::validationRules(true)],
            'experience','education','certifications' => ['action'=>['required','in:save,remove'],'id'=>['nullable','required_if:action,remove','integer','min:1'],'title'=>['required_if:action,save','string',$section==='certifications'?'max:100':'max:150'],'organization'=>['required_if:action,save','string','max:150'],'period'=>['nullable','string','max:50']],
            default => abort(404),
        };
        if ($section === 'basic' && is_string($request->input('email'))) $request->merge(['email'=>mb_strtolower(trim($request->input('email')))]);
        $v = $request->validate($rules, ['email.in' => 'Change your sign-in email in Account settings.', ...ContactPhone::messages()]);
        DB::transaction(function () use ($user,$section,$v): void {
            $locked = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            $profile = $locked->profile()->firstOrNew();
            $details = $profile->editor_details ?? [];
            if ($section === 'basic') {
                $locked->name = $v['name'];
                ContactPhone::setTimezone($locked, $v['timezone'] ?? null); $profile->phone = $v['phone'];
                $locked->save(); $profile->headline = $v['headline'] ?? '';
                $location = trim($v['location'] ?? '');
                $old = $details['compact']['display_location'] ?? implode(', ', array_filter([$profile->city,$profile->country]));
                if ($location !== $old) {
                    [$city,$country]=array_pad(array_map('trim',explode(',', $location,2)),2,'');
                    if (mb_strlen($city)>120 || mb_strlen($country)>120) throw ValidationException::withMessages(['location'=>'Use up to 120 characters each for city and country.']);
                    $profile->city=$city; $profile->country=$country; $details['compact']['display_location']=$location;
                }
            } elseif ($section === 'about') { $profile->about=$v['about']??''; $profile->bio=$profile->about;
            } elseif ($section === 'skills') {
                $profile->skills=$v['skills']; $original=collect($details['records']['interests']??[])->keyBy('title');
                $details['records']['interests']=array_map(fn ($title)=>$original->get($title)??['title'=>$title], $v['interests']);
                // Preserve existing skill groups and prune only skills explicitly removed in this form.
                if (isset($details['records']['skill_groups'])) {
                    $forGrouping=$v['skills']; $groups=[];
                    foreach ($details['records']['skill_groups'] as $group) {
                        $keep=array_values(array_intersect(array_map('trim',preg_split('/[,\r\n]+/',(string)($group['skills']??''))),$v['skills']));
                        if ($keep) { $group['skills']=implode(', ',$keep); $groups[]=$group; $forGrouping=array_values(array_diff($forGrouping,$keep)); }
                    }
                    if ($forGrouping) $groups[]=['category'=>'Professional skills','skills'=>implode(', ',$forGrouping)];
                    $details['records']['skill_groups']=$groups;
                }
            } elseif ($section === 'links') {
                $existing=collect($details['records']['links']??[])->keyBy('url');
                $details['records']['links']=array_map(fn ($url)=>$existing->get($url)??['label'=>parse_url($url,PHP_URL_HOST),'url'=>$url],$v['links']);
                foreach (['portfolio','github'] as $key) if (!in_array($details[$key]??null,$v['links'],true)) unset($details[$key]);
                if (!in_array($profile->linkedin_url,$v['links'],true)) $profile->linkedin_url=null;
            } elseif ($section === 'privacy') {
                $profile->visibility=$v['visibility']; $profile->field_visibility=array_replace($profile->field_visibility??[],$v['field_visibility']??[]);
            } elseif ($section === 'achievements') {
                abort_unless(DB::table('achievement_awards')->where('user_id',$locked->id)->where('badge_id',$v['badge'])->whereNull('revoked_at')->exists(),404);
                $details['growth_badge_visibility'][$v['badge']]=$v['audience'];
            } else {
                [$relation,$title,$org] = match ($section) { 'experience'=>['experiences','job_title','organization'], 'education'=>['educations','degree','institution'], default=>['certifications','name','issuing_organization'] };
                $row = isset($v['id']) ? $locked->{$relation}()->whereKey($v['id'])->firstOrFail() : $locked->{$relation}()->make();
                $stored=collect($details['records'][$relation]??[]); $previous=$stored->firstWhere('id',$row->id)??[];
                if ($v['action']==='remove') { $row->delete(); } else {
                    $row->{$title}=$v['title']; if ($section!=='certifications') $row->{$org}=$v['organization'];
                    $period=$v['period']??'';
                    $fields=app(\App\Domain\Identity\Services\ProfileEditorSaveService::class)->mergeAlignedRecord(
                        $relation,[$title=>$v['title'],$org=>$v['organization'],'period'=>$period],$previous,$row
                    );
                    // Adopt only the shared date projection. This small editor never owns CV details.
                    $dates = array_intersect_key($fields,array_flip(['start_month','end_month','is_current','issue_month','expiry_month','does_not_expire']));
                    if ($section==='experience') {
                        $row->start_date=$dates['start_month']??''; $row->is_current=(bool)($dates['is_current']??false);
                        $row->end_date=$row->is_current ? null : ($dates['end_month']??null);
                    } elseif ($section==='education') {
                        $row->year=!empty($dates['end_month'])?substr($dates['end_month'],0,4):null;
                    } else {
                        $row->valid_until=$dates['expiry_month']??null;
                        if (!$row->exists || $row->isDirty(['name','valid_until']) || ($previous[$org]??'')!==$v['organization'] || ($previous['period']??'')!==$period) $row->verified=false;
                    }
                    $row->save(); $previous=array_replace($previous,$dates,['id'=>$row->id,$title=>$v['title'],$org=>$v['organization'],'period'=>$period]);
                }
                $remaining=$stored->reject(fn($x)=>(int)($x['id']??0)===(int)$row->id)->values();
                if ($v['action']!=='remove') $remaining->push($previous);
                $details['records'][$relation]=$remaining->all();
            }
            $profile->editor_details=$details; $profile->save(); $user->setRelation('profile',$profile);
        },3);
        return redirect()->route('profile.edit',['tab'=>'edit','section'=>$section])->with('status','Changes saved.');
    }
}
