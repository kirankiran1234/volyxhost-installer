<?php

namespace Pterodactyl\Services\Files;

use Illuminate\Support\Str;
use Pterodactyl\Models\User;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\FileBinItem;
use Illuminate\Support\Collection;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Repositories\Wings\DaemonFileRepository;
use Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException;

/**
 * Per-server recycle bin for the file manager.
 *
 * Deleted files are moved (not copied) into a ".bin" directory inside the
 * server's own root, so the bin always uses that server's own storage. The
 * panel keeps a record of every item so that it can be restored to where it
 * came from and so that the bin can be capped at a fixed size.
 */
class FileBinService
{
    /** Directory in the server root that holds binned files. */
    public const DIRECTORY = '.bin';

    /** Maximum total size of a server's bin: 5 GB. */
    public const CAPACITY = 5 * 1024 * 1024 * 1024;

    /** Limits on how much work measuring a directory may take. */
    private const MAX_LISTINGS = 3000;
    private const MAX_SECONDS = 40;

    private int $listings = 0;
    private float $startedAt = 0;

    public function __construct(private DaemonFileRepository $repository)
    {
    }

    public function capacity(): int
    {
        return self::CAPACITY;
    }

    public function usage(Server $server): int
    {
        return (int) FileBinItem::query()->where('server_id', $server->id)->sum('size');
    }

    /**
     * Returns true if the given path is the bin directory or something inside it.
     */
    public function isBinPath(string $path): bool
    {
        $path = $this->normalize($path);

        return $path === '/' . self::DIRECTORY || str_starts_with($path, '/' . self::DIRECTORY . '/');
    }

    /**
     * Returns the items in the bin, newest first, after dropping records for
     * anything that no longer exists on disk (removed over SFTP for example).
     */
    public function items(Server $server): Collection
    {
        $this->reconcile($server);

        return FileBinItem::query()
            ->where('server_id', $server->id)
            ->orderByDesc('id')
            ->get();
    }

    /**
     * Moves the given files into the bin instead of deleting them.
     *
     * @throws DisplayException
     * @throws DaemonConnectionException
     */
    public function moveToBin(Server $server, ?string $root, array $files, ?User $user = null): void
    {
        $this->repository->setServer($server);
        $this->listings = 0;
        $this->startedAt = microtime(true);

        $root = $this->normalize($root ?? '/');
        $listings = [];
        $items = [];

        foreach (array_unique($files) as $file) {
            $path = $this->normalize($root . '/' . $file);
            if ($path === '/') {
                continue;
            }

            $directory = $this->normalize(dirname($path));
            $name = basename($path);

            if (!array_key_exists($directory, $listings)) {
                $listings[$directory] = collect($this->repository->getDirectory($directory))->keyBy('name');
            }

            $entry = $listings[$directory]->get($name);
            // Wings silently ignores files that do not exist when deleting, so do the same.
            if (is_null($entry)) {
                continue;
            }

            $isDirectory = !empty($entry['directory']) && empty($entry['symlink']);

            $items[] = [
                'name' => $name,
                'path' => $path,
                'directory' => $directory,
                'is_file' => !$isDirectory,
                'size' => $isDirectory ? $this->directorySize($path, $name) : (int) ($entry['size'] ?? 0),
            ];
        }

        if (empty($items)) {
            return;
        }

        $total = array_sum(array_column($items, 'size'));
        if ($total > self::CAPACITY) {
            throw new DisplayException('The selected files are larger than the 5 GB bin and cannot be moved to it. Tick "Delete permanently" to delete them without using the bin.');
        }

        // Make sure files removed from the bin outside the panel no longer count.
        $this->reconcile($server);

        if ($this->usage($server) + $total > self::CAPACITY) {
            throw new DisplayException('Bin is full. Delete files from the bin to free up space, then try again.');
        }

        $batch = date('YmdHis') . '-' . Str::lower(Str::random(6));
        $renames = [];
        foreach ($items as $index => &$item) {
            $item['bin_path'] = sprintf('%s/%s/%d/%s', self::DIRECTORY, $batch, $index, $item['name']);
            $renames[] = ['from' => ltrim($item['path'], '/'), 'to' => $item['bin_path']];
        }
        unset($item);

        try {
            $this->repository->renameFiles('/', $renames);
        } catch (DaemonConnectionException $exception) {
            // Some of the files may have been moved before the failure. Record those
            // so that nothing ends up in the bin without the panel knowing about it.
            foreach ($items as $item) {
                try {
                    $moved = collect($this->repository->getDirectory('/' . dirname($item['bin_path'])))
                        ->contains('name', $item['name']);
                } catch (DaemonConnectionException) {
                    $moved = false;
                }

                if ($moved) {
                    $this->record($server, $user, $batch, $item);
                }
            }

            throw $exception;
        }

        foreach ($items as $item) {
            $this->record($server, $user, $batch, $item);
        }
    }

    /**
     * Moves the given bin items back to the directory they were deleted from.
     *
     * @throws DisplayException
     * @throws DaemonConnectionException
     */
    public function restore(Server $server, array $ids): int
    {
        $this->repository->setServer($server);
        $items = $this->find($server, $ids);
        $restored = 0;

        foreach ($items as $item) {
            try {
                $existing = collect($this->repository->getDirectory($item->original_directory));
            } catch (DaemonConnectionException $exception) {
                if ($exception->getStatusCode() !== 404) {
                    throw $exception;
                }

                // The original directory is gone; Wings re-creates it when moving the file back.
                $existing = collect();
            }

            if ($existing->contains('name', $item->name)) {
                throw new DisplayException(sprintf('Cannot restore "%s": something with that name already exists in %s. Rename or remove it first.', $item->name, $item->original_directory));
            }

            $this->repository->renameFiles('/', [[
                'from' => $item->bin_path,
                'to' => ltrim($this->normalize($item->original_directory . '/' . $item->name), '/'),
            ]]);

            $this->forget($server, $item);
            ++$restored;
        }

        return $restored;
    }

    /**
     * Permanently deletes the given bin items.
     *
     * @throws DaemonConnectionException
     */
    public function purge(Server $server, array $ids): int
    {
        $this->repository->setServer($server);
        $items = $this->find($server, $ids);

        foreach ($items as $item) {
            $this->forget($server, $item);
        }

        return $items->count();
    }

    /**
     * Permanently deletes everything in the bin.
     *
     * @throws DaemonConnectionException
     */
    public function empty(Server $server): void
    {
        $this->repository->setServer($server);

        try {
            $names = collect($this->repository->getDirectory('/' . self::DIRECTORY))->pluck('name')->all();
        } catch (DaemonConnectionException $exception) {
            if ($exception->getStatusCode() !== 404) {
                throw $exception;
            }

            $names = [];
        }

        if (!empty($names)) {
            $this->repository->deleteFiles('/' . self::DIRECTORY, $names);
        }

        FileBinItem::query()->where('server_id', $server->id)->delete();
    }

    /**
     * Forgets every record for a server. Used when the bin directory itself is deleted.
     */
    public function forgetAll(Server $server): void
    {
        FileBinItem::query()->where('server_id', $server->id)->delete();
    }

    /**
     * Removes an item's container directory from disk (which holds the item if it
     * was not moved out already) and deletes its record.
     */
    private function forget(Server $server, FileBinItem $item): void
    {
        $container = dirname($item->bin_path);
        $batchDirectory = dirname($container);

        $this->repository->deleteFiles('/' . $batchDirectory, [basename($container)]);
        $item->delete();

        $remaining = FileBinItem::query()
            ->where('server_id', $server->id)
            ->where('batch', $item->batch)
            ->exists();

        if (!$remaining) {
            $this->repository->deleteFiles('/' . self::DIRECTORY, [basename($batchDirectory)]);
        }
    }

    private function find(Server $server, array $ids): Collection
    {
        return FileBinItem::query()
            ->where('server_id', $server->id)
            ->whereIn('id', $ids)
            ->get();
    }

    private function record(Server $server, ?User $user, string $batch, array $item): void
    {
        FileBinItem::query()->create([
            'server_id' => $server->id,
            'user_id' => $user?->id,
            'batch' => $batch,
            'name' => $item['name'],
            'original_directory' => $item['directory'],
            'bin_path' => $item['bin_path'],
            'size' => $item['size'],
            'is_file' => $item['is_file'],
        ]);
    }

    /**
     * Drops records whose files are no longer in the bin directory on disk.
     */
    private function reconcile(Server $server): void
    {
        if (!FileBinItem::query()->where('server_id', $server->id)->exists()) {
            return;
        }

        try {
            $batches = collect($this->repository->setServer($server)->getDirectory('/' . self::DIRECTORY))
                ->pluck('name')
                ->all();
        } catch (DaemonConnectionException $exception) {
            if ($exception->getStatusCode() !== 404) {
                // Wings is unreachable; leave the records alone.
                return;
            }

            $batches = [];
        }

        FileBinItem::query()
            ->where('server_id', $server->id)
            ->whereNotIn('batch', $batches)
            ->delete();
    }

    /**
     * Adds up the size of every file below the given directory.
     *
     * @throws DisplayException
     * @throws DaemonConnectionException
     */
    private function directorySize(string $path, string $name): int
    {
        $size = 0;
        $pending = [$path];

        while (!empty($pending)) {
            $current = array_pop($pending);

            if (++$this->listings > self::MAX_LISTINGS || microtime(true) - $this->startedAt > self::MAX_SECONDS) {
                throw new DisplayException(sprintf('"%s" contains too many folders to be moved to the bin. Tick "Delete permanently" to delete it without using the bin.', $name));
            }

            foreach ($this->repository->getDirectory($current) as $entry) {
                if (!empty($entry['directory']) && empty($entry['symlink'])) {
                    $pending[] = $current . '/' . $entry['name'];
                } else {
                    $size += (int) ($entry['size'] ?? 0);
                }
            }

            if ($size > self::CAPACITY) {
                // No point measuring any further, it cannot fit.
                return $size;
            }
        }

        return $size;
    }

    /**
     * Normalizes a path to an absolute one ("/a/b") with "." and ".." resolved.
     */
    private function normalize(string $path): string
    {
        $parts = [];
        foreach (explode('/', str_replace('\\', '/', $path)) as $part) {
            if ($part === '' || $part === '.') {
                continue;
            }

            if ($part === '..') {
                array_pop($parts);
                continue;
            }

            $parts[] = $part;
        }

        return '/' . implode('/', $parts);
    }
}
