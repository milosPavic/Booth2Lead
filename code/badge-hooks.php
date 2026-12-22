<?php
declare(strict_types=1);

// These are server code, never callbacks supplied by a show or by a scanner.
// Hooks must be pure. A format check also calls beforeScan, without a lookup.
class BadgeHooks
{
    public static function forProvider(string $id): self
    {
        return match ($id) {
            'eventscribe' => new EventscribeHooks(),
            'cvent' => new CventHooks(),
            'eveos' => new EasyContactHooks(),
            default => new self(),
        };
    }

    public function beforeScan(string $scan): string
    {
        return $scan;
    }

    public function afterScan(array $record): array
    {
        return $record;
    }
}

final class EventscribeHooks extends BadgeHooks
{
    public function beforeScan(string $scan): string
    {
        // Eventscribe also provides a GUID for the booth's test profile.
        if (!preg_match('~^https?://~i', $scan) &&
            !preg_match('/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iD', $scan)) {
            throw new BadgeProblem('Scan an Eventscribe QR URL or enter the test account GUID.');
        }
        return $scan;
    }

    public function afterScan(array $record): array
    {
        $result = [];
        foreach ([
            'id'=>'LeadID', 'firstName'=>'FirstName', 'lastName'=>'LastName',
            'organizationPosition'=>'Title', 'organization'=>'Company', 'email'=>'Email',
            'phone'=>'Phone', 'address1'=>'Address', 'city'=>'City', 'stateProv'=>'StateCode',
            'postalCode'=>'ZipCode', 'countryCode'=>'CountryCode'
        ] as $from=>$to) {
            if (isset($record[$from])) $result[$to] = $record[$from];
        }
        $extra = array_filter([$record['address2'] ?? '',$record['address3'] ?? ''],
            static fn($v)=>is_string($v) && trim($v)!=='');
        if ($extra) $result['Address2'] = implode(', ', $extra);
        return $result;
    }
}

final class CventHooks extends BadgeHooks
{
    public function beforeScan(string $scan): string
    {
        if ($scan==='.' || $scan==='..') throw new BadgeProblem('Check the attendee reference ID.');
        return $scan;
    }

    public function afterScan(array $record): array
    {
        // Use the business address only. Custom fields and home details stay out of Leads.
        $work = is_array($record['workAddress'] ?? null) ? $record['workAddress'] : [];
        return [
            'LeadID'=>$record['referenceId'] ?? '', 'FirstName'=>$record['firstName'] ?? '',
            'LastName'=>$record['lastName'] ?? '', 'Email'=>$record['email'] ?? '',
            'Company'=>$record['company'] ?? '', 'Title'=>$record['title'] ?? '',
            'Phone'=>$record['workPhone'] ?? $record['mobilePhone'] ?? '',
            'Address'=>$work['address1'] ?? '', 'Address2'=>$work['address2'] ?? '',
            'City'=>$work['city'] ?? '', 'ZipCode'=>$work['zip'] ?? '',
            'CountryCode'=>$work['country'] ?? '', 'StateCode'=>$work['state'] ?? ''
        ];
    }
}

final class EasyContactHooks extends BadgeHooks
{
    public function beforeScan(string $scan): string
    {
        if (mb_strlen($scan,'UTF-8')>128) throw new BadgeProblem('EasyContact codes allow up to 128 characters.');
        return $scan;
    }

    public function afterScan(array $record): array
    {
        return [
            'LeadID'=>$record['participantId'] ?? '', 'FirstName'=>$record['firstName'] ?? '',
            'LastName'=>$record['lastName'] ?? '', 'Email'=>$record['email'] ?? '',
            'Company'=>$record['companyName'] ?? '', 'Title'=>$record['jobTitle'] ?? '',
            'Phone'=>$record['phone'] ?? $record['mobile'] ?? '', 'Address'=>$record['addressLine1'] ?? '',
            'City'=>$record['city'] ?? '', 'ZipCode'=>$record['postalCode'] ?? '',
            'CountryCode'=>$record['countryCode'] ?? ''
        ];
    }
}
