import React from 'react';
import { Head, Link } from '@inertiajs/react';

export default function TermsOfUse() {
    const lastUpdated = 'December 6, 2026';

    return (
        <>
            <Head title="Terms of Use - Mom and Pop POS" />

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
                            Terms of Use
                        </h1>
                        <p className="text-sm text-neutral-400 mt-2">
                            Last Updated: {lastUpdated}
                        </p>
                    </div>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            1. Acceptance of Terms
                        </h2>
                        <p className="text-neutral-300 leading-relaxed">
                            By accessing or using{' '}
                            <span className="text-white font-medium">mompop.online</span> and
                            related Mom and Pop POS services (the &ldquo;Service&rdquo;), you
                            agree to these Terms of Use. If you are using the Service on behalf of
                            a business or organization, you represent that you have authority to
                            bind that entity to these terms.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            2. Service &amp; Subscription Billing
                        </h2>
                        <p className="text-neutral-300 leading-relaxed">
                            Mom and Pop POS provides point-of-sale, inventory, reporting, and
                            local-sync software tools for businesses. Subscription fees for using
                            the Service are billed to the Merchant through supported payment
                            channels (including Paynow), and access to subscription features may be
                            suspended or restricted if billing fails or remains overdue.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            3. Merchant Responsibilities &amp; Offline Operations
                        </h2>
                        <ul className="list-disc pl-5 space-y-2 text-neutral-300 leading-relaxed">
                            <li>
                                You are responsible for staff permissions, manager overrides,
                                shift audits, tax/pricing accuracy, and the integrity of
                                business records entered into the Service.
                            </li>
                            <li>
                                While the Service supports offline operation and local network
                                synchronization, peer-to-peer and background syncing depend on
                                compatible browsers, active local network conditions, and eventual
                                internet connectivity for cloud backups and updates.
                            </li>
                            <li>
                                You must not use the Service for unlawful transactions, malware,
                                unauthorized scraping, or attempts to bypass tenant isolation or
                                security controls.
                            </li>
                        </ul>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            4. Intellectual Property
                        </h2>
                        <p className="text-neutral-300 leading-relaxed">
                            All software code, UI components, workflows, branding, and
                            documentation associated with Mom and Pop POS remain the property of
                            Mom and Pop POS and its licensors. Merchants retain ownership of their
                            underlying business and catalog data.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            5. Disclaimers &amp; Limitation of Liability
                        </h2>
                        <p className="text-neutral-300 leading-relaxed">
                            The Service is provided on an &ldquo;as is&rdquo; and &ldquo;as
                            available&rdquo; basis. To the maximum extent permitted by law, Mom and
                            Pop POS is not liable for indirect, incidental, special, or
                            consequential damages, including lost profits, revenue, or data loss
                            resulting from network outages, hardware/printer faults, local browser
                            storage clearing, or service interruptions.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">
                            6. Governing Law &amp; Changes
                        </h2>
                        <p className="text-neutral-300 leading-relaxed">
                            These Terms of Use are governed by the laws of the Republic of
                            Zimbabwe. We may update these terms periodically, with the revised
                            effective date shown at the top of this page.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-semibold text-white">7. Contact</h2>
                        <p className="text-neutral-300 leading-relaxed">
                            For questions or support regarding Mom and Pop POS, contact{' '}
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