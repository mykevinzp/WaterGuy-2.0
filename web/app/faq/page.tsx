import Link from "next/link";
import { Shell } from "@/components/Brand";

const CUSTOMER = [
  {
    q: "How does Water Guy work?",
    a: "Request bags of water to your gate. A supplier nearby accepts, delivers, and gives you a 6-digit PIN. You give the PIN to the supplier to confirm the handover, then pay the supplier in cash.",
  },
  {
    q: "How much does water cost?",
    a: "₦400 per bag. The minimum request is 5 bags and the maximum is 200 bags per request.",
  },
  {
    q: "Do I pay in the app?",
    a: "No. Water Guy does not take payment. Pay the supplier in cash when the water is handed over.",
  },
  {
    q: "What is the PIN for?",
    a: "The PIN confirms the bags reached you. Show it only when the supplier is at your gate. The PIN stays hidden until you tap Show PIN, and it is removed when the request ends.",
  },
  {
    q: "What if the PIN does not work?",
    a: "Each request allows 5 PIN tries. After that the PIN locks. The PIN does not change, so keep it safe until the supplier arrives. If it locks, support can reset it.",
  },
  {
    q: "What if no supplier comes in time?",
    a: "A supplier has about 5 minutes to accept your request and about 30 minutes to deliver, plus a short grace period. If the time runs out, the request is cancelled automatically.",
  },
  {
    q: "Can I cancel a request?",
    a: "Yes, until the handover. Choose a reason in the app. Cancelling after a supplier has arrived may not be possible.",
  },
  {
    q: "How do I rate a supplier?",
    a: "After delivery, confirm how many bags you received and rate the supplier from 1 to 5 stars.",
  },
  {
    q: "I can't sign in. The code didn't arrive.",
    a: "Codes are sent by email, not SMS. Check your spam folder, then wait a few minutes before asking for another code.",
  },
];

const SUPPLIER = [
  {
    q: "How do I get requests?",
    a: "Go online in the app. Open requests near you appear on your screen. Accept a request within about 5 minutes.",
  },
  {
    q: "How do I hand over the bags?",
    a: "Start the trip, mark yourself as arrived, then ask the customer for the 6-digit PIN in their app and enter it. You have 3 tries.",
  },
  {
    q: "How do I get paid?",
    a: "Collect the cash from the customer at handover. Water Guy does not take payment, so the money is yours to collect directly.",
  },
];

const PRIVACY = [
  {
    q: "What information do you collect?",
    a: "Your email (to sign in), name, phone number and delivery address. Suppliers see your street and landmark before they accept. Your house number and phone number are shown only after a supplier accepts.",
  },
  {
    q: "How long is my data kept?",
    a: "Request records are deleted after 90 days. Ratings are kept without linking them to your request.",
  },
];

export default function FaqPage() {
  return (
    <Shell showFaq={false}>
      <h1 className="wg-title">Questions and answers</h1>
      <p className="wg-lede">Quick answers about requesting, handover and payment.</p>

      <FaqGroup heading="For customers" items={CUSTOMER} />
      <FaqGroup heading="For suppliers" items={SUPPLIER} />
      <FaqGroup heading="Your information" items={PRIVACY} />

      <section className="wg-panel">
        <p className="wg-strong">Still stuck?</p>
        <p className="wg-muted">
          Email <a href="mailto:support@waterguy.example">support@waterguy.example</a>.
        </p>
        <Link href="/" className="wg-ghost wg-linkbtn">Back to start</Link>
      </section>
    </Shell>
  );
}

function FaqGroup({ heading, items }: { heading: string; items: { q: string; a: string }[] }) {
  return (
    <section className="wg-faq-group">
      <h2 className="wg-section">{heading}</h2>
      {items.map((item) => (
        <details className="wg-faq" key={item.q}>
          <summary>{item.q}</summary>
          <p className="wg-muted">{item.a}</p>
        </details>
      ))}
    </section>
  );
}
