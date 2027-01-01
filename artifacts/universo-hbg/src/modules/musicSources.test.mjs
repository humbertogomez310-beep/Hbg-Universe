import assert from "node:assert/strict";import test from "node:test";import { searchAudiusTracks, searchJamendoTracks, searchFreeMusicCatalog, normalizeMusicDiscoveryQuery } from "./musicSources.ts";
test("Audius public search maps result metadata and stream URL",async()=>{let url="";const tracks=await searchAudiusTracks("night drive",async(u)=>{url=String(u);return new Response(JSON.stringify({data:[{id:"track-1",title:"Night Drive",duration:180,user:{name:"Artist"},artwork:{"150x150":"https://img.test/cover"},permalink:"https://audius.co/artist/night-drive"}]}),{status:200,headers:{"content-type":"application/json"}});});assert.match(url,/tracks\/search/);assert.equal(new URL(url).searchParams.get("query"),"night drive");assert.equal(tracks[0].source,"audius");assert.equal(tracks[0].streamUrl,"https://api.audius.co/v1/tracks/track-1/stream");});
test("Jamendo requires client ID and preserves license URL",async()=>{await assert.rejects(searchJamendoTracks("ambient",""),/client_id/);const tracks=await searchJamendoTracks("ambient","client-test",async(url)=>{assert.match(String(url),/client_id=client-test/);return new Response(JSON.stringify({results:[{id:"55",name:"Ambient One",artist_name:"J Artist",duration:95,audio:"https://audio.test/55.mp3",license_ccurl:"https://creativecommons.org/licenses/by/4.0/"}]}),{status:200,headers:{"content-type":"application/json"}});});assert.equal(tracks[0].source,"jamendo");assert.equal(tracks[0].licenseUrl,"https://creativecommons.org/licenses/by/4.0/");});
test("source search reports upstream HTTP failure",async()=>{await assert.rejects(searchAudiusTracks("x",async()=>new Response("",{status:503})),/HTTP 503/);});


test("free catalog search combines providers, ranks exact matches and deduplicates same artist/title", async () => {
  const urls = [];
  const result = await searchFreeMusicCatalog("Night Drive", "jamendo-test", async (url) => {
    urls.push(String(url));
    if (String(url).includes("audius")) {
      return new Response(JSON.stringify({ data: [
        { id: "a1", title: "Night Drive", duration: 180, user: { name: "Artist" }, permalink: "https://audius.test/a1" },
        { id: "a2", title: "Night Drive Live", duration: 210, user: { name: "Other" } },
      ] }), { status: 200 });
    }
    return new Response(JSON.stringify({ results: [
      { id: "j1", name: "Night Drive", artist_name: "Artist", duration: 180, audio: "https://jamendo.test/j1.mp3", license_ccurl: "https://creativecommons.org/licenses/by/4.0/" },
      { id: "j2", name: "Night Drive", artist_name: "Different Artist", duration: 180, audio: "https://jamendo.test/j2.mp3", license_ccurl: "https://creativecommons.org/licenses/by/4.0/" },
    ] }), { status: 200 });
  });
  assert.equal(urls.length, 2);
  assert.deepEqual(result.searchedSources, ["Audius", "Jamendo"]);
  assert.equal(result.tracks.length, 3, "same title+artist is deduplicated, different artists remain distinct");
  assert.equal(result.tracks[0].title, "Night Drive");
  assert.equal(result.tracks[0].artist, "Artist");
});

test("free catalog search keeps Audius results when Jamendo is not configured", async () => {
  const result = await searchFreeMusicCatalog("ambient", "", async () => new Response(JSON.stringify({
    data: [{ id: "a3", title: "Ambient", duration: 120, user: { name: "Ambient Artist" } }],
  }), { status: 200 }));
  assert.equal(result.tracks.length, 1);
  assert.deepEqual(result.searchedSources, ["Audius"]);
  assert.deepEqual(result.unavailableSources, ["Jamendo no está configurado"]);
});

test("free catalog search preserves successful provider results when another provider fails", async () => {
  const result = await searchFreeMusicCatalog("focus", "jamendo-test", async (url) => {
    if (String(url).includes("audius")) return new Response("unavailable", { status: 503 });
    return new Response(JSON.stringify({ results: [
      { id: "j3", name: "Focus", artist_name: "Composer", duration: 90, audio: "https://jamendo.test/j3.mp3", license_ccurl: "https://creativecommons.org/licenses/by/4.0/" },
    ] }), { status: 200 });
  });
  assert.equal(result.tracks.length, 1);
  assert.equal(result.errors.length, 1);
  assert.equal(result.tracks[0].source, "jamendo");
});


test("Jamendo catalog excludes tracks without an explicit Creative Commons license URL", async () => {
  const tracks = await searchJamendoTracks("ambient", "client-test", async () => new Response(JSON.stringify({
    results: [
      { id: "licensed", name: "Licensed", artist_name: "Artist", duration: 100, audio: "https://audio.test/licensed.mp3", license_ccurl: "https://creativecommons.org/licenses/by/4.0/" },
      { id: "unknown", name: "Unknown", artist_name: "Artist", duration: 100, audio: "https://audio.test/unknown.mp3" },
    ],
  }), { status: 200 }));
  assert.deepEqual(tracks.map((track) => track.id), ["licensed"]);
});


test("normalizes Spanish activity intents to broad music-catalog queries", () => {
  assert.equal(normalizeMusicDiscoveryQuery("música para bailar"), "dance");
  assert.equal(normalizeMusicDiscoveryQuery("música romántica"), "love");
  assert.equal(normalizeMusicDiscoveryQuery("para trabajar"), "focus instrumental");
  assert.equal(normalizeMusicDiscoveryQuery("Despacito Luis Fonsi"), "despacito luis fonsi");
});

test("Jamendo search uses full-text/tag discovery and only permits attribution-friendly CC BY or CC0 tracks", async () => {
  let requestUrl = "";
  const tracks = await searchJamendoTracks("dance", "client-test", async (url) => {
    requestUrl = String(url);
    return new Response(JSON.stringify({ results: [
      { id: "by", name: "Dance", artist_name: "Artist", duration: 100, audio: "https://audio.test/by.mp3", license_ccurl: "https://creativecommons.org/licenses/by/4.0/" },
      { id: "nc", name: "Dance NC", artist_name: "Artist", duration: 100, audio: "https://audio.test/nc.mp3", license_ccurl: "https://creativecommons.org/licenses/by-nc/4.0/" },
      { id: "nd", name: "Dance ND", artist_name: "Artist", duration: 100, audio: "https://audio.test/nd.mp3", license_ccurl: "https://creativecommons.org/licenses/by-nd/4.0/" },
    ] }), { status: 200 });
  });
  const url = new URL(requestUrl);
  assert.equal(url.searchParams.get("search"), "dance");
  assert.equal(url.searchParams.get("include"), "licenses,musicinfo");
  assert.deepEqual(tracks.map((track) => track.id), ["by"]);
});


test("maps decades alongside mood requests", () => {
  assert.equal(normalizeMusicDiscoveryQuery("música romántica de los noventa"), "love 90s");
  assert.equal(normalizeMusicDiscoveryQuery("música para bailar de los ochenta"), "dance 80s");
});


test("Audius search filters tracks explicitly marked non-streamable", async () => {
  const tracks = await searchAudiusTracks("ambient", async () => new Response(JSON.stringify({
    data: [
      { id: "public", title: "Public", duration: 90, is_streamable: true, user: { name: "Artist" } },
      { id: "blocked", title: "Blocked", duration: 90, is_streamable: false, user: { name: "Artist" } },
    ],
  }), { status: 200 }));
  assert.deepEqual(tracks.map((track) => track.id), ["public"]);
});


test("Audius automatic playback excludes tracks gated behind access requirements", async () => {
  const tracks = await searchAudiusTracks("corridos", async () => new Response(JSON.stringify({
    data: [
      { id: "open", title: "Open Corrido", duration: 120, is_streamable: true, is_stream_gated: false, user: { name: "Artist" } },
      { id: "gated", title: "Gated Corrido", duration: 120, is_streamable: true, is_stream_gated: true, user: { name: "Artist" } },
    ],
  }), { status: 200 }));
  assert.deepEqual(tracks.map((track) => track.id), ["open"]);
});

test("corridos styles are preserved as free-catalog discovery terms", () => {
  assert.equal(normalizeMusicDiscoveryQuery("corridos tumbados"), "corridos tumbados");
});
