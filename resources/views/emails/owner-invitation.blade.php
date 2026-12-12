@component('mail::message')
# Welcome to Mom & Pop POS

Hi {{ $newOwner->name }},

**{{ $invitedBy->name }}** has added you as an owner of **{{ $shop->name }}**.

## Your temporary password
{{ $tempPassword }}


You'll be asked to change it the first time you sign in. Until you do, you won't be able to access any other page — this is a one-time credential.

## How to sign in

1. Go to {{ config('app.url') }}/login
2. Enter your email: **{{ $newOwner->email }}**
3. Enter the temporary password above
4. You'll be redirected to a page where you set your own password

If you weren't expecting this, reply to this email or contact {{ $invitedBy->email }}.

@component('mail::button', ['url' => config('app.url') . '/login'])
Sign in
@endcomponent

Thanks,<br>
{{ config('app.name') }}
@endcomponent