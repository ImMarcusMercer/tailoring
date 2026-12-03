// Public UI rollback switch. Private access controls remain enforced by RLS/RPCs.
export const designStudioEnabled = process.env.NEXT_PUBLIC_DESIGN_STUDIO_ENABLED !== "false";
