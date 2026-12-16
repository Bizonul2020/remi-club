const fs = require('fs');
const vm = require('vm');

let h = fs.readFileSync('index.html', 'utf8');

// 1. Elimina definitiv orice urma de buton "Arunca Piesa"
h = h.replace(/<div style="position:absolute;bottom:212px[^>]*>[\s\S]*?<\/div>/, '<button id="btn-close">ÎNCHIDE JOCUL</button>');
h = h.replace(/\$\('btn-arunca'\)[\s\S]*?;\}/, '');
h = h.replace('#btn-close, #btn-arunca {', '#btn-close {');

// 2. Stilizare exacta pentru mobil (Landscape iPhone 15 / Android) ca in poza ta
const exactMobileLayout = `
@media (max-width: 960px) {
  #game-screen { padding: 4px 8px !important; justify-content: space-between; }
  #top-hud {
    padding: 4px 10px !important;
    border-radius: 12px;
    font-size: 11px;
    gap: 6px;
    z-index: 20;
  }
  #btn-leave { background: #64748b !important; color: #fff !important; padding: 5px 12px; font-size: 12px; }
  #btn-stric { padding: 5px 12px; font-size: 12px; }
  #dbl-badge { padding: 3px 8px !important; font-size: 11px !important; }
  #seat-top { top: 40px !important; padding: 3px 12px !important; font-size: 11px !important; min-width: 150px; z-index: 15; }
  #seat-left { left: 8px !important; top: 34% !important; padding: 4px 8px !important; font-size: 11px !important; min-width: 105px; }
  #seat-right { right: 8px !important; top: 34% !important; padding: 4px 8px !important; font-size: 11px !important; min-width: 105px; }
  #center-area {
    top: 34% !important;
    padding: 6px 12px !important;
    gap: 10px !important;
    border-radius: 10px;
  }
  #center-area .tile, .corner-pile .tile { width: 32px !important; height: 46px !important; }
  #center-area .tile .num, .corner-pile .tile .num { font-size: 15px !important; }
  #center-area .tile .dot, .corner-pile .tile .dot { font-size: 10px !important; }
  .corner-pile { width: 34px !important; height: 48px !important; }
  #cp-tl { top: 44px !important; left: 8px !important; }
  #cp-tr { top: 44px !important; right: 8px !important; }
  #cp-bl { bottom: 116px !important; left: 8px !important; }
  #cp-br { bottom: 116px !important; right: 8px !important; }
  #seat-bot {
    bottom: 112px !important;
    left: 52px !important;
    transform: none !important;
    padding: 3px 10px !important;
    font-size: 11px !important;
    z-index: 15;
  }
  #btn-close {
    bottom: 112px !important;
    right: 52px !important;
    left: auto !important;
    transform: none !important;
    padding: 5px 14px !important;
    font-size: 11px !important;
    border-radius: 8px;
    z-index: 15;
  }
  #rack-wrap {
    width: 96vw !important;
    max-width: 820px;
    margin: 0 auto 2px auto !important;
    padding: 5px 6px 6px 6px !important;
    border-left-width: 10px !important;
    border-right-width: 10px !important;
    border-bottom-width: 3px !important;
  }
  .rack-row {
    grid-template-columns: repeat(16, 1fr) !important;
    gap: 2px !important;
    padding: 2px !important;
    margin-bottom: 3px !important;
  }
  .slot { width: 100% !important; height: 42px !important; }
  .tile { width: 100% !important; height: 40px !important; border-radius: 4px !important; }
  .tile .num { font-size: 14px !important; }
  .tile .dot { font-size: 10px !important; margin-top: 1px !important; }
  .tile svg { width: 22px !important; height: 22px !important; }
  .tile.selected { transform: translateY(-6px) !important; }
}
</style>`;

h = h.replace(/@media \(max-width: 900px\)[\s\S]*?<\/style>/, exactMobileLayout);

const scripts = h.match(/<script>([\s\S]*?)<\/script>/);
if (scripts) new vm.Script(scripts[1]);
fs.writeFileSync('index.html', h);

console.log('LAYOUT MOBIL EXACT CA IN POZA TA ACTIVAT 100%!');
