'use strict';
// Os jogos que o navegador conhece pelo nome e o que cada um tem. O navegador é de vários jogos: o que vale para um jogo
// só (a leitura do HuntDesk, o Ao vivo, o aviso do server save, o que o endereço da página diz) sai daqui, nunca de um
// "se for o Huntera" espalhado pelo código. Um jogo fora da lista funciona como qualquer site, só com as regras gerais.
//
// Quais jogos o HuntDesk lê vem da própria extensão dele (os sites do manifest.json): quando ela passar a ler outro
// jogo, as contas dele ganham a leitura e o Ao vivo sem mudar nada aqui. Até a extensão ser baixada, vale a lista de
// fábrica.

const host = (url) => {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.toLowerCase().replace(/^www\./, '') : ''; } catch (e) { return ''; }
};
// O site ou um endereço dentro dele (jogo.huntera.com.br); "huntera.com.br.outro.com" não conta.
const doSite = (h, site) => !!h && (h === site || h.endsWith('.' + site));

const JOGOS = [
  {
    id: 'huntera',
    nome: 'Huntera',
    site: 'huntera.com.br',
    // Server save: o site diz se o jogo já abriu, sem login (o aviso pergunta só durante a manutenção).
    status: 'https://huntera.com.br/api/status',
    // Os endereços do Huntera são certos (conferido em 12/11: sem login, /game e /characters vão para /login; em 15/11:
    // no server save ele tira todo mundo para /characters?notice=maintenance).
    endereco(u, partes) {
      if (partes[0] === 'characters') return u.searchParams.get('notice') === 'maintenance' ? 'manutencao' : 'personagem';
      return partes[0] === 'login' ? 'login' : partes[0] === 'game' ? 'jogo' : null;
    },
  },
  {
    id: 'pokeidleworld',
    nome: 'PokeIdleWorld',
    site: 'poke.idleworld.online',
    // O login dele (pokeweb:tokens) fica só no sessionStorage, que some ao fechar a página (conferido no código público do
    // site, 28/11): o navegador guarda e devolve, como o "continuar de onde parou" do Chrome (pedido do dono, 28/11).
    sessao: true,
  },
];

const LIDOS_FABRICA = ['huntera.com.br'];
let fonteDosLidos = () => null;

// Os sites dos content_scripts do manifest da extensão ("https://huntera.com.br/*" → "huntera.com.br"). Um padrão que
// pega qualquer site ("<all_urls>", "*://*/*") não conta: a leitura não pode ligar em todas as contas por engano.
function sitesDoManifest(mf) {
  const sites = new Set();
  for (const cs of (mf && Array.isArray(mf.content_scripts) ? mf.content_scripts : [])) {
    for (const m of Array.isArray(cs.matches) ? cs.matches : []) {
      const r = /^(?:https?|\*):\/\/(?:\*\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)\//i.exec(String(m));
      if (r) sites.add(r[1].toLowerCase().replace(/^www\./, ''));
    }
  }
  return [...sites];
}

// main.js diz de onde vêm os sites lidos (a extensão baixada); sem resposta, ficam os de fábrica.
function definirFonte(fn) { fonteDosLidos = typeof fn === 'function' ? fn : () => null; }
function sitesLidos() {
  let s = null;
  try { s = fonteDosLidos(); } catch (e) { s = null; }
  return Array.isArray(s) && s.length ? s : LIDOS_FABRICA;
}

const jogoDe = (url) => { const h = host(url); return JOGOS.find((j) => doSite(h, j.site)) || null; };
// A extensão do HuntDesk lê este jogo: a conta leva a extensão e pode mostrar o Ao vivo.
const temLeitura = (url) => { const h = host(url); return sitesLidos().some((s) => doSite(h, s)); };
// O Ao vivo é a tela do app do HuntDesk com o que a leitura manda: existe onde existe leitura.
const temAoVivo = temLeitura;
const nomeDe = (url) => { const j = jogoDe(url); return j ? j.nome : null; };
const statusDe = (url) => { const j = jogoDe(url); return j && j.status || null; };
// O site guarda o login só na aba (sessionStorage): o navegador o guarda ao fechar e devolve ao abrir.
const guardaSessao = (url) => { const j = jogoDe(url); return !!(j && j.sessao); };

// O que o endereço da página diz, sem ler nada dentro dela: 'login' (pede para entrar), 'personagem' (saiu do jogo
// para a escolha de personagem), 'manutencao' (o jogo tirou todo mundo para o server save ou uma atualização), 'jogo'
// (no jogo) ou null (não dá para dizer). Num jogo da lista vale o que ele sabe; nos outros, só um pedaço do endereço
// chamado login, signin, entrar ou parecido conta como pedido de login.
function oQueOEnderecoDiz(url) {
  let u;
  try { u = new URL(url); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const partes = u.pathname.toLowerCase().split('/').filter(Boolean);
  const j = jogoDe(url);
  if (j && j.endereco) return j.endereco(u, partes);
  return partes.some((p) => /^(login|log-in|signin|sign-in|entrar|logon)$/.test(p)) ? 'login' : 'jogo';
}

module.exports = { JOGOS, LIDOS_FABRICA, jogoDe, temLeitura, temAoVivo, nomeDe, statusDe, guardaSessao, oQueOEnderecoDiz, sitesDoManifest, definirFonte, sitesLidos };
