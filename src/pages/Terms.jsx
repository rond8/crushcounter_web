import { Link } from 'react-router-dom'

const CONTACT_EMAIL = 'rondosio8@gmail.com'
const EFFECTIVE_DATE = '2026-12-03'

function Section({ title, children }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-xl text-ink">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted">{children}</div>
    </section>
  )
}

export default function Terms() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 px-6 py-10">
      <section className="space-y-2 text-center">
        <h1 className="font-display text-3xl md:text-4xl">Terms of Service</h1>
        <p className="text-sm text-muted">Effective {EFFECTIVE_DATE}</p>
      </section>

      <div className="card space-y-6 p-6">
        <p className="text-sm leading-relaxed text-muted">
          These Terms of Service govern your use of Crush Counter and the Reward Diamonds
          loyalty program operated by Ron David M. Osio (the “Service Provider”). By using
          the Application or requesting a cash-out, you agree to these Terms.
        </p>

        <Section title="1. Reward Diamonds are not paid currency">
          <p>
            Reward Diamonds are loyalty points. They are not money, stored value, a
            cryptocurrency, or a purchased in-app currency. Reward Diamonds:
          </p>
          <ul className="list-inside list-disc space-y-1">
            <li>cannot be purchased with real money or any paid in-app currency;</li>
            <li>cannot be transferred, traded, gifted, or sold between users;</li>
            <li>cannot be used in chance-based or gacha mechanics;</li>
            <li>have no standalone cash value until a cash-out request is approved; and</li>
            <li>may be adjusted if a reward was credited in error or through fraud.</li>
          </ul>
          <p>
            Reward Diamonds are kept separate from coins, gems, premium purchases, and any
            other paid balance in the Application.
          </p>
        </Section>

        <Section title="2. Earning Reward Diamonds">
          <p>Reward Diamonds may be earned only through server-verified activities:</p>
          <ul className="list-inside list-disc space-y-1">
            <li>the deterministic 7-day daily check-in (fixed rewards, no random prizes), available after 3 minutes in the app that day.</li>
          </ul>
          <p>
            Watching ads does not earn Reward Diamonds. Using duplicate or automated accounts to
            collect Diamonds may result in account restrictions.
          </p>
        </Section>

        <Section title="3. Cash-out eligibility">
          <p>
            You must be at least 18 years old to request a cash-out, and you must have a
            valid Maya account in your own name. By submitting a
            request you confirm that you meet these requirements and that the account details
            you provide are accurate.
          </p>
          <p>
            The fixed conversion rate is 1,000 Reward Diamonds = ₱10.00. The minimum cash-out
            is 5,000 Reward Diamonds (₱50.00), requested in whole 1,000-Diamond blocks. One
            cash-out request may be open at a time. Cash-outs are limited to a monthly budget
            set by the Service Provider. When it is used up, new requests are declined and your
            Diamonds stay in your wallet.
          </p>
        </Section>

        <Section title="4. Processing and payment">
          <p>
            Cash-out requests are reviewed manually and may take 3–7 business days to process,
            excluding weekends and Philippine holidays. Requests may be placed in a pending,
            processing, completed, or rejected state. If a request is rejected, the reason will
            be shown in your payout history and the deducted Reward Diamonds will be returned
            to your wallet.
          </p>
          <p>
            You are responsible for any fees charged by your payment provider and for any
            taxes that apply to you. Incorrect account details can delay or prevent payment.
          </p>
        </Section>

        <Section title="5. Fraud, abuse, and forfeiture">
          <p>
            The Service Provider may reject or reverse a cash-out, withhold Reward Diamonds,
            or suspend an account if it reasonably believes a reward was obtained through
            fraud, automated activity, emulator farms, duplicate accounts, invalid ad
            traffic, or a violation of these Terms. Reward Diamonds obtained through error or
            abuse do not create an enforceable payment obligation.
          </p>
        </Section>

        <Section title="6. Changes and termination">
          <p>
            The Service Provider may modify, suspend, or end the Reward Diamonds program,
            adjust earning rules, or update these Terms at any time. Material changes will be
            posted in the Application. If the program ends, valid pending cash-out requests
            will be handled under the rules that applied when they were submitted.
          </p>
        </Section>

        <Section title="7. Privacy">
          <p>
            Account names and payout account numbers are used to process cash-outs and are
            visible only to you and authorized administrators, except where disclosure is
            required by law. See the{' '}
            <Link to="/privacy" className="text-heart-purple hover:underline">
              Privacy Policy
            </Link>{' '}
            for more information.
          </p>
        </Section>

        <Section title="8. Contact">
          <p>
            Questions about Reward Diamonds or these Terms can be sent to{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-heart-purple hover:underline">
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </Section>
      </div>
    </div>
  )
}
