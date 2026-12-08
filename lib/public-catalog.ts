import {z} from 'zod';
import {designSchema,emptyState,type ShopDesign,type ShopState} from './shop';

// Public HTTP data deliberately excludes profiles, orders and editable originals.
export function publicDesign(design:ShopDesign){
  const snapshot=design.studio_snapshot;
  return designSchema.parse({
    id:design.id,name:design.name,category:design.category,description:design.description,
    base_price:design.base_price,fabric:design.fabric,available_sizes:design.available_sizes,
    front_asset_path:design.front_asset_path,back_asset_path:design.back_asset_path,
    model_asset_path:design.model_asset_path,is_published:true,
    catalog_pose:design.catalog_pose,
    studio_snapshot:snapshot?{draftId:'',revision:snapshot.revision,templateVersion:snapshot.templateVersion,
      category:snapshot.category,dressStyle:snapshot.dressStyle,atlasUrl:snapshot.atlasUrl,variantAtlases:snapshot.variantAtlases}:null,
  });
}
const reviewSchema=z.object({id:z.string(),design_id:z.string(),rating:z.number().min(1).max(5),comment:z.string().max(2000)});
export function publicCatalogState(input:unknown):ShopState{
  const data=z.object({designs:z.array(designSchema),reviews:z.array(reviewSchema).default([])}).parse(input);
  const state=emptyState();state.designs=data.designs.filter(d=>d.is_published).map(publicDesign);
  const published=new Set(state.designs.map(d=>d.id));
  state.design_reviews=data.reviews.filter(r=>published.has(r.design_id)).map(r=>({...r,author_id:'',is_visible:true,created_at:''}));
  return state;
}
