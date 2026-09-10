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
            <div className="brand-mark">A</div>
            <div className="brand-copy">
              <strong>AtelierOS</strong>
              <span>Tailoring management</span>
            </div>
          </div>
          <Navigation />
          <div className="sidebar-footer">
            <div className="role-pill">
              <b>{user.name}</b>
              <span>
                {user.role.toUpperCase()} {user.demo ? " · Browser demo" : ` · ${user.aal.toUpperCase()}`}
              </span>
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
