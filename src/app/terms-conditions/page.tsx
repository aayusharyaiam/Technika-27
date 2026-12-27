import Link from "next/link";
import { BreadcrumbsSchema } from "@/components/structured-data";
import { Divider, Eyebrow } from "@/components/ornaments";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata("/terms-conditions");

export default function TermsConditionsPage() {
  return (
    <div className="inner-page legal-page">
      <BreadcrumbsSchema path="/terms-conditions" />
      <div className="shell legal-shell">
        <section className="inner-hero centered">
          <Eyebrow>The binding scroll</Eyebrow>
          <h1>
            Terms &amp;
            <br />
            <em>Conditions</em>
          </h1>
          <p>
            The rules of engagement for all wizards and witches entering the
            halls of Technika &apos;27.
          </p>
        </section>
        <article className="legal-card parchment-sheet">
          <p className="legal-updated">Last updated: December 27, 2026</p>

          <h2>1. Acceptance of Terms</h2>
          <p>
            By accessing or using the official Technika ’27 website, registering for the festival, or participating in any of its events and activities, you agree to abide by these Terms and Conditions. If you do not agree with these terms, please refrain from using the website or participating in the festival.
          </p>

          <h2>2. Festival Participation &amp; Eligibility</h2>
          <p>
            Participation in Technika ’27 events, competitions, and activities is subject to the specific rules and guidelines established by the organizing committee.
          </p>
          <ul style={{ listStyleType: "disc", marginLeft: "20px", marginBottom: "16px" }}>
            <li>Students of BIT Mesra – Patna Campus and other eligible participating institutions may participate in events as per the respective event guidelines.</li>
            <li>Non-college students are not permitted to participate in festival events, except for Hackathon and designated Cultural Events, where participation will be allowed subject to the respective eligibility criteria.</li>
            <li>All participants must follow the instructions of event coordinators and maintain discipline throughout the festival.</li>
            <li>The organizing committee reserves the right to verify participant identity and institutional affiliation.</li>
          </ul>

          <h2>3. Registration &amp; Accounts</h2>
          <p>
            Participants must provide accurate, complete, and valid information during registration. Users are responsible for maintaining the confidentiality of their account credentials and all activities conducted through their accounts.
          </p>
          <p>
            The organizing committee reserves the right to suspend, restrict, or terminate accounts found providing misleading information, engaging in fraudulent activities, or violating these Terms and Conditions.
          </p>

          <h2>4. Code of Conduct</h2>
          <p>
            All participants, attendees, organizers, and visitors are expected to maintain respectful and professional conduct throughout the festival.
          </p>
          <p>
            Harassment, discrimination, bullying, inappropriate behavior, property damage, or any form of misconduct will not be tolerated.
          </p>
          <p>
            The organizing committee reserves the right to disqualify or remove any individual violating the Code of Conduct from the premises or festival activities. Such removal may be carried out without any entitlement to a refund.
          </p>

          <h2>5. Intellectual Property</h2>
          <p>
            All content available on the official Technika ’27 website, including text, graphics, logos, photographs, designs, and other materials, belongs to Technika ’27, BIT Mesra – Patna Campus, or their respective owners.
          </p>
          <p>
            Unauthorized reproduction, distribution, modification, or commercial use of such content without prior written permission is prohibited.
          </p>

          <h2>6. Photography &amp; Media Consent</h2>
          <p>
            By participating in or attending Technika ’27, you acknowledge that photographs, videos, and audio recordings may be captured during the festival.
          </p>
          <p>
            The organizing committee may use such media for promotional activities, social media publications, publicity, and official event documentation.
          </p>
          <p>
            Individuals with concerns regarding the use of their photographs or recordings may contact the organizing committee.
          </p>

          <h2>7. Liability &amp; Disclaimer</h2>
          <p>
            Technika ’27 and BIT Mesra – Patna Campus shall not be held responsible for personal injury, loss, theft, or damage to personal belongings during the festival, except where liability cannot be excluded under applicable law.
          </p>
          <p>
            Participants and attendees are expected to exercise reasonable care and participate in activities at their own responsibility.
          </p>
          <p>
            The organizing committee does not guarantee that all information published on the website will remain error-free or uninterrupted and reserves the right to make necessary corrections or updates.
          </p>

          <h2>8. Payments, Registration &amp; Refunds</h2>
          <p>
            All payments made towards registrations, passes, or other paid festival activities must be completed through the officially designated payment channels.
          </p>
          <ul style={{ listStyleType: "disc", marginLeft: "20px", marginBottom: "16px" }}>
            <li>Successful registrations are non-refundable.</li>
            <li>Duplicate transactions, failed payment debits, or other genuine payment-related issues will be reviewed in accordance with the official Cancellation &amp; Refund Policy.</li>
            <li>Participants are advised to retain their payment receipts and transaction references for future correspondence.</li>
            <li>The organizing committee reserves the right to cancel registrations obtained through fraudulent or unauthorized means.</li>
          </ul>
          <p>
            For further information, please refer to the official{" "}
            <Link href="/cancellation-refund-policy">Cancellation &amp; Refund Policy</Link>.
          </p>

          <h2>9. Prizes &amp; Rewards</h2>
          <p>
            The prize pool for Technika ’27 may consist of cash prizes, goodies, vouchers, merchandise, or other rewards, depending on the event and its respective sponsorship arrangements.
          </p>
          <ul style={{ listStyleType: "disc", marginLeft: "20px", marginBottom: "16px" }}>
            <li>Prize distribution will be governed by the rules and eligibility criteria of the respective event.</li>
            <li>Cash prizes and goodies will be awarded to eligible winners as announced by the organizing committee.</li>
            <li>The nature, value, and distribution of prizes may vary across events.</li>
            <li>The organizing committee reserves the right to modify prize structures or substitute rewards, where necessary, subject to applicable commitments and announcements.</li>
          </ul>

          <h2>10. Changes to Terms &amp; Conditions</h2>
          <p>
            The organizing committee reserves the right to modify, update, or revise these Terms and Conditions at any time without prior individual notification.
          </p>
          <p>
            Any modifications will be published on the official website along with the updated revision date. Continued use of the website or participation in the festival after such changes constitutes acceptance of the revised terms.
          </p>

          <h2>11. Governing Law &amp; Jurisdiction</h2>
          <p>
            These Terms and Conditions shall be governed by and interpreted in accordance with the laws of India.
          </p>
          <p>
            Any disputes arising in connection with these Terms and Conditions or participation in Technika ’27 shall be subject to the jurisdiction of the competent courts in Bihar, India.
          </p>

          <Divider />
          <p className="legal-contact">
            Questions about these terms?{" "}
            <Link href="/contact">Send an owl to the Technika team.</Link>
          </p>
        </article>
      </div>
    </div>
  );
}
