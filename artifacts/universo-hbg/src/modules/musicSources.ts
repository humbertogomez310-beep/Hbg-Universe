export type VIBRASource="audius"|"jamendo";
export interface VIBRASourceTrack{id:string;source:VIBRASource;title:string;artist:string;duration:number;streamUrl:string;artworkUrl?:string;externalUrl?:string;licenseUrl?:string;}
type Fetcher=typeof fetch;
const textValue=(v:unknown,f:string)=>typeof v==="string"&&v.trim()?v.trim():f;
const durationValue=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?Math.max(0,v):0;
export async function searchAudiusTracks(query:string,fetcher:Fetcher=fetch):Promise<VIBRASourceTrack[]>{
 const q=query.trim();if(!q)return [];const url=new URL("https://api.audius.co/v1/tracks/search");url.searchParams.set("query",q);url.searchParams.set("limit","12");
 const res=await fetcher(url.toString(),{headers:{Accept:"application/json"}});if(!res.ok)throw new Error(`Audius no disponible (HTTP ${res.status}).`);
 const p:unknown=await res.json(),data=p&&typeof p==="object"&&"data"in p?(p as {data?:unknown}).data:null;if(!Array.isArray(data))throw new Error("Audius devolvió una respuesta de catálogo no válida.");
 return data.flatMap((e):VIBRASourceTrack[]=>{if(!e||typeof e!=="object")return [];const t=e as Record<string,unknown>,u=t.user&&typeof t.user==="object"?t.user as Record<string,unknown>:{},a=t.artwork&&typeof t.artwork==="object"?t.artwork as Record<string,unknown>:{},id=textValue(t.id,"");if(!id)return [];
 return [{id,source:"audius",title:textValue(t.title,"Pista Audius"),artist:textValue(u.name,"Artista Audius"),duration:durationValue(t.duration),streamUrl:`https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream`,artworkUrl:textValue(a["150x150"],"")||undefined,externalUrl:textValue(t.permalink,"")||undefined}];});
}
export async function searchJamendoTracks(query:string,clientId:string,fetcher:Fetcher=fetch):Promise<VIBRASourceTrack[]>{
 const q=query.trim(),idClient=clientId.trim();if(!q)return [];if(!idClient)throw new Error("Jamendo requiere un client_id de lectura configurado en VIBRA.");
 const url=new URL("https://api.jamendo.com/v3.0/tracks/");url.searchParams.set("client_id",idClient);url.searchParams.set("format","json");url.searchParams.set("namesearch",q);url.searchParams.set("limit","12");url.searchParams.set("audioformat","mp32");
 const res=await fetcher(url.toString(),{headers:{Accept:"application/json"}});if(!res.ok)throw new Error(`Jamendo no disponible (HTTP ${res.status}).`);
 const p:unknown=await res.json(),data=p&&typeof p==="object"&&"results"in p?(p as {results?:unknown}).results:null;if(!Array.isArray(data))throw new Error("Jamendo devolvió una respuesta de catálogo no válida.");
 return data.flatMap((e):VIBRASourceTrack[]=>{if(!e||typeof e!=="object")return [];const t=e as Record<string,unknown>,id=textValue(t.id,""),audio=textValue(t.audio,"");if(!id||!audio)return [];
 return [{id,source:"jamendo",title:textValue(t.name,"Pista Jamendo"),artist:textValue(t.artist_name,"Artista Jamendo"),duration:durationValue(t.duration),streamUrl:audio,artworkUrl:textValue(t.image,"")||undefined,externalUrl:textValue(t.shareurl,"")||undefined,licenseUrl:textValue(t.license_ccurl,"")||undefined}];});
}
