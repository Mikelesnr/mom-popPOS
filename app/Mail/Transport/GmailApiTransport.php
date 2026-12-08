<?php

namespace App\Mail\Transport;

use Google\Client as GoogleClient;
use Google\Service\Gmail;
use Google\Service\Gmail\Message;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\MessageConverter;

class GmailApiTransport extends AbstractTransport
{
    public function __construct(
        protected GoogleClient $client,
    ) {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        // 1. Convert the Symfony Email object to a full MIME string
        $email = MessageConverter::toEmail($message->getOriginalMessage());
        $raw = $email->toString();

        // 2. Gmail API requires base64url encoding
        $encoded = rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');

        // 3. Build and send the Gmail message
        $gmailMessage = new Message();
        $gmailMessage->setRaw($encoded);

        $service = new Gmail($this->client);
        $service->users_messages->send('me', $gmailMessage);
    }

    public function __toString(): string
    {
        return 'gmail-api';
    }
}
