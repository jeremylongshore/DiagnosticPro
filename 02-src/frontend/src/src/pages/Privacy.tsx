import Header from "@/components/Header";
import Footer from "@/components/Footer";

const Privacy = () => {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-16 max-w-4xl">
        <h1 className="text-4xl font-bold mb-2">Privacy Policy</h1>
        <p className="text-muted-foreground mb-8">Effective December 25, 2026</p>

        <div className="prose prose-lg max-w-none space-y-6">
          <section>
            <h2 className="text-2xl font-semibold mb-4">1. Information We Collect</h2>
            <p>We collect information you provide when using our diagnostic service, including:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Equipment information (make, model, year, serial number)</li>
              <li>Problem descriptions and symptoms</li>
              <li>Contact information (name, email, phone)</li>
              <li>Payment information (processed securely by Stripe)</li>
              <li>
                <strong>Sound clips</strong> stay in your browser. Recording starts only when you choose Record sound and allow microphone access. You can preview or discard a recording before using it. We receive and store the measurement summary with your submission and include it in AI analysis.</li>
              <li><strong>My garage</strong> saves equipment details and repair notes in this browser when you choose Save. Use Forget saved details to remove a profile. Loaded details are submitted with your form.</li>
              <li><strong>Optional photos</strong> you choose to attach to your submission (up to three per
                submission, JPEG/PNG/WebP, shrunk on your device before upload). Photo attachments are entirely optional; you
                can complete a purchase without ever attaching an image.
              </li>
              <li><strong>Optional documents</strong> such as a work order or estimate, as a file or a photo. We store the document and the text we read from it.</li>
              <li><strong>Your unfinished form</strong> is kept in your browser tab so a refresh does not lose it. It clears when you close the tab or finish an order.</li>
              <li><strong>Recall and code lookups</strong> run while you fill in the form, before you submit it. Our server receives the machine type, make, model, year, VIN if you entered one, and any trouble codes. That lookup does not include your name, email or description, and we do not store it.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">2. How We Use Your Information</h2>
            <p>Your information is used to:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Generate your AI diagnostic analysis</li>
              <li>Provide access to your report after payment</li>
              <li>Email you about your order: payment received, report ready, or refunded</li>
              <li>Process payments securely</li>
              <li>Measure how visitors find us with self-hosted Umami. We also save a source category with a submission and record when the server sends the report. The category can stay in your browser tab for 30 minutes. It contains no referring URL or search terms.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">3. What We Send to the AI Provider</h2>
            <p>
              OpenAI&apos;s models write your report and read your photos. After you pay, we send them
              the equipment details, serial number, problem description, location and shop quote you
              entered, plus any photos and the text of any documents you attached. We do not send the
              name, email or phone number you typed in the form. If those appear in a photo or
              document, they are sent with it, so cover anything you do not want read. If you ask us to
              read the items on a shop quote before you pay, we send them that page at that moment.
            </p>
            <p>
              Attached photos and documents are stored privately on our own server with your submission. They
              are <strong>not</strong> publicly served — there is no public URL, no listing endpoint, and
              no CDN. They are not shared with anyone except the AI provider, for the purpose above.
            </p>
            <p>
              You may delete any attached photo or document at any time before payment. After payment, they
              become part of the locked submission record and can only be removed by emailing
              privacy@diagnosticpro.io with your submission ID.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">4. Data Security</h2>
            <p>
              We implement appropriate security measures to protect your personal information.
              Payment data is processed securely through Stripe and we do not store credit card
              information. All data — including photo attachments — is stored on a self-hosted
              infrastructure (Contabo VPS) behind a Caddy reverse proxy. SQLite databases and the
              private uploads volume are never exposed to the public internet.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">5. Data Sharing</h2>
            <p>
              We do not sell, trade, or rent your personal information to third parties. We may
              share anonymized, aggregated data for analytical purposes. The only outside company that
              receives your photos and documents is the AI provider described in Section 3.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">6. Data Retention</h2>
            <p>
              We retain your diagnostic submission data for service delivery and improvement
              purposes. You may request deletion of your data at any time by contacting us.
              Photo attachments for unpaid submissions are automatically purged after 48 hours.
              Photo attachments tied to paid submissions are retained for the life of the
              submission record and removed on request. Copies in our backups are deleted later, when
              those backups expire.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">7. Third-Party Services</h2>
            <p>We use third-party services including:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Stripe for payment processing</li>
              <li>An email provider for sending order emails</li>
              <li>OpenAI for writing the report and reading photos and documents</li>
              <li>NHTSA, a US government agency, for decoding the part of a VIN that describes the model. We never send it the check digit or serial number.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">8. Your Rights</h2>
            <p>You have the right to:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Access your personal data</li>
              <li>Request correction of inaccurate data</li>
              <li>Request deletion of your data (including attached photos)</li>
              <li>Opt-out of communications</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">9. Contact Us</h2>
            <p>For privacy-related questions or requests, contact us at privacy@diagnosticpro.io</p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">10. Updates to This Policy</h2>
            <p>
              We may update this privacy policy from time to time. Changes will be posted on this
              page with an updated effective date.
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Privacy;