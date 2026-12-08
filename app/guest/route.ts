import {NextResponse} from 'next/server';
import {guestCookie} from '@/lib/guest-access';
export async function GET(request:Request){
  const response=NextResponse.redirect(new URL('/designs',request.url));
  // A browsing preference, never an identity or an authorization credential.
  response.cookies.set(guestCookie,'1',{httpOnly:true,sameSite:'lax',secure:new URL(request.url).protocol==='https:',path:'/',maxAge:86400});
  return response;
}
