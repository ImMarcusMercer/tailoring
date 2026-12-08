import { getCurrentUser } from "@/lib/current-user";
import BrandLogo from "./BrandLogo";
import ShopProvider from "./ShopProvider";
import { Navigation, ShopTopbar, SidebarAccount } from "./ShopNavigation";
import { AccountPreferences } from "./AccountSettings";
import Assistant from "./Assistant";
import Link from 'next/link';
import {signInFor} from '@/lib/guest-access';
import StudioMembershipProvider from './StudioMembership';

export default async function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser({allowGuest:true});
  return (
    <ShopProvider user={user}>
      <StudioMembershipProvider>
      <AccountPreferences>
      <div className="page-shell">
        <aside className="sidebar">
          <div className="brand">
            <BrandLogo />
            <div className="brand-copy">
              <strong>Quijada Tailors</strong>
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
          <div className="content">{user.guest&&<section className="glass card guest-banner"><div><strong>Explore as a guest</strong><p>Browse published designs, prices and 3D previews. Sign in to customize, save designs, place orders or write reviews.</p></div><Link className="btn btn-accent" href={signInFor('/designs/studio')}>Sign in to customize</Link></section>}{children}</div>
        </main>
      </div>
      {!user.guest && <Assistant />}
      </AccountPreferences>
      </StudioMembershipProvider>
    </ShopProvider>
  );
}
