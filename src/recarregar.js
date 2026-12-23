'use strict';
// Recarregar a conta num processo novo do Windows. O recarregar comum do Chrome reaproveita o processo da página, e a
// memória velha demora a sair (medido em 01/11: mais de 1 min depois do F5 a conta ainda estava perto de 1.600 MB).
// Encerrar o processo e recarregar devolve a memória na hora e mantém o endereço, os cookies e o que o site guardou na
// aba (sessionStorage), que Desligar e Ligar perderia.
// O manual do Electron manda chamar reload() logo depois de encerrar, mas na 44.9.3 isso deixa a página morta (testado em
// 22/12): o reload só pode vir depois do evento render-process-gone.
// Só acontece quando o jogador pede (F5, Recarregar) ou escolheu "Recarregar sozinho" na guarda.

const { webContents } = require('electron');

const PRAZO = 3000; // o processo não avisou que acabou: recarrega do jeito comum

// v: a conta aberta ({ view, estado, trocando }). v.trocando diz ao main.js que o fim deste processo não é uma queda.
function recarregarLimpo(v) {
  const wc = v.view.webContents;
  if (wc.isDestroyed() || v.trocando) return; // F5 repetido enquanto o processo velho acaba: já vai recarregar
  const pid = v.estado === 'caiu' ? 0 : wc.getOSProcessId();
  // Uma janela aberta pelo jogo (login, termos) pode dividir o processo com a página: aí recarrega do jeito comum.
  const dividido = pid && webContents.getAllWebContents().some((o) => o !== wc && !o.isDestroyed() && o.getOSProcessId() === pid);
  if (!pid || dividido) { wc.reload(); return; }
  v.trocando = true;
  const abrir = () => {
    if (!v.trocando) return;
    v.trocando = false;
    clearTimeout(prazo);
    if (!wc.isDestroyed()) wc.reload();
  };
  const prazo = setTimeout(abrir, PRAZO);
  wc.once('render-process-gone', () => setImmediate(abrir)); // depois que o main.js também viu o evento
  wc.forcefullyCrashRenderer();
}

module.exports = { recarregarLimpo };
