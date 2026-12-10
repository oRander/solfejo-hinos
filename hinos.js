// Aba Hinos: lista, marcação da mão, partitura com régua, som, voz em destaque, treino lento e trecho em repetição.

const LIMITE_DETALHADA = 132; // até esse andamento (na figura menor), marca-se cada figura
const ticksMao = (compasso, marcacao) => VALOR[config(compasso, marcacao).unidade] * 240;

// Em compasso composto, "semínima" num 6/8 significa semínima pontuada
function figuraReal(compasso, figura) {
  if (COMPASSOS[compasso] && composto(compasso) && compasso.endsWith('/8') && figura === 'semínima') return 'semínima pontuada';
  return figura;
}
function marcacaoPadrao(compasso, figura, bpm) {
  const c = COMPASSOS[compasso];
  if (!c?.detalhada) return 'agrupada';
  const rapidez = bpm * VALOR[figuraReal(compasso, figura)] / VALOR[c.detalhada.unidade];
  return rapidez <= LIMITE_DETALHADA ? 'detalhada' : 'agrupada';
}

const VOZES = ['Soprano', 'Contralto', 'Tenor', 'Baixo'];
const VELOCIDADES = [50, 60, 70, 80, 90, 100];

// ---------- Dados ----------
const hinario5 = HINARIO5.map(([t, numero, titulo, compassos, figura, min, max]) => ({
  key: `${t}${numero}`, numero, titulo, compassos, figura, min, max, arquivo: t === 'c' ? 'coro' : 'hino',
  ordem: t === 'c' ? 1000 + numero : numero, num: t === 'c' ? `C${numero}` : numero,
  rotulo: t === 'c' ? `Coro ${numero}` : `Hino ${numero}`,
}));
let selecionado = null;

function renderFiltros() {
  const usados = [...new Set(hinario5.flatMap(h => h.compassos))]
    .sort((a, b) => Object.keys(COMPASSOS).indexOf(a) - Object.keys(COMPASSOS).indexOf(b));
  $('fCompasso').innerHTML = '<option value="">Todos</option>' + usados.map(c => `<option>${c}</option>`).join('');
}

function renderLista() {
  const fc = $('fCompasso').value, fs = $('fStatus').value;
  const q = $('busca').value.trim().toLowerCase();
  const sem = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const itens = hinario5
    .filter(h => !fc || h.compassos.includes(fc))
    .filter(h => !fs || (fs === 'nao' ? !statusHino(h.key) : statusHino(h.key) === fs))
    .filter(h => !q || String(h.num).toLowerCase().startsWith(q) || sem(h.titulo).includes(sem(q)))
    .sort((a, b) => a.ordem - b.ordem);
  $('lista').innerHTML = itens.length ? itens.map(h => {
    const st = statusHino(h.key);
    return `<div class="item ${h.key === selecionado ? 'sel' : ''}" data-key="${esc(h.key)}">
      <span class="num">${esc(h.num)}</span>
      <span class="marc">${st === 'sei' ? '✅' : st === 'estudando' ? '📖' : ''}</span>
      <span>${esc(h.titulo)}</span>
      <span class="tag">${h.compassos.join(' · ')}</span>
    </div>`;
  }).join('') : `<div class="empty">Nenhum hino encontrado.</div>`;
}

$('lista').addEventListener('click', e => {
  const el = e.target.closest('.item');
  if (!el) return;
  location.hash = 'hinos/' + el.dataset.key;
  abrirHino(el.dataset.key);
});
$('fCompasso').addEventListener('change', renderLista);
$('fStatus').addEventListener('change', renderLista);
$('busca').addEventListener('input', renderLista);

function abrirHino(key) {
  const h = hinario5.find(x => x.key === key);
  if (!h || estado.hino === h) return;
  selecionarHino(h);
  if (matchMedia('(max-width: 860px)').matches) $('painel').scrollIntoView({ behavior: 'smooth' });
}

// ---------- Estado da execução ----------
// O andamento é guardado em ticks por minuto (480 ticks = 1 semínima), assim a velocidade da música
// não muda quando o compasso muda no meio do hino ou quando se troca a marcação (em 2 / em 6).
const estado = {
  hino: null, compasso: '4/4', marcacao: 'agrupada', tpm: 70 * 480, tpmBase: 70 * 480,
  tocando: false, tick: 0, tickBase: 0, t0: 0, ultimoPulso: null, part: null,
  limite: null, proxNota: 0,          // limite: até onde tocar (introdução); proxNota: próxima nota a agendar
  voz: loja.ler('voz', null), nomes: loja.ler('nomes', false),
  trecho: null, marcandoTrecho: 0,    // trecho em repetição {a, b, ia, ib}; 1 = esperando o 1º compasso, 2 = o último
  msEstudo: 0, ultimoQuadro: 0,
};

function bpmAtual() { return Math.round(estado.tpm / ticksMao(estado.compasso, estado.marcacao)); }
function mostrarBpm() {
  const v = bpmAtual(); $('bpmRange').value = v; $('bpmTxt').textContent = v;
  renderVelocidades();
}
function rebase() { estado.tickBase = estado.tick; estado.t0 = performance.now(); }
function setBpm(v) {
  rebase();
  estado.tpm = Math.max(20, Math.min(200, v)) * ticksMao(estado.compasso, estado.marcacao);
  mostrarBpm();
}
$('bpmRange').addEventListener('input', e => setBpm(Number(e.target.value)));

function selecionarHino(h) {
  parar(true);
  limparTrecho();
  selecionado = h.key;
  estado.hino = h;
  $('hinoTitulo').textContent = h.titulo || h.rotulo;
  const and = `${figuraReal(h.compassos[0], h.figura)} = ${h.min}${h.max !== h.min ? '–' + h.max : ''}`;
  $('hinoSub').textContent = `${h.rotulo} · Andamento: ${and}`;
  const medio = Math.round((h.min + h.max) / 2);
  estado.compasso = h.compassos[0];
  estado.marcacao = marcacaoPadrao(h.compassos[0], h.figura, medio);
  estado.tpm = estado.tpmBase = medio * VALOR[figuraReal(h.compassos[0], h.figura)] * 240;
  $('compassoTreino').value = estado.compasso;
  $('estudo').hidden = false;
  mostrarBpm(); renderChips(); atualizarPainel(); renderLista(); renderStatusHino();
  carregarPartitura(h);
}

function trocarCompasso(compasso) {
  estado.compasso = compasso;
  $('compassoTreino').value = compasso;
  if (!COMPASSOS[compasso].detalhada) estado.marcacao = 'agrupada';
  mostrarBpm(); renderChips(); atualizarPainel();
}

$('compassoTreino').addEventListener('change', e => {
  parar(true);
  limparTrecho();
  const bpm = bpmAtual();
  estado.hino = null; selecionado = null; estado.part = null; $('intro').disabled = true;
  $('hinoTitulo').textContent = 'Treino livre';
  $('hinoSub').textContent = 'Escolha um hino da lista ou um compasso abaixo.';
  $('estudo').hidden = true;
  mostrarMsg('Escolha um hino do Hinário 5 para ver a partitura.');
  trocarCompasso(e.target.value);
  setBpm(bpm);
  renderLista(); renderStatusHino();
  if (location.hash.startsWith('#hinos/')) history.replaceState(null, '', '#hinos');
});

function renderChips() {
  const h = estado.hino;
  $('chipsCompasso').innerHTML = h && h.compassos.length > 1
    ? '<span class="rot">Compassos do hino:</span>' +
      h.compassos.map(c => `<button data-c="${c}" class="${c === estado.compasso ? 'on' : ''}" ${estado.part ? 'disabled' : ''}>${c}</button>`).join('')
    : '';
  const temDetalhada = (h ? h.compassos : [estado.compasso]).some(c => COMPASSOS[c]?.detalhada);
  const c = COMPASSOS[estado.compasso].detalhada ? estado.compasso : (h?.compassos.find(x => COMPASSOS[x]?.detalhada));
  $('chipsMarcacao').innerHTML = temDetalhada
    ? `<span class="rot">Marcar o ${c}:</span>` + ['agrupada', 'detalhada'].map(m => `<button data-m="${m}" class="${m === estado.marcacao ? 'on' : ''}">
        em ${config(c, m).pad}</button>`).join('')
    : '';
}
$('chipsCompasso').addEventListener('click', e => { const c = e.target.dataset.c; if (c && !estado.part) trocarCompasso(c); });
$('chipsMarcacao').addEventListener('click', e => {
  const m = e.target.dataset.m; if (!m) return;
  estado.marcacao = m;
  mostrarBpm(); renderChips(); atualizarPainel();
});

function atualizarPainel() {
  const c = config(estado.compasso, estado.marcacao);
  const p = PADROES[c.pad];
  $('passos').innerHTML = p.dir.map((d, i) => {
    const [seta, ...nome] = d.split(' ');
    return `<li data-i="${i}"><span class="seta">${seta}</span><small>${i + 1} ${nome.join(' ')}</small></li>`;
  }).join('');
  let txt;
  if (c.sub > 1) {
    txt = `${estado.compasso} é composto: cada movimento da mão vale uma ${c.unidade} (3 subdivisões), por isso a marcação fica em ${c.pad} tempos. O metrônomo toca as subdivisões mais baixo.`;
  } else if (COMPASSOS[estado.compasso].detalhada) {
    txt = `${estado.compasso} em ${c.pad}: cada movimento vale uma ${c.unidade}. É o desenho do compasso de 2 com cada tempo dividido em três; usado quando o andamento é lento.`;
  } else {
    txt = `${estado.compasso}: cada movimento da mão vale uma ${c.unidade}.`;
  }
  $('explica').textContent = txt + ' O andamento é contado em movimentos da mão por minuto.';
}

// ---------- Situação do hino (estudando / sei solfejar) ----------
function renderStatusHino() {
  const h = estado.hino;
  $('statusHino').hidden = !h;
  if (!h) return;
  const st = statusHino(h.key);
  $('statusHino').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.s === st));
}
$('statusHino').addEventListener('click', e => {
  const s = e.target.closest('button')?.dataset.s;
  if (!s || !estado.hino) return;
  definirStatusHino(estado.hino.key, s);
  renderStatusHino(); renderLista();
  if (statusHino(estado.hino.key) === 'sei') aviso('✅ Marcado como "Sei solfejar"');
});

// ---------- Voz em destaque, nomes das notas, velocidade e trecho ----------
function renderEstudo() {
  $('chipsVoz').innerHTML = '<span class="rot">Minha voz:</span>' +
    [null, 0, 1, 2, 3].map(v => `<button data-v="${v ?? ''}" class="${v === estado.voz ? 'on' : ''}">${v === null ? 'Todas' : VOZES[v]}</button>`).join('');
  $('nomesNotas').checked = estado.nomes;
  renderVelocidades();
}
function renderVelocidades() {
  if (!estado.hino) return;
  const pct = Math.round(estado.tpm / estado.tpmBase * 100);
  $('chipsVelocidade').innerHTML = '<span class="rot">Velocidade:</span>' +
    VELOCIDADES.map(v => `<button data-p="${v}" class="${Math.abs(pct - v) <= 2 ? 'on' : ''}">${v}%</button>`).join('');
}
$('chipsVoz').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  estado.voz = b.dataset.v === '' ? null : Number(b.dataset.v);
  loja.gravar('voz', estado.voz);
  renderEstudo(); redesenhar();
});
$('nomesNotas').addEventListener('change', () => {
  estado.nomes = $('nomesNotas').checked;
  loja.gravar('nomes', estado.nomes);
  redesenhar();
});
$('chipsVelocidade').addEventListener('click', e => {
  const p = Number(e.target.closest('button')?.dataset.p); if (!p) return;
  rebase();
  estado.tpm = estado.tpmBase * p / 100;
  mostrarBpm();
});

$('trechoBtn').addEventListener('click', () => {
  if (estado.trecho || estado.marcandoTrecho) { limparTrecho(); return; }
  if (!estado.part) return;
  estado.marcandoTrecho = 1;
  $('trechoBtn').classList.add('loop-on');
  $('trechoBtn').textContent = '✕ Cancelar';
  $('dicaTrecho').textContent = 'Toque no PRIMEIRO compasso do trecho, na partitura.';
});
function limparTrecho() {
  estado.trecho = null; estado.marcandoTrecho = 0;
  $('trechoBtn').classList.remove('loop-on');
  $('trechoBtn').textContent = '🔁 Repetir trecho';
  $('dicaTrecho').textContent = '';
  document.querySelector('#scoreInner .trecho')?.remove();
}
function desenharTrecho() {
  document.querySelector('#scoreInner .trecho')?.remove();
  const t = estado.trecho, part = estado.part;
  if (!t || !part) return;
  const d = document.createElement('div');
  d.className = 'trecho';
  d.style.left = part.seq[t.ia].x0 + 'px';
  d.style.width = (part.seq[t.ib].x1 - part.seq[t.ia].x0) + 'px';
  $('scoreInner').appendChild(d);
}

function redesenhar() {
  if (!estado.part) return;
  desenharPartitura($('scoreInner'), estado.part, { voz: estado.voz, nomes: estado.nomes });
  desenharTrecho();
}

// ---------- Partitura ----------
// Cada instrumento lê o hinário na sua afinação (fonte: descrição dos repositórios do Hinário 5)
const INSTRUMENTOS = [
  ['do', 'Violino'], ['do', 'Violoncelo'], ['do', 'Órgão'], ['do', 'Flauta'], ['do', 'Oboé'], ['do', 'Fagote'],
  ['do', 'Trombone'], ['do', 'Bombardino'], ['do', 'Tuba'],
  ['sib', 'Clarinete'], ['sib', 'Saxofone soprano'], ['sib', 'Saxofone tenor'], ['sib', 'Trompete'],
  ['sib', 'Cornet'], ['sib', 'Flugelhorn'], ['sib', 'Trompa em Si♭'],
  ['mib-2s', 'Saxofone alto'], ['mib-2s', 'Saxofone barítono'], ['mib-2s', 'Clarinete alto'],
  ['fa', 'Trompa em Fá'], ['fa', 'Corne-inglês'],
  ['re', 'Requinta'], ['re', 'Trompete piccolo'],
  ['la', "Oboé d'amore"], ['la', 'Clarinete em Lá'],
  ['sol', 'Flauta contralto'],
];
const GRUPO_AFIN = { do: 'Hinário em Dó', sib: 'Hinário em Si♭', 'mib-2s': 'Hinário em Mi♭', fa: 'Hinário em Fá', re: 'Hinário em Ré', la: 'Hinário em Lá', sol: 'Hinário em Sol' };
$('instrumento').innerHTML = Object.entries(GRUPO_AFIN).map(([a, g]) => `<optgroup label="${g}">` +
  INSTRUMENTOS.filter(i => i[0] === a).map(i => `<option value="${esc(i[1])}">${esc(i[1])}</option>`).join('') + '</optgroup>').join('');
const instrumentoSalvo = localStorage.getItem('solfejo-instrumento');
$('instrumento').value = INSTRUMENTOS.some(i => i[1] === instrumentoSalvo) ? instrumentoSalvo : 'Violino';
const afinacao = () => INSTRUMENTOS.find(i => i[1] === $('instrumento').value)[0];
$('instrumento').addEventListener('change', () => {
  localStorage.setItem('solfejo-instrumento', $('instrumento').value);
  if (estado.hino) { parar(true); limparTrecho(); carregarPartitura(estado.hino); }
});

const cachePartituras = new Map();
let pedidoPartitura = 0;

function mostrarMsg(txt) {
  $('scoreMsg').textContent = txt; $('scoreMsg').hidden = !txt;
  if (txt) $('scoreInner').innerHTML = '';
}

async function carregarPartitura(h) {
  estado.part = null;
  $('intro').disabled = true; $('trechoBtn').disabled = true;
  renderChips(); renderEstudo();
  if (typeof Vex === 'undefined') { mostrarMsg('Não foi possível carregar o desenho da partitura. Verifique a internet e recarregue a página.'); return; }
  const pedido = ++pedidoPartitura;
  const afin = afinacao();
  const chave = `${afin}/${h.arquivo}-${h.numero}`;
  mostrarMsg('Carregando partitura…');
  try {
    let texto = cachePartituras.get(chave);
    if (!texto) {
      const r = await fetch(urlPartitura(afin, h.arquivo, h.numero));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      texto = await r.text();
      cachePartituras.set(chave, texto);
    }
    if (pedido !== pedidoPartitura) return;
    const part = lerPartitura(texto);
    mostrarMsg('');
    estado.part = part;
    redesenhar();
    estado.tick = 0;
    $('intro').disabled = false; $('trechoBtn').disabled = false;
    if (part.estrofes > 1) $('hinoSub').textContent += ` · ${part.estrofes} estrofes`;
    renderChips();
  } catch (err) {
    if (pedido !== pedidoPartitura) return;
    console.error(err);
    mostrarMsg('Não foi possível carregar a partitura deste hino (sem internet?). A marcação continua funcionando.');
  }
}

// clique na partitura: começa daquele compasso, ou marca o trecho a repetir
$('score').addEventListener('click', e => {
  const part = estado.part; if (!part) return;
  const box = $('score').getBoundingClientRect();
  const k = escalaPartitura();
  const desloc = box.width * 0.35 - xDoTick(part, estado.tick) * k;
  const x = (e.clientX - box.left - desloc) / k;
  const idx = part.seq.findIndex(s => x >= s.x0 && x < s.x1);
  if (idx < 0) return;
  if (estado.marcandoTrecho === 1) {
    estado.trecho = { ia: idx, ib: idx };
    estado.marcandoTrecho = 2;
    desenharTrecho();
    $('dicaTrecho').textContent = 'Agora toque no ÚLTIMO compasso do trecho.';
    return;
  }
  if (estado.marcandoTrecho === 2) {
    const t = estado.trecho;
    const primeiro = t.ia;
    t.ia = Math.min(primeiro, idx); t.ib = Math.max(primeiro, idx);
    t.a = part.seq[t.ia].inicio;
    t.b = part.seq[t.ib].inicio + part.medidas[part.seq[t.ib].m].len;
    estado.marcandoTrecho = 0;
    $('trechoBtn').textContent = `🔁 Compassos ${t.ia + 1}–${t.ib + 1} ✕`;
    $('dicaTrecho').innerHTML = 'O trecho vai se repetir. <label style="display:inline-flex;gap:6px;margin:0"><input type="checkbox" id="acelerar" style="width:auto"> Acelerar 5% a cada volta (até 100%)</label>';
    desenharTrecho();
    const tocava = estado.tocando;
    parar();
    estado.tick = t.a;
    if (tocava) tocar();
    return;
  }
  estado.tick = part.seq[idx].inicio; estado.ultimoPulso = null;
  silenciar(); acharProxNota();
  if (estado.tocando) rebase();
});

// ---------- Execução ----------
const telaPequena = matchMedia('(max-width: 700px)');
const escalaPartitura = () => telaPequena.matches ? 0.72 : 1;
function ajustarAlturaPartitura() { $('score').style.height = Math.round(262 * escalaPartitura()) + 'px'; }
telaPequena.addEventListener('change', ajustarAlturaPartitura);
ajustarAlturaPartitura();

// Situação da mão num instante: compasso, tempo atual e quanto já andou até o próximo
function momento(tick) {
  const part = estado.part;
  let ts, pos, chave;
  if (part && part.seq.length) {
    if (tick < 0) {
      const s0 = part.seq[0], M0 = part.medidas[s0.m];
      ts = M0.ts; pos = s0.pos0 + tick; chave = 'c';
    } else {
      const s = segmentoDoTick(part, tick), M = part.medidas[s.m];
      ts = M.ts; pos = s.pos0 + tick - s.inicio; chave = s.inicio;
    }
  } else {
    ts = estado.compasso.split('/').map(Number);
    pos = tick; chave = 'l';
  }
  const nom = nominal(ts);
  if (chave === 'l') chave = Math.floor(pos / nom);
  pos = ((pos % nom) + nom) % nom;
  return { compasso: `${ts[0]}/${ts[1]}`, pos, chave };
}

$('play').addEventListener('click', () => estado.tocando && estado.limite === null ? parar() : (parar(), tocar()));
$('inicio').addEventListener('click', () => { const t = estado.tocando && estado.limite === null; parar(true); if (t) tocar(); });
$('intro').addEventListener('click', () => {
  if (estado.limite !== null) { parar(true); return; }
  if (!estado.part) return;
  parar(true);
  estado.limite = estado.part.fimIntro;
  tocar(true);
  $('intro').textContent = '■ Parar introdução';
});
$('notas').addEventListener('change', () => { if (!$('notas').checked && estado.limite === null) silenciar(); acharProxNota(); });

function tocar(semContagem) {
  obterAudio();
  const part = estado.part, t = estado.trecho;
  if (part && estado.tick >= part.total) estado.tick = 0;
  if (t && t.b && estado.limite === null && (estado.tick < t.a || estado.tick >= t.b)) estado.tick = t.a;
  if (part && !semContagem && $('contagem').checked && part.seq.length) {
    if (estado.tick === 0) {
      const s0 = part.seq[0];
      estado.tick = -(nominal(part.medidas[s0.m].ts) + s0.pos0);
    } else if (t && t.b && estado.tick === t.a) {
      estado.tick = t.a - nominal(part.medidas[part.seq[t.ia].m].ts);
    }
  }
  estado.tocando = true; estado.ultimoPulso = null;
  acharProxNota();
  rebase();
  if (estado.limite === null) $('play').textContent = '❚❚ Pausar';
}

function parar(voltarAoInicio, manterSom) {
  estado.tocando = false;
  if (estado.limite !== null) { estado.limite = null; voltarAoInicio = true; }
  if (!manterSom) silenciar();
  if (voltarAoInicio || estado.tick < 0) estado.tick = estado.trecho?.b ? estado.trecho.a : 0;
  $('play').textContent = '▶ Iniciar';
  $('intro').textContent = '♪ Ouvir introdução';
  $('bigbeat').textContent = '–'; $('status').textContent = '';
  document.querySelectorAll('#passos li').forEach(li => li.classList.remove('on'));
}

function acharProxNota() {
  const ns = estado.part?.notas || [];
  let i = 0;
  while (i < ns.length && ns[i].t < estado.tick - 1) i++;
  estado.proxNota = i;
}

function agendarNotas() {
  const part = estado.part;
  if (!part || !audio || !(estado.limite !== null || $('notas').checked)) return;
  const seg = 60 / estado.tpm, ns = part.notas, adiante = 0.3 / seg, t = estado.trecho?.b ? estado.trecho : null;
  while (estado.proxNota < ns.length && ns[estado.proxNota].t < estado.tick + adiante) {
    const n = ns[estado.proxNota++];
    if (n.t < estado.tick - 2 || (estado.limite !== null && n.t >= estado.limite)) continue;
    if (t && (n.t < t.a || n.t >= t.b)) continue;
    let dur = n.dur;
    if (estado.limite !== null) dur = Math.min(dur, estado.limite - n.t) * (n.t + n.dur >= estado.limite ? 1.6 : 1);
    if (t) dur = Math.min(dur, t.b - n.t);
    const vol = estado.voz === null ? 0.06 : n.partes?.includes(estado.voz) ? 0.1 : 0.018;
    tocarNota(n.som, audio.currentTime + Math.max(0, n.t - estado.tick) * seg, dur * seg * 0.97, vol);
  }
}

function clique(tipo) { if ($('som').checked) somClique(tipo); }

// XP: 1 ponto a cada 30 s de estudo com a mão marcando
function contarEstudo(agora) {
  const dt = estado.ultimoQuadro ? Math.min(agora - estado.ultimoQuadro, 200) : 0;
  estado.ultimoQuadro = agora;
  if (!estado.tocando || estado.tick < 0 || document.hidden) return;
  estado.msEstudo += dt;
  if (estado.msEstudo >= 30000) { estado.msEstudo -= 30000; ganharXP(1, 'estudo do hino'); }
}

const tela = $('tela'), ctx = tela.getContext('2d');
function ponto(p0, c, p1, t) {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
}

function quadro(agora) {
  requestAnimationFrame(quadro);
  contarEstudo(agora);
  if (paginaAtual() !== 'hinos') return;
  const part = estado.part, t = estado.trecho?.b ? estado.trecho : null;
  if (estado.tocando) {
    estado.tick = estado.tickBase + (agora - estado.t0) * estado.tpm / 60000;
    if (estado.limite !== null && estado.tick >= estado.limite) {
      parar(true, true);
      ganharXP(2, 'introdução');
    } else if (t && estado.tick >= t.b) {
      estado.tick = t.a; estado.ultimoPulso = null;
      if ($('acelerar')?.checked && estado.tpm < estado.tpmBase) {
        estado.tpm = Math.min(estado.tpmBase, estado.tpm + estado.tpmBase * 0.05);
        mostrarBpm();
      }
      rebase(); acharProxNota();
      ganharXP(1, 'trecho repetido');
    } else if (part && estado.tick >= part.total) {
      estado.tick = part.total; parar();
      ganharXP(10, 'hino completo');
    } else agendarNotas();
  }
  const mo = momento(estado.tick);
  if (part && mo.compasso !== estado.compasso && COMPASSOS[mo.compasso]) trocarCompasso(mo.compasso);

  const c = config(estado.compasso, estado.marcacao);
  const p = PADROES[c.pad];
  const n = p.beats.length;
  const mao = ticksMao(estado.compasso, estado.marcacao);
  const tempos = mo.pos / mao;
  const tempo = Math.min(Math.floor(tempos), n - 1), frac = tempos - Math.floor(tempos);

  if (estado.tocando) {
    const sub = Math.floor(mo.pos / (mao / c.sub));
    const pulso = `${mo.chave}:${sub}`;
    if (pulso !== estado.ultimoPulso) {
      estado.ultimoPulso = pulso;
      clique(sub % c.sub !== 0 ? 'sub' : tempo === 0 ? 'forte' : 'tempo');
      $('bigbeat').textContent = tempo + 1;
      const antes = estado.tick < 0 || (t && estado.tick < t.a);
      $('status').textContent = estado.limite !== null ? 'Introdução' : antes ? 'Prepare-se…'
        : part && part.estrofes > 1 ? `Estrofe ${segmentoDoTick(part, estado.tick).estrofe} de ${part.estrofes}` : '';
      document.querySelectorAll('#passos li').forEach(li => li.classList.toggle('on', Number(li.dataset.i) === tempo));
    }
  }

  // partitura passando sob a régua
  if (part) {
    const box = $('score').clientWidth;
    const k = escalaPartitura();
    $('scoreInner').style.transform = `translateX(${Math.round(box * 0.35 - xDoTick(part, estado.tick) * k)}px) scale(${k})`;
  }

  // desenho da mão
  const dpr = window.devicePixelRatio || 1, cw = Math.round(tela.clientWidth * dpr), ch = Math.round(tela.clientHeight * dpr);
  if (cw && (tela.width !== cw || tela.height !== ch)) { tela.width = cw; tela.height = ch; }
  // área útil do desenho: x 35–285, y 25–270 (no quadro de 300)
  const s = Math.min(tela.width / 250, tela.height / 245);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, tela.width, tela.height);
  ctx.setTransform(s, 0, 0, s, (tela.width - 250 * s) / 2 - 35 * s, (tela.height - 245 * s) / 2 - 25 * s);
  ctx.lineWidth = 3; ctx.strokeStyle = '#d5dce6'; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = p.beats[i], b = p.beats[(i + 1) % n], k = p.ctrl[i];
    ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(k[0], k[1], b[0], b[1]);
  }
  ctx.stroke();

  const ativoTempo = estado.tocando ? tempo : -1;
  ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  p.beats.forEach((b, i) => {
    const ativo = i === ativoTempo && frac < 0.35;
    ctx.fillStyle = ativo ? '#2f5d8a' : '#fff';
    ctx.strokeStyle = '#2f5d8a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b[0], b[1], 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ativo ? '#fff' : '#2f5d8a';
    ctx.fillText(i + 1, b[0], b[1] + 1);
  });

  // a mão sai rápido do tempo, desacelera no meio do caminho e acelera para cair no próximo
  let pos = p.beats[estado.tocando ? tempo : 0];
  if (estado.tocando) {
    const e = frac < 0.5 ? 0.5 * Math.sin(frac * Math.PI) : 1 - 0.5 * Math.sin(frac * Math.PI);
    pos = ponto(p.beats[tempo], p.ctrl[tempo], p.beats[(tempo + 1) % n], e);
  }
  ctx.fillStyle = '#c0392b';
  ctx.beginPath(); ctx.arc(pos[0], pos[1], 9, 0, Math.PI * 2); ctx.fill();
}

// ---------- Início ----------
$('compassoTreino').innerHTML = Object.keys(COMPASSOS).map(c => `<option>${c}</option>`).join('');
$('compassoTreino').value = '4/4';
renderFiltros(); renderLista(); trocarCompasso('4/4'); renderEstudo(); renderStatusHino();
$('estudo').hidden = true;
requestAnimationFrame(quadro);
