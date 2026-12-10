// Aba Afinador: usa o microfone para mostrar a nota tocada e quanto ela está acima ou abaixo do tom.

const CORDAS = {
  'Violino': [55, 62, 69, 76],
  'Viola': [48, 55, 62, 69],
  'Violoncelo': [36, 43, 50, 57],
  'Só o lá (440 Hz)': [69],
};
const TRANSPOSICOES = { 'Dó (som real)': 0, 'Si♭ (clarinete, trompete, sax tenor)': 2, 'Mi♭ (sax alto, sax barítono)': 9, 'Fá (trompa)': 7 };
const af = { ligado: false, stream: null, analisador: null, buf: null, ultimos: [], msSinal: 0, ultimo: 0, quadro: 0 };

$('afCordasSel').innerHTML = Object.keys(CORDAS).map(c => `<option>${c}</option>`).join('');
$('afCordasSel').value = loja.ler('af-cordas', 'Violino');
$('afTransp').innerHTML = Object.keys(TRANSPOSICOES).map(c => `<option>${c}</option>`).join('');
$('afTransp').value = loja.ler('af-transp', 'Dó (som real)');
const nomeMidi = m => `${NOTAS_CROMATICAS[((m % 12) + 12) % 12]}<small>${Math.floor(m / 12) - 1}</small>`;

function renderCordas() {
  loja.gravar('af-cordas', $('afCordasSel').value);
  $('afCordas').innerHTML = CORDAS[$('afCordasSel').value]
    .map(m => `<button class="ghost" data-m="${m}">${NOTAS_CROMATICAS[m % 12]}</button>`).join('');
}
$('afCordasSel').addEventListener('change', renderCordas);
$('afTransp').addEventListener('change', () => loja.gravar('af-transp', $('afTransp').value));
$('afCordas').addEventListener('click', e => {
  const m = Number(e.target.closest('button')?.dataset.m);
  if (m) tocarNota(m, null, 2, 0.09);
});
renderCordas();

$('afBotao').addEventListener('click', () => af.ligado ? desligarAfinador() : ligarAfinador());

async function ligarAfinador() {
  try {
    const a = obterAudio();
    af.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const fonte = a.createMediaStreamSource(af.stream);
    af.analisador = a.createAnalyser();
    af.analisador.fftSize = 2048;
    fonte.connect(af.analisador);
    af.buf = new Float32Array(af.analisador.fftSize);
    af.ligado = true; af.ultimos = []; af.ultimo = performance.now();
    $('afBotao').textContent = '■ Desligar afinador';
    $('afNota').innerHTML = '–'; $('afFreq').textContent = 'Toque uma nota…';
    requestAnimationFrame(lerAfinador);
  } catch (err) {
    console.error(err);
    $('afFreq').textContent = 'Não foi possível usar o microfone. Verifique se o navegador tem permissão.';
  }
}

function desligarAfinador() {
  if (!af.ligado) return;
  af.ligado = false;
  af.stream?.getTracks().forEach(t => t.stop());
  af.stream = null;
  $('afBotao').textContent = '🎤 Ligar afinador';
  $('afFreq').textContent = '';
}

// Autocorrelação: acha o período da onda (método clássico usado em afinadores de navegador)
function detectarFrequencia(buf, taxa) {
  let n = buf.length, rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  if (Math.sqrt(rms / n) < 0.01) return -1;
  let r1 = 0, r2 = n - 1;
  for (let i = 0; i < n / 2; i++) if (Math.abs(buf[i]) < 0.2) { r1 = i; break; }
  for (let i = 1; i < n / 2; i++) if (Math.abs(buf[n - i]) < 0.2) { r2 = n - i; break; }
  const b = buf.slice(r1, r2); n = b.length;
  const c = new Float32Array(n);
  for (let lag = 0; lag < n; lag++) { let s = 0; for (let j = 0; j < n - lag; j++) s += b[j] * b[j + lag]; c[lag] = s; }
  let d = 0; while (d < n - 1 && c[d] > c[d + 1]) d++;
  let max = -1, pos = -1;
  for (let i = d; i < n; i++) if (c[i] > max) { max = c[i]; pos = i; }
  if (pos < 1 || pos >= n - 1) return -1;
  const x1 = c[pos - 1], x2 = c[pos], x3 = c[pos + 1], A = (x1 + x3 - 2 * x2) / 2, B = (x3 - x1) / 2;
  const t0 = A ? pos - B / (2 * A) : pos;
  return taxa / t0;
}

function lerAfinador(agora) {
  if (!af.ligado) return;
  requestAnimationFrame(lerAfinador);
  if (++af.quadro % 2) return;               // ~30 leituras por segundo bastam
  af.analisador.getFloatTimeDomainData(af.buf);
  const f = detectarFrequencia(af.buf, audio.sampleRate);
  const dt = Math.min(agora - af.ultimo, 200); af.ultimo = agora;
  if (f < 40 || f > 2000) { af.ultimos = []; return; }
  // XP: 1 ponto por minuto tocando com o afinador (até 5 por dia)
  af.msSinal += dt;
  if (af.msSinal >= 60000) {
    af.msSinal = 0;
    const reg = loja.ler('af-xp', {});
    if ((reg[diaLocal()] || 0) < 5) { reg[diaLocal()] = (reg[diaLocal()] || 0) + 1; loja.gravar('af-xp', reg); ganharXP(1, 'afinação'); }
  }
  const mf = 69 + 12 * Math.log2(f / 440);
  af.ultimos.push(mf); if (af.ultimos.length > 5) af.ultimos.shift();
  const med = [...af.ultimos].sort((a, b) => a - b)[Math.floor(af.ultimos.length / 2)];
  const perto = Math.round(med), cents = Math.round((med - perto) * 100);
  const desloc = TRANSPOSICOES[$('afTransp').value] || 0;
  $('afNota').innerHTML = nomeMidi(perto + desloc);
  $('afFreq').textContent = `${f.toFixed(1)} Hz`;
  $('afCents').textContent = Math.abs(cents) <= 5 ? '✓ Afinado' : cents < 0 ? `${-cents} cents abaixo · aperte (suba)` : `${cents} cents acima · solte (desça)`;
  $('afCents').style.color = Math.abs(cents) <= 5 ? 'var(--ok)' : 'var(--ink)';
  $('afAgulha').style.left = `${50 + Math.max(-50, Math.min(50, cents))}%`;
  $('afAgulha').classList.toggle('afinado', Math.abs(cents) <= 5);
}
