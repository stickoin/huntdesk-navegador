'use strict';
// Guarda de memória, sem abrir janela: npm run teste:guarda. O relógio é de mentira (uma medição a cada 10 s).
const { test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert');
const { Guarda } = require('../src/guarda');

let g, cfg, avisos, recargas;
const LIMITE = 2048;
const medir = (...rams) => rams.forEach((ram) => {
  mock.timers.tick(10000);
  g.vigiar({ contas: { conta4: ram === null ? undefined : { ram } }, total: { ram: ram || 0 } }, [{ id: 'conta4', nome: 'Conta 4', viva: true }]);
});
const aviso = () => g.resumo().contas.conta4;

beforeEach(() => {
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22) });
  cfg = { guarda: { limiteMb: LIMITE, acao: 'avisar', avisoTotalMb: 0 } };
  avisos = []; recargas = [];
  g = new Guarda({ config: () => cfg, recarregar: (id) => recargas.push(id), notificar: (t) => avisos.push(t), evento: () => {} });
});
afterEach(() => mock.timers.reset());

test('avisa na 2ª medição acima do limite, uma vez por subida', () => {
  medir(2100); assert.ok(!aviso());
  medir(2100, 2200, 2300);
  assert.ok(aviso()); assert.equal(avisos.length, 1);
});

test('o aviso sai sozinho quando a memória baixa por 2 medições', () => {
  medir(2100, 2100, 1500); assert.ok(aviso(), 'uma medição só não basta');
  medir(2100, 1500); assert.ok(aviso(), 'voltou a subir no meio: conta de novo');
  medir(1500); assert.ok(!aviso());
  assert.equal(avisos.length, 1);
});

test('sem leitura não apaga o aviso', () => {
  medir(2100, 2100, null, null, null); assert.ok(aviso());
});

test('depois do F5 espera 3 min antes de avisar de novo', () => {
  medir(2100, 2100); assert.equal(avisos.length, 1);
  g.recarregada('conta4'); assert.ok(!aviso());
  medir(...Array(17).fill(2100)); // 170 s com a memória velha ainda contando
  assert.ok(!aviso()); assert.equal(avisos.length, 1);
  medir(2100, 2100, 2100); // passou dos 3 min e continua alta: avisa
  assert.ok(aviso()); assert.equal(avisos.length, 2);
});

test('no modo avisar nunca recarrega', () => {
  medir(...Array(120).fill(3000)); assert.equal(recargas.length, 0);
});

test('recarregar sozinho: no máximo uma vez a cada 10 min, e o aviso dela fica na tela', () => {
  cfg.guarda.acao = 'recarregar';
  medir(2100, 2100); assert.deepEqual(recargas, ['conta4']); assert.ok(aviso().recarregada);
  medir(900, 900, 900); assert.ok(aviso().recarregada, 'só sai com Dispensar');
  medir(...Array(18).fill(900), 2100, 2100); assert.equal(recargas.length, 1); assert.ok(!aviso().recarregada);
  medir(...Array(40).fill(900), 2100, 2100); assert.equal(recargas.length, 2);
});

test('desligar a conta zera tudo, também a espera', () => {
  g.recarregada('conta4'); g.esquecer('conta4');
  medir(2100, 2100); assert.ok(aviso());
});
