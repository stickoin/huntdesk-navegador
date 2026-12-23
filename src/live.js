'use strict';
// Aviso de live parada (pedido do dono, 22/12). Quando a conexão do vídeo falha por alguns segundos, o player da Twitch
// mostra "Houve um erro de rede (Erro #2000)" e não volta sozinho, nem quando a internet volta. O jogo não percebe.
// Aqui o programa só LÊ se o player está mostrando um erro e avisa. Nunca clica nem manda tocar: quem recarrega o player
// é o jogador. Live pausada por ele, ou canal fora do ar, não é erro e não avisa.

const SEGUIDAS = 2; // duas leituras seguidas com erro (15 s entre elas): um tropeço rápido não conta
const PRAZO = 5000; // página travada não responde: desiste da leitura

// O quadro de erro do player, com o número ("(Erro #2000)"). Conferido no player real em 23/12/2026.
const LER = `(() => {
  const q = document.querySelector('[data-a-target="player-overlay-content-gate"]');
  const m = q && /#\\s?(\\d{4})\\b/.exec(q.textContent || '');
  return { erro: m ? m[1] : null };
})()`;

function ehPlayer(quadro) {
  try { const u = new URL(quadro.url); return u.protocol === 'https:' && u.hostname === 'player.twitch.tv'; } catch (e) { return false; }
}

// { erro: '2000' } parada; { erro: null } sem erro; null = nenhuma live aberta; undefined = não deu para ler agora.
async function lerLive(wc, prazo = PRAZO) {
  let timer;
  try {
    if (wc.isDestroyed()) return undefined;
    const quadro = wc.mainFrame.framesInSubtree.find(ehPlayer);
    if (!quadro) return null;
    const r = await Promise.race([quadro.executeJavaScript(LER), new Promise((ok) => { timer = setTimeout(ok, prazo); })]);
    return r ? { erro: r.erro || null } : undefined;
  } catch (e) {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

class VigiaLive {
  // notificar(titulo, texto, id); evento(id, nota); aoMudar(): a marca de alguma conta entrou ou saiu
  constructor({ notificar, evento, aoMudar, agora = Date.now }) {
    Object.assign(this, { notificar, evento, aoMudar, agora });
    this.contas = new Map(); // id → { n: leituras seguidas com erro, desde, codigo, avisou, dispensada }
  }

  anotar(id, nome, leitura) {
    if (leitura === undefined) return;
    const p = this.contas.get(id);
    if (!leitura || !leitura.erro) {
      if (!p) return;
      this.contas.delete(id);
      if (!p.avisou) return;
      if (leitura) this.evento(id, 'live: voltou');
      this.aoMudar();
      return;
    }
    const s = p || { n: 0, desde: this.agora() };
    s.n++;
    s.codigo = leitura.erro;
    this.contas.set(id, s);
    if (s.n < SEGUIDAS || s.avisou) return;
    s.avisou = true;
    this.evento(id, `live: parou (erro ${s.codigo})`);
    this.notificar(`A live da ${nome} parou`, `O player da Twitch deu o erro #${s.codigo}. Na janela da live, clique em "Recarregar reprodutor". O HuntDesk não clica por você.`, id);
    this.aoMudar();
  }

  dispensar(id) { const s = this.contas.get(id); if (s) s.dispensada = true; }
  esquecer(id) { this.contas.delete(id); }

  resumo() {
    return Object.fromEntries([...this.contas].filter(([, s]) => s.avisou && !s.dispensada).map(([id, s]) => [id, { quando: s.desde, codigo: s.codigo }]));
  }
}

module.exports = { VigiaLive, lerLive };
