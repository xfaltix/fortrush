// FORTRUSH · Dialoge (Controls, News, Custom Matchmaking, Login …) und Matchmaking-Anzeige im Look von Lobby und Settings
const CSS = `
#lb-modal, .modal { background: radial-gradient(ellipse at 50% 50%, rgba(10,40,140,.5) 0%, rgba(2,8,40,.88) 100%); }
.mbox { display: flex; flex-direction: column; width: min(500px, 94vw); max-height: 92vh; padding: 0; overflow: hidden auto; border: 0; background: radial-gradient(ellipse at 78% 18%, #2a6cf0 0%, #1449d8 36%, #0b2fa8 74%, #08227c 100%); box-shadow: 0 0 0 3px #2f7dff, 0 18px 60px rgba(0,0,30,.6); scrollbar-width: thin; }
.mbox h3 { flex: 0 0 auto; display: flex; align-items: center; min-height: clamp(44px, 6.4vh, 56px); margin: 0; padding: 0 22px; background: #071346; box-shadow: 0 2px 0 rgba(0,0,20,.3); font: 800 clamp(14px, 2.2vh, 20px) var(--font); letter-spacing: .3px; text-transform: uppercase; }
.mbox > :not(h3) { margin-left: 22px; margin-right: 22px; }
.mbox h3 + * { margin-top: 18px; }
.mbox > :last-child { margin-bottom: 22px; }
.mbox p { margin-bottom: 12px; font: 600 clamp(12px, 1.8vh, 14px)/1.5 var(--font); color: #cfe3ff; opacity: 1; }
.mbox p b { color: #fff; font-weight: 800; }
.mbox p + p { color: #67c9ff; }
.mbox p.small { color: #9fd6ff; }
.mbox kbd { display: inline-block; min-width: 0; padding: 1px 6px; border: 0; border-radius: 3px; background: #1c2f86; color: #e4ecff; font: 800 .82em var(--font); line-height: 1.4; }
.mbox input { width: auto; height: clamp(38px, 5.6vh, 46px); padding: 0 14px; margin-bottom: 12px; border: 0; border-bottom: 3px solid #22e0ff; background: #08123f; color: #fff; font: 800 clamp(12px, 1.9vh, 15px) var(--font); letter-spacing: .3px; outline: none; }
.mbox input::placeholder { color: #6f86c8; text-transform: uppercase; }
.mbox input:focus { background: #0c1a5c; }
.mbox .ctrl { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; margin-bottom: 16px; font-size: inherit; }
.mbox .ctrl span { display: flex; align-items: center; gap: 8px; min-height: clamp(28px, 4vh, 34px); padding: 0 8px; background: #08123f; font: 800 clamp(10px, 1.5vh, 12px) var(--font); letter-spacing: .3px; text-transform: uppercase; color: #cfd9f3; }
.mbox .modes { gap: 2px; margin-bottom: 16px; }
.mbox .mode { padding: 8px 14px; border: 0; background: #0a1858; }
.mbox .mode b { font: 800 clamp(12px, 1.9vh, 15px) var(--font); text-transform: uppercase; letter-spacing: .3px; }
.mbox .mode small { font: 600 11px var(--font); color: #9fd6ff; opacity: 1; }
.mbox .mode.on { background: #fff; color: #0a1650; }
.mbox .mode.on small { color: #3a5aa8; }
.mbox .modes.emotes .mode { cursor: pointer; }
.mbox .modes.emotes .mode:hover { outline: 0; background: #fff; color: #0a1650; }
.mbox .modes.emotes .mode:hover small { color: #3a5aa8; }
.mbox .mbtn { display: flex; align-items: center; justify-content: center; width: auto; height: clamp(40px, 6vh, 50px); padding: 0; background: #27e1ff; color: #000; font: italic 800 clamp(14px, 2.4vh, 19px) var(--font); letter-spacing: .3px; text-transform: uppercase; transform: skewX(-6deg); transition: background .08s, transform .08s; }
.mbox .mbtn:hover { background: #6af0ff; transform: skewX(-6deg) scale(1.02); }
.mbox .mbtn + .mbtn { margin-top: 6px; background: #0a1858; color: #fff; }
.mbox .mbtn + .mbtn:hover { background: #fff; color: #0a1650; }
#lobby.on .mm { position: relative; overflow: hidden; margin-top: 1.4vh; padding: 1.2vh 1.4vw; border-left: 4px solid #22e0ff; background: #071346; text-align: left; transform: skewX(-6deg); font: 800 min(1.9vh, 1.2vw)/1.5 var(--font); letter-spacing: .3px; text-transform: uppercase; color: #fff; }
#lobby.on .mm b { font-weight: 800; }
#lobby.on .mm b:first-child { color: #22e0ff; font-style: italic; }
#lobby.on .mm small { display: block; margin-top: .3vh; font: 600 min(1.5vh, 1vw)/1.4 var(--font); text-transform: none; color: #9fd6ff; opacity: 1; }
#lobby.on .mm::after { content: ""; position: absolute; left: 0; bottom: 0; width: 35%; height: 3px; background: linear-gradient(90deg, transparent, #22e0ff, transparent); animation: mmscan 1.6s linear infinite; }
@keyframes mmscan { from { left: -35%; } to { left: 100%; } }
`;
const st = document.createElement('style');
st.id = 'dialog-skin';
st.textContent = CSS;
document.head.appendChild(st);
