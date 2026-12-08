import {safeNextPath} from './safe-redirect';

export const guestCookie='salapang-guest-view';
export function signInFor(next:string){return `/auth?next=${encodeURIComponent(safeNextPath(next,'/designs'))}`;}
export function isPublicBrowsePath(path:string){
  return path==='/'||path==='/designs'||path==='/guest'||path==='/api/catalog'
    ||path.startsWith('/auth')||path==='/forbidden'
    ||path.startsWith('/api/assets/')||path.startsWith('/api/studio/assets/');
}
