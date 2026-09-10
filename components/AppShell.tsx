import { getCurrentUser } from "@/lib/current-user";
import ShopProvider from "./ShopProvider";
import { Navigation, ShopTopbar } from "./ShopNavigation";

export default async function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  return (
    <ShopProvider user={user}>
      <div className="page-shell">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">ST</div>
            <div className="brand-copy">
              <strong>Salapang Tailors</strong>
              <span>Tailoring & order management</span>
            </div>
          </div>
          <Navigation />
          <div className="sidebar-footer">
            <div className="role-pill">
              <b>{user.name}</b>
              <span>{user.role === "customer" ? "Customer account" : `${user.role[0].toUpperCase()}${user.role.slice(1)} account`}</span>
            </div>
          </div>
        </aside>
        <main className="main">
          <ShopTopbar />
          <div className="content">{children}</div>
        </main>
      </div>
    </ShopProvider>
  );
}
