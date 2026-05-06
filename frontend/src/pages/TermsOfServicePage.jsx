import { Link } from 'react-router-dom'

export default function TermsOfServicePage() {
  return (
    <div style={{
      minHeight: '100vh',
      background: '#0f172a',
      color: '#e2e8f0',
      padding: '3rem 1.5rem',
      fontFamily: "'Inter', 'Segoe UI', sans-serif"
    }}>
      <div style={{ maxWidth: '800px', margin: '0 auto' }}>
        <Link to="/login" style={{ color: '#818cf8', textDecoration: 'none', fontSize: '0.9rem' }}>
          ← Back to PostPilot
        </Link>

        <h1 style={{ fontSize: '2rem', fontWeight: 700, marginTop: '1.5rem', color: '#f1f5f9' }}>
          Terms of Service
        </h1>
        <p style={{ color: '#94a3b8', marginBottom: '2rem' }}>Last updated: May 6, 2026</p>

        <div style={{ lineHeight: 1.8, color: '#cbd5e1' }}>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>1. Acceptance of Terms</h2>
          <p>
            By accessing or using PostPilot ("the Service"), you agree to be bound by these Terms of Service.
            If you do not agree to these terms, please do not use the Service.
            PostPilot is a social media automation platform that allows users to schedule and publish content
            to their connected Instagram, Facebook, and LinkedIn accounts.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>2. Use of the Service</h2>
          <p>You agree to use PostPilot only for lawful purposes. You must not:</p>
          <ul style={{ paddingLeft: '1.5rem' }}>
            <li>Violate any applicable local, national, or international laws or regulations.</li>
            <li>Post content that is unlawful, harmful, threatening, abusive, defamatory, or otherwise objectionable.</li>
            <li>Spam, harass, or send unsolicited messages to other users or third parties.</li>
            <li>Use the Service to violate Meta's (Facebook/Instagram) Terms of Service or Community Standards.</li>
            <li>Attempt to gain unauthorized access to any part of the Service or its related systems.</li>
            <li>Use automated scripts to access the Service in ways that may damage or overburden it.</li>
          </ul>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>3. Account Registration</h2>
          <p>
            To use PostPilot, you must create an account and provide accurate, complete information.
            You are responsible for maintaining the security of your account and password.
            You agree to notify us immediately at <strong style={{ color: '#818cf8' }}>cgsenergyservices@gmail.com</strong> if
            you suspect any unauthorized use of your account.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>4. Social Media Account Connection</h2>
          <p>
            PostPilot allows you to connect your Instagram and Facebook accounts via Meta's official Graph API.
            By connecting your accounts, you authorize PostPilot to:
          </p>
          <ul style={{ paddingLeft: '1.5rem' }}>
            <li>Read your connected Instagram/Facebook business profile information.</li>
            <li>Schedule and publish posts and reels to your connected accounts on your behalf.</li>
            <li>Access engagement data for analytics purposes.</li>
          </ul>
          <p style={{ marginTop: '0.75rem' }}>
            You can revoke this access at any time from the Settings page within PostPilot,
            or directly from your <a href="https://www.facebook.com/settings?tab=applications"
              target="_blank" rel="noreferrer" style={{ color: '#818cf8' }}>
              Facebook Settings → Apps and Websites</a>.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>5. Content Ownership</h2>
          <p>
            You retain full ownership of all content you create and publish through PostPilot.
            By using the Service, you grant PostPilot a limited, non-exclusive license to store, process,
            and transmit your content solely for the purpose of providing the Service to you.
            We will never sell your content or use it for advertising purposes.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>6. AI-Generated Content</h2>
          <p>
            PostPilot uses Google Gemini AI to help generate social media content suggestions.
            AI-generated content is provided as a creative starting point only. You are solely responsible
            for reviewing, editing, and approving all content before it is published to your social media accounts.
            PostPilot makes no warranty about the accuracy, appropriateness, or originality of AI-generated content.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>7. Prohibited Conduct</h2>
          <p>You must not use PostPilot to publish content that:</p>
          <ul style={{ paddingLeft: '1.5rem' }}>
            <li>Infringes any copyright, trademark, or other intellectual property right.</li>
            <li>Contains hate speech, discrimination, or content targeting individuals based on race, gender, religion, or other characteristics.</li>
            <li>Promotes illegal activities or violates any platform's community guidelines.</li>
            <li>Contains spam, phishing links, or misleading information.</li>
          </ul>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>8. Disclaimer of Warranties</h2>
          <p>
            PostPilot is provided on an "as is" and "as available" basis without any warranties of any kind,
            either express or implied. We do not warrant that the Service will be uninterrupted, error-free,
            or that content will be published at the exact scheduled time (delays may occur due to third-party
            API limitations from Meta or LinkedIn).
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>9. Limitation of Liability</h2>
          <p>
            To the maximum extent permitted by law, PostPilot shall not be liable for any indirect, incidental,
            special, consequential, or punitive damages, including loss of revenue, data, or business opportunities,
            arising from your use of the Service or any content published through it.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>10. Termination</h2>
          <p>
            We reserve the right to suspend or terminate your account if you violate these Terms of Service.
            You may delete your account at any time by contacting us at{' '}
            <strong style={{ color: '#818cf8' }}>cgsenergyservices@gmail.com</strong>.
            Upon termination, all your data will be deleted in accordance with our{' '}
            <Link to="/privacy" style={{ color: '#818cf8' }}>Privacy Policy</Link>.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>11. Changes to Terms</h2>
          <p>
            We may update these Terms of Service from time to time. We will notify users of significant
            changes by updating the "Last updated" date at the top of this page.
            Continued use of the Service after changes constitutes acceptance of the new terms.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>12. Contact Us</h2>
          <p>
            If you have any questions about these Terms of Service, please contact us at:<br />
            <strong style={{ color: '#818cf8' }}>cgsenergyservices@gmail.com</strong>
          </p>

          <hr style={{ border: 'none', borderTop: '1px solid #334155', margin: '2rem 0' }} />
          <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
            © 2026 PostPilot. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  )
}
