<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxbackup;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Psr\Http\Message\StreamInterface;

/**
 * Google sign-in (OAuth) and the few Drive calls the backups need.
 * Scope "drive.file": the panel only sees files and folders it created itself.
 */
class GoogleDrive
{
    private const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
    private const TOKEN = 'https://oauth2.googleapis.com/token';
    private const API = 'https://www.googleapis.com/drive/v3';
    private const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
    public const SCOPE = 'https://www.googleapis.com/auth/drive.file openid email';
    public const CHUNK = 16 * 1024 * 1024; // upload piece size (multiple of 256 KiB)

    private ?string $accessToken = null;
    private int $tokenAt = 0;

    public function __construct(private string $refreshToken)
    {
    }

    // ---------------------------------------------------------------- sign-in

    public static function authUrl(string $clientId, string $state): string
    {
        return self::AUTH . '?' . http_build_query([
            'client_id' => $clientId,
            'redirect_uri' => BackupStore::redirectUri(),
            'response_type' => 'code',
            'scope' => self::SCOPE,
            'access_type' => 'offline',
            'prompt' => 'consent',
            'include_granted_scopes' => 'true',
            'state' => $state,
        ]);
    }

    /**
     * @return array{refresh_token: string, email: string}
     */
    public static function exchangeCode(string $clientId, string $clientSecret, string $code): array
    {
        $response = Http::asForm()->acceptJson()->timeout(30)->post(self::TOKEN, [
            'code' => $code,
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'redirect_uri' => BackupStore::redirectUri(),
            'grant_type' => 'authorization_code',
        ]);
        if (!$response->successful() || !$response->json('refresh_token')) {
            throw self::fail('finish connecting', $response);
        }

        // The id_token comes straight from Google over TLS; only the email is read, for display.
        $email = '';
        $parts = explode('.', (string) $response->json('id_token'));
        if (count($parts) === 3) {
            $claims = json_decode(base64_decode(strtr($parts[1], '-_', '+/')), true);
            $email = (string) ($claims['email'] ?? '');
        }

        return ['refresh_token' => $response->json('refresh_token'), 'email' => $email];
    }

    public static function revoke(string $token): void
    {
        Http::asForm()->timeout(15)->post('https://oauth2.googleapis.com/revoke', ['token' => $token]);
    }

    private static function fail(string $what, ?Response $response): \RuntimeException
    {
        $detail = '';
        if ($response) {
            $detail = $response->json('error.message') ?: $response->json('error_description') ?: $response->json('error') ?: ('HTTP ' . $response->status());
            if (is_array($detail)) {
                $detail = json_encode($detail);
            }
        }

        return new \RuntimeException("Google Drive: could not {$what}" . ($detail !== '' ? " ({$detail})" : '') . '.');
    }

    private function token(): string
    {
        if ($this->accessToken === null || time() - $this->tokenAt > 45 * 60) {
            $response = Http::asForm()->acceptJson()->timeout(30)->post(self::TOKEN, [
                'client_id' => BackupStore::get('client_id'),
                'client_secret' => BackupStore::secret('client_secret'),
                'refresh_token' => $this->refreshToken,
                'grant_type' => 'refresh_token',
            ]);
            if (!$response->successful() || !$response->json('access_token')) {
                throw self::fail('sign in (reconnect Google Drive on the Drive Backups page)', $response);
            }
            $this->accessToken = $response->json('access_token');
            $this->tokenAt = time();
        }

        return $this->accessToken;
    }

    private function api()
    {
        return Http::withToken($this->token())->acceptJson()->timeout(60);
    }

    // ---------------------------------------------------------------- Drive

    public function storage(): ?array
    {
        $response = $this->api()->get(self::API . '/about', ['fields' => 'storageQuota(limit,usage)']);

        return $response->successful() ? $response->json('storageQuota') : null;
    }

    // The "SERVER BACKUP" folder this panel created (made again if it was deleted).
    public function ensureFolder(?string $knownId): string
    {
        if ($knownId) {
            $existing = $this->api()->get(self::API . '/files/' . rawurlencode($knownId), ['fields' => 'id,trashed']);
            if ($existing->successful() && !$existing->json('trashed')) {
                return $knownId;
            }
        }

        $found = $this->api()->get(self::API . '/files', [
            'q' => "name = '" . BackupStore::FOLDER_NAME . "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
            'fields' => 'files(id)',
            'spaces' => 'drive',
        ]);
        if ($found->successful() && ($id = $found->json('files.0.id'))) {
            return $id;
        }

        $created = $this->api()->post(self::API . '/files?fields=id', [
            'name' => BackupStore::FOLDER_NAME,
            'mimeType' => 'application/vnd.google-apps.folder',
        ]);
        if (!$created->successful()) {
            throw self::fail('create the "' . BackupStore::FOLDER_NAME . '" folder', $created);
        }

        return $created->json('id');
    }

    // Permanently delete (no trash, no old versions) this server's older backup files.
    public function deleteOthers(string $folderId, string $serverUuid, string $keepId): int
    {
        $list = $this->api()->get(self::API . '/files', [
            'q' => "'{$folderId}' in parents and trashed = false and appProperties has { key='volyxServer' and value='{$serverUuid}' }",
            'fields' => 'files(id)',
            'spaces' => 'drive',
        ]);
        $deleted = 0;
        foreach ((array) $list->json('files', []) as $file) {
            if (($file['id'] ?? '') !== $keepId && $this->api()->delete(self::API . '/files/' . rawurlencode($file['id']))->successful()) {
                $deleted++;
            }
        }

        return $deleted;
    }

    /**
     * Upload from a stream in CHUNK-sized pieces as they arrive (nothing is written to disk).
     *
     * @param callable(int $uploaded): void $progress
     *
     * @return array the Drive file (id, name, size, webViewLink)
     */
    public function upload(string $folderId, string $name, array $appProperties, string $description, StreamInterface $source, ?int $size, callable $progress): array
    {
        $headers = ['X-Upload-Content-Type' => 'application/gzip'];
        if ($size) {
            $headers['X-Upload-Content-Length'] = (string) $size;
        }
        $init = $this->api()->withHeaders($headers)->post(self::UPLOAD . '/files?uploadType=resumable&fields=id,name,size,webViewLink', [
            'name' => $name,
            'parents' => [$folderId],
            'mimeType' => 'application/gzip',
            'appProperties' => $appProperties,
            'description' => $description,
        ]);
        $session = $init->header('Location');
        if (!$init->successful() || !$session) {
            throw self::fail('start the upload', $init);
        }

        $offset = 0;
        $chunk = self::read($source);
        while (true) {
            $next = self::read($source); // read ahead so we know which piece is the last one
            $last = $next === '';
            $file = $this->putChunk($session, $chunk, $offset, $last);
            $offset += strlen($chunk);
            $progress($offset);
            if ($last) {
                return $file;
            }
            $chunk = $next;
        }
    }

    private static function read(StreamInterface $source): string
    {
        $buffer = '';
        while (strlen($buffer) < self::CHUNK && !$source->eof()) {
            $buffer .= $source->read(self::CHUNK - strlen($buffer));
        }

        return $buffer;
    }

    // How many bytes Google already has, from a 308 answer's "Range: bytes=0-N" header.
    private static function confirmed(Response $response): int
    {
        return preg_match('/bytes=0-(\d+)/', (string) $response->header('Range'), $m) ? (int) $m[1] + 1 : 0;
    }

    private function putChunk(string $session, string $data, int $offset, bool $last): array
    {
        $length = strlen($data);
        $total = $last ? (string) ($offset + $length) : '*';
        $sent = 0;

        for ($attempt = 1; $attempt <= 6; $attempt++) {
            $part = substr($data, $sent);
            $start = $offset + $sent;
            $range = $part === '' ? "bytes */{$total}" : "bytes {$start}-" . ($start + strlen($part) - 1) . "/{$total}";
            try {
                $response = Http::withToken($this->token())
                    ->withOptions(['allow_redirects' => false])
                    ->timeout(600)
                    ->withHeaders(['Content-Range' => $range])
                    ->withBody($part, 'application/gzip')
                    ->put($session);
            } catch (\Throwable $e) {
                $response = null;
            }

            if ($response && in_array($response->status(), [200, 201], true)) {
                return (array) $response->json();
            }
            if ($response && $response->status() === 308) {
                $have = self::confirmed($response);
                if (!$last && $have >= $offset + $length) {
                    return []; // this piece is stored; more to come
                }
                $sent = max(0, $have - $offset);
                continue;
            }
            if ($response && $response->status() === 401) {
                $this->accessToken = null;
                continue;
            }
            if ($response && $response->status() >= 400 && $response->status() < 500) {
                throw self::fail('upload', $response); // e.g. storage full - retrying will not help
            }

            // Network error or 5xx: wait, then ask Google how much it has before trying again.
            sleep(min(60, 2 ** $attempt));
            try {
                $status = Http::withToken($this->token())->withOptions(['allow_redirects' => false])->timeout(60)
                    ->withHeaders(['Content-Range' => "bytes */{$total}"])->withBody('', 'application/gzip')->put($session);
                if (in_array($status->status(), [200, 201], true)) {
                    return (array) $status->json();
                }
                if ($status->status() === 308) {
                    $have = self::confirmed($status);
                    if (!$last && $have >= $offset + $length) {
                        return [];
                    }
                    $sent = max(0, $have - $offset);
                }
            } catch (\Throwable $e) {
                // try the piece again on the next attempt
            }
        }

        throw new \RuntimeException('Google Drive: the upload kept failing (network problems?).');
    }
}
