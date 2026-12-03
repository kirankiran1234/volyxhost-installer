<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxai;

/**
 * A request failed because of the API key (quota, credits, invalid key...),
 * so the same model should be tried with the next key.
 *
 * $keyWide = true: the whole key is unusable for a while (e.g. invalid, no credits).
 * $keyWide = false: only this model is limited on this key (e.g. per-model daily quota).
 */
class KeyUnavailable extends \RuntimeException
{
    public function __construct(public string $short, public int $cooldown = 120, public bool $keyWide = false)
    {
        parent::__construct($short);
    }
}
