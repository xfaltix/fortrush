// FORTRUSH · Pausemenü im Look des Lobby- und Settings-Designs
const CSS = `
#pause { background: radial-gradient(ellipse at 50% 50%, rgba(10,40,140,.5) 0%, rgba(2,8,40,.88) 100%); }
#pause .pm { width: min(640px, 94vw); max-height: 92vh; padding: 0; gap: 0; overflow: hidden auto; border: 0; background: radial-gradient(ellipse at 78% 18%, #2a6cf0 0%, #1449d8 36%, #0b2fa8 74%, #08227c 100%); box-shadow: 0 0 0 3px #2f7dff, 0 18px 60px rgba(0,0,30,.6); scrollbar-width: thin; }
#pause .pm-top { height: clamp(44px, 6.4vh, 60px); display: flex; align-items: center; padding: 0 22px; background: #071346; box-shadow: 0 2px 0 rgba(0,0,20,.3); }
#pause .pm h2 { margin: 0; font: 800 clamp(14px, 2.2vh, 20px) var(--font); letter-spacing: .3px; text-transform: uppercase; text-shadow: none; }
#pause .pm-body { padding: 16px 22px 8px; display: flex; flex-direction: column; }
#pause .pm button { display: flex; align-items: center; width: 100%; height: clamp(38px, 5.6vh, 48px); margin: 0 0 3px; padding: 0 16px; background: #0a1858; color: #fff; font: 800 clamp(12px, 1.9vh, 15px) var(--font); letter-spacing: .3px; text-transform: uppercase; text-align: left; }
#pause .pm button:hover { background: #fff; color: #0a1650; }
#pause .pm button:hover::before { content: "\\25B8"; margin-right: 8px; font-size: .85em; }
#pause .pm .pm-h { margin: 14px 0 6px 2px; font: italic 800 clamp(12px, 1.9vh, 16px) var(--font); letter-spacing: .2px; color: #7cc4ff; }
#pause .pm-keys { display: grid; grid-template-columns: 1fr 1fr; gap: 2px; }
#pause .pm-keys div { display: flex; align-items: center; gap: 10px; height: clamp(26px, 3.8vh, 32px); padding: 0 8px; background: #08123f; }
#pause .pm-keys kbd { flex: 0 0 auto; min-width: 46px; padding: 1px 6px; border: 0; border-radius: 3px; background: #1c2f86; color: #e4ecff; font: 800 11px var(--font); text-align: center; }
#pause .pm-keys span { font: 800 clamp(10px, 1.5vh, 12px) var(--font); letter-spacing: .3px; text-transform: uppercase; color: #cfd9f3; }
#pause .pm-note { margin: 8px 0 4px 2px; font: 600 clamp(10px, 1.5vh, 12px) var(--font); color: #67c9ff; }
#pause .pm-bottom { padding: 10px 22px; background: #071346; }
#pause .pm-bottom button { margin: 0; justify-content: center; text-align: center; background: #d8432c; }
#pause .pm-bottom button:hover { background: #fff; color: #c8321e; }
#pause .pm-bottom button:hover::before { content: none; }
@media (max-width: 560px) { #pause .pm-keys { grid-template-columns: 1fr; } }
`;
const st = document.createElement('style');
st.id = 'pause-skin';
st.textContent = CSS;
document.head.appendChild(st);
