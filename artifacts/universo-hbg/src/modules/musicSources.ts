export type VIBRASource="audius"|"jamendo";
export interface VIBRASourceTrack{id:string;source:VIBRASource;title:string;artist:string;duration:number;streamUrl:string;artworkUrl?:string;externalUrl?:string;licenseUrl?:string;}
type Fetcher=typeof fetch;
const textValue=(v:unknown,f:string)=>typeof v==="string"&&v.trim()?v.trim():f;
const durationValue=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?Math.max(0,v):0;
export async function searchAudiusTracks(query:string,fetcher:Fetcher=fetch):Promise<VIBRASourceTrack[]>{
 const q=query.trim();if(!q)return [];const url=new URL("https://api.audius.co/v1/tracks/search");url.searchParams.set("query",q);url.searchParams.set("limit","12");
 const res=await fetcher(url.toString(),{headers:{Accept:"application/json"}});if(!res.ok)throw new Error(`Audius no disponible (HTTP ${res.status}).`);
 const p:unknown=await res.json(),data=p&&typeof p==="object"&&"data"in p?(p as {data?:unknown}).data:null;if(!Array.isArray(data))throw new Error("Audius devolvió una respuesta de catálogo no válida.");
 return data.flatMap((e):VIBRASourceTrack[]=>{if(!e||typeof e!=="object")return [];const t=e as Record<string,unknown>,u=t.user&&typeof t.user==="object"?t.user as Record<string,unknown>:{},a=t.artwork&&typeof t.artwork==="object"?t.artwork as Record<string,unknown>:{},id=textValue(t.id,""),streamable=t.is_streamable??t.isStreamable??t.streamable,streamGated=t.is_stream_gated??t.isStreamGated;if(!id||streamable===false||streamable==="false"||streamGated===true||streamGated==="true")return [];
 return [{id,source:"audius",title:textValue(t.title,"Pista Audius"),artist:textValue(u.name,"Artista Audius"),duration:durationValue(t.duration),streamUrl:`https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream`,artworkUrl:textValue(a["150x150"],"")||undefined,externalUrl:textValue(t.permalink,"")||undefined}];});
}
export async function searchJamendoTracks(query:string,clientId:string,fetcher:Fetcher=fetch):Promise<VIBRASourceTrack[]>{
 const q=query.trim(),idClient=clientId.trim();if(!q)return [];if(!idClient)throw new Error("Jamendo requiere un client_id de lectura configurado en VIBRA.");
 const url=new URL("https://api.jamendo.com/v3.0/tracks/");url.searchParams.set("client_id",idClient);url.searchParams.set("format","json");url.searchParams.set("search",normalizeMusicDiscoveryQuery(q));url.searchParams.set("limit","12");url.searchParams.set("audioformat","mp32");url.searchParams.set("type","single albumtrack");url.searchParams.set("include","licenses,musicinfo");
 const res=await fetcher(url.toString(),{headers:{Accept:"application/json"}});if(!res.ok)throw new Error(`Jamendo no disponible (HTTP ${res.status}).`);
 const p:unknown=await res.json(),data=p&&typeof p==="object"&&"results"in p?(p as {results?:unknown}).results:null;if(!Array.isArray(data))throw new Error("Jamendo devolvió una respuesta de catálogo no válida.");
 return data.flatMap((e):VIBRASourceTrack[]=>{if(!e||typeof e!=="object")return [];const t=e as Record<string,unknown>,id=textValue(t.id,""),audio=textValue(t.audio,""),license=textValue(t.license_ccurl,"");const normalizedLicense=license.toLowerCase();const openLicense=normalizedLicense.includes("/licenses/by/2.0")||normalizedLicense.includes("/licenses/by/3.0")||normalizedLicense.includes("/licenses/by/4.0")||normalizedLicense.includes("/publicdomain/zero/1.0");if(!id||!audio||!openLicense)return [];
 return [{id,source:"jamendo",title:textValue(t.name,"Pista Jamendo"),artist:textValue(t.artist_name,"Artista Jamendo"),duration:durationValue(t.duration),streamUrl:audio,artworkUrl:textValue(t.image,"")||undefined,externalUrl:textValue(t.shareurl,"")||undefined,licenseUrl:license}];});
}


/** Maps common Spanish activity requests to broad catalog tags. Named titles remain unchanged. */
export function normalizeMusicDiscoveryQuery(query: string): string {
  const normalized = normalizeCatalogText(query);
  const tokens = normalized.split(" ").filter((token) =>
    token && !["musica", "cancion", "canciones", "para", "quiero", "busca", "buscame", "gratis", "gratuita", "gratuito", "pon", "ponme", "de", "del", "la", "el", "los", "las", "por", "the", "by"].includes(token)
  );
  const has = (...terms: string[]) => terms.some((term) => tokens.includes(term));
  const era = has("noventa", "noventas", "90s", "1990", "1990s") ? "90s"
    : has("ochenta", "ochentas", "80s", "1980", "1980s") ? "80s"
    : has("setenta", "setentas", "70s", "1970", "1970s") ? "70s"
    : has("sesenta", "sesentas", "60s", "1960", "1960s") ? "60s"
    : "";
  const mood = has("bailar", "bailable", "baile", "dance", "fiesta", "party") ? "dance"
    : has("romantica", "romantico", "amor", "love") ? "love"
    : has("relajado", "relajada", "relajarse", "relajarte", "tranquilo", "tranquila", "descansar", "chill") ? "relax"
    : has("trabajar", "trabajo", "concentracion", "concentrar", "focus", "estudiar") ? "focus instrumental"
    : has("entrenar", "ejercicio", "correr", "workout", "gym") ? "workout"
    : has("electronica", "electronico", "electronic") ? "electronic"
    : has("latina", "latino", "tropical") ? "latin"
    : "";
  if (mood && era) return mood + " " + era;
  if (mood) return mood;
  if (era) return era;
  return tokens.join(" ") || query.trim();
}

export interface FreeMusicCatalogSearch {
  tracks: VIBRASourceTrack[];
  searchedSources: string[];
  unavailableSources: string[];
  errors: string[];
}

function normalizeCatalogText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function rankCatalogTrack(track: VIBRASourceTrack, query: string): number {
  const q = normalizeCatalogText(query);
  const title = normalizeCatalogText(track.title);
  const artist = normalizeCatalogText(track.artist);
  const combined = normalizeCatalogText(title + " " + artist);
  if (title === q) return 120;
  if (combined === q) return 115;
  const tokens = q.split(" ").filter(Boolean);
  const matched = tokens.filter((token) => combined.split(" ").includes(token)).length;
  return (title.includes(q) ? 80 : combined.includes(q) ? 70 : 0) + (tokens.length ? matched / tokens.length * 35 : 0) + (artist && q.includes(artist) ? 12 : 0);
}

/**
 * Searches every configured free catalog in parallel. A failed or unconfigured
 * provider never hides results returned by another provider.
 */
export async function searchFreeMusicCatalog(
  query: string,
  jamendoClientId: string,
  fetcher: Fetcher = fetch,
): Promise<FreeMusicCatalogSearch> {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    return { tracks: [], searchedSources: [], unavailableSources: [], errors: [] };
  }

  const jobs: Array<{ source: string; run: () => Promise<VIBRASourceTrack[]> }> = [
    { source: "Audius", run: () => searchAudiusTracks(normalizeMusicDiscoveryQuery(normalizedQuery), fetcher) },
  ];
  const unavailableSources: string[] = [];
  if (jamendoClientId.trim()) {
    jobs.push({ source: "Jamendo", run: () => searchJamendoTracks(normalizeMusicDiscoveryQuery(normalizedQuery), jamendoClientId, fetcher) });
  } else {
    unavailableSources.push("Jamendo no está configurado");
  }

  const rankingQuery = normalizeMusicDiscoveryQuery(normalizedQuery);
  const settled = await Promise.allSettled(jobs.map((job) => job.run()));
  const tracks: VIBRASourceTrack[] = [];
  const errors: string[] = [];
  const searchedSources: string[] = [];

  settled.forEach((outcome, index) => {
    searchedSources.push(jobs[index].source);
    if (outcome.status === "fulfilled") tracks.push(...outcome.value);
    else errors.push(jobs[index].source + ": " + (outcome.reason instanceof Error ? outcome.reason.message : "no respondió"));
  });

  const deduplicated = new Map<string, VIBRASourceTrack>();
  for (const track of tracks) {
    const key = normalizeCatalogText(track.title) + "|" + normalizeCatalogText(track.artist);
    const current = deduplicated.get(key);
    if (!current || (!current.licenseUrl && track.licenseUrl)) deduplicated.set(key, track);
  }

  const rankedTracks = [...deduplicated.values()].map((track, index) => ({ track, index }));
  rankedTracks.sort((a, b) => rankCatalogTrack(b.track, rankingQuery) - rankCatalogTrack(a.track, rankingQuery) || a.index - b.index);
  return {
    tracks: rankedTracks.map(({ track }) => track),
    searchedSources,
    unavailableSources,
    errors,
  };
}
