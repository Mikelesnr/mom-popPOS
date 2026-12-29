<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Sent to a new system user with their temporary password. */
class StaffAccountCreatedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public string $name, public string $email, public string $temporaryPassword) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your Mom & Pop POS account');
    }

    public function content(): Content
    {
        $loginUrl = url('/login');
        $html = 'Hello ' . e($this->name) . ',<br><br>'
            . 'A Mom &amp; Pop POS staff account has been created for you.<br><br>'
            . 'Sign in at <a href="' . e($loginUrl) . '">' . e($loginUrl) . '</a> with:<br>'
            . 'Email: ' . e($this->email) . '<br>'
            . 'Temporary password: <strong>' . e($this->temporaryPassword) . '</strong><br><br>'
            . 'You will be asked to choose your own password when you first sign in. '
            . 'If you forget it later, use Forgot password on the sign-in page.';

        return new Content(htmlString: $html);
    }
}
