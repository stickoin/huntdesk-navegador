'use strict';
// Guarda de memória: a cada medição confere se alguma conta passou do limite escolhido pelo jogador.
// Conforme a escolha dele nas Configurações, avisa (na faixa da conta e no Windows) ou recarrega só a página.
// Depois de recarregar, nunca entra na conta, clica ou volta à hunt: se o jogo pedir login, espera o jogador.

const SEGUIDAS = 2; // duas medições seguidas acima do limite (20 s): um pico rápido não conta
const ESPERA_RECARGA = 10 * 60000; // recarga sozinha no máximo uma vez a cada 10 min por conta
const FOLGA = 3 * 60000; // depois de recarregar, a memória velha pode demorar a sair: a guarda espera antes de avisar de novo

const mb = (x) => Math.round(x).toLocaleString('pt-BR');

class Guarda {
  // config(): o config atual; recarregar(id): recarrega a página; notificar(titulo, texto, id); evento(id, nota)
  // folga: quanto esperar depois de uma recarga (o autoteste usa menos)
  constructor({ config, recarregar, notificar, evento, folga = FOLGA }) {
    Object.assign(this, { config, recarregar, notificar, evento, folga });
    this.acima = new Map(); // id → medições seguidas acima do limite
    this.abaixo = new Map(); // id → medições seguidas abaixo do limite, com o aviso ainda na tela
    this.folgaAte = new Map(); // id → até quando a guarda espera, depois de uma recarga
    this.ultimaRecarga = new Map(); // id → quando a guarda recarregou pela última vez
    this.alertas = new Map(); // id → { quando, ram, limite, recarregada, motivo }
    this.alertaTotal = null;
    this.totalAcima = false;
  }

  // contas: [{ id, nome, viva }]
  vigiar(amostra, contas) {
    const g = this.config().guarda;
    for (const c of contas) {
      const u = amostra.contas[c.id];
      if (!c.viva || !u || u.ram == null) { this.acima.delete(c.id); this.abaixo.delete(c.id); continue; }
      if (u.ram < g.limiteMb) { this.acima.delete(c.id); this.baixou(c.id); continue; }
      this.abaixo.delete(c.id);
      if (Date.now() < (this.folgaAte.get(c.id) || 0)) { this.acima.delete(c.id); continue; }
      const n = (this.acima.get(c.id) || 0) + 1;
      this.acima.set(c.id, n);
      if (n !== SEGUIDAS) continue; // age uma vez por subida; volta a agir quando a memória baixar e subir de novo
      const agora = Date.now();
      const podeRecarregar = g.acao === 'recarregar' && agora - (this.ultimaRecarga.get(c.id) || 0) >= ESPERA_RECARGA;
      if (podeRecarregar) {
        this.ultimaRecarga.set(c.id, agora);
        this.folgaAte.set(c.id, agora + this.folga);
        this.alertas.set(c.id, { quando: agora, ram: u.ram, limite: g.limiteMb, recarregada: true });
        this.evento(c.id, `guarda: passou de ${g.limiteMb} MB (${Math.round(u.ram)} MB); recarregada sozinha`);
        this.recarregar(c.id);
        this.notificar(`${c.nome} foi recarregada`,
          `Passou do limite de ${mb(g.limiteMb)} MB (estava com ${mb(u.ram)} MB). Só a página foi recarregada; se o jogo pedir login, entre você mesmo.`, c.id);
      } else {
        const motivo = g.acao === 'recarregar' ? 'a recarga sozinha espera 10 min entre uma e outra' : '';
        this.alertas.set(c.id, { quando: agora, ram: u.ram, limite: g.limiteMb, recarregada: false, motivo });
        this.evento(c.id, `guarda: passou de ${g.limiteMb} MB (${Math.round(u.ram)} MB); aviso`);
        this.notificar(`${c.nome} passou do limite de memória`,
          `Está com ${mb(u.ram)} MB (limite ${mb(g.limiteMb)} MB). Abra o HuntDesk e aperte Recarregar nessa conta.${motivo ? ' (' + motivo + ')' : ''}`, c.id);
      }
    }

    // Limite do total: só avisa. A memória da placa de vídeo é dividida entre as contas, então o programa não sabe
    // qual delas recarregar.
    const t = amostra.total;
    if (g.avisoTotalMb && t && t.ram >= g.avisoTotalMb) {
      if (!this.totalAcima) {
        this.totalAcima = true;
        this.alertaTotal = { quando: Date.now(), ram: t.ram, limite: g.avisoTotalMb };
        this.evento('total', `guarda: total passou de ${g.avisoTotalMb} MB (${Math.round(t.ram)} MB); aviso`);
        this.notificar('O HuntDesk passou do limite total de memória',
          `Está com ${mb(t.ram)} MB no total (limite ${mb(g.avisoTotalMb)} MB). Veja em Medições qual conta está crescendo mais.`, null);
      }
    } else if (t) {
      this.totalAcima = false;
    }
  }

  // A memória voltou para baixo do limite: o aviso vermelho sai sozinho, com a mesma paciência de quando entra. O de
  // "recarregada sozinha" fica até o jogador dispensar, para ele saber o que aconteceu.
  baixou(id) {
    const a = this.alertas.get(id);
    if (!a || a.recarregada) { this.abaixo.delete(id); return; }
    const n = (this.abaixo.get(id) || 0) + 1;
    this.abaixo.set(id, n);
    if (n < SEGUIDAS) return;
    this.abaixo.delete(id);
    this.alertas.delete(id);
  }

  dispensar(id) {
    if (id === 'total') this.alertaTotal = null;
    else this.alertas.delete(id);
  }

  // Conta desligada ou removida: começa do zero.
  esquecer(id) {
    this.alertas.delete(id);
    this.acima.delete(id);
    this.abaixo.delete(id);
    this.folgaAte.delete(id);
  }

  // Conta recarregada pelo jogador: começa do zero e espera a memória velha sair antes de avisar de novo.
  recarregada(id) {
    this.esquecer(id);
    this.folgaAte.set(id, Date.now() + this.folga);
  }

  resumo() {
    return { contas: Object.fromEntries(this.alertas), total: this.alertaTotal };
  }
}

module.exports = { Guarda };
