import Link from "next/link";

export default function Home() {
  return (
    <main>
      <h1>Water Guy</h1>
      <p>Water to your gate. Order by the bag and pay the supplier directly at handover.</p>
      <div className="card">
        <div className="row">
          <Link href="/sign-up">Create account</Link>
          <Link href="/sign-in">Sign in</Link>
        </div>
      </div>
    </main>
  );
}
