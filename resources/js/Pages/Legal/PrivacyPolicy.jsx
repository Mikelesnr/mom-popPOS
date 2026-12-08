import React from 'react';
import { Head, Link } from '@inertiajs/react';

export default function PrivacyPolicy() {
    const lastUpdated = 'December 6, 2026';

    return (
        <>
            <Head title="Privacy Policy - Mom and Pop POS" />

            <div className="min-h-screen bg-neutral-950 text-neutral-200 py-16 px-6 sm:px-10">
                <div className="max-w-3xl mx-auto space-y-8">
                    <div className="border-b border-neutral-800 pb-6">
                        <Link
                            href="/"
                            className="text-sm text-emerald-400 hover:text-emerald-300 transition"
                        >
                            &larr; Back to Mom and Pop POS
                        </Link>
                        <h1 className="text-3xl sm:text-4xl font-bold text-white mt-4">
                            Privacy Policy
                        </h1>
                        <p className="text-sm text-neutral-400 mt-2">
                            Last Updated: {lastUpdated}
                        </p>
                    </div>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">1. Overview</h2>
                        <p className="text-neutral-300 leading-relaxed">
                            This Privacy Policy explains how Mom and Pop POS (&ldquo;we,&rdquo;
                            &ldquo;us,&rdquo; or &ldquo;our&rdquo;) collects, stores, and
                            protects data across{' '}
                            <span className="text-white font-medium">mompop.online</span> and its
                            progressive web application (the &ldquo;Service&rdquo;). Each business
                            account (&ldquo;Merchant&rdquo; or &ldquo;Subscriber&rdquo;) controls
                            the operational and point-of-sale data entered by its authorized staff.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            2. Information We Collect &amp; Local Storage
                        </h2>
                        <ul className="list-disc pl-5 space-y-2 text-neutral-300 leading-relaxed">
                            <li>
                                <strong className="text-white">Account &amp; Billing Data:</strong>{' '}
                                When a business registers or subscribes to the Service, we collect
                                account owner details, authentication credentials, workspace
                                settings, and subscription billing records processed via Paynow.
                            </li>
                            <li>
                                <strong className="text-white">
                                    Point-of-Sale, Inventory &amp; Shift Data:
                                </strong>{' '}
                                Orders, open or deferred table tabs, stock counts, cashup reports,
                                and operational logs recorded by Merchant staff.
                            </li>
                            <li>
                                <strong className="text-white">
                                    Offline Browser Storage &amp; Local Wi-Fi Sync:
                                </strong>{' '}
                                To keep operations running during unstable connectivity, active
                                session state and operational records are stored locally in your
                                device&rsquo;s browser (IndexedDB) and synchronized across active
                                terminals on the same local network via peer-to-peer WebRTC data
                                channels before being synced to our cloud backend using
                                deduplicated identifiers.
                            </li>
                            <li>
                                <strong className="text-white">
                                    Support &amp; Diagnostic Logs:
                                </strong>{' '}
                                Technical logs such as timestamps, browser/device metadata, and
                                error events may be collected to maintain reliability, security, and
                                customer support.
                            </li>
                        </ul>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            3. How We Use Data &amp; Google API Services Disclosure
                        </h2>
                        <p className="text-neutral-300 leading-relaxed">
                            We use collected information to authenticate sessions, synchronize
                            point-of-sale records, manage SaaS subscriptions, deliver transactional
                            notifications, and prevent abuse. We do not sell customer or merchant
                            data to third-party data brokers.
                        </p>
                        <div className="p-4 rounded-lg bg-neutral-900 border border-neutral-800 space-y-2">
                            <p className="text-sm font-semibold text-white">
                                Google API Services User Data Policy Compliance
                            </p>
                            <p className="text-sm text-neutral-300 leading-relaxed">
                                Where Mom and Pop POS uses the Google Gmail API, it does so solely
                                as an authorized transactional email transport to send system,
                                support, and account-related notifications. Mom and Pop POS does not
                                use Google API data to serve advertisements, train generalized AI
                                models, or read third-party users&rsquo; personal Gmail
                                mailboxes.
                            </p>
                            <p className="text-sm text-neutral-300 leading-relaxed">
                                Mom and Pop POS&rsquo;s use and transfer to any other app of
                                information received from Google APIs will adhere to the{' '}
                                <a
                                    href="https://developers.google.com/terms/api-services-user-data-policy"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-emerald-400 underline hover:text-emerald-300"
                                >
                                    Google API Services User Data Policy
                                </a>
                                , including the Limited Use requirements.
                            </p>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            4. Data Retention &amp; Security
                        </h2>
                        <p className="text-neutral-300 leading-relaxed">
                            Data transmitted with our servers is protected in transit using
                            HTTPS/TLS, and backend sessions and caches are isolated per tenant.
                            Because offline records are stored in local browser storage on your
                            devices, Merchants are responsible for securing physical terminals,
                            operating system accounts, and local Wi-Fi networks, and for clearing
                            local browser data on decommissioned devices.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            5. Your Rights &amp; Contact
                        </h2>
                        <p className="text-neutral-300 leading-relaxed">
                            Merchants may request account data export, correction, or account
                            deletion by contacting{' '}
                            <a
                                href="mailto:michael@michaelmwanza.site"
                                className="text-emerald-400 hover:underline"
                            >
                                michael@michaelmwanza.site
                            </a>
                            .
                        </p>
                    </section>
                </div>
            </div>
        </>
    );
}