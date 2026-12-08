import { Designs } from "@/components/DesignPages";
import {getCurrentUser} from '@/lib/current-user';
export default async function Page() { await getCurrentUser({allowGuest:true}); return <Designs />; }
