// Funções e dados usados por todas as partes do site.

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sorteio = lista => lista[Math.floor(Math.random() * lista.length)];
const embaralhar = lista => { const a = [...lista]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- Datas (dia local, no formato AAAA-MM-DD) ----------
function diaLocal(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function somarDias(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  return diaLocal(new Date(a, m - 1, d + n));
}
function diasEntre(de, ate) {
  const p = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  return Math.round((p(ate) - p(de)) / 86400000);
}

// ---------- Armazenamento no aparelho ----------
const loja = {
  ler(chave, padrao) {
    try { const v = localStorage.getItem('estudo-' + chave); return v === null ? padrao : JSON.parse(v); } catch { return padrao; }
  },
  gravar(chave, valor) { localStorage.setItem('estudo-' + chave, JSON.stringify(valor)); },
};

// ---------- Avisos rápidos ----------
function aviso(texto, tipo = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + tipo;
  el.textContent = texto;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

// ---------- Som ----------
let audio = null, mestre = null;
const nosAtivos = new Set();
function obterAudio() {
  audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  if (!mestre) { mestre = audio.createGain(); mestre.gain.value = 0.8; mestre.connect(audio.destination); }
  return audio;
}
function silenciar() {
  for (const o of nosAtivos) { try { o.stop(); } catch {} }
  nosAtivos.clear();
}
const freqMidi = midi => 440 * 2 ** ((midi - 69) / 12);

// som parecido com órgão: fundamental + alguns harmônicos, ataque e saída suaves
function tocarNota(midi, quando, dur, vol = 0.06) {
  obterAudio();
  quando = quando ?? audio.currentTime;
  const f = freqMidi(midi);
  const g = audio.createGain();
  g.connect(mestre);
  g.gain.setValueAtTime(0, quando);
  g.gain.linearRampToValueAtTime(vol, quando + 0.02);
  g.gain.setValueAtTime(vol, quando + Math.max(0.03, dur - 0.05));
  g.gain.linearRampToValueAtTime(0, quando + dur + 0.1);
  for (const [h, a] of [[1, 1], [2, 0.4], [3, 0.15], [4, 0.1]]) {
    const o = audio.createOscillator(), ga = audio.createGain();
    o.frequency.value = f * h; ga.gain.value = a;
    o.connect(ga).connect(g);
    o.start(quando); o.stop(quando + dur + 0.15);
    nosAtivos.add(o); o.onended = () => nosAtivos.delete(o);
  }
}

// clique de metrônomo: forte (tempo 1), tempo, sub (subdivisão) ou bloco (som de madeira, para ritmo)
function somClique(tipo, quando) {
  obterAudio();
  quando = quando ?? audio.currentTime;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = { forte: 1500, tempo: 1000, sub: 700, bloco: 520 }[tipo] || 1000;
  if (tipo === 'bloco') o.type = 'triangle';
  g.gain.setValueAtTime(tipo === 'sub' ? 0.12 : 0.35, quando);
  g.gain.exponentialRampToValueAtTime(0.0001, quando + (tipo === 'bloco' ? 0.12 : 0.06));
  o.connect(g).connect(audio.destination);
  o.start(quando); o.stop(quando + 0.13);
}

// ---------- Nomes das notas ----------
const LETRA_PT = { C: 'dó', D: 'ré', E: 'mi', F: 'fá', G: 'sol', A: 'lá', B: 'si' };
const NOTAS_CROMATICAS = ['dó', 'dó♯', 'ré', 'mi♭', 'mi', 'fá', 'fá♯', 'sol', 'sol♯', 'lá', 'si♭', 'si'];
// nome a partir da "classe tonal" (tpc) do MuseScore, que diz a grafia certa (ex.: si♭ e não lá♯)
function nomePorTpc(tpc) {
  const letra = 'FCGDAEB'[((tpc + 1) % 7 + 7) % 7];
  const alt = Math.floor((tpc + 1) / 7) - 2;
  return LETRA_PT[letra] + (alt > 0 ? '♯'.repeat(alt) : '♭'.repeat(-alt));
}

// ---------- Compassos e marcação ----------
// beats: onde cada tempo "cai"; ctrl: ponto de curva do trajeto do tempo i até o i+1 (quadro de 300x300)
const PADROES = {
  2: { beats: [[150, 250], [185, 165]], ctrl: [[215, 225], [120, 40]], dir: ['↓ baixo', '↑ cima'] },
  3: { beats: [[150, 250], [235, 205], [165, 85]],
       ctrl: [[195, 175], [265, 105], [140, 120]], dir: ['↓ baixo', '→ fora', '↑ cima'] },
  4: { beats: [[150, 250], [75, 200], [230, 200], [170, 85]],
       ctrl: [[110, 160], [150, 250], [255, 105], [140, 120]], dir: ['↓ baixo', '← dentro', '→ fora', '↑ cima'] },
  6: { beats: [[150, 250], [125, 230], [65, 200], [225, 200], [250, 180], [170, 85]],
       ctrl: [[125, 195], [90, 195], [145, 245], [230, 165], [255, 105], [140, 120]],
       dir: ['↓ baixo', '↓ baixo', '← dentro', '→ fora', '→ fora', '↑ cima'] },
};

// Valor de cada figura, em colcheias
const VALOR = { 'colcheia': 1, 'semínima': 2, 'semínima pontuada': 3, 'mínima': 4, 'mínima pontuada': 6, 'semibreve': 8 };

// Compassos: padrão da mão, subdivisões por movimento, figura que vale cada movimento.
// "detalhada" = marcar cada figura (usado em andamento lento).
const COMPASSOS = {
  '2/4':  { pad: 2, sub: 1, unidade: 'semínima' },
  '3/4':  { pad: 3, sub: 1, unidade: 'semínima' },
  '4/4':  { pad: 4, sub: 1, unidade: 'semínima' },
  '2/2':  { pad: 2, sub: 1, unidade: 'mínima' },
  '3/2':  { pad: 3, sub: 1, unidade: 'mínima' },
  '3/8':  { pad: 3, sub: 1, unidade: 'colcheia' },
  '6/8':  { pad: 2, sub: 3, unidade: 'semínima pontuada', detalhada: { pad: 6, sub: 1, unidade: 'colcheia' } },
  '9/8':  { pad: 3, sub: 3, unidade: 'semínima pontuada' },
  '12/8': { pad: 4, sub: 3, unidade: 'semínima pontuada' },
  '6/4':  { pad: 2, sub: 3, unidade: 'mínima pontuada', detalhada: { pad: 6, sub: 1, unidade: 'semínima' } },
  '9/4':  { pad: 3, sub: 3, unidade: 'mínima pontuada' },
};
const composto = c => COMPASSOS[c].sub > 1;
function config(compasso, marcacao) {
  const c = COMPASSOS[compasso] || COMPASSOS['4/4'];
  return (marcacao === 'detalhada' && c.detalhada) ? c.detalhada : c;
}

// ---------- Páginas (#hinos, #treinos, #afinador, #progresso) ----------
const PAGINAS = ['hinos', 'treinos', 'afinador', 'progresso'];
function paginaAtual() {
  const p = location.hash.slice(1).split('/')[0];
  return PAGINAS.includes(p) ? p : 'hinos';
}
