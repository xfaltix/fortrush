// FORTRUSH · Locker im Fortnite-Look (Outfit-Auswahl)
const CSS = `
#lobby.locker .lb-top, #lobby.locker .lb-bottom, #lobby.locker .lb-left, #lobby.locker .lb-name, #lobby.locker .plus-slot, #lobby.locker .friends-btn, #lobby.locker .lb-mode, #lobby.locker .lb-region { display: none !important; }
#lobby.on.locker .panel { top: 0; left: 0; right: 0; bottom: 0; padding: 0; border: 0; background: none; overflow: visible; pointer-events: none; z-index: 30; clip-path: none; }
#lobby.locker .modal { z-index: 40; }
.lk { position: absolute; inset: 0; font-family: var(--font); color: #fff; }
.lk-left { position: absolute; left: 0; top: 0; bottom: 0; width: 54vw; display: flex; flex-direction: column; pointer-events: auto; background: linear-gradient(180deg, #1b78ea 0%, #1263d8 38%, #0b46b4 100%); box-shadow: 0 0 6vh rgba(0,10,70,.55); }
.lk-head { flex: 0 0 auto; height: 13vh; display: flex; align-items: center; justify-content: space-between; padding: 0 3.2vw; background: linear-gradient(180deg, #1f80f0, #1a72e2); clip-path: polygon(0 0, 100% 0, 100% 100%, 14% 100%, 12.4% 92%, 0 92%); }
.lk-head h2 { margin: 0; font: italic 800 6vh/1 var(--font); letter-spacing: -.1vh; text-transform: uppercase; text-shadow: 0 .5vh 0 rgba(0,20,100,.3); }
.lk-cat { display: flex; align-items: center; gap: 1.2vw; padding: 1vh 2.2vw; background: #22a2ff; transform: skewX(-8deg); font: italic 800 3.2vh/1 var(--font); text-transform: uppercase; box-shadow: 0 .4vh 0 rgba(0,30,120,.35); }
.lk-cat svg { width: 4.6vh; height: 4.6vh; }
.lk-filter { flex: 0 0 auto; height: 8.4vh; display: flex; align-items: center; justify-content: space-between; padding: 0 3.2vw; background: #0a45b8; }
.lk-filter span { font: 800 1.9vh var(--font); letter-spacing: .2vh; text-transform: uppercase; color: #8fd0ff; }
.lk-icons { display: flex; gap: .5vw; }
.lk-icons button { width: 6.4vh; height: 6.4vh; display: grid; place-items: center; padding: 0; border: 0; background: #1763d6; color: #dfe9ff; font: 800 3vh var(--font); transform: skewX(-6deg); transition: background .08s; }
.lk-icons button i { display: block; width: 2.6vh; height: 2.6vh; background: var(--c); }
.lk-icons button:hover { background: #3a86f0; }
.lk-icons button.on { background: #3fb4ff; box-shadow: inset 0 0 0 .35vh #fff; }
.lk-search { flex: 0 0 auto; display: flex; align-items: center; gap: 1vh; margin: 2.2vh 3.2vw 2vh; padding: 0 1.4vh; height: 6.2vh; border: .35vh solid #7aa6e6; background: #0b3fb2; }
.lk-search svg { width: 3.6vh; height: 3.6vh; flex: none; color: #8fb4f0; }
.lk-search input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: #fff; font: 800 2.4vh var(--font); text-transform: uppercase; letter-spacing: .1vh; user-select: text; }
.lk-search input::placeholder { color: #6f9be0; }
.lk-grid { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: repeat(6, 1fr); grid-auto-rows: max-content; gap: 1.2vh .75vw; margin: 0 3.2vw; padding: .5vh .5vh 1vh 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #3a86f0 transparent; align-content: start; }
.lk-card { position: relative; aspect-ratio: 5 / 6; overflow: hidden; cursor: pointer; border: .4vh solid transparent; background: linear-gradient(180deg, #4d98f4, #2a62d4); }
.lk-card img { position: absolute; left: 0; bottom: 0; width: 100%; height: 100%; object-fit: cover; object-position: center bottom; pointer-events: none; }
.lk-card .sw { position: absolute; left: 50%; bottom: 0; width: 55%; height: 82%; transform: translateX(-50%); background: linear-gradient(var(--c1) 0 55%, var(--c2) 55%); border-radius: 40% 40% 0 0; }
.lk-card .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 1.5vh; background: var(--rc); }
.lk-card .flag { position: absolute; right: .5vh; top: 0; width: 2.4vh; height: 2.8vh; background: #5cc8ff; clip-path: polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%); }
.lk-card .flag::after { content: ""; position: absolute; left: 22%; top: 18%; width: 56%; height: 36%; background: #fff; opacity: .8; clip-path: polygon(0 0, 100% 0, 50% 100%); }
.lk-card:hover { border-color: #fff; }
.lk-card.on { border-color: #fff700; }
.lk-empty { grid-column: 1 / -1; padding: 3vh 0; font: 800 2vh var(--font); text-transform: uppercase; color: #8fd0ff; }
.lk-btns { flex: 0 0 auto; display: flex; justify-content: center; gap: 1vw; padding: 2vh 3.2vw 3vh; }
.lk-btns button { width: 17vw; height: 7vh; border: .4vh solid #4a98ff; background: #0a52d6; color: #9fd8ff; font: 800 2.5vh var(--font); letter-spacing: .1vh; text-transform: uppercase; transform: skewX(-6deg); box-shadow: 0 .5vh 0 rgba(0,20,100,.4); transition: background .08s, color .08s; }
.lk-btns button:hover { background: #fff; color: #0a1650; }
.lk-info { position: absolute; right: 0; bottom: 0; width: 29vw; pointer-events: auto; filter: drop-shadow(0 1vh 3vh rgba(0,10,70,.45)); }
.lk-ih { padding: 1.6vh 2vw 1.2vh; background: linear-gradient(180deg, color-mix(in srgb, var(--rc) 70%, #1a0a50), color-mix(in srgb, var(--rc) 45%, #12084a)); border-bottom: .35vh solid var(--rc); }
.lk-ih small { display: block; font: 800 1.9vh var(--font); letter-spacing: .15vh; text-transform: uppercase; }
.lk-ih small em { font-style: normal; color: var(--rc); filter: brightness(1.35); }
.lk-ih b { display: block; margin-top: .2vh; font: italic 800 5vh/1.05 var(--font); text-transform: uppercase; text-shadow: 0 .4vh 0 rgba(0,0,40,.35); }
.lk-ib { padding: 1.8vh 2vw 2.2vh; background: rgba(20,36,140,.82); font: 600 2vh/1.4 var(--font); color: #d6e4ff; }
.lk-ib b { font-weight: 800; color: #fff; }
.lk-ib i { color: #bcd0ff; }
@media (max-width: 900px) { .lk-left { width: 100vw; } .lk-grid { grid-template-columns: repeat(3, 1fr); } .lk-info { display: none; } }
`;
const st = document.createElement('style');
st.id = 'locker-skin';
st.textContent = CSS;
document.head.appendChild(st);
