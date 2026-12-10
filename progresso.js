// Progresso: XP, ofensiva diária (como no Duolingo), meta do dia, situação dos hinos e estatísticas.
// Tudo fica salvo no próprio aparelho (localStorage).

const METAS = [
  { xp: 10, nome: 'Leve', tempo: 'uns 5 min por dia' },
  { xp: 20, nome: 'Normal', tempo: 'uns 10 min por dia' },
  { xp: 30, nome: 'Sério', tempo: 'uns 15 min por dia' },
  { xp: 50, nome: 'Intenso', tempo: 'uns 25 min por dia' },
];
const MAX_PROTETORES = 2;

const P = Object.assign({
  meta: null, xp: {}, total: 0,
  atual: 0, recorde: 0, ultimoDia: null, protetores: 0, gelo: [],
  hinos: {}, treinos: {},
}, loja.ler('progresso', {}));
const salvarP = () => loja.gravar('progresso', P);
const metaDia = () => P.meta || 20;
const xpHoje = () => P.xp[diaLocal()] || 0;
const metaFeitaHoje = () => P.ultimoDia === diaLocal();

// Ao abrir o site: se a pessoa pulou dias, usa protetores ou zera a ofensiva
function verificarOfensiva() {
  const hoje = diaLocal(), ontem = somarDias(hoje, -1);
  if (!P.ultimoDia || P.ultimoDia >= ontem || P.atual === 0) return;
  const perdidos = diasEntre(P.ultimoDia, ontem);
  if (perdidos <= P.protetores) {
    P.protetores -= perdidos;
    for (let i = 1; i <= perdidos; i++) P.gelo.push(somarDias(P.ultimoDia, i));
    P.ultimoDia = ontem;
    salvarP();
    aviso(`🧊 ${perdidos > 1 ? perdidos + ' protetores usados' : 'Protetor usado'}: sua ofensiva continua!`);
  } else {
    P.atual = 0;
    salvarP();
    aviso('Sua ofensiva voltou para zero. Bora recomeçar hoje! 💪');
  }
}

function ganharXP(n, motivo) {
  if (n <= 0) return;
  verificarOfensiva();
  const hoje = diaLocal(), antes = xpHoje();
  P.xp[hoje] = antes + n;
  P.total += n;
  const bateu = antes < metaDia() && P.xp[hoje] >= metaDia() && !metaFeitaHoje();
  if (bateu) completarDia();
  salvarP();
  atualizarTopo();
  aviso(`+${n} XP${motivo ? ' · ' + motivo : ''}`, 'xp');
  if (paginaAtual() === 'progresso') renderProgresso();
}

function completarDia() {
  const hoje = diaLocal();
  P.atual = P.ultimoDia === somarDias(hoje, -1) ? P.atual + 1 : 1;
  P.ultimoDia = hoje;
  P.recorde = Math.max(P.recorde, P.atual);
  let ganhouProtetor = false;
  if (P.atual % 7 === 0 && P.protetores < MAX_PROTETORES) { P.protetores++; ganhouProtetor = true; }
  setTimeout(() => comemorar(ganhouProtetor), 400);
}

function comemorar(ganhouProtetor) {
  $('modalConteudo').innerHTML = `
    <div class="grande">🔥</div>
    <h2>${P.atual} ${P.atual === 1 ? 'dia' : 'dias'} de ofensiva!</h2>
    <p>Você bateu a meta de hoje. Volte amanhã para continuar a sequência.</p>
    ${ganhouProtetor ? '<p>🧊 Você ganhou um <b>protetor de ofensiva</b>: se faltar um dia, ele segura a sua sequência.</p>' : ''}
    <button id="fecharModal">Continuar</button>`;
  $('modal').hidden = false;
  $('fecharModal').onclick = () => { $('modal').hidden = true; };
  try { [60, 64, 67, 72].forEach((m, i) => tocarNota(m, obterAudio().currentTime + i * 0.12, 0.35, 0.07)); } catch {}
}

function escolherMeta(primeiraVez) {
  let escolha = P.meta || 20;
  const desenhar = () => {
    $('modalConteudo').innerHTML = `
      <div class="grande">🎯</div>
      <h2>${primeiraVez ? 'Bem-vindo!' : 'Meta diária'}</h2>
      <p>${primeiraVez ? 'Estudar um pouco todo dia é o segredo. Qual vai ser a sua meta?' : 'Quanto você quer estudar por dia?'}</p>
      <div class="metas">${METAS.map(m => `<button data-xp="${m.xp}" class="${m.xp === escolha ? 'on' : ''}">
        <span><b>${m.nome}</b> · ${m.xp} XP</span><small>${m.tempo}</small></button>`).join('')}</div>
      <button id="fecharModal">${primeiraVez ? 'Começar' : 'Salvar'}</button>`;
    $('modalConteudo').querySelectorAll('[data-xp]').forEach(b => b.onclick = () => { escolha = Number(b.dataset.xp); desenhar(); });
    $('fecharModal').onclick = () => {
      P.meta = escolha; salvarP(); $('modal').hidden = true; atualizarTopo();
      if (paginaAtual() === 'progresso') renderProgresso();
    };
  };
  desenhar();
  $('modal').hidden = false;
}

// ---------- Topo: fogo e anel da meta ----------
function atualizarTopo() {
  const feito = metaFeitaHoje();
  $('fogo').className = 'fogo' + (feito ? ' feito' : '');
  $('fogo').innerHTML = `🔥 ${P.atual}`;
  const frac = Math.min(1, xpHoje() / metaDia());
  const c = 2 * Math.PI * 14;
  $('anelProg').setAttribute('stroke-dasharray', `${c * frac} ${c}`);
  $('anelProg').setAttribute('stroke', feito ? '#f08a24' : '#2f5d8a');
  $('metaTxt').innerHTML = `${xpHoje()}/${metaDia()} XP<br>hoje`;
}

// ---------- Situação dos hinos ----------
const statusHino = key => P.hinos[key] || null;
function definirStatusHino(key, s) {
  if (P.hinos[key] === s) delete P.hinos[key]; else P.hinos[key] = s;
  salvarP();
}

// ---------- Estatísticas dos treinos ----------
function registrarTreino(tipo, acertou) {
  const t = P.treinos[tipo] || (P.treinos[tipo] = { certas: 0, total: 0 });
  t.total++; if (acertou) t.certas++;
  salvarP();
}

// ---------- Página de progresso ----------
const NOMES_TREINO = { notas: '🎼 Leitura de notas', teoria: '📚 Figuras e compassos', intervalos: '👂 Intervalos', ritmo: '🥁 Ritmo' };

function renderProgresso() {
  const hoje = diaLocal();
  const semana = [];
  for (let i = 6; i >= 0; i--) {
    const d = somarDias(hoje, -i);
    const [a, m, dd] = d.split('-').map(Number);
    const ini = 'DSTQQSS'[new Date(a, m - 1, dd).getDay()];
    const feito = (P.xp[d] || 0) >= metaDia() || (d === P.ultimoDia);
    const gelo = P.gelo.includes(d);
    semana.push(`<div class="${feito ? 'feito' : gelo ? 'gelo' : ''} ${d === hoje ? 'hoje' : ''}"><span>${feito ? '🔥' : gelo ? '🧊' : ''}</span>${ini}</div>`);
  }
  const total = typeof HINARIO5 !== 'undefined' ? HINARIO5.length : 486;
  const sei = Object.values(P.hinos).filter(s => s === 'sei').length;
  const estudando = Object.entries(P.hinos).filter(([, s]) => s === 'estudando').map(([k]) => k);
  const diasEstudo = Object.values(P.xp).filter(v => v > 0).length;
  const nomeHino = k => {
    const h = typeof hinario5 !== 'undefined' && hinario5.find(x => x.key === k);
    return h ? `<a href="#hinos/${k}">${esc(h.rotulo)} · ${esc(h.titulo)}</a>` : k;
  };

  $('progressoConteudo').innerHTML = `
  <div class="prog-grid">
    <div class="card">
      <h3>Ofensiva</h3>
      <div class="numero-grande" style="color:${metaFeitaHoje() ? 'var(--fogo)' : 'var(--muted)'}">🔥 ${P.atual} ${P.atual === 1 ? 'dia' : 'dias'}</div>
      <div class="hint" style="margin-top:6px">Recorde: <b>${P.recorde}</b> · Protetores: <b>${'🧊'.repeat(P.protetores) || 'nenhum'}</b> (${P.protetores}/${MAX_PROTETORES})</div>
      <div class="semana">${semana.join('')}</div>
      <div style="margin-top:12px">Meta de hoje: <b>${xpHoje()}/${metaDia()} XP</b> ${metaFeitaHoje() ? '✅' : ''}</div>
      <div class="barra"><div style="width:${Math.min(100, xpHoje() / metaDia() * 100)}%;background:var(--fogo)"></div></div>
      <button class="ghost" id="mudarMeta">Mudar meta diária</button>
      <p class="hint">Bata a meta todo dia para a ofensiva crescer. A cada 7 dias seguidos você ganha um protetor, que salva a sequência se você faltar um dia.</p>
    </div>
    <div class="card">
      <h3>Hinos</h3>
      <div>Sei solfejar: <b>${sei}</b> de ${total}</div>
      <div class="barra"><div style="width:${sei / total * 100}%"></div></div>
      <div>Estudando agora: <b>${estudando.length}</b></div>
      ${estudando.length ? `<ul class="hint" style="padding-left:18px">${estudando.slice(0, 12).map(k => `<li>${nomeHino(k)}</li>`).join('')}</ul>` : '<p class="hint">Marque os hinos como "Estudando" ou "Sei solfejar" na aba Hinos.</p>'}
    </div>
    <div class="card">
      <h3>Treinos</h3>
      <div class="estat">${Object.entries(NOMES_TREINO).map(([k, n]) => {
        const t = P.treinos[k];
        return `<span>${n}</span><span>${t ? `${t.certas}/${t.total} (${Math.round(t.certas / t.total * 100)}%)` : '–'}</span>`;
      }).join('')}</div>
      <h3 style="margin-top:16px">Geral</h3>
      <div class="estat">
        <span>XP total</span><span>${P.total}</span>
        <span>Dias de estudo</span><span>${diasEstudo}</span>
      </div>
    </div>
    ${typeof instalado === 'function' && !instalado() ? `<div class="card">
      <h3>📲 App no celular</h3>
      <p class="hint" style="margin-top:0">Instale o site como app: ele ganha ícone na tela inicial, abre em tela cheia e os hinos que você já abriu funcionam até sem internet.</p>
      <button id="instalarProg">Instalar o app</button>
    </div>` : ''}
    <div class="card">
      <h3>Cópia de segurança</h3>
      <p class="hint" style="margin-top:0">Seu progresso fica salvo só neste aparelho. Para passar para outro celular ou computador, exporte aqui e importe lá.</p>
      <div class="acoes" style="justify-content:flex-start">
        <button class="ghost" id="exportarProg">Exportar progresso</button>
        <button class="ghost" id="importarProg">Importar progresso</button>
        <input type="file" id="arquivoProg" accept="application/json" hidden>
      </div>
    </div>
  </div>`;
  $('mudarMeta').onclick = () => escolherMeta(false);
  if ($('instalarProg')) $('instalarProg').onclick = instalarApp;
  $('exportarProg').onclick = () => {
    const blob = new Blob([JSON.stringify(P, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `progresso-estudo-${diaLocal()}.json`; a.click();
    URL.revokeObjectURL(a.href);
  };
  $('importarProg').onclick = () => $('arquivoProg').click();
  $('arquivoProg').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const dados = JSON.parse(await f.text());
      if (typeof dados !== 'object' || !dados.xp) throw new Error();
      Object.assign(P, dados); salvarP();
      atualizarTopo(); renderProgresso();
      aviso('Progresso importado!');
    } catch { aviso('Arquivo inválido.'); }
  };
}
