<?php

namespace Pterodactyl\BlueprintFramework\Extensions\volyxannounce;

use Illuminate\Mail\Message;
use Illuminate\Support\Facades\Mail;

/**
 * Turns announcement content (written by Gemini or edited by an admin) into
 * a branded, email-safe HTML email plus a plain-text version, and sends it.
 * Content is plain text only; every value is escaped here.
 */
class AnnouncementMail
{
    public const LOGO = 'https://volyxhost.com/logo.png';
    public const WEBSITE = 'https://volyxhost.com';
    public const BILLING = 'https://billing.volyxhost.com';
    private const BRAND = '#7C5CFF';
    private const CARD = '#14162A';

    /**
     * Clean up content from the AI or the admin form: right types, sane lengths,
     * a valid colour, an https link.
     */
    public static function normalize(array $c): array
    {
        $text = fn ($value, int $max) => mb_substr(trim(strip_tags((string) $value)), 0, $max);
        $accent = (string) ($c['accent'] ?? '');
        $url = trim((string) ($c['cta_url'] ?? ''));

        $paragraphs = [];
        foreach (array_slice((array) ($c['paragraphs'] ?? []), 0, 8) as $p) {
            if (($p = $text($p, 1200)) !== '') {
                $paragraphs[] = $p;
            }
        }
        $highlights = [];
        foreach (array_slice((array) ($c['highlights'] ?? []), 0, 4) as $h) {
            if (is_array($h) && ($title = $text($h['title'] ?? '', 60)) !== '') {
                $highlights[] = ['icon' => $text($h['icon'] ?? '✨', 8) ?: '✨', 'title' => $title, 'text' => $text($h['text'] ?? '', 220)];
            }
        }
        $info = is_array($c['info_box'] ?? null) ? $c['info_box'] : [];

        return [
            'subject' => $text($c['subject'] ?? '', 150) ?: 'News from VolyxHost',
            'preheader' => $text($c['preheader'] ?? '', 150),
            'badge' => mb_strtoupper($text($c['badge'] ?? 'Announcement', 30)) ?: 'ANNOUNCEMENT',
            'emoji' => $text($c['emoji'] ?? '📢', 8) ?: '📢',
            'accent' => preg_match('/^#[0-9a-fA-F]{6}$/', $accent) ? strtoupper($accent) : self::BRAND,
            'headline' => $text($c['headline'] ?? '', 120) ?: 'News from VolyxHost',
            'subheadline' => $text($c['subheadline'] ?? '', 200),
            'paragraphs' => $paragraphs,
            'highlights' => $highlights,
            'info_box' => ['title' => $text($info['title'] ?? '', 60), 'text' => $text($info['text'] ?? '', 500)],
            'cta_text' => $text($c['cta_text'] ?? '', 40),
            'cta_url' => filter_var($url, FILTER_VALIDATE_URL) && stripos($url, 'https://') === 0 ? $url : rtrim((string) config('app.url'), '/'),
            'closing' => $text($c['closing'] ?? '', 400),
        ];
    }

    public static function send(string $email, string $name, array $c, ?string $unsubscribeUrl): void
    {
        $html = self::html($c, $name, $unsubscribeUrl);
        $plain = self::text($c, $name, $unsubscribeUrl);

        Mail::send([], [], function (Message $message) use ($email, $name, $c, $html, $plain, $unsubscribeUrl) {
            $message->to($email, $name)->subject($c['subject']);
            $message->getSymfonyMessage()->html($html)->text($plain);
            if ($unsubscribeUrl) {
                $message->getSymfonyMessage()->getHeaders()->addTextHeader('List-Unsubscribe', '<' . $unsubscribeUrl . '>');
            }
        });
    }

    // ---------------------------------------------------------------- HTML

    private static function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }

    // Escape, then turn **bold** into <strong> and new lines into <br>.
    private static function rich(string $value, string $strong = '#FFFFFF'): string
    {
        $html = self::e($value);
        $html = preg_replace('/\*\*(.+?)\*\*/s', '<strong style="color:' . $strong . ';">$1</strong>', $html);

        return nl2br($html);
    }

    private static function rgb(string $hex): array
    {
        return [hexdec(substr($hex, 1, 2)), hexdec(substr($hex, 3, 2)), hexdec(substr($hex, 5, 2))];
    }

    // Solid colour = $hex laid over $base at $alpha (email clients handle solid colours best).
    private static function mix(string $hex, string $base, float $alpha): string
    {
        [$r1, $g1, $b1] = self::rgb($hex);
        [$r2, $g2, $b2] = self::rgb($base);

        return sprintf('#%02X%02X%02X', $r1 * $alpha + $r2 * (1 - $alpha), $g1 * $alpha + $g2 * (1 - $alpha), $b1 * $alpha + $b2 * (1 - $alpha));
    }

    // Dark text on light accents (amber, lime...), white text on dark ones.
    private static function onAccent(string $hex): string
    {
        [$r, $g, $b] = self::rgb($hex);

        return (0.299 * $r + 0.587 * $g + 0.114 * $b) > 160 ? '#111827' : '#FFFFFF';
    }

    public static function html(array $c, string $name, ?string $unsubscribeUrl): string
    {
        $accent = $c['accent'];
        $soft = self::mix($accent, self::CARD, 0.16);
        $line = self::mix($accent, self::CARD, 0.45);
        $font = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
        $panel = rtrim((string) config('app.url'), '/');
        $e = fn ($v) => self::e((string) $v);

        $paragraphs = '';
        foreach ($c['paragraphs'] as $p) {
            $paragraphs .= '<p style="margin:0 0 16px;">' . self::rich($p) . '</p>';
        }

        $highlights = '';
        foreach ($c['highlights'] as $h) {
            $highlights .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;border-collapse:separate;">'
                . '<tr><td bgcolor="#1B1E38" style="background:#1B1E38;border:1px solid #2A2E57;border-radius:12px;padding:14px 16px;">'
                . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
                . '<td width="40" valign="top" style="font-size:22px;line-height:26px;">' . $e($h['icon']) . '</td>'
                . '<td valign="top" style="font-family:' . $font . ';">'
                . '<div style="color:#FFFFFF;font-size:15px;font-weight:700;line-height:22px;">' . $e($h['title']) . '</div>'
                . ($h['text'] !== '' ? '<div style="color:#A5AAD0;font-size:14px;line-height:21px;margin-top:2px;">' . self::rich($h['text']) . '</div>' : '')
                . '</td></tr></table></td></tr></table>';
        }
        if ($highlights !== '') {
            $highlights = '<tr><td style="padding:4px 36px 10px;">' . $highlights . '</td></tr>';
        }

        $info = '';
        if ($c['info_box']['title'] !== '' || $c['info_box']['text'] !== '') {
            $info = '<tr><td style="padding:8px 36px 12px;">'
                . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;"><tr>'
                . '<td bgcolor="' . $soft . '" style="background:' . $soft . ';border-left:4px solid ' . $accent . ';border-radius:10px;padding:16px 18px;font-family:' . $font . ';">'
                . ($c['info_box']['title'] !== '' ? '<div style="color:' . $accent . ';font-size:12px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;">' . $e($c['info_box']['title']) . '</div>' : '')
                . ($c['info_box']['text'] !== '' ? '<div style="color:#E5E7EB;font-size:15px;line-height:24px;margin-top:6px;">' . self::rich($c['info_box']['text']) . '</div>' : '')
                . '</td></tr></table></td></tr>';
        }

        $cta = '';
        if ($c['cta_text'] !== '') {
            $cta = '<tr><td align="center" style="padding:14px 36px 10px;">'
                . '<table role="presentation" cellpadding="0" cellspacing="0"><tr>'
                . '<td bgcolor="' . $accent . '" style="background:' . $accent . ';border-radius:12px;">'
                . '<a href="' . $e($c['cta_url']) . '" target="_blank" style="display:inline-block;padding:15px 34px;font-family:' . $font . ';font-size:16px;font-weight:800;color:' . self::onAccent($accent) . ';text-decoration:none;border-radius:12px;">'
                . $e($c['cta_text']) . ' &rarr;</a></td></tr></table></td></tr>';
        }

        $unsubscribe = $unsubscribeUrl
            ? ' &nbsp;·&nbsp; <a href="' . $e($unsubscribeUrl) . '" style="color:#6B7099;text-decoration:underline;">Unsubscribe</a>'
            : '';

        return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">'
            . '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light">'
            . '<title>' . $e($c['subject']) . '</title></head>'
            . '<body style="margin:0;padding:0;background:#0B0C16;-webkit-text-size-adjust:100%;">'
            . '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">' . $e($c['preheader']) . '&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0B0C16" style="background:#0B0C16;"><tr><td align="center" style="padding:28px 12px;">'
            . '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">'

            // logo
            . '<tr><td align="center" style="padding:4px 0 22px;"><a href="' . self::WEBSITE . '" target="_blank">'
            . '<img src="' . self::LOGO . '" width="150" alt="VolyxHost" style="display:block;width:150px;max-width:150px;height:auto;border:0;"></a></td></tr>'

            // card
            . '<tr><td bgcolor="' . self::CARD . '" style="background:' . self::CARD . ';border:1px solid #23264A;border-radius:18px;overflow:hidden;">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
            . '<tr><td height="6" bgcolor="' . $accent . '" style="height:6px;line-height:6px;font-size:6px;background:' . $accent . ';background-image:linear-gradient(90deg,' . $accent . ',' . self::BRAND . ');">&nbsp;</td></tr>'

            // hero
            . '<tr><td align="center" style="padding:38px 36px 8px;font-family:' . $font . ';">'
            . '<div style="font-size:46px;line-height:52px;">' . $e($c['emoji']) . '</div>'
            . '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px auto 0;"><tr>'
            . '<td bgcolor="' . $soft . '" style="background:' . $soft . ';border:1px solid ' . $line . ';border-radius:999px;padding:6px 14px;color:' . $accent . ';font-size:12px;font-weight:800;letter-spacing:2px;font-family:' . $font . ';">'
            . $e($c['badge']) . '</td></tr></table>'
            . '<h1 style="margin:18px 0 8px;color:#FFFFFF;font-size:28px;line-height:36px;font-weight:800;">' . $e($c['headline']) . '</h1>'
            . ($c['subheadline'] !== '' ? '<p style="margin:0;color:#A5AAD0;font-size:16px;line-height:24px;">' . self::rich($c['subheadline']) . '</p>' : '')
            . '</td></tr>'

            // body
            . '<tr><td style="padding:26px 36px 6px;color:#D6D9F0;font-family:' . $font . ';font-size:15px;line-height:26px;">'
            . '<p style="margin:0 0 16px;">Hi <strong style="color:#FFFFFF;">' . $e($name) . '</strong>,</p>' . $paragraphs . '</td></tr>'
            . $highlights . $info . $cta

            // sign-off
            . '<tr><td style="padding:16px 36px 34px;color:#D6D9F0;font-family:' . $font . ';font-size:15px;line-height:26px;">'
            . ($c['closing'] !== '' ? '<p style="margin:0 0 14px;">' . self::rich($c['closing']) . '</p>' : '')
            . '<p style="margin:0;color:#FFFFFF;font-weight:700;">Team VolyxHost 💜</p></td></tr>'
            . '</table></td></tr>'

            // footer
            . '<tr><td align="center" style="padding:24px 20px 6px;font-family:' . $font . ';font-size:13px;line-height:20px;color:#6B7099;">'
            . '<a href="' . $e($panel) . '" style="color:#A5AAD0;text-decoration:none;font-weight:600;">Game Panel</a> &nbsp;·&nbsp; '
            . '<a href="' . self::WEBSITE . '" style="color:#A5AAD0;text-decoration:none;font-weight:600;">Website</a> &nbsp;·&nbsp; '
            . '<a href="' . self::BILLING . '" style="color:#A5AAD0;text-decoration:none;font-weight:600;">Billing</a></td></tr>'
            . '<tr><td align="center" style="padding:8px 20px 0;font-family:' . $font . ';font-size:12px;line-height:18px;color:#6B7099;">'
            . 'You are getting this because you have an account on the VolyxHost game panel.' . $unsubscribe . '<br>'
            . '&copy; ' . date('Y') . ' VolyxHost</td></tr>'
            . '</table></td></tr></table></body></html>';
    }

    // ---------------------------------------------------------------- plain text

    public static function text(array $c, string $name, ?string $unsubscribeUrl): string
    {
        $plain = fn (string $v) => str_replace('**', '', $v);
        $lines = [$c['emoji'] . ' ' . $c['headline']];
        if ($c['subheadline'] !== '') {
            $lines[] = $plain($c['subheadline']);
        }
        $lines[] = '';
        $lines[] = 'Hi ' . $name . ',';
        $lines[] = '';
        foreach ($c['paragraphs'] as $p) {
            $lines[] = $plain($p);
            $lines[] = '';
        }
        foreach ($c['highlights'] as $h) {
            $lines[] = $h['icon'] . ' ' . $h['title'] . ($h['text'] !== '' ? ' - ' . $plain($h['text']) : '');
        }
        if ($c['highlights']) {
            $lines[] = '';
        }
        if ($c['info_box']['title'] !== '' || $c['info_box']['text'] !== '') {
            $lines[] = trim(mb_strtoupper($c['info_box']['title']) . ': ' . $plain($c['info_box']['text']), ': ');
            $lines[] = '';
        }
        if ($c['cta_text'] !== '') {
            $lines[] = $c['cta_text'] . ': ' . $c['cta_url'];
            $lines[] = '';
        }
        if ($c['closing'] !== '') {
            $lines[] = $plain($c['closing']);
            $lines[] = '';
        }
        $lines[] = 'Team VolyxHost';
        $lines[] = '';
        $lines[] = '--';
        $lines[] = 'You are getting this because you have an account on the VolyxHost game panel.';
        if ($unsubscribeUrl) {
            $lines[] = 'Unsubscribe: ' . $unsubscribeUrl;
        }

        return implode("\n", $lines);
    }
}
