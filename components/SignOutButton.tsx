"use client";
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase/client';

export default function SignOutButton({disabled=false}:{disabled?:boolean}){
  const router=useRouter();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  return <div>
    <button className="btn btn-ghost" disabled={disabled||busy} onClick={async()=>{
      setBusy(true);setError('');
      try{
        const sb=createClient();
        if(!sb)throw new Error('Sign out is temporarily unavailable. Please refresh and try again.');
        const {error}=await sb.auth.signOut({scope:'local'});
        if(error)throw new Error('We could not sign you out. Please try again.');
        router.replace('/auth');router.refresh();
      }catch(error){setError(error instanceof Error?error.message:'We could not sign you out. Please try again.');}
      finally{setBusy(false);}
    }}>{busy?'Signing out…':'Sign out'}</button>
    {error&&<p className="field-error" role="alert">{error}</p>}
  </div>;
}
