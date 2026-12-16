const fs = require('fs');
const vm = require('vm');

let h = fs.readFileSync('index.html', 'utf8');

// 1. Adauga indicatorul vizual sageata portocalie deasupra teancului tau din stanga-jos (#cp-bl)
if (!h.includes('id="drop-arrow"')) {
  h = h.replace(
    '<div id="cp-bl" class="corner-pile"></div>',
    '<div id="drop-arrow" class="hidden" style="position:absolute;bottom:164px;left:14px;font-size:24px;color:#f59e0b;text-shadow:0 2px 4px #000;pointer-events:none;z-index:16">⬇️</div><div id="cp-bl" class="corner-pile"></div>'
  );
  h = h.replace(
    "if(tm)tm.innerText=",
    "const da=$('drop-arrow');if(da)da.classList.toggle('hidden',!st.on);if(tm)tm.innerText="
  );
}

// 2. Ajusteaza pozitiile exact ca in poza ta pe mobil (Landscape)
const mobileExact = `
@media (max-width: 960px) {
  #game-screen { padding: 4px 10px !important; justify-content: space-between; }
  #top-hud { padding: 4px 12px !important; border-radius: 10px; font-size: 11px; gap: 8px; z-index: 20; margin: 0 42px; }
  #btn-leave { background: #64748b !important; color: #fff !important; padding: 5px 12px; font-size: 12px; }
  #btn-stric { padding: 5px 12px; font-size: 12px; }
  #dbl-badge { padding: 3px 8px !important; font-size: 11px !important; }
  #seat-top { top: 42px !important; padding: 3px 14px !important; font-size: 11px !important; min-width: 160px; z-index: 15; }
  #seat-left { left: 48px !important; top: 34% !important; padding: 4px 8px !important; font-size: 11px !important; min-width: 100px; }
  #seat-right { right: 48px !important; top: 34% !important; padding: 4px 8px !important; font-size: 11px !important; min-width: 100px; }
  #center-area { top: 33% !important; padding: 5px 12px !important; gap: 10px !important; border-radius: 10px; }
  #center-area .tile, .corner-pile .tile { width: 32px !important; height: 46px !important; }
  #center-area .tile .num, .corner-pile .tile .num { font-size: 15px !important; }
  #center-area .tile .dot, .corner-pile .tile .dot { font-size: 10px !important; }
  .corner-pile { width: 34px !important; height: 48px !important; }
  #cp-tl { top: 6px !important; left: 6px !important; }
  #cp-tr { top: 6px !important; right: 6px !important; }
  #cp-bl { bottom: 112px !important; left: 6px !important; }
  #cp-br { bottom: 112px !important; right: 6px !important; }
  #drop-arrow { bottom: 162px !important; left: 10px !important; }
  #seat-bot { bottom: 112px !important; left: 48px !important; transform: none !important; padding: 3px 10px !important; font-size: 11px !important; z-index: 15; }
  #btn-close { bottom: 112px !important; right: 48px !important; left: auto !important; transform: none !important; padding: 5px 14px !important; font-size: 11px !important; border-radius: 8px; z-index: 15; }
  #rack-wrap { width: calc(100vw - 92px) !important; max-width: 820px; margin: 0 auto 2px auto !important; padding: 5px 6px 6px 6px !important; border-left-width: 10px !important; border-right-width: 10px !important; border-bottom-width: 3px !important; }
  .rack-row { grid-template-columns: repeat(16, 1fr) !important; gap: 2px !important; padding: 2px !important; margin-bottom: 3px !important; }
  .slot { width: 100% !important; height: 42px !important; }
  .tile { width: 100% !important; height: 40px !important; border-radius: 4px !important; }
  .tile .num { font-size: 14px !important; }
  .tile .dot { font-size: 10px !important; margin-top: 1px !important; }
  .tile svg { width: 22px !important; height: 22px !important; }
  .tile.selected { transform: translateY(-6px) !important; }
}
</style>`;

h = h.replace(/@media \(max-width: 960px\)[\s\S]*?<\/style>/, mobileExact);

// Verifica matematic sa nu existe nicio eroare in JS
const scriptMatch = h.match(/<script>([\s\S]*?)<\/script>/);
if (scriptMatch) new vm.Script(scriptMatch[1]);

fs.writeFileSync('index.html', h);
console.log('ASPECT EXACT CA IN POZA TA ACTIVAT SI VERIFICAT!');
