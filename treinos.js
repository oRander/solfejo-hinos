// Aba Treinos: leitura de notas, figuras e compassos, intervalos (ouvido) e ritmo.

// ---------- Desenho de pequenas pautas ----------
// itens: [{ keys, duration, dots }]; op: { clef, time, largura }
function desenharPauta(el, itens, op = {}) {
  const VF = Vex.Flow;
  el.innerHTML = '';
  const largura = op.largura || 240;
  const r = new VF.Renderer(el, VF.Renderer.Backends.SVG);
  r.resize(largura + 20, 185);
  const ctx = r.getContext();
  ctx.scale(1.25, 1.25);
  const stave = new VF.Stave(5, 28, largura / 1.25);
  if (op.clef) stave.addClef(op.clef);
  if (op.time) stave.addTimeSignature(op.time);
  stave.setContext(ctx).draw();
  if (!itens.length) return [];
  const notas = itens.map(i => {
    const n = new VF.StaveNote({ keys: i.keys, duration: i.duration, dots: i.dots || 0, clef: op.clef || 'treble', auto_stem: true });
    for (let d = 0; d < (i.dots || 0); d++) VF.Dot.buildAndAttach([n], { all: true });
    return n;
  });
  const voz = new VF.Voice({ num_beats: 4, beat_value: 4 }).setMode(VF.Voice.Mode.SOFT).addTickables(notas);
  const grupos = op.time && op.time.endsWith('/8') ? { groups: [new VF.Fraction(3, 8)] } : {};
  const feixes = op.feixes ? VF.Beam.generateBeams(notas, grupos) : [];
  new VF.Formatter().joinVoices([voz]).format([voz], stave.getNoteEndX() - stave.getNoteStartX() - 10);
  voz.draw(ctx, stave);
  feixes.forEach(b => b.setContext(ctx).draw());
  return notas;
}

const SEMITOM = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const midiDaTecla = k => { const [l, o] = k.split('/'); return SEMITOM[l[0]] + (Number(o) + 1) * 12; };
const nomeDaTecla = k => LETRA_PT[k[0].toUpperCase()];
// anda n notas (graus) para cima ou para baixo: deslocar('e/4', -2) = 'c/4'
function deslocar(k, n) {
  const ordem = 'cdefgab', [l, o] = k.split('/');
  const g = ordem.indexOf(l) + Number(o) * 7 + n;
  return `${ordem[((g % 7) + 7) % 7]}/${Math.floor(g / 7)}`;
}
function faixa(de, ate) {
  const ordem = 'cdefgab', out = [];
  let [l, o] = de.split('/'); o = Number(o);
  let i = ordem.indexOf(l);
  while (true) {
    const k = `${ordem[i]}/${o}`; out.push(k);
    if (k === ate) return out;
    i++; if (i === 7) { i = 0; o++; }
  }
}

// ---------- Geradores de perguntas ----------
const FIGURAS = [
  { n: 'Semibreve', d: 'w', v: 4 }, { n: 'Mínima', d: 'h', v: 2 }, { n: 'Semínima', d: 'q', v: 1 },
  { n: 'Colcheia', d: '8', v: 0.5 }, { n: 'Semicolcheia', d: '16', v: 0.25 }, { n: 'Fusa', d: '32', v: 0.125 },
];
const fmt = v => String(v).replace('.', ',');
function opcoesCom(certa, todas, n = 4) {
  return embaralhar([certa, ...embaralhar(todas.filter(x => x !== certa)).slice(0, n - 1)]);
}

const TREINOS = {
  notas: {
    titulo: '🎼 Leitura de notas', desc: 'Veja a nota na pauta e diga o nome dela.',
    niveis: ['Clave de sol', 'Clave de fá', 'Clave de sol e de fá misturadas'],
    gerar(nivel) {
      // da 1ª à 5ª linha da pauta, mais "fora" notas acima e abaixo (espaços e linhas suplementares)
      const fora = Number($('notasFora').value);
      const PAUTAS = { treble: ['e/4', 'f/5'], bass: ['g/2', 'a/3'] };
      const clef = nivel === 2 ? sorteio(['treble', 'bass']) : nivel === 1 ? 'bass' : 'treble';
      const [baixo, alto] = PAUTAS[clef];
      const notas = faixa(deslocar(baixo, -fora), deslocar(alto, fora));
      let k; do { k = sorteio(notas); } while (k === this.ultima && notas.length > 1);
      this.ultima = k;
      return {
        texto: 'Qual é esta nota?',
        desenhar: el => desenharPauta(el, [{ keys: [k], duration: 'w' }], { clef, largura: 200 }),
        opcoes: ['dó', 'ré', 'mi', 'fá', 'sol', 'lá', 'si'], fixas: true,
        certa: nomeDaTecla(k),
        aoResponder: () => tocarNota(midiDaTecla(k), null, 0.9, 0.08),
      };
    },
  },

  teoria: {
    titulo: '📚 Figuras e compassos', desc: 'Nomes e valores das figuras, pausas, compassos e marcação.',
    niveis: ['Figuras e pausas', 'Compassos e marcação', 'Tudo misturado'],
    gerar(nivel) {
      const figuras = [
        () => { const f = sorteio(FIGURAS); return { texto: 'Qual é o nome desta figura?', pauta: [{ keys: ['b/4'], duration: f.d }], certa: f.n, opcoes: opcoesCom(f.n, FIGURAS.map(x => x.n)) }; },
        () => { const f = sorteio(FIGURAS.slice(0, 5)); const nome = 'Pausa de ' + f.n.toLowerCase();
          return { texto: 'Qual é esta pausa?', pauta: [{ keys: ['b/4'], duration: f.d + 'r' }], certa: nome, opcoes: opcoesCom(nome, FIGURAS.slice(0, 5).map(x => 'Pausa de ' + x.n.toLowerCase())) }; },
        () => { const i = Math.floor(Math.random() * 4), j = i + 1 + Math.floor(Math.random() * Math.min(3, 5 - i));
          const r = 2 ** (j - i);
          return { texto: `Quantas ${FIGURAS[j].n.toLowerCase()}s cabem em uma ${FIGURAS[i].n.toLowerCase()}?`, certa: String(r), opcoes: opcoesCom(String(r), ['2', '4', '8', '16', '32']) }; },
        () => { const f = sorteio(FIGURAS.slice(0, 4)); const v = fmt(f.v * 1.5);
          return { texto: `Se a semínima vale 1 tempo, quanto vale uma ${f.n.toLowerCase()} pontuada?`, pauta: [{ keys: ['b/4'], duration: f.d, dots: 1 }],
            certa: v, opcoes: opcoesCom(v, ['6', '3', '1,5', '0,75', '2', '4']) }; },
      ];
      const compassos = [
        () => { const c = sorteio(['2/4', '3/4', '4/4', '2/2', '3/2', '3/8']); const n = c.split('/')[0];
          return { texto: `Quantos tempos tem o compasso ${c}?`, pauta: [], time: c, certa: n, opcoes: ['2', '3', '4', '6'], fixas: true }; },
        () => { const c = sorteio(['2/4', '3/4', '4/4', '2/2', '3/2', '3/8']); const u = { 4: 'Semínima', 2: 'Mínima', 8: 'Colcheia' }[c.split('/')[1]];
          return { texto: `No compasso ${c}, qual figura vale 1 tempo?`, pauta: [], time: c, certa: u, opcoes: ['Semibreve', 'Mínima', 'Semínima', 'Colcheia'], fixas: true }; },
        () => { const c = sorteio(Object.keys(COMPASSOS));
          return { texto: `O compasso ${c} é simples ou composto?`, pauta: [], time: c, certa: composto(c) ? 'Composto' : 'Simples', opcoes: ['Simples', 'Composto'], fixas: true }; },
        () => { const c = sorteio(['2/4', '3/4', '4/4']); const pad = PADROES[COMPASSOS[c].pad]; const t = Math.floor(Math.random() * pad.dir.length);
          const mapa = { baixo: '↓ Para baixo', dentro: '← Para dentro', fora: '→ Para fora', cima: '↑ Para cima' };
          const certa = mapa[pad.dir[t].split(' ')[1]];
          return { texto: `No compasso ${c}, para onde vai a mão no tempo ${t + 1}?`, pauta: [], time: c, certa, opcoes: Object.values(mapa), fixas: true }; },
        () => { const c = sorteio(['2/4', '3/4', '4/4', '6/8']);
          return { texto: `No compasso ${c}, qual é o tempo forte?`, pauta: [], time: c, certa: 'Tempo 1', opcoes: ['Tempo 1', 'Tempo 2', 'Último tempo'], fixas: true }; },
      ];
      const grupo = nivel === 0 ? figuras : nivel === 1 ? compassos : sorteio([figuras, compassos]);
      const q = sorteio(grupo)();
      if (q.pauta) { const p = q.pauta, time = q.time; q.desenhar = el => desenharPauta(el, p, { time, largura: time && !p.length ? 120 : 180 }); }
      return q;
    },
  },

  intervalos: {
    titulo: '👂 Intervalos', desc: 'Ouça duas notas e diga a distância entre elas.',
    niveis: ['Fácil · 2ª, 3ª, 4ª, 5ª e 8ª maiores/justas', 'Médio · com as menores', 'Difícil · todos'],
    gerar(nivel) {
      const TODOS = [[1, '2ª menor'], [2, '2ª maior'], [3, '3ª menor'], [4, '3ª maior'], [5, '4ª justa'], [6, 'Trítono'],
        [7, '5ª justa'], [8, '6ª menor'], [9, '6ª maior'], [10, '7ª menor'], [11, '7ª maior'], [12, '8ª justa']];
      const usar = [[2, 4, 5, 7, 12], [1, 2, 3, 4, 5, 7, 8, 9, 12], TODOS.map(x => x[0])][nivel];
      const lista = TODOS.filter(x => usar.includes(x[0]));
      const [st, nome] = sorteio(lista);
      const raiz = 55 + Math.floor(Math.random() * 12);
      const tocar = () => {
        const t = obterAudio().currentTime + 0.05;
        tocarNota(raiz, t, 0.7, 0.08); tocarNota(raiz + st, t + 0.8, 0.7, 0.08);
        tocarNota(raiz, t + 1.7, 0.9, 0.06); tocarNota(raiz + st, t + 1.7, 0.9, 0.06);
      };
      const nm = m => NOTAS_CROMATICAS[m % 12];
      return {
        texto: 'Que intervalo é este?', tocar, opcoes: lista.map(x => x[1]), fixas: true, certa: nome,
        explicar: `${nm(raiz)} → ${nm(raiz + st)} (${st} ${st === 1 ? 'semitom' : 'semitons'})`,
      };
    },
  },

  ritmo: {
    titulo: '🥁 Ritmo', desc: 'Toque no tempo certo cada nota do ritmo.',
    niveis: ['Fácil · semínimas e mínimas', 'Médio · com colcheias e pausas', 'Difícil · com pontuadas'],
  },
};

// ---------- Menu ----------
$('menuTreinos').innerHTML = Object.entries(TREINOS).map(([k, t]) => {
  const [ico, ...nome] = t.titulo.split(' ');
  return `<a class="cartao" href="#treinos/${k}"><span class="ico">${ico}</span><span><b>${nome.join(' ')}</b><small>${t.desc}</small></span></a>`;
}).join('');

const quiz = { tipo: null, nivel: 0, certas: 0, total: 0, seq: 0, q: null };

function abrirTreino(tipo) {
  pararRitmo();
  if (!TREINOS[tipo]) { $('menuTreinos').hidden = false; $('treinoArea').hidden = true; return; }
  const T = TREINOS[tipo];
  Object.assign(quiz, { tipo, certas: 0, total: 0, seq: 0, nivel: loja.ler('nivel-' + tipo, 0) });
  if (quiz.nivel >= T.niveis.length) quiz.nivel = 0;
  $('notasFora').hidden = tipo !== 'notas';
  $('menuTreinos').hidden = true; $('treinoArea').hidden = false;
  $('treinoTitulo').textContent = T.titulo;
  $('treinoNivel').innerHTML = T.niveis.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  $('treinoNivel').value = quiz.nivel;
  $('quiz').hidden = tipo === 'ritmo'; $('ritmo').hidden = tipo !== 'ritmo';
  atualizarPlacar();
  if (tipo === 'ritmo') novoRitmo(); else novaPergunta();
}
$('notasFora').value = loja.ler('notas-fora', 4);
$('notasFora').addEventListener('change', () => {
  loja.gravar('notas-fora', Number($('notasFora').value));
  quiz.seq = 0; atualizarPlacar(); novaPergunta();
});
$('treinoNivel').addEventListener('change', () => {
  quiz.nivel = Number($('treinoNivel').value);
  loja.gravar('nivel-' + quiz.tipo, quiz.nivel);
  quiz.seq = 0; atualizarPlacar();
  if (quiz.tipo === 'ritmo') novoRitmo(); else novaPergunta();
});

function atualizarPlacar() {
  $('qCertas').textContent = quiz.certas; $('qTotal').textContent = quiz.total; $('qSeq').textContent = quiz.seq;
}

// ---------- Perguntas de múltipla escolha ----------
function novaPergunta() {
  const q = TREINOS[quiz.tipo].gerar(quiz.nivel);
  quiz.q = q;
  $('qPergunta').textContent = q.texto;
  $('qDesenho').hidden = !q.desenhar;
  if (q.desenhar) q.desenhar($('qDesenho'));
  $('qOpcoes').innerHTML = q.opcoes.map(o => `<button data-o="${esc(o)}">${esc(o)}</button>`).join('');
  $('qFeedback').textContent = ''; $('qFeedback').className = 'feedback';
  $('qAcoes').innerHTML = q.tocar ? '<button class="ghost" id="ouvirDeNovo">🔊 Ouvir de novo</button>' : '';
  if (q.tocar) { $('ouvirDeNovo').onclick = q.tocar; q.tocar(); }
}

$('qOpcoes').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const q = quiz.q, acertou = b.dataset.o === q.certa;
  $('qOpcoes').querySelectorAll('button').forEach(x => {
    x.disabled = true;
    if (x.dataset.o === q.certa) x.classList.add('certa');
  });
  if (!acertou) b.classList.add('errada');
  quiz.total++;
  registrarTreino(quiz.tipo, acertou);
  q.aoResponder?.(acertou);
  const extra = q.explicar ? ` · ${q.explicar}` : '';
  if (acertou) {
    quiz.certas++; quiz.seq++;
    $('qFeedback').textContent = (quiz.seq >= 5 && quiz.seq % 5 === 0 ? `🔥 ${quiz.seq} seguidas! ` : 'Certo! ') + extra.replace(' · ', '');
    $('qFeedback').className = 'feedback ok';
    ganharXP(quiz.seq % 5 === 0 ? 3 : 1);
    setTimeout(() => { if (quiz.q === q) novaPergunta(); }, q.tocar ? 1600 : 1000);
  } else {
    quiz.seq = 0;
    $('qFeedback').textContent = `A resposta certa é: ${q.certa}${extra}`;
    $('qFeedback').className = 'feedback erro';
    $('qAcoes').innerHTML = (q.tocar ? '<button class="ghost" id="ouvirDeNovo">🔊 Ouvir de novo</button>' : '') + '<button id="continuar">Continuar</button>';
    if (q.tocar) $('ouvirDeNovo').onclick = q.tocar;
    $('continuar').onclick = novaPergunta;
  }
  atualizarPlacar();
});

// ---------- Ritmo ----------
// Blocos de figuras que ocupam tempos inteiros, em semicolcheias (s), por nível: [fácil, médio, difícil].
// Simples escritos para o denominador 4 (no /2 tudo dobra); compostos com o tempo = semínima pontuada.
const nota = (d, s, extra = {}) => ({ d, s, ...extra });
const BLOCOS_SIMPLES = [
  [[nota('q', 4)], [nota('h', 8)], [nota('h', 12, { dots: 1 })]],
  [[nota('8', 2), nota('8', 2)], [nota('qr', 4, { p: true })]],
  [[nota('q', 6, { dots: 1 }), nota('8', 2)], [nota('8r', 2, { p: true }), nota('8', 2)]],
];
const BLOCOS_COMPOSTOS = [
  [[nota('q', 6, { dots: 1 })], [nota('q', 4), nota('8', 2)], [nota('h', 12, { dots: 1 })]],
  [[nota('8', 2), nota('8', 2), nota('8', 2)], [nota('qr', 6, { p: true, dots: 1 })]],
  [[nota('8', 3, { dots: 1 }), nota('16', 1), nota('8', 2)], [nota('8r', 2, { p: true }), nota('8', 2), nota('8', 2)]],
];
const DOBRO = { q: 'h', h: 'w', '8': 'q', '16': '8', qr: 'hr', '8r': 'qr' };
const COMPASSOS_RITMO = ['2/4', '3/4', '4/4', '2/2', '3/2', '6/8', '9/8', '12/8'];

// como se conta cada compasso: quantos tempos e quantas semicolcheias por tempo
function infoCompasso(c) {
  const [n, d] = c.split('/').map(Number);
  if (d === 8) return { tempos: n / 3, porTempo: 6, composto: true };
  return { tempos: n, porTempo: d === 2 ? 8 : 4, composto: false };
}
$('rCompasso').innerHTML = COMPASSOS_RITMO.map(c => `<option>${c}</option>`).join('');
$('rCompasso').value = loja.ler('ritmo-compasso', '4/4');
$('rCompasso').addEventListener('change', () => { loja.gravar('ritmo-compasso', $('rCompasso').value); pararRitmo(); novoRitmo(); });
const ritmo = { figuras: [], bpm: 70, fim: 0, toques: [], esperados: [], timer: null, ouvindo: false, vf: [], anim: 0 };
const MSG_INICIAL = 'Aperte <b>🔊 Ouvir</b> para escutar o ritmo, ou <b>▶ Começar</b> para tocar.';

function novoRitmo() {
  const c = $('rCompasso').value, info = infoCompasso(c);
  const dobra = info.porTempo === 8;
  const usar = (info.composto ? BLOCOS_COMPOSTOS : BLOCOS_SIMPLES).slice(0, quiz.nivel + 1).flat()
    .map(bl => bl.map(f => dobra ? { ...f, d: DOBRO[f.d], s: f.s * 2 } : f));
  const total = info.tempos * info.porTempo, minimo = Math.min(3, info.tempos);
  let figs, tentativas = 0;
  do {
    figs = []; let s = 0;
    while (s < total) {
      const bloco = sorteio(usar.filter(x => x.reduce((a, f) => a + f.s, 0) <= total - s));
      figs.push(...bloco); s += bloco.reduce((a, f) => a + f.s, 0);
    }
  } while (tentativas++ < 200 && (figs.filter(f => !f.p).length < minimo || figs[0].p && quiz.nivel < 2));
  figs.forEach(f => { f.b = f.s / info.porTempo; });   // duração em tempos (o que a contagem marca)
  Object.assign(ritmo, { figuras: figs, compasso: c, tempos: info.tempos, composto: info.composto });
  $('rTempos').innerHTML = Array.from({ length: info.tempos }, (_, i) => `<span>${i + 1}</span>`).join('');
  $('rDica').textContent = info.composto
    ? `${c} é composto: conta-se em ${info.tempos}, e cada tempo vale uma semínima pontuada (3 colcheias). Na contagem, os cliques fracos marcam as colcheias.`
    : `${c}: conta-se em ${info.tempos}, e cada tempo vale uma ${info.porTempo === 8 ? 'mínima' : 'semínima'}.`;
  desenharRitmo();
  $('rResultado').innerHTML = '';
  $('rFeedback').textContent = '';
  mostrarContagem('', MSG_INICIAL, -1);
  $('rFeedback').className = 'feedback';
}
function desenharRitmo() {
  ritmo.vf = desenharPauta($('rDesenho'), ritmo.figuras.map(f => ({ keys: ['b/4'], duration: f.d, dots: f.dots })), { time: ritmo.compasso, largura: 300, feixes: true });
}

function iniciarRitmo(soOuvir) {
  pararRitmo();
  const a = obterAudio();
  ritmo.bpm = Number($('rBpm').value);
  const nt = ritmo.tempos;
  const tb = 60 / ritmo.bpm, t0 = a.currentTime + 0.2, tm = t0 + nt * tb;
  for (let i = 0; i < nt; i++) {
    somClique(i === 0 ? 'forte' : 'tempo', t0 + i * tb);
    if (ritmo.composto) { somClique('sub', t0 + (i + 1 / 3) * tb); somClique('sub', t0 + (i + 2 / 3) * tb); }
  }
  for (let i = 0; i < nt; i++) somClique('sub', tm + i * tb);
  let b = 0; ritmo.esperados = [];
  for (const f of ritmo.figuras) {
    if (!f.p) { ritmo.esperados.push(tm + b * tb); if (soOuvir) somClique('bloco', tm + b * tb); }
    b += f.b;
  }
  Object.assign(ritmo, { toques: [], ouvindo: !soOuvir, fim: tm + nt * tb + 0.35, t0, tm, tb, soOuvir });
  $('rResultado').innerHTML = '';
  $('rFeedback').textContent = ''; $('rFeedback').className = 'feedback';
  ritmo.timer = setTimeout(() => {
    pararAnimacao();
    if (soOuvir) mostrarContagem('', 'Agora é a sua vez: aperte <b>▶ Começar</b>.', -1); else avaliarRitmo();
  }, (ritmo.fim - a.currentTime) * 1000);
  ritmo.anim = requestAnimationFrame(animarRitmo);
}
function pararRitmo() { clearTimeout(ritmo.timer); ritmo.ouvindo = false; pararAnimacao(); }
function pararAnimacao() { cancelAnimationFrame(ritmo.anim); acenderNota(-1); }

function mostrarContagem(classe, msg, tempo) {
  $('rContagem').className = 'contagem-ritmo ' + classe;
  if ($('rMsg').innerHTML !== msg) $('rMsg').innerHTML = msg;
  $('rTempos').querySelectorAll('span').forEach((s, i) => s.classList.toggle('on', i === tempo));
}
function acenderNota(idx) {
  ritmo.vf.forEach((n, i) => {
    const el = n.getSVGElement?.() || document.getElementById('vf-' + n.getAttribute('id'));
    el?.classList.toggle('ativa', i === idx);
  });
}
// contagem grande (1 2 3 4) e depois "Sua vez!", acendendo a nota que deve soar
function animarRitmo() {
  ritmo.anim = requestAnimationFrame(animarRitmo);
  const agora = audio.currentTime, { t0, tm, tb } = ritmo;
  if (agora < t0) return mostrarContagem('conta', 'Prepare-se…', -1);
  if (agora < tm) {
    const n = Math.floor((agora - t0) / tb);
    acenderNota(-1);
    return mostrarContagem('conta', ritmo.soOuvir ? `Contagem: ${n + 1}… (ainda não toca)` : n < ritmo.tempos - 1 ? `Contagem: ${n + 1}… espere` : `${n + 1}… prepare!`, n);
  }
  const pos = (agora - tm) / tb, n = Math.min(ritmo.tempos - 1, Math.floor(pos));
  let b = 0, idx = -1;
  ritmo.figuras.forEach((f, i) => { if (pos >= b && pos < b + f.b) idx = i; b += f.b; });
  acenderNota(idx);
  mostrarContagem('vez', ritmo.soOuvir ? '🔊 Ouça o ritmo' : '👉 SUA VEZ! Toque em cada nota', n);
}

function bater(e) {
  if (e) e.preventDefault();
  $('tapBtn').classList.add('batida'); setTimeout(() => $('tapBtn').classList.remove('batida'), 90);
  if (!ritmo.ouvindo || !audio) return;
  const lat = audio.outputLatency || audio.baseLatency || 0, t = audio.currentTime - lat;
  if (t < ritmo.tm - 0.25) {   // ainda na contagem: não conta como erro
    $('tapBtn').classList.add('cedo'); setTimeout(() => $('tapBtn').classList.remove('cedo'), 250);
    return;
  }
  ritmo.toques.push(t);
}
$('tapBtn').addEventListener('pointerdown', bater);
document.addEventListener('keydown', e => { if (e.code === 'Space' && paginaAtual() === 'treinos' && quiz.tipo === 'ritmo' && !$('ritmo').hidden) bater(e); });

function avaliarRitmo() {
  ritmo.ouvindo = false;
  mostrarContagem('', 'Terminou! Aperte <b>▶ Começar</b> para tentar de novo, ou <b>Outro ritmo</b>.', -1);
  const usados = new Set();
  let ok = 0;
  const partes = ritmo.esperados.map((t, i) => {
    let melhor = -1, erro = Infinity;
    ritmo.toques.forEach((x, j) => { if (!usados.has(j) && Math.abs(x - t) < Math.abs(erro)) { melhor = j; erro = x - t; } });
    if (melhor < 0 || Math.abs(erro) > 0.2) return `<span class="erro">${i + 1}: faltou</span>`;
    usados.add(melhor);
    const ms = Math.round(erro * 1000);
    if (Math.abs(erro) <= 0.15) { ok++; return `<span class="ok">${i + 1}: ${Math.abs(ms) <= 60 ? 'na mosca' : ms < 0 ? 'um pouco antes' : 'um pouco depois'}</span>`; }
    return `<span class="erro">${i + 1}: ${ms < 0 ? 'adiantou' : 'atrasou'}</span>`;
  });
  const sobras = ritmo.toques.length - usados.size;
  const perfeito = ok === ritmo.esperados.length && sobras === 0;
  $('rResultado').innerHTML = partes.join('') + (sobras ? `<span class="erro">${sobras} toque(s) a mais</span>` : '');
  quiz.total++;
  registrarTreino('ritmo', perfeito);
  if (perfeito) {
    quiz.certas++; quiz.seq++;
    $('rFeedback').textContent = '🎉 Ritmo perfeito!'; $('rFeedback').className = 'feedback ok';
    ganharXP(3, 'ritmo');
  } else {
    quiz.seq = 0;
    $('rFeedback').textContent = `${ok} de ${ritmo.esperados.length} notas no tempo. Tente de novo!`; $('rFeedback').className = 'feedback erro';
    if (ok >= ritmo.esperados.length / 2) ganharXP(1);
  }
  atualizarPlacar();
}
$('rComecar').addEventListener('click', () => iniciarRitmo(false));
$('rOuvir').addEventListener('click', () => iniciarRitmo(true));
$('rProximo').addEventListener('click', () => { pararRitmo(); novoRitmo(); });
