<?php

declare(strict_types=1);

require_once __DIR__.'/badge-kits.php';
require_once __DIR__.'/badge-hooks.php';
// Only fixed vendor endpoints or approved private kit mappings receive data.
final class BadgeProblem extends RuntimeException
{
}
final class BadgeAdapter
{
    public static function parse(string $id, string $input, int $seconds, int $offset = 0): array
    {
        if (strlen($input)>8192) throw new BadgeProblem('Badge input is too long.');
        $raw = trim(BadgeHooks::forProvider($id)->beforeScan(trim($input)));
        if ($raw === '' || strlen($raw) > 8192 || preg_match('/[\x00-\x1f\x7f]/', $raw)) {
            throw new BadgeProblem('Scan a valid badge on a single line.');
        }
        $parts = [];
        if ($id === 'maritz' && (!filter_var($raw, FILTER_VALIDATE_URL) || !str_starts_with(strtolower($raw), 'https://'))) {
            throw new BadgeProblem('This SWAP profile expects an HTTPS badge code.');
        }
        if ($id === 'xpress') {
            $p = explode('$', $raw);
            if (!ctype_digit(trim($p[0])) || trim($p[3] ?? '') === '') {
                throw new BadgeProblem('Expected a badge number and last name in fields 1 and 4, separated by $.');
            }
            $date = gmdate('Y-m-d H:i:s', $seconds);
            $parts = ['function' => 'GETBADGEINFO','badge' => trim($p[0]),'lastname' => trim($p[3]),'SCAN_TS_UTC' => $date,'SCAN_TS' => gmdate('Y-m-d H:i:s', $seconds - 60 * $offset)];
        }
        if ($id === 'csi') {
            $p = explode('|', $raw);
            if (count($p) < 4 || !ctype_digit(trim($p[1])) || trim($p[2]) === '' || trim($p[3]) === '') {
                throw new BadgeProblem('Expected a CompuSystems QR with badge number, first and last name separated by |.');
            }
            $initial = static function ($s) {
                preg_match('/^./us', trim($s), $m);
                return strtoupper($m[0]);
            };
            $parts = ['badge_id' => trim($p[1]),'first' => $initial($p[2]),'last' => $initial($p[3])];
        }
        if ($id === 'ats') {
            $cipher = base64_decode(preg_replace('/\s+/', '', $raw), true);
            if ($cipher === false || strlen($cipher) < 16 || strlen($cipher) % 16) {
                throw new BadgeProblem('Expected an encrypted ATS QR code.');
            }
            return ['cipher' => $cipher];
        }
        return $parts ?: ['barcode' => $raw];
    }

    private static function remote(string $url, ?array $post, array $headers = []): array
    {
        if (!function_exists('curl_init')) {
            throw new BadgeProblem('Enable PHP cURL on the server.');
        }
        $body = '';
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_CONNECTTIMEOUT_MS => 2000,CURLOPT_TIMEOUT_MS => 5000,
            CURLOPT_HTTPHEADER => ['Accept: application/json','Content-Type: application/json',...$headers],
            CURLOPT_WRITEFUNCTION => static function ($ch, $chunk) use (&$body) {
                if (strlen($body) + strlen($chunk) > 524288) {
                    return 0;
                }
                $body .= $chunk;
                return strlen($chunk);
            }
        ]);
        if ($post !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($post));
        }
        $ok = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        if (!$ok) {
            throw new BadgeProblem('No confirmed response. Check the connection and the provider portal before retrying.');
        }
        if ($code === 401 || $code === 403) {
            throw new BadgeProblem('Access denied. Check this event’s credentials and license.');
        }
        if ($code === 429) {
            throw new BadgeProblem('The provider rate limit was reached. Try later.');
        }
        if ($code < 200 || $code >= 300) {
            throw new BadgeProblem('Provider returned HTTP '.$code.'. Check this event’s settings.');
        }
        $data = json_decode($body, true);
        if (!is_array($data)) {
            throw new BadgeProblem('Unexpected provider response. Check the API version.');
        }
        return $data;
    }
    private static function headerValue(mixed $value): string
    {
        if (!is_string($value) || !preg_match('/^[\x21-\x7e]{1,4096}$/D',$value))
            throw new BadgeProblem('Invalid provider credentials or access token.');
        return $value;
    }

    private static function cvent(array $keys, string $ref, callable $send): array
    {
        $base = 'https://io.cvent.com/onsite/v1';
        foreach (['event','exhibitor'] as $name) {
            if (!is_string($keys[$name] ?? null) || in_array($keys[$name],['','.','..'],true))
                throw new BadgeProblem('Check the Cvent event and exhibitor IDs.');
        }
        $auth = $send($base.'/auth',null,[
            'apikey: '.self::headerValue($keys['apiKey'] ?? null),
            'secret: '.self::headerValue($keys['secret'] ?? null),
        ]);
        $bearer = self::headerValue($auth['accessToken'] ?? null);
        $url = $base.'/events/'.rawurlencode($keys['event']).'/exhibitors/'.rawurlencode($keys['exhibitor'])
            .'/attendees/'.rawurlencode($ref).'?includeCustomFields=false';
        $record = $send($url,null,['Authorization: Bearer '.$bearer]);
        if (($record['eventId'] ?? $keys['event'])!==$keys['event'] ||
            ($record['exhibitorId'] ?? $keys['exhibitor'])!==$keys['exhibitor'])
            throw new BadgeProblem('Unexpected event or exhibitor in the Cvent response.');
        return $record;
    }

    public static function lookup(string $id, array $keys, string $raw, int $time, ?callable $transport = null, int $offset = 0, bool $test = false): array
    {
        $parts = self::parse($id, $raw, $time, $offset);
        if ($id === 'ats') {
            // ATS AAP 2026 format. Keep the format-specific password off the display.
            $key = str_pad(substr($keys['password'], 0, 16), 16, "\0");
            $text = openssl_decrypt($parts['cipher'], 'aes-128-cbc', $key, OPENSSL_RAW_DATA, $key);
            $p = $text !== false ? explode('^', $text) : [];
            if (count($p) !== 19 || !preg_match('//u', $text)) {
                throw new BadgeProblem('Check the ATS password and 19-field layout.');
            }
            $record = ['FirstName' => $p[6],'LastName' => $p[7],'Title' => $p[8],'Company' => $p[9],'Address' => $p[10],'City' => $p[12],'StateCode' => $p[13],'ZipCode' => $p[14],'CountryCode' => $p[15],'Email' => $p[16]];
        } elseif ($id === 'cvent') {
            $record = self::cvent($keys,$parts['barcode'],$transport ?? self::remote(...));
        } elseif ($id === 'eveos') {
            $transport ??= self::remote(...);
            if ($test && $parts['barcode']!=='EVEOS-TEST-OK')
                throw new BadgeProblem('Enter EVEOS-TEST-OK for the fictional EasyContact test.');
            $record = $transport('https://backend.eveos.com/api/v1/public/easycontact/badges/lookup',
                ['barcode'=>$parts['barcode'],'testMode'=>$test],['X-Api-Key: '.self::headerValue($keys['token'] ?? null)]);
        } elseif ($id === 'eventscribe') {
            $token = self::headerValue($keys['token'] ?? null);
            $transport ??= self::remote(...);
            $url = 'https://devkit.leadretrieval.gocadmium.com/v1/devkitapi/lookup?payload='.rawurlencode($parts['barcode']);
            $record = $transport($url,null,['x-api-key: '.$token]);
        } elseif (!in_array($id,['maritz','mci','xpress','csi'],true)) {
            $record = BadgeKit::lookup($id,$keys,$parts['barcode'],$transport ?? self::remote(...));
        } else {
            $path = match ($id) {
                'maritz' => 'https://developer.swap.mge360.com/APIv1/LeadInfo',
                'mci' => 'https://pluslead.mcievents.com/api/sdk/capture',
                'xpress' => 'https://www.xpressleadpro.com/Leads/LeadsAPI/LeadsAPI_v2.php',
                'csi' => 'https://www.compusystems.com/servlet/LeadAPIRequest?type=submit',
                default => throw new BadgeProblem('Choose an available provider.')
            };
            $params = $keys + $parts;
            $post = $id === 'csi';
            $transport ??= [self::class,'remote'];
            $response = $transport($post ? $path : $path.'?'.http_build_query($params, '', '&', PHP_QUERY_RFC3986), $post ? $params : null);
            if (isset($response['Success']) && !filter_var($response['Success'], FILTER_VALIDATE_BOOLEAN)) {
                if ((int)($response['Messages'][0]['MessageID'] ?? 0) === 310) {
                    throw new BadgeProblem('The staff badge ID and activation code do not match.');
                }
                throw new BadgeProblem('Badge rejected. Check the badge and the event.');
            }
            $record = match($id) {
                'mci' => $response['profile'] ?? null,
                'maritz' => $response['LeadInfo'] ?? null,
                'xpress' => $response['Results'] ?? null,
                'csi' => $response['response']['data'][0] ?? $response
            };
            if (!is_array($record) || !$record) {
                throw new BadgeProblem('No attendee found. Check the badge, license and event.');
            }
            if ($id === 'mci') {
                $record['LeadID'] = $response['lead_id'] ?? '';
            }
        }
        $record = BadgeHooks::forProvider($id)->afterScan($record);
        $mapping = [
            'leadId' => ['LeadID','lead_id','Badge ID','Badge Number','badge_id'],
            'first' => ['FirstName','first_name','First Name','first'],
            'last' => ['LastName','last_name','Last Name','last'],
            'email' => ['Email','email','Email Address','EmailAddress'],
            'company' => ['Company','company','Company Name'],
            'title' => ['Title','title','Job Title','job_title','Job Function: (Choose One Only)'],
            'phone' => ['Phone','phone','Phone Number'],
            'address' => ['Address','address1','Address 1','address_1'],
            'address2' => ['Address2','Address 2','address2','address_2'],
            'city' => ['City','city'],
            'state' => ['StateCode','state','State/Province','State'],
            'postal' => ['ZipCode','postal','Zip/Postal Code','Zip','Mail Code','zipcode'],
            'country' => ['CountryCode','country','Country','Country Code'],
        ];
        $out = [];
        foreach ($mapping as $target => $names) {
            foreach ($names as $name) {
                $v = $record[$name] ?? '';
                if (!is_scalar($v) || trim((string)$v) === '') {
                    continue;
                }
                $v = trim((string)$v);
                if (strlen($v) <= 500 && ($target !== 'email' || filter_var($v, FILTER_VALIDATE_EMAIL))) {
                    $out[$target] = $v;
                }
                break;
            }
        }
        if (empty($out['email']) && empty($out['first']) && empty($out['last']) && empty($out['company'])) {
            throw new BadgeProblem('No usable contact returned. Check the provider profile.');
        }
        return $out;
    }
}
