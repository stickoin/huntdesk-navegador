'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { VigiaLive, lerLive } = require('../src/live');

function montar() {
  const s = { avisos: [], eventos: [], mudancas: 0, agora: 1000 };
  s.v = new VigiaLive({ notificar: (t, x, id) => s.avisos.push([t, x, id]), evento: (id, n) => s.eventos.push([id, n]), aoMudar: () => { s.mudancas++; }, agora: () => s.agora });
  s.ler = (l) => { s.v.anotar('conta4', 'Conta 4', l); s.agora += 15000; };
  return s;
}
const ERRO = { erro: '2000' };
const BOA = { erro: null };

test('avisa uma vez só, depois de duas leituras com erro, com a hora da primeira', () => {
  const s = montar();
  s.ler(BOA); s.ler(ERRO);
  assert.equal(s.avisos.length, 0);
  s.ler(ERRO); s.ler(ERRO); s.ler(ERRO);
  assert.equal(s.avisos.length, 1);
  assert.equal(s.avisos[0][0], 'A live da Conta 4 parou');
  assert.equal(s.avisos[0][2], 'conta4');
  assert.deepEqual(s.v.resumo(), { conta4: { quando: 16000, codigo: '2000' } });
  assert.deepEqual(s.eventos, [['conta4', 'live: parou (erro 2000)']]);
  assert.equal(s.mudancas, 1);
});

test('um erro que some na leitura seguinte não avisa', () => {
  const s = montar();
  s.ler(ERRO); s.ler(BOA); s.ler(ERRO); s.ler(BOA);
  assert.equal(s.avisos.length, 0);
  assert.deepEqual(s.eventos, []);
});

test('a marca sai sozinha quando a live volta, e uma parada nova avisa de novo', () => {
  const s = montar();
  s.ler(ERRO); s.ler(ERRO); s.ler(BOA);
  assert.deepEqual(s.v.resumo(), {});
  assert.deepEqual(s.eventos.at(-1), ['conta4', 'live: voltou']);
  s.ler(ERRO); s.ler(ERRO);
  assert.equal(s.avisos.length, 2);
});

test('live fechada pelo jogador tira a marca, sem dizer que voltou', () => {
  const s = montar();
  s.ler(ERRO); s.ler(ERRO); s.ler(null);
  assert.deepEqual(s.v.resumo(), {});
  assert.deepEqual(s.eventos, [['conta4', 'live: parou (erro 2000)']]);
});

test('leitura que falhou não muda nada', () => {
  const s = montar();
  s.ler(ERRO); s.ler(undefined); s.ler(ERRO); s.ler(undefined);
  assert.equal(s.avisos.length, 1);
  assert.ok(s.v.resumo().conta4);
});

test('Dispensar tira a marca e não avisa de novo na mesma parada', () => {
  const s = montar();
  s.ler(ERRO); s.ler(ERRO); s.v.dispensar('conta4'); s.ler(ERRO); s.ler(ERRO);
  assert.deepEqual(s.v.resumo(), {});
  assert.equal(s.avisos.length, 1);
});

test('conta desligada ou recarregada começa do zero', () => {
  const s = montar();
  s.ler(ERRO); s.ler(ERRO); s.v.esquecer('conta4');
  assert.deepEqual(s.v.resumo(), {});
  s.ler(ERRO);
  assert.equal(s.avisos.length, 1);
});

const quadro = (url, resposta) => ({ url, executeJavaScript: async () => { if (resposta instanceof Error) throw resposta; return resposta; } });
const pagina = (...quadros) => ({ isDestroyed: () => false, mainFrame: { framesInSubtree: quadros } });

test('só lê o quadro do player da Twitch', async () => {
  const jogo = quadro('https://huntera.com.br/game', new Error('não pode ler o jogo'));
  assert.equal(await lerLive(pagina(jogo)), null);
  assert.equal(await lerLive(pagina(jogo, quadro('https://player.twitch.tv.outro.com/', ERRO))), null);
  assert.deepEqual(await lerLive(pagina(jogo, quadro('https://player.twitch.tv/?channel=x', { erro: '2000' }))), { erro: '2000' });
  assert.deepEqual(await lerLive(pagina(jogo, quadro('https://player.twitch.tv/?channel=x', { erro: null }))), { erro: null });
});

test('player que não respondeu ou sumiu no meio não derruba nada', async () => {
  assert.equal(await lerLive(pagina(quadro('https://player.twitch.tv/', new Error('sumiu')))), undefined);
  assert.equal(await lerLive({ isDestroyed: () => true }), undefined);
  assert.equal(await lerLive(pagina({ url: 'https://player.twitch.tv/', executeJavaScript: () => new Promise(() => {}) }), 20), undefined);
});
