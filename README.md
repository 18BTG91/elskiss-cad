# ElSkiss CAD

Webbaserat ritverktyg för elscheman (enlinje-/kretsscheman) och installationsritningar.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typkontroll + produktionsbygge till dist/
```

## Tech-stack

| Del | Val | Varför |
|---|---|---|
| UI | React 19 + TypeScript (strict) | Komponentmodell för paneler, typad datamodell |
| Rityta | Konva 10 via react-konva | Canvas-prestanda, scengraf med lager, träffdetektering, drag, export |
| State | Zustand | Liten, snabb, selektorer → bara berörda komponenter renderas om |
| Bygg | Vite | Snabb dev-server/HMR |

## Arkitektur

```
src/
  model/         Ren data + ren logik (ingen React, ingen Konva) – testbar
    types.ts       Datamodell: Project, ComponentInstance, Wire, Layer, SymbolDef
    geometry.ts    Snäpp, transformer, ortogonal dragning, återkoppling av ledare
    project.ts     Skapa/validera/migrera projektfiler, beteckningsnumrering
    conductors.ts  Ledarfärger (L/N/PE/tändtråd)
  symbols/       Symbolbibliotek som data: helpers.ts (byggstenar, auto-bounds),
                 plan.ts, schema.ts, control.ts (188 symboler i 9 kategorier)
  ink/           Penna: recognizer.ts ($P-symboligenkänning, mallar från
                 symbolernas primitiver + inlärda skisser), gestures.ts
                 (ledning/klotter/symbol, ortogonalisering, radering)
  store/         Zustand-store: projekt, ångra/gör om, verktyg, vy, autosparning
  canvas/        Konva-rityta: rutnät, symboler, ledare, interaktion, usePen (pennhändelser)
  io/            JSON spara/öppna, PNG- och SVG-export
  ui/            Verktygsfält, palett, egenskaper, lager, statusrad
```

**Principer**
- **Modellen är sanningen, canvas är en vy.** Allt ritas från `Project`; Konva-noder har inget eget tillstånd som sparas.
- **Symboler är data** (linjer, cirklar, bågar, rektanglar). Samma primitiver ritas på canvas, i paletten och i SVG-exporten – nya symboler kräver ingen ny kod.
- **Oföränderliga uppdateringar** → ångra/gör om är bara en stack av `Project`-ögonblicksbilder (strukturell delning gör det billigt).
- **Anslutningar är referenser** (`{componentId, terminalId}`), inte koordinater. När en symbol flyttas/roteras räknas ledarens ändpunkt om och grannpunkten justeras så att 90°-vinklarna bevaras.

## Skissläge (standard)

Appen startar i **Rita skiss** (`D`). Du ritar och skissen omvandlas automatiskt till en IEC-symbol efter 650 ms. Fördröjningen ställs in i alternativraden, och där kan du också stänga av den automatiska omvandlingen: då omvandlar `Enter` eller knappen "Omvandla skiss".

- **Skissguiden** (vänster) visar för de vanligaste symbolerna *hur man skissar* (orange) → *vad det blir* (IEC), med "+ Infoga". Skissformerna finns i `src/ink/sketches.ts`. De är förenklade, handritbara former, till exempel "fyrkant med urtavla" = kopplingsur. De används också som mallar i igenkänningen och väger tyngre än IEC-geometrin.
- **Exempel** i sidhuvudet (Styrning med astrour & Plejd, Kontaktor, Grundkrets). En krets ritas upp skiss för skiss och omvandlas, och ersätter ritningen. Det går att ångra.
- **Ta bort** (`E`): klicka eller dra över det som ska bort.
- Etiketter i CAD-stil ("F1 (10 A)") och märkta anslutningar (L, N, A1, 11 …). Anslutningsnamnen kan slås av.

## Penna och symboligenkänning

Verktyget **Rita skiss** (`D`, även `P`). En penna (`pointerType: "pen"`) ritar alltid, oavsett vilket verktyg som är valt. Med mus eller finger ritar du när Penna är valt.

- **Symbol:** rita i ett eller flera drag. Skissen tolkas 0,8 s efter sista draget, eller direkt med `Enter`. Tolkningen använder [$P Point-Cloud Recognizer](https://depts.washington.edu/acelab/proj/dollar/pdollar.html), som är oberoende av antal drag och ritordning.
  - Mallarna genereras automatiskt från varje symbols primitiver i fyra rotationer. Rotationssymmetriska symboler får bara 0°.
  - Text ritas inte för hand och ignoreras därför. Symboler som bara skiljer sig i text får ett litet straff, så grundsymbolen vinner.
- **Väljare:** visar bästa träff och alternativ. Väljer du ett annat alternativ byts symbolen, och skissen sparas som en inlärd mall (`localStorage`). Inlärda mallar väger tyngre nästa gång.
- **Ledning:** ett långt, öppet drag med nästan raka 90°-delar blir en ortogonal ledning. Ändarna snäpps till anslutningar.
- **Radering:** klottra över något, eller använd pennans suddände.
- Fingrar ignoreras medan pennan ritar (handflatsskydd).

## Simulering

Tryck **⚡ Simulera** (eller `S`) för att se att kretsen fungerar. Simuleringen är logisk
(spänningssatt eller inte), inte en kretsberäkning med strömmar och spänningar.

- **Matning:** batteri, generator eller UPS, eller en fri ledningsände märkt `L1`/`L2`/`L3` (fas) eller `N`.
  En omärkt fri ände räknas efter ledartyp, så L blir fas och N blir nolla.
- **Visning:** fas glöder rött och nolla eller minus blått. Gula streck rinner där ström går.
  Lampor lyser, motorer snurrar och påverkade apparater får grön ram. Varje apparat har en lägesetikett.
- **Manövrering:** klicka på brytare, säkringar och moduler med ☝. Tryckknappar och nödstopp ska hållas nere.
- **Kontakter som följer en spole:** en NO-, NC- eller CO-kontakt med samma beteckning som en spole (t.ex. `K1`)
  följer spolen. Det ger självhållning, som exemplet Kontaktor visar.
- **Tidsstyrda apparater:**
  - Tidrelä och trappautomat läser fördröjningen ur beskrivningen, t.ex. `5 s` eller `3 min`.
  - Kopplingsur läser schemat ur beskrivningen, t.ex. `06–22`.
  - Astrour och skymningsrelä följer solens upp- och nedgång i Stockholm i dag.
  - Klockan kan dras och tiden kan snabbspolas.
- **Kortslutning:** fas mot nolla, eller två olika faser, får närmaste säkring eller dvärgbrytare att lösa ut.
  Klicka på skyddet för att återställa det.
- Projektet ändras aldrig av simuleringen, och du kan rita och koppla om medan den går.
- Koden finns i `src/sim/behavior.ts` (hur varje symbol beter sig), `src/sim/engine.ts` (nät och iteration)
  och `src/store/sim.ts` (tid och lägen).

## Mobil och publicering

Appen finns publicerad på **https://18btg91.github.io/elskiss-cad/**. Öppna länken i mobilen och välj
"Lägg till på hemskärmen", så startar den som en app.

**På mobilen (smal skärm):**
- Panelerna blir utdragslådor: **Symboler** till vänster och **Panel** (egenskaper och simulering) till höger.
- Verktygen ligger i en bottenrad.
- Fingergester:
  - Rita med ett finger.
  - Nyp med två fingrar för att zooma och panorera.
  - Med Välj panorerar ett finger på tom yta.
- En riktig penna ritar alltid, och fingrar ignoreras medan pennan ritar (handflatsskydd).
- Ritningar sparas i webbläsaren på varje enhet. Flytta dem mellan enheter med **Spara** och **Öppna** (JSON).

**Publicera en ny version:** `npm run deploy`. Kommandot bygger appen och lägger `dist/` i grenen `gh-pages`.
Glöm inte att också ladda upp koden med `git push`.

## Datamodell (kort)

```ts
ComponentInstance { id, type, x, y, rotation: 0|90|180|270, mirrored, props: { designation, description, group, cable } }
Wire              { id, points: [x0,y0,x1,y1,…] (ortogonal), from/to: TerminalRef|null, conductor: 'L'|'N'|'PE'|'SW', label, cable }
SymbolDef         { type, name, category, prefix, primitives[], terminals[{id,x,y}], bounds }
Project           { format:'elskiss-cad', version:1, name, gridSize, layers[], components[], wires[], background }
```

## Plan

1. **✅ Prototyp:** rityta (pan/zoom/rutnät/snäpp), IEC-symboler (plan, central, styr & automation), dra-och-släpp, rotera/spegla/egenskaper, ortogonal ledningsdragning med anslutning och färgkodning, lager, planritningsbild, ångra/gör om, JSON, PNG/SVG, autosparning.
2. **Redigering:** rektangelmarkering och flerval, kopiera/klistra in, flytta ledarsegment, T-kopplingar (förgreningspunkter), fri text, mått/skala på planritning (kalibrera med två punkter).
3. **Elektrisk intelligens:** nätlista (vilka anslutningar hör ihop), konsistenskontroll (fria ändar, dubbla beteckningar), automatisk ledarmärkning, grupp-/kabelförteckning som tabell.
3b. **Penna:** ✅ symboligenkänning, ledningar, radering och inlärning. Nästa steg: handskriven text (beteckningar) via OCR.
4. **Export & ritblad:** PDF (jsPDF + svg2pdf från befintlig SVG-export), ritningshuvud/namnruta, pappersformat A4/A3 och skala.
5. **Bibliotek & schematyper:** fler symboler vid behov (188 finns), enlinjeschema-läge, egna symboler via JSON-editor.
6. **Kvalitet & drift:** enhetstester för `model/` (Vitest), E2E (Playwright), prestanda (virtualisering/caching för >5 000 objekt), PWA/offline.
7. **Moln (valfritt):** konton, projektlagring och samtidig redigering (CRDT, t.ex. Yjs – modellen är redan ren JSON).
