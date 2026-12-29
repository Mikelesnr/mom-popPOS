<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Payment reminder sent by an accountant to a shop owner. */
class PaymentReminderMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public string $shopName, public string $body) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "Mom & Pop POS: payment reminder for {$this->shopName}");
    }

    public function content(): Content
    {
        return new Content(htmlString: nl2br(e($this->body)));
    }
}
