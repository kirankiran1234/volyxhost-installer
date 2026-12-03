<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxannounce;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Pterodactyl\Models\User;

/**
 * Sends one announcement to one user (runs on the panel's "low" queue).
 */
class SendAnnouncementMail implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 3;
    public array $backoff = [30, 120];

    public function __construct(public int $announcementId, public int $userId)
    {
        $this->onQueue('low');
    }

    public function handle(): void
    {
        $announcement = DB::table(AnnouncementStore::TABLE)->find($this->announcementId);
        if (!$announcement) {
            return;
        }

        $user = User::query()->find($this->userId);
        if (!$user || AnnouncementStore::optedOut($user->id)) {
            $this->count('skipped');

            return;
        }

        $content = AnnouncementMail::normalize(json_decode($announcement->content, true) ?: []);
        AnnouncementMail::send($user->email, self::nameOf($user), $content, self::unsubscribeUrl($user->id));
        $this->count('sent');
    }

    public function failed(?\Throwable $exception): void
    {
        logger()->warning('volyxannounce: could not mail user ' . $this->userId . ': ' . ($exception ? $exception->getMessage() : 'unknown error'));
        $this->count('failed');
    }

    private function count(string $column): void
    {
        DB::table(AnnouncementStore::TABLE)->where('id', $this->announcementId)->increment($column);
        DB::table(AnnouncementStore::TABLE)
            ->where('id', $this->announcementId)
            ->where('status', 'sending')
            ->whereRaw('sent + failed + skipped >= recipients')
            ->update(['status' => 'done', 'updated_at' => now()]);
    }

    public static function nameOf(User $user): string
    {
        $first = trim((string) $user->name_first);

        return $first !== '' && strcasecmp($first, $user->username) !== 0 ? $first : $user->username;
    }

    public static function unsubscribeUrl(int $userId): string
    {
        return URL::signedRoute('volyxannounce.unsubscribe', ['user' => $userId]);
    }
}
