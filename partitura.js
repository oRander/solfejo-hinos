// Partitura: lê os arquivos MuseScore 2 (.mscx) do Hinário 5, monta a ordem de execução
// (com repetições e casas) e desenha a pauta dupla em uma faixa horizontal usando VexFlow.
// Os arquivos são buscados direto do repositório público do autor, não ficam guardados aqui.


function urlPartitura(afinacao, tipo, numero) {
  return `https://raw.githubusercontent.com/eneiasramos/ccb-hinario-5-${afinacao}/master/${afinacao}/musescore/xml/${tipo}-${numero}.mscx`;
}

const TPQ = 480; // ticks por semínima (igual ao MuseScore)
const DUR = { whole: 1920, half: 960, quarter: 480, eighth: 240, '16th': 120, '32nd': 60, '64th': 30 };
const VFDUR = { whole: 'w', half: 'h', quarter: 'q', eighth: '8', '16th': '16', '32nd': '32', '64th': '64' };
const TONS = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C',
  1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };
const CLAVES = { G: 'treble', G8vb: 'treble', G8va: 'treble', F: 'bass', F8vb: 'bass', C1: 'soprano', C3: 'alto', C4: 'tenor' };
const PAUSA = { treble: 'b/4', bass: 'd/3', alto: 'c/4', tenor: 'a/3', soprano: 'g/4' };

const filho = (el, tag) => { for (const c of el.children) if (c.tagName === tag) return c; return null; };
const txtFilho = (el, tag) => filho(el, tag)?.textContent.trim();
const fracao = s => { const [a, b] = s.split('/').map(Number); return a * 1920 / b; };
const nominal = ts => ts[0] * 1920 / ts[1];

// ---------- Leitura ----------
function lerPartitura(texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Arquivo de partitura inválido');
  const score = doc.getElementsByTagName('Score')[0];

  const transp = {};
  for (const part of score.children) {
    if (part.tagName !== 'Part') continue;
    const chrom = Number(part.getElementsByTagName('transposeChromatic')[0]?.textContent || 0);
    for (const st of part.children) if (st.tagName === 'Staff') transp[st.getAttribute('id')] = chrom;
  }

  const brutas = [];
  let linhas = 1, fimIntro = null, marcaIntro = false;
  const respiros = [];
  const pautas = [...score.children].filter(e => e.tagName === 'Staff');
  pautas.slice(0, 2).forEach((st, si) => {
    const chrom = transp[st.getAttribute('id')] || 0;
    let ts = [4, 4], tom = 0, clave = si === 0 ? 'treble' : 'bass', inicio = 0;
    const tuplets = {};
    [...st.children].filter(e => e.tagName === 'Measure').forEach((m, mi) => {
      const md = brutas[mi] || (brutas[mi] = { eventos: [[], []], claves: [null, null], fim: [] });
      let cursor = inicio;
      for (const el of m.children) {
        switch (el.tagName) {
          case 'TimeSig': ts = [Number(txtFilho(el, 'sigN')), Number(txtFilho(el, 'sigD'))]; if (si === 0) md.mudaCompasso = true; break;
          case 'KeySig': tom = Number(txtFilho(el, 'accidental') || 0); if (si === 0) md.mudaTom = true; break;
          case 'Clef': clave = CLAVES[txtFilho(el, 'transposingClefType') || txtFilho(el, 'concertClefType')] || clave; md.claves[si] = clave; break;
          case 'startRepeat': if (si === 0) md.inicioRepeticao = true; break;
          case 'endRepeat': if (si === 0) md.fimRepeticao = Number(el.textContent) || 2; break;
          case 'Volta': if (si === 0) {
            const rotulo = el.getElementsByTagName('text')[0]?.textContent.trim() || txtFilho(el, 'endings') || '';
            const finais = (rotulo.match(/\d+/g) || (txtFilho(el, 'endings') || '1').match(/\d+/g)).map(Number);
            md.volta = { id: el.getAttribute('id'), rotulo, finais };
          } break;
          case 'endSpanner': if (si === 0) md.fim.push(el.getAttribute('id')); break;
          // "*" marca o fim da introdução (na nota logo depois do sinal)
          case 'StaffText': if (si === 0 && fimIntro === null && el.getElementsByTagName('text')[0]?.textContent.trim() === '*') marcaIntro = true; break;
          case 'Breath': if (si === 0) respiros.push(cursor); break;
          case 'tick': cursor = Number(el.textContent); break;
          case 'BarLine':
            if (txtFilho(el, 'visible') === '0') md.barraInvisivel = true;
            else if (si === 0) md.barra = txtFilho(el, 'subtype');
            break;
          case 'Tuplet': tuplets[el.getAttribute('id')] = { normal: Number(txtFilho(el, 'normalNotes')), real: Number(txtFilho(el, 'actualNotes')) }; break;
          case 'Chord': case 'Rest': {
            const tipo = txtFilho(el, 'durationType');
            const pontos = Number(txtFilho(el, 'dots') || 0);
            const tupId = txtFilho(el, 'Tuplet');
            const tup = tupId ? tuplets[tupId] : null;
            let dur;
            if (tipo === 'measure') dur = txtFilho(el, 'duration') ? fracao(txtFilho(el, 'duration')) : (m.getAttribute('len') ? fracao(m.getAttribute('len')) : nominal(ts));
            else dur = DUR[tipo] * (2 - 1 / 2 ** pontos);
            if (tup) dur = dur * tup.normal / tup.real;
            const ev = {
              voz: Number(txtFilho(el, 'track') || si * 4) % 4, tick: cursor, dur, pausa: el.tagName === 'Rest',
              tipo, pontos, tupId: tupId ? `${si}-${tupId}` : null, tup, clave,
              visivel: txtFilho(el, 'visible') !== '0', feixe: txtFilho(el, 'BeamMode') || 'auto',
              fermata: [...el.children].some(a => a.tagName === 'Articulation' && txtFilho(a, 'subtype') === 'fermata'),
              notas: [],
            };
            for (const n of el.children) {
              if (n.tagName !== 'Note') continue;
              const tpc = Number(txtFilho(n, 'tpc2') ?? txtFilho(n, 'tpc'));
              const som = Number(txtFilho(n, 'pitch'));
              ev.notas.push({ altura: som - chrom, som, tpc, liga: !!filho(n, 'Tie') });
            }
            ev.notas.sort((a, b) => a.altura - b.altura);
            if (si === 0) for (const l of el.children) if (l.tagName === 'Lyrics') linhas = Math.max(linhas, Number(txtFilho(l, 'no') || 0) + 1);
            md.eventos[si].push(ev);
            if (marcaIntro && el.tagName === 'Chord') { fimIntro = ev.tick + ev.dur; marcaIntro = false; }
            cursor += dur;
            break;
          }
        }
      }
      if (si === 0) Object.assign(md, { ts: [...ts], tom, inicio, len: m.getAttribute('len') ? fracao(m.getAttribute('len')) : nominal(ts) });
      inicio += md.len ?? nominal(ts);
    });
  });

  // junta compassos divididos por barra invisível (quebra de linha no meio do compasso)
  const medidas = [];
  for (const b of brutas) {
    const ant = medidas[medidas.length - 1];
    if (ant && ant.junta) {
      ant.len += b.len;
      ant.eventos[0].push(...b.eventos[0]); ant.eventos[1].push(...b.eventos[1]);
      ant.fim.push(...b.fim);
      ant.fimRepeticao = b.fimRepeticao || ant.fimRepeticao;
      ant.barra = b.barra; ant.junta = b.barraInvisivel;
      ant.volta = ant.volta || b.volta;
    } else {
      medidas.push({ ...b, junta: b.barraInvisivel });
    }
  }

  // vozes do coral em cada nota: 0 soprano e 1 contralto (pauta de cima), 2 tenor e 3 baixo (pauta de baixo).
  // Com duas vozes escritas na pauta, a de cima é a voz 1ª da pauta; num acorde, a nota de cima é a voz mais aguda.
  // Uma nota sozinha (uníssono) vale para as duas vozes da pauta.
  for (const M of medidas) for (let si = 0; si < 2; si++) {
    const evs = M.eventos[si];
    const vozes = [...new Set(evs.filter(e => !e.pausa).map(e => e.voz))].sort();
    for (const ev of evs) {
      if (ev.pausa) continue;
      const k = ev.notas.length;
      ev.notas.forEach((n, i) => {
        if (vozes.length > 1) n.partes = [si * 2 + (ev.voz === vozes[0] ? 0 : 1)];
        else if (k > 1) n.partes = [i === 0 ? si * 2 + 1 : si * 2];
        else n.partes = [si * 2, si * 2 + 1];
      });
    }
  }

  // casas (voltas): da medida onde começa até a anterior à que tem o endSpanner
  medidas.forEach((m, i) => {
    if (!m.volta || m.volta.inicioEm !== undefined) return;
    let fim = i;
    for (let j = i + 1; j < medidas.length; j++) if (medidas[j].fim.includes(m.volta.id)) { fim = j - 1; break; }
    const v = m.volta;
    for (let j = i; j <= Math.max(i, fim); j++) {
      medidas[j].volta = { ...v, inicioEm: i, primeira: j === i, ultima: j === Math.max(i, fim) };
    }
  });

  // posição dentro do compasso no começo de cada medida (anacruse e compassos incompletos)
  const posicoes = seq => {
    let pos = 0;
    seq.forEach((s, k) => {
      const m = medidas[s.m], nom = nominal(m.ts);
      if (s.m === 0 && m.len < nom) pos = nom - m.len;   // anacruse (no começo de cada estrofe)
      else if (m.len >= nom || m.mudaCompasso && k > 0) pos = 0;
      s.pos0 = pos % nom;
      pos = (s.pos0 + m.len) % nom;
    });
  };
  const ordemEscrita = medidas.map((_, i) => ({ m: i }));
  posicoes(ordemEscrita);
  ordemEscrita.forEach(s => { medidas[s.m].pos0 = s.pos0; });

  let seq = montarSequencia(medidas);
  const temCasas = medidas.some(m => m.volta);
  if (!temCasas && linhas > 1) {
    const uma = seq, dur = uma.reduce((a, s) => a + medidas[s.m].len, 0);
    seq = [];
    for (let e = 1; e <= linhas; e++) for (const s of uma) seq.push({ m: s.m, inicio: s.inicio + (e - 1) * dur, estrofe: e });
  }
  const estrofes = Math.max(...seq.map(s => s.estrofe));
  posicoes(seq);
  const total = seq.length ? seq[seq.length - 1].inicio + medidas[seq[seq.length - 1].m].len : 0;

  // fim da introdução: até o "*"; sem ele, até a primeira respiração depois de 2 compassos (ou 4 compassos)
  if (fimIntro === null) {
    const minimo = (medidas[0]?.len || 0) + nominal(medidas[0]?.ts || [4, 4]);
    fimIntro = respiros.find(r => r >= minimo) ?? Math.min(medidas.reduce((a, m) => a + m.len, 0), medidas[0].len + 3 * nominal(medidas[0].ts));
  }
  const sIntro = seq.find(s => { const M = medidas[s.m]; return fimIntro > M.inicio && fimIntro <= M.inicio + M.len; }) || seq[seq.length - 1];
  const fimIntroExec = sIntro.inicio + (fimIntro - medidas[sIntro.m].inicio);

  return { medidas, seq, total, estrofes, fimIntro: fimIntroExec, notas: notasExecucao(medidas, seq) };
}

// Notas na ordem de execução (som real), com as ligaduras de prolongamento somadas
function notasExecucao(medidas, seq) {
  const evs = [];
  for (const s of seq) {
    const M = medidas[s.m];
    for (let si = 0; si < 2; si++) for (const ev of M.eventos[si]) {
      if (ev.pausa || ev.tick >= M.inicio + M.len - 1) continue;
      evs.push({ t: s.inicio + ev.tick - M.inicio, ev, chave: `${si}-${ev.voz}` });
    }
  }
  evs.sort((a, b) => a.t - b.t);
  const notas = [], pendente = {};
  for (const { t, ev, chave } of evs) {
    for (const n of ev.notas) {
      const k = `${chave}-${n.som}`, ant = pendente[k];
      if (ant && Math.abs(ant.t + ant.dur - t) < 2) {
        ant.dur += ev.dur;
        if (!n.liga) delete pendente[k];
        continue;
      }
      const nota = { t, dur: ev.dur, som: n.som, partes: n.partes };
      notas.push(nota);
      if (n.liga) pendente[k] = nota; else delete pendente[k];
    }
  }
  return notas;
}

// Ordem de execução com repetições e casas (1ª, 2ª... vez)
function montarSequencia(ms) {
  const seq = [];
  let i = 0, passo = 1, inicioSecao = 0, voltou = -1, t = 0, guarda = 0;
  while (i < ms.length && guarda++ < 5000) {
    const m = ms[i];
    if (m.inicioRepeticao && i !== voltou) { inicioSecao = i; passo = 1; }
    voltou = -1;
    if (m.volta && !m.volta.finais.includes(passo)) { i++; continue; }
    seq.push({ m: i, inicio: t, estrofe: passo });
    t += m.len;
    if (m.fimRepeticao) {
      let maxCasa = 0;
      for (let j = inicioSecao; j < ms.length; j++) {
        if (j > i && ms[j].inicioRepeticao) break;
        if (ms[j].volta) maxCasa = Math.max(maxCasa, ...ms[j].volta.finais);
      }
      if (passo < Math.max(m.fimRepeticao, maxCasa)) { passo++; voltou = inicioSecao; i = inicioSecao; continue; }
    }
    i++;
  }
  return seq;
}

// ---------- Desenho ----------
function nomeNota(n) {
  const letra = 'FCGDAEB'[((n.tpc + 1) % 7 + 7) % 7];
  const alt = Math.floor((n.tpc + 1) / 7) - 2;
  const oitava = Math.floor((n.altura - alt) / 12) - 1;
  return `${letra.toLowerCase()}${alt > 0 ? '#'.repeat(alt) : 'b'.repeat(-alt)}/${oitava}`;
}

// divide uma duração em figuras simples (para preencher espaços com notas invisíveis)
function decompor(ticks) {
  const out = [];
  for (const [tipo, v] of Object.entries(DUR)) while (ticks >= v) { out.push(tipo); ticks -= v; }
  return out;
}

// op.voz: voz do coral em destaque (0–3; as outras ficam cinza); op.nomes: escreve o nome das notas dessa voz
function desenharPartitura(el, part, op = {}) {
  const VF = Vex.Flow;
  const destaque = op.voz ?? null, alvoNome = destaque ?? 0;
  const CINZA = { fillStyle: '#c3c8d1', strokeStyle: '#c3c8d1' };
  el.innerHTML = '';
  const renderer = new VF.Renderer(el, VF.Renderer.Backends.SVG);
  const ctx = renderer.getContext();
  const Y1 = 40, Y2 = 150, ALTURA = 260;
  const porVoz = {};       // "pauta-voz" -> lista de {ev, nota} em ordem (para ligaduras)
  const desenhos = [];
  let x = 10;

  const claveAtual = [null, null];
  part.seq.forEach((S, k) => {
    const M = part.medidas[S.m];
    const ant = k ? part.medidas[part.seq[k - 1].m] : null;
    const novaEstrofe = k === 0 || S.estrofe !== part.seq[k - 1].estrofe;
    const ultima = k === part.seq.length - 1;
    const fimEstrofe = !ultima && part.seq[k + 1].estrofe !== S.estrofe;
    const composto = M.ts[0] % 3 === 0 && M.ts[0] > 3;
    const grupoFeixe = composto ? nominal(M.ts) / (M.ts[0] / 3) : (M.ts[1] === 2 ? 960 : 480);
    const vozesPauta = [[], []], feixes = [], tuplets = [], pontosX = [];
    const tom = TONS[M.tom] || 'C';

    for (let si = 0; si < 2; si++) {
      const evs = M.eventos[si];
      const vozes = [...new Set(evs.map(e => e.voz))].sort();
      const multiplas = vozes.filter(v => evs.some(e => e.voz === v && !e.pausa)).length > 1;
      for (const v of vozes) {
        const lista = evs.filter(e => e.voz === v).sort((a, b) => a.tick - b.tick);
        const tickables = [];
        let cursor = M.inicio;
        const porTup = {};
        let grupo = [], chaveGrupo = null;
        const fecharFeixe = () => { if (grupo.length > 1) feixes.push(new VF.Beam(grupo)); grupo = []; chaveGrupo = null; };
        for (const ev of lista) {
          // ignora sobreposições e notas que passam do fim do compasso (defeitos de alguns arquivos)
          if (ev.tick < cursor - 1 || ev.tick >= M.inicio + M.len - 1) continue;
          for (const t of decompor(ev.tick - cursor)) tickables.push(new VF.GhostNote({ duration: VFDUR[t] }));
          const clave = ev.clave;
          let nota;
          if (ev.pausa && !ev.visivel) {
            fecharFeixe();
            for (const t of decompor(ev.dur)) tickables.push(new VF.GhostNote({ duration: VFDUR[t] }));
            cursor = ev.tick + ev.dur;
            continue;
          }
          if (ev.pausa) {
            const medida = ev.tipo === 'measure';
            nota = new VF.StaveNote({ keys: [PAUSA[clave] || 'b/4'], duration: (medida ? 'w' : VFDUR[ev.tipo]) + 'r', dots: ev.pontos, clef: clave, align_center: medida });
          } else {
            const opts = { keys: ev.notas.map(nomeNota), duration: VFDUR[ev.tipo], dots: ev.pontos, clef: clave };
            if (multiplas) opts.stem_direction = v === 0 ? 1 : -1; else opts.auto_stem = true;
            nota = new VF.StaveNote(opts);
            if (destaque !== null) {
              const dentro = ev.notas.map(n => n.partes.includes(destaque));
              if (!dentro.some(Boolean)) nota.setStyle(CINZA);
              else dentro.forEach((d, i) => { if (!d) nota.setKeyStyle(i, CINZA); });
            }
            if (op.nomes) {
              const idxs = ev.notas.map((n, i) => n.partes.includes(alvoNome) ? i : -1).filter(i => i >= 0);
              const idx = alvoNome % 2 === 0 ? idxs[idxs.length - 1] : idxs[0];
              if (idx !== undefined) {
                const n = ev.notas[idx];
                const ant = (porVoz[`${si}-${v}`] || []).at(-1);
                const continuacao = ant && Math.abs(ant.ev.tick + ant.ev.dur - ev.tick) < 2 && ant.ev.notas.some(m => m.liga && m.altura === n.altura);
                if (!continuacao) nota.addModifier(new VF.Annotation(nomePorTpc(n.tpc)).setFont('Arial', 11, 'bold')
                  .setVerticalJustification(VF.Annotation.VerticalJustify.BOTTOM)
                  .setStyle({ fillStyle: '#2f5d8a', strokeStyle: '#2f5d8a' }), 0);
              }
            }
          }
          for (let d = 0; d < ev.pontos; d++) VF.Dot.buildAndAttach([nota], { all: true });
          if (ev.fermata) {
            const acima = !multiplas || v === 0;
            nota.addModifier(new VF.Articulation(acima ? 'a@a' : 'a@u').setPosition(acima ? VF.Modifier.Position.ABOVE : VF.Modifier.Position.BELOW), 0);
          }
          if (ev.tupId) (porTup[ev.tupId] = porTup[ev.tupId] || { tup: ev.tup, notas: [] }).notas.push(nota);

          // feixes: colcheias e menores do mesmo tempo, respeitando "sem feixe" da partitura
          const feixavel = !ev.pausa && DUR[ev.tipo] <= 240 && ev.feixe !== 'no';
          const chave = ev.tupId ? 't' + ev.tupId : Math.floor((M.pos0 + ev.tick - M.inicio) / grupoFeixe);
          if (!feixavel || chave !== chaveGrupo || ev.feixe === 'begin') fecharFeixe();
          if (feixavel) { grupo.push(nota); chaveGrupo = chave; }

          tickables.push(nota);
          pontosX.push({ t: ev.tick - M.inicio, nota });
          if (!ev.pausa) (porVoz[`${si}-${v}`] = porVoz[`${si}-${v}`] || []).push({ ev, nota });
          cursor = ev.tick + ev.dur;
        }
        fecharFeixe();
        const resto = M.inicio + M.len - cursor;
        for (const t of decompor(Math.round(resto))) tickables.push(new VF.GhostNote({ duration: VFDUR[t] }));
        for (const g of Object.values(porTup)) tuplets.push(new VF.Tuplet(g.notas, { num_notes: g.tup.real, notes_occupied: g.tup.normal }));
        if (!tickables.length) continue;
        const voz = new VF.Voice({ num_beats: Math.round(M.len / 60), beat_value: 32 }).setMode(VF.Voice.Mode.SOFT);
        voz.addTickables(tickables);
        vozesPauta[si].push(voz);
      }
      if (vozesPauta[si].length) VF.Accidental.applyAccidentals(vozesPauta[si], tom);
    }

    const formatter = new VF.Formatter();
    vozesPauta.forEach(vs => vs.length && formatter.joinVoices(vs));
    const todas = [...vozesPauta[0], ...vozesPauta[1]];
    const larguraNotas = Math.max(70, (todas.length ? formatter.preCalculateMinTotalWidth(todas) : 40) * 1.5 + 24);

    const s1 = new VF.Stave(x, Y1, 100), s2 = new VF.Stave(x, Y2, 100);
    [s1, s2].forEach((s, si) => {
      const clave = M.claves[si] || claveAtual[si] || (si ? 'bass' : 'treble');
      if (novaEstrofe) s.addClef(clave);
      else if (clave !== claveAtual[si]) s.addClef(clave, 'small');
      claveAtual[si] = clave;
      if (novaEstrofe || ant.tom !== M.tom) s.addKeySignature(tom);
      if (novaEstrofe || ant.ts.join() !== M.ts.join()) s.addTimeSignature(`${M.ts[0]}/${M.ts[1]}`);
      if (ultima) s.setEndBarType(VF.Barline.type.END);
      else if (fimEstrofe || M.barra === 'double' || M.barra === 'end') s.setEndBarType(VF.Barline.type.DOUBLE);
    });
    const inicioNotas = Math.max(s1.getNoteStartX(), s2.getNoteStartX());
    const largura = inicioNotas - x + larguraNotas;
    [s1, s2].forEach(s => { s.setWidth(largura); s.setNoteStartX(inicioNotas); });
    if (todas.length) formatter.format(todas, larguraNotas - 14);
    desenhos.push({ M, S, s1, s2, vozesPauta, feixes, tuplets, pontosX, novaEstrofe });
    S.x0 = x; S.x1 = x + largura;
    x += largura;
  });

  renderer.resize(x + 20, ALTURA);
  for (const d of desenhos) {
    d.s1.setContext(ctx).draw(); d.s2.setContext(ctx).draw();
    if (d.novaEstrofe && part.estrofes > 1) {
      ctx.save(); ctx.setFont('Arial', 13, 'bold'); ctx.setFillStyle('#2f5d8a');
      ctx.fillText(`${d.S.estrofe}ª estrofe`, d.S.x0 + 4, 16); ctx.restore();
    }
    if (d.novaEstrofe) {
      new VF.StaveConnector(d.s1, d.s2).setType(VF.StaveConnector.type.BRACE).setContext(ctx).draw();
      new VF.StaveConnector(d.s1, d.s2).setType(VF.StaveConnector.type.SINGLE_LEFT).setContext(ctx).draw();
    }
    new VF.StaveConnector(d.s1, d.s2).setType(VF.StaveConnector.type.SINGLE_RIGHT).setContext(ctx).draw();
    d.vozesPauta[0].forEach(v => v.draw(ctx, d.s1));
    d.vozesPauta[1].forEach(v => v.draw(ctx, d.s2));
    d.feixes.forEach(b => b.setContext(ctx).draw());
    d.tuplets.forEach(t => t.setContext(ctx).draw());

    // mapa tempo -> posição horizontal desta medida (para a régua)
    const pts = [{ t: 0, x: d.s1.getNoteStartX() - 4 }];
    for (const p of d.pontosX.sort((a, b) => a.t - b.t)) {
      const px = p.nota.getAbsoluteX();
      if (px > pts[pts.length - 1].x) pts.push({ t: p.t, x: px });
    }
    pts.push({ t: d.M.len, x: d.S.x1 - 2 });
    d.S.pontos = pts;
  }

  // ligaduras de prolongamento
  for (const lista of Object.values(porVoz)) {
    lista.forEach((a, k) => {
      a.ev.notas.forEach((n, i) => {
        if (!n.liga) return;
        const b = lista.slice(k + 1).find(o => o.ev.notas.some(m => m.altura === n.altura));
        if (!b) return;
        const j = b.ev.notas.findIndex(m => m.altura === n.altura);
        new VF.StaveTie({ first_note: a.nota, last_note: b.nota, first_indices: [i], last_indices: [j] }).setContext(ctx).draw();
      });
    });
  }
  return { largura: x + 20, altura: ALTURA };
}

// posição horizontal de um instante da execução
function xDoTick(part, tick) {
  if (!part.seq.length) return 0;
  if (tick <= 0) return part.seq[0].pontos[0].x;
  const s = segmentoDoTick(part, tick);
  const M = part.medidas[s.m], t = Math.min(tick - s.inicio, M.len);
  const p = s.pontos;
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i].t) return p[i - 1].x + (p[i].x - p[i - 1].x) * (t - p[i - 1].t) / (p[i].t - p[i - 1].t || 1);
  }
  return p[p.length - 1].x;
}

function segmentoDoTick(part, tick) {
  const seq = part.seq;
  let lo = 0, hi = seq.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (seq[mid].inicio <= tick) lo = mid; else hi = mid - 1; }
  return seq[lo];
}
