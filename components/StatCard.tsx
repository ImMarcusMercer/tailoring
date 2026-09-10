import { LucideIcon } from "lucide-react";
export default function StatCard({ label, value, note, icon: Icon }: { label: string; value: string; note: string; icon: LucideIcon }) {
  return <div className="glass card stat"><div className="stat-top"><span className="card-sub">{label}</span><span className="stat-icon"><Icon size={18}/></span></div><div><div className="stat-value">{value}</div><div className="stat-note">{note}</div></div></div>;
}
