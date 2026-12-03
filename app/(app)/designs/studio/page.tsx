import {requireSection} from "@/lib/authz";
import DesignStudio from "@/components/DesignStudio";
import {designStudioEnabled} from "@/lib/studio-flags";
export default async function Page(){await requireSection("designs");return designStudioEnabled?<DesignStudio/>:<p>Design Studio is temporarily unavailable. Existing catalog and orders remain available.</p>;}
