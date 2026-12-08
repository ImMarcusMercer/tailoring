/** References may be copied with formatting spaces or full-width characters. */
export function paymentReferenceKey(value:string){return value.normalize('NFKC').replace(/\s/g,'').toLowerCase();}
