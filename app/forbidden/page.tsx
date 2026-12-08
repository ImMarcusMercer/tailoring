import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";

export default function ForbiddenPage() {
  return (
    <main className="auth-shell">
      <section className="glass auth-card">
        <BrandLogo />
        <h1>Access restricted</h1>
        <p>Your account does not have permission to open this area.</p>
        <Link className="btn btn-primary" href="/dashboard">
          Return to dashboard
        </Link>
      </section>
    </main>
  );
}
