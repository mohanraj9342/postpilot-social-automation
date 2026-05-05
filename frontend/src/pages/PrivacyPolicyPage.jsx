import { Link } from 'react-router-dom'

export default function PrivacyPolicyPage() {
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
          Privacy Policy
        </h1>
        <p style={{ color: '#94a3b8', marginBottom: '2rem' }}>Last updated: April 29, 2026</p>

        <div style={{ lineHeight: 1.8, color: '#cbd5e1' }}>
          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>1. Introduction</h2>
          <p>
            PostPilot ("we", "our", "us") is a social media automation platform that helps users manage
            their Instagram, Facebook, and LinkedIn accounts. This Privacy Policy explains how we collect,
            use, and protect your information when you use our service.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>2. Information We Collect</h2>
          <p>When you use PostPilot, we may collect:</p>
          <ul style={{ paddingLeft: '1.5rem' }}>
            <li><strong>Account Information:</strong> Email address and name when you register.</li>
            <li><strong>Social Media Data:</strong> When you connect your Instagram or Facebook account,
              we access your public profile information, pages, and Instagram business accounts through
              Meta's official API with your explicit permission.</li>
            <li><strong>Content Data:</strong> Posts, captions, and media you create or schedule through our platform.</li>
            <li><strong>Usage Data:</strong> How you interact with our platform (pages visited, features used).</li>
          </ul>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>3. How We Use Your Information</h2>
          <ul style={{ paddingLeft: '1.5rem' }}>
            <li>To provide and maintain our social media automation service.</li>
            <li>To schedule and publish posts on your behalf (only with your explicit approval).</li>
            <li>To process Instagram/Facebook comments and DMs for automated replies (configured by you).</li>
            <li>To generate AI-powered content suggestions.</li>
            <li>To send you notifications about your account activity.</li>
          </ul>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>4. Data Storage & Security</h2>
          <p>
            Your data is stored securely using Supabase (with row-level security policies).
            Social media access tokens are encrypted and stored in our backend database — they are
            never exposed to your browser. We use industry-standard security measures including
            JWT authentication, HTTPS encryption, and rate limiting.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>5. Third-Party Services</h2>
          <p>We integrate with the following third-party services:</p>
          <ul style={{ paddingLeft: '1.5rem' }}>
            <li><strong>Meta (Facebook/Instagram):</strong> For social media account management and posting.</li>
            <li><strong>Google Gemini AI:</strong> For AI-powered content generation.</li>
            <li><strong>Supabase:</strong> For authentication and data storage.</li>
          </ul>

          <h2 id="data-deletion" style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>6. Data Deletion</h2>
          <p>
            You can disconnect your social media accounts at any time from the Settings page.
            When you disconnect an account, we immediately delete all associated access tokens
            from our database. To request complete deletion of your PostPilot account and all
            associated data, please email us at{' '}
            <strong style={{ color: '#818cf8' }}>cgsenergyservices@gmail.com</strong>{' '}
            with the subject "Data Deletion Request". We will process your request within 30 days.
          </p>
          <p style={{ marginTop: '0.5rem' }}>
            You may also revoke PostPilot's access to your Facebook/Instagram data directly through
            your{' '}
            <a href="https://www.facebook.com/settings?tab=applications" target="_blank" rel="noreferrer"
              style={{ color: '#818cf8' }}>Facebook Settings → Apps and Websites</a>.
          </p>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>7. Your Rights</h2>
          <p>You have the right to:</p>
          <ul style={{ paddingLeft: '1.5rem' }}>
            <li>Access the data we hold about you.</li>
            <li>Request correction of inaccurate data.</li>
            <li>Request deletion of your data.</li>
            <li>Revoke social media permissions at any time.</li>
          </ul>

          <h2 style={{ color: '#f1f5f9', fontSize: '1.3rem', marginTop: '2rem' }}>8. Contact Us</h2>
          <p>
            If you have any questions about this Privacy Policy, please contact us at:<br />
            <strong style={{ color: '#818cf8' }}>support@postpilot.app</strong>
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
