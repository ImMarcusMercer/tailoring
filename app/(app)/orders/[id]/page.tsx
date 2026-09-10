import { OrderDetails } from "@/components/OrderPages";
import { requireSection } from "@/lib/authz";
export default async function Page({params}:{params:Promise<{id:string}>}){
  await requireSection("orders");
  const {id}=await params;
  return <OrderDetails id={id}/>;
}
