import { Checkout } from "@/components/OrderPages";
export default async function Page({ searchParams }: { searchParams: Promise<{design?:string;size?:string}> }) {const p=await searchParams;return <Checkout designId={p.design || ""} selectedSize={p.size || "M"}/>;}
