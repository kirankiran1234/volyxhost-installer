<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxannounce;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;

/**
 * Admin page: describe an announcement, let Gemini write it, preview it,
 * send a test, then mail it to every panel user through the panel's SMTP settings.
 */
class AnnouncementController extends Controller
{
    public function page(Request $request)
    {
        AnnouncementStore::ensureTables();

        return view('volyxannounce.page', [
            'keyHint' => AnnouncementStore::keyHint(),
            'model' => AnnouncementStore::model(),
            'counts' => AnnouncementStore::counts(),
            'audiences' => AnnouncementStore::AUDIENCES,
            'history' => DB::table(AnnouncementStore::TABLE)->orderByDesc('id')->limit(15)->get(),
            'adminEmail' => $request->user()->email,
            'mailFrom' => config('mail.from.address'),
        ]);
    }

    public function saveSettings(Request $request): JsonResponse
    {
        $key = trim((string) $request->input('key', ''));
        if ($request->boolean('remove_key')) {
            AnnouncementStore::setGeminiKey(null);
        } elseif ($key !== '') {
            if (strlen($key) > 300 || preg_match('/\s/', $key)) {
                return new JsonResponse(['error' => 'That does not look like an API key.'], 422);
            }
            try {
                AnnouncementAi::models($key);
            } catch (\Throwable $e) {
                return new JsonResponse(['error' => 'Key was not saved. ' . str_replace($key, '[redacted]', $e->getMessage())], 422);
            }
            AnnouncementStore::setGeminiKey($key);
        }
        $model = trim((string) $request->input('model', ''));
        if ($model !== '') {
            if (!preg_match('~^[a-z0-9./_\-]{3,80}$~i', $model)) {
                return new JsonResponse(['error' => 'Unknown model name.'], 422);
            }
            AnnouncementStore::setModel($model);
        }

        return new JsonResponse(['ok' => true, 'keyHint' => AnnouncementStore::keyHint(), 'model' => AnnouncementStore::model()]);
    }

    public function models(): JsonResponse
    {
        $key = AnnouncementStore::geminiKey();
        if ($key === null) {
            return new JsonResponse(['error' => 'Add your AI API key first.'], 422);
        }
        try {
            return new JsonResponse(['models' => AnnouncementAi::models($key), 'current' => AnnouncementStore::model()]);
        } catch (\Throwable $e) {
            return new JsonResponse(['error' => str_replace($key, '[redacted]', $e->getMessage())], 422);
        }
    }

    public function generate(Request $request): JsonResponse
    {
        $key = AnnouncementStore::geminiKey();
        if ($key === null) {
            return new JsonResponse(['error' => 'Add your AI API key in "AI settings" first.'], 422);
        }
        $brief = trim((string) $request->input('brief', ''));
        if (mb_strlen($brief) < 5 || mb_strlen($brief) > 3000) {
            return new JsonResponse(['error' => 'Describe the announcement in a few words (up to 3000 characters).'], 422);
        }
        $pick = fn (string $name, array $allowed, string $default) => in_array($request->input($name), $allowed, true) ? $request->input($name) : $default;

        try {
            $content = AnnouncementAi::generate($key, AnnouncementStore::model(), [
                'brief' => $brief,
                'type' => $pick('type', ['General announcement', 'New feature', 'Maintenance', 'Offer / sale', 'Outage / incident', 'Event / giveaway', 'Update / news'], 'General announcement'),
                'tone' => $pick('tone', ['Friendly', 'Professional', 'Exciting', 'Urgent'], 'Friendly'),
                'language' => $pick('language', ['English', 'Hindi', 'Hinglish (Hindi in English letters)'], 'English'),
                'link' => filter_var($request->input('link'), FILTER_VALIDATE_URL) ? (string) $request->input('link') : '',
                'previous' => is_array($request->input('previous')) ? AnnouncementMail::normalize($request->input('previous')) : null,
                'tweak' => mb_substr(trim((string) $request->input('tweak', '')), 0, 500),
            ]);
        } catch (\Throwable $e) {
            return new JsonResponse(['error' => str_replace($key, '[redacted]', $e->getMessage())], 422);
        }

        return new JsonResponse(['content' => $content, 'html' => AnnouncementMail::html($content, 'Steve', null)]);
    }

    public function preview(Request $request): JsonResponse
    {
        $content = AnnouncementMail::normalize((array) $request->input('content', []));

        return new JsonResponse(['content' => $content, 'html' => AnnouncementMail::html($content, 'Steve', null)]);
    }

    public function sendTest(Request $request): JsonResponse
    {
        $content = AnnouncementMail::normalize((array) $request->input('content', []));
        $user = $request->user();
        try {
            AnnouncementMail::send($user->email, SendAnnouncementMail::nameOf($user), $content, null);
        } catch (\Throwable $e) {
            return new JsonResponse(['error' => 'The mail server refused it: ' . mb_substr($e->getMessage(), 0, 300)], 502);
        }

        return new JsonResponse(['ok' => true, 'to' => $user->email]);
    }

    public function send(Request $request): JsonResponse
    {
        AnnouncementStore::ensureTables();
        $content = AnnouncementMail::normalize((array) $request->input('content', []));
        $audience = (string) $request->input('audience', '');
        if (!array_key_exists($audience, AnnouncementStore::AUDIENCES)) {
            return new JsonResponse(['error' => 'Pick who should get it.'], 422);
        }

        $recipients = AnnouncementStore::recipients($audience)->pluck('id');
        if ((int) $request->input('expected') !== $recipients->count()) {
            return new JsonResponse(['error' => 'The number of users changed. Reload the page and check again.'], 409);
        }
        if ($recipients->isEmpty()) {
            return new JsonResponse(['error' => 'Nobody to send it to.'], 422);
        }
        $duplicate = DB::table(AnnouncementStore::TABLE)
            ->where('subject', $content['subject'])
            ->where('created_at', '>', now()->subMinutes(2))
            ->exists();
        if ($duplicate) {
            return new JsonResponse(['error' => 'This announcement was just sent. Wait 2 minutes before sending the same subject again.'], 409);
        }

        $id = DB::table(AnnouncementStore::TABLE)->insertGetId([
            'subject' => $content['subject'],
            'content' => json_encode($content, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'prompt' => mb_substr((string) $request->input('brief', ''), 0, 3000),
            'audience' => $audience,
            'status' => 'sending',
            'recipients' => $recipients->count(),
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        foreach ($recipients as $userId) {
            SendAnnouncementMail::dispatch($id, (int) $userId);
        }
        logger()->info('volyxannounce: announcement ' . $id . ' queued for ' . $recipients->count() . ' users by admin ' . $request->user()->id);

        return new JsonResponse(['ok' => true, 'id' => $id, 'recipients' => $recipients->count()]);
    }

    public function status(int $id): JsonResponse
    {
        $row = DB::table(AnnouncementStore::TABLE)->find($id);
        if (!$row) {
            return new JsonResponse(['error' => 'Not found.'], 404);
        }

        return new JsonResponse(collect((array) $row)->only(['id', 'subject', 'status', 'recipients', 'sent', 'failed', 'skipped'])->all());
    }

    // Public link at the bottom of every email (signed, so it only works for that user).
    public function unsubscribe(Request $request, int $user): Response
    {
        if (!$request->hasValidSignature()) {
            return new Response($this->simplePage('Link not valid', 'This unsubscribe link is broken or was changed. Use the link from the email.'), 403);
        }
        AnnouncementStore::ensureTables();
        AnnouncementStore::optOut($user);

        return new Response($this->simplePage('You are unsubscribed', 'You will not get VolyxHost announcement emails any more. Emails about your account (like password resets) still arrive.'));
    }

    private function simplePage(string $title, string $text): string
    {
        $e = fn ($v) => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');

        return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . $e($title) . '</title></head>'
            . '<body style="margin:0;background:#0B0C16;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#D6D9F0;">'
            . '<div style="max-width:460px;margin:12vh auto;padding:32px;background:#14162A;border:1px solid #23264A;border-radius:16px;text-align:center;">'
            . '<img src="' . AnnouncementMail::LOGO . '" alt="VolyxHost" style="width:130px;height:auto;"><h1 style="color:#fff;font-size:22px;">' . $e($title) . '</h1>'
            . '<p style="line-height:1.6;">' . $e($text) . '</p></div></body></html>';
    }
}
