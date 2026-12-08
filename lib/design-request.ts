import {z} from 'zod';
export const designRequestSchema=z.object({
 id:z.string().uuid().optional(),
 name:z.string().trim().min(2).max(120),category:z.string().trim().min(2).max(80),
 description:z.string().trim().min(5).max(1200),colors:z.string().trim().max(300).default(''),
 fabric:z.string().trim().max(120).default(''),details:z.string().trim().max(1200).default(''),
});
export type DesignBrief=z.infer<typeof designRequestSchema>;
export const briefFields=['name','category','description','colors','fabric','details'] as const;
export function sameBrief(a:DesignBrief,b:DesignBrief){return briefFields.every(key=>a[key]===b[key]);}
