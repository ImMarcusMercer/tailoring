import { redirect } from "next/navigation";
import {getCurrentUser} from '@/lib/current-user';

export default async function Home() {
  const user=await getCurrentUser({allowGuest:true});
  redirect(user.guest?'/designs':'/dashboard');
}
