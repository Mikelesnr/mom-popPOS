<?php

namespace App\Mail;

use App\Models\Shop;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OwnerInvitationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $newOwner,
        public Shop $shop,
        public string $tempPassword,
        public User $invitedBy,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "You've been added as an owner of {$this->shop->name}",
        );
    }

    public function content(): Content
    {
        return new Content(
            markdown: 'emails.owner-invitation',
        );
    }
}
