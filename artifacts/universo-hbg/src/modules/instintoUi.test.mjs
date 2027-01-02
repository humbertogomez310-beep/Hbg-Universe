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
 assert.match(source,/id: "letras", label: "Creativo"/);
});
test("INSTINTO uses the shared global assistant instead of mounting duplicate voice controls",()=>{
  const source=readFileSync(new URL("./instinto.tsx",import.meta.url),"utf8");
  assert.doesNotMatch(source,/VoiceCommandBar|instinto-core-voice|HABLAR CON HBG CORE/);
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
