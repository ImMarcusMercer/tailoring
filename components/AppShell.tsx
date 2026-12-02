import { getCurrentUser } from "@/lib/current-user";
import ShopProvider from "./ShopProvider";
import { Navigation, ShopTopbar, SidebarAccount } from "./ShopNavigation";
import { AccountPreferences } from "./AccountSettings";
import Assistant from "./Assistant";

export default async function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  return (
    <ShopProvider user={user}>
      <AccountPreferences>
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
            <SidebarAccount />
          </div>
        </aside>
        <main className="main">
          <ShopTopbar />
          <div className="content">{children}</div>
        </main>
      </div>
      <Assistant />
      </AccountPreferences>
    </ShopProvider>
  );
}
