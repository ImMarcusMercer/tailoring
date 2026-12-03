import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <main className="auth-shell">
      <section className="glass auth-card">
        <div className="brand-mark">ST</div>
        <h1>Access restricted</h1>
        <p>Your account does not have permission to open this area.</p>
        <Link className="btn btn-primary" href="/dashboard">
          Return to dashboard
        </Link>
      </section>
    </main>
  );
}
