import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const source=readFileSync(new URL("./instinto.tsx",import.meta.url),"utf8");
const shell=readFileSync(new URL("../ui/Shell.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../styles/instinto-cosmic.css",import.meta.url),"utf8");
test("INSTINTO exposes all eight creative screens in its navigation and view conditions",()=>{
 const ids=["inicio","bloc","letras","inteligencia","ideas","proyectos","exportar","universo"];
 for(const id of ids){assert.match(source,new RegExp('id: "'+id+'"'));assert.match(source,new RegExp('view === "'+id+'"'));}
 assert.match(source,/aria-label="Pantallas de INSTINTO"/);
});
test("INSTINTO uses the current approved voice assistant panel without obsolete wolf artwork or shortcut events",()=>{
 assert.match(source,/className="hbg-instinto-cosmic"/);
 assert.match(source,/HBG CORE · Habla con tu asistente/);
 assert.match(source,/<VoiceCommandBar accentColor="var\(--neon-cyan\)"\s*\/>/);
 assert.doesNotMatch(source,/aria-label="Lobo neón"|HABLAR CON HBG CORE|publishEvent\("hbg\.ui\.core\.open"/);
 assert.doesNotMatch(shell,/subscribeEvent\("hbg\.ui\.core\.open"/);
});
test("INSTINTO styles all screens with responsive cosmic glass and keyboard focus",()=>{
 assert.match(css,/backdrop-filter:blur/);
 assert.match(css,/@media\(max-width:600px\)/);
 assert.match(css,/focus-visible/);
 assert.match(css,/prefers-reduced-motion/);
});
test("INSTINTO persists notes, lyrics, projects and backups through local storage modules",()=>{
 assert.match(source,/saveInstintoRecord/);
 assert.match(source,/createInstintoBackup/);
 assert.match(source,/replaceInstintoData/);
 assert.match(source,/saveInstintoLearningProfile/);
});
