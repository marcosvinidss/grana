/**
 * GRANA — ponte entre o app (GitHub Pages) e a planilha Google
 * https://github.com/marcosvinidss/grana
 *
 * Primeira vez (ou depois de atualizar o código):
 *   1. Rode  setup()              → cria/atualiza as abas e mostra a sua CHAVE no registro de execução
 *   2. Rode  instalarLembretes()  → e-mail todo dia às 8h com o que vence
 *   3. Implantar > Nova implantação > App da Web
 *        Executar como: Eu  ·  Quem pode acessar: Qualquer pessoa
 *      (sem a chave, a API não responde nada: a chave é a sua senha)
 */

const TZ = 'America/Sao_Paulo';
const PLUGGY = 'https://api.pluggy.ai';

const SHEETS = {
  Lancamentos: ['id', 'data', 'tipo', 'valor', 'categoria', 'descricao', 'meio', 'extId', 'conta'],
  Contas:      ['id', 'nome', 'valor', 'dia', 'avisarDias', 'noCalculo', 'ativa', 'palavras'],
  Pagamentos:  ['id', 'contaId', 'mes', 'data', 'valor'],
  Rendas:      ['id', 'nome', 'valor', 'dia', 'ativa', 'palavras'],
  Dividas:     ['id', 'nome', 'saldo', 'juros', 'parcela', 'dia', 'avisarDias', 'ativa', 'palavras'],
  Caixinhas:   ['id', 'nome', 'limite'],
  Regras:      ['id', 'contem', 'acao', 'categoria'],
  Banco:       ['extId', 'data', 'valor', 'tipo', 'descricao', 'meio', 'conta', 'status', 'resultado'],
  Config:      ['chave', 'valor']
};

const TEXT_COLS = ['id', 'contaId', 'data', 'mes', 'chave', 'extId', 'palavras', 'contem'];

/* ---------- API (o app chama via POST) ---------- */

const API = {
  getAll: getAll, insert: insert, update: update, remove: remove, setConfig: setConfig, batch: batch,
  testarLembrete: testarLembrete, pluggySalvar: pluggySalvar, sincronizarPluggy: sincronizarPluggy
};

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    const chave = PropertiesService.getScriptProperties().getProperty('API_KEY');
    if (!chave || req.k !== chave) { Utilities.sleep(1500); out = { erro: 'Chave inválida', auth: true }; }
    else if (!API.hasOwnProperty(req.fn)) out = { erro: 'Função desconhecida: ' + req.fn };
    else out = { data: API[req.fn].apply(null, req.args || []) };
  } catch (err) {
    out = { erro: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Grana: a ponte está funcionando. Abra o app pelo GitHub Pages.');
}

/** Mostra a chave no registro de execução (Ver > Registros). */
function mostrarChave() {
  const chave = PropertiesService.getScriptProperties().getProperty('API_KEY');
  Logger.log(chave ? 'Sua chave do Grana: ' + chave : 'Ainda não há chave. Rode setup().');
  return chave;
}

/** Gera uma chave nova (use se achar que alguém viu a sua). Os aparelhos conectados terão de colar a nova. */
function trocarChave() {
  PropertiesService.getScriptProperties().setProperty('API_KEY', novaChave_());
  return mostrarChave();
}

function novaChave_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

/* ---------- Setup (pode rodar de novo sem perder dados) ---------- */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SS_ID', ss.getId());
  if (!props.getProperty('API_KEY')) props.setProperty('API_KEY', novaChave_());

  Object.keys(SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const head = SHEETS[name];
    if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
    head.forEach((h, i) => {
      if (TEXT_COLS.indexOf(h) >= 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    });
  });

  const empty = n => ss.getSheetByName(n).getLastRow() < 2;
  const add = (n, rows) => appendRows_(n, rows);

  if (empty('Rendas')) add('Rendas', [
    { id: 'r1', nome: 'Contrato 1', valor: 0, dia: 5, ativa: 'sim', palavras: '' },
    { id: 'r2', nome: 'Contrato 2', valor: 0, dia: 5, ativa: 'sim', palavras: '' }
  ]);
  if (empty('Contas')) add('Contas', [
    { id: 'c1', nome: 'INSS', valor: 0, dia: 15, avisarDias: 5, noCalculo: 'sim', ativa: 'sim', palavras: 'inss, gps, previdencia' },
    { id: 'c2', nome: 'Fatura do cartão', valor: 0, dia: 10, avisarDias: 3, noCalculo: 'nao', ativa: 'sim', palavras: 'pagamento de fatura, pagamento fatura, pagto fatura, pgto fatura' }
  ]);
  if (empty('Caixinhas')) add('Caixinhas', [
    { id: 'k1', nome: 'Mercado', limite: 600 },
    { id: 'k2', nome: 'Transporte', limite: 300 },
    { id: 'k3', nome: 'Comida fora', limite: 200 },
    { id: 'k4', nome: 'Lazer', limite: 150 },
    { id: 'k5', nome: 'Outros', limite: 200 }
  ]);
  if (empty('Regras')) add('Regras', REGRAS_PADRAO.map((r, i) => ({ id: 'g' + (i + 1), contem: r[0], acao: r[1], categoria: r[2] || '' })));
  if (empty('Config')) add('Config', [
    { chave: 'metaExtraDivida', valor: 200 },
    { chave: 'estrategia', valor: 'avalanche' }
  ]);

  // Quem já usava a versão anterior: preenche "palavras" com um padrão sensato
  fillPalavras_('Contas', { 'inss': 'inss, gps, previdencia', 'fatura do cartão': 'pagamento de fatura, pagamento fatura, pagto fatura, pgto fatura' });
  fillPalavras_('Rendas', {});
  fillPalavras_('Dividas', {});

  ['Sheet1', 'Página1', 'Planilha1'].forEach(n => {
    const def = ss.getSheetByName(n);
    if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
  });

  mostrarChave();
}

const REGRAS_PADRAO = [
  // ignorar: movimentações que não são gasto nem renda
  ['pagamento recebido', 'ignorar'], ['aplicacao', 'ignorar'], ['resgate', 'ignorar'],
  ['transferencia entre contas', 'ignorar'], ['porquinho', 'ignorar'], ['dinheiro guardado', 'ignorar'],
  // categorias (a primeira que bater vale)
  ['ifood', 'categoria', 'Comida fora'], ['rappi', 'categoria', 'Comida fora'], ['uber eats', 'categoria', 'Comida fora'],
  ['mc donald', 'categoria', 'Comida fora'], ['burger', 'categoria', 'Comida fora'], ['restaurante', 'categoria', 'Comida fora'],
  ['padaria', 'categoria', 'Comida fora'], ['lanchonete', 'categoria', 'Comida fora'],
  ['uber', 'categoria', 'Transporte'], ['99app', 'categoria', 'Transporte'], ['99 tecnologia', 'categoria', 'Transporte'],
  ['posto', 'categoria', 'Transporte'], ['shell', 'categoria', 'Transporte'], ['ipiranga', 'categoria', 'Transporte'],
  ['estacionamento', 'categoria', 'Transporte'], ['sem parar', 'categoria', 'Transporte'],
  ['mercado livre', 'categoria', 'Outros'], ['mercadolivre', 'categoria', 'Outros'], ['mercadopago', 'categoria', 'Outros'],
  ['supermercado', 'categoria', 'Mercado'], ['mercado', 'categoria', 'Mercado'], ['atacadao', 'categoria', 'Mercado'],
  ['assai', 'categoria', 'Mercado'], ['carrefour', 'categoria', 'Mercado'], ['pao de acucar', 'categoria', 'Mercado'],
  ['hortifruti', 'categoria', 'Mercado'],
  ['netflix', 'categoria', 'Lazer'], ['spotify', 'categoria', 'Lazer'], ['cinema', 'categoria', 'Lazer'],
  ['ingresso', 'categoria', 'Lazer'], ['steam', 'categoria', 'Lazer']
];

function fillPalavras_(name, padrao) {
  const sh = sheet_(name), head = SHEETS[name];
  const iNome = head.indexOf('nome'), iPal = head.indexOf('palavras');
  const last = sh.getLastRow();
  if (last < 2) return;
  const rng = sh.getRange(2, 1, last - 1, head.length), vals = rng.getValues();
  let mudou = false;
  vals.forEach(r => {
    if (r[0] !== '' && String(r[iPal]).trim() === '') {
      const nome = String(r[iNome]);
      r[iPal] = padrao[nome.toLowerCase()] || nome.toLowerCase();
      mudou = true;
    }
  });
  if (mudou) rng.setValues(vals);
}

function instalarLembretes() {
  resetTrigger_('lembreteDiario');
  ScriptApp.newTrigger('lembreteDiario').timeBased().everyDays(1).atHour(8).inTimezone(TZ).create();
}

/* ---------- API chamada pelo app ---------- */

function getAll() {
  const out = {};
  Object.keys(SHEETS).forEach(n => out[n] = readTable_(n));
  out.hoje = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  out.planilhaUrl = ss_().getUrl();
  out.pluggy = pluggyStatus();
  return out;
}

function insert(name, obj) {
  return withLock_(() => { appendRows_(name, [obj]); return obj; });
}

function update(name, id, patch) {
  return withLock_(() => { updateRow_(name, id, patch); return true; });
}

function remove(name, id) {
  return withLock_(() => {
    const sh = sheet_(name), row = findRow_(sh, id);
    if (row) sh.deleteRow(row);
    return true;
  });
}

function setConfig(chave, valor) {
  return withLock_(() => {
    const sh = sheet_('Config'), row = findRow_(sh, chave);
    if (row) sh.getRange(row, 2).setValue(valor);
    else appendRows_('Config', [{ chave: chave, valor: valor }]);
    return true;
  });
}

/**
 * Várias gravações de uma vez (usado pela importação).
 * ops: [{op:'insert', t, obj}, {op:'update', t, id, patch}, {op:'marcarBanco', map:{extId: resultado}}]
 */
function batch(ops) {
  return withLock_(() => {
    const ins = {};
    ops.filter(o => o.op === 'insert').forEach(o => (ins[o.t] = ins[o.t] || []).push(o.obj));
    Object.keys(ins).forEach(t => appendRows_(t, ins[t]));
    ops.filter(o => o.op === 'update').forEach(o => updateRow_(o.t, o.id, o.patch));
    ops.filter(o => o.op === 'marcarBanco').forEach(o => marcarBanco_(o.map));
    return true;
  });
}

function testarLembrete() { return lembreteDiario(true); }

/* ---------- Meu Pluggy (Open Finance) ---------- */

function pluggySalvar(clientId, clientSecret, itemIds) {
  const P = PropertiesService.getScriptProperties();
  P.deleteProperty('PLUGGY_ERRO');
  if (clientId) P.setProperty('PLUGGY_ID', String(clientId).trim());
  if (clientSecret) P.setProperty('PLUGGY_SECRET', String(clientSecret).trim());
  P.setProperty('PLUGGY_ITEMS', String(itemIds || '').trim());
  CacheService.getScriptCache().remove('plgKey');
  resetTrigger_('sincronizarPluggy');
  ScriptApp.newTrigger('sincronizarPluggy').timeBased().everyHours(6).create();
  return sincronizarPluggy();
}

function pluggyStatus() {
  const P = PropertiesService.getScriptProperties();
  return {
    configurado: !!(P.getProperty('PLUGGY_ID') && P.getProperty('PLUGGY_SECRET') && P.getProperty('PLUGGY_ITEMS')),
    clientId: P.getProperty('PLUGGY_ID') || '',
    itens: P.getProperty('PLUGGY_ITEMS') || '',
    ultimo: P.getProperty('PLUGGY_ULTIMO') || '',
    erro: P.getProperty('PLUGGY_ERRO') || ''
  };
}

/** Busca transações novas de todas as contas e cartões e põe na aba Banco como "pendente". */
function sincronizarPluggy() {
  const P = PropertiesService.getScriptProperties();
  const st = pluggyStatus();
  if (!st.configurado) return { erro: 'Meu Pluggy não configurado' };

  const agora = new Date();
  const hoje = Utilities.formatDate(agora, TZ, 'yyyy-MM-dd');
  const ultimo = P.getProperty('PLUGGY_ULTIMO');
  const desde = ultimo
    ? Utilities.formatDate(new Date(new Date(ultimo + 'T12:00:00Z').getTime() - 10 * 864e5), TZ, 'yyyy-MM-dd')
    : hoje.slice(0, 8) + '01';

  try {
    const vistos = {};
    readTable_('Banco').forEach(b => vistos[String(b.extId)] = 1);
    const novas = [];
    st.itens.split(/[\s,;]+/).filter(String).forEach(item => {
      const contas = plg_('/accounts?itemId=' + encodeURIComponent(item)).results || [];
      contas.forEach(acc => {
        const base = '/v2/transactions?accountId=' + encodeURIComponent(acc.id) + '&dateFrom=' + desde + '&dateTo=' + hoje;
        let path = base, voltas = 0;
        while (path && voltas++ < 40) {
          const r = plg_(path);
          (r.results || []).forEach(t => {
            const row = normPluggy_(t, acc, hoje);
            if (row && !vistos[row.extId]) { vistos[row.extId] = 1; novas.push(row); }
          });
          path = proximaPagina_(r.next, base);
        }
      });
    });
    if (novas.length) withLock_(() => appendRows_('Banco', novas));
    P.setProperty('PLUGGY_ULTIMO', hoje);
    P.deleteProperty('PLUGGY_ERRO');
    return { novas: novas.length };
  } catch (e) {
    P.setProperty('PLUGGY_ERRO', Utilities.formatDate(agora, TZ, 'dd/MM HH:mm') + ' · ' + String(e.message || e).slice(0, 200));
    return { erro: String(e.message || e) };
  }
}

function normPluggy_(t, acc, hoje) {
  const v = Number(t.amount) || 0;
  if (!v) return null;
  const data = /^\d{4}-\d{2}-\d{2}/.test(String(t.date || '')) ? String(t.date).slice(0, 10) : hoje;
  if (data > hoje) return null; // parcelas futuras
  const desc = String(t.description || t.descriptionRaw || '').replace(/\s+/g, ' ').trim();
  const cartao = acc.type === 'CREDIT';
  let tipo;
  if (cartao) {
    // cartão: positivo = compra; negativo = pagamento da fatura ou estorno
    if (v > 0) tipo = 'saida';
    else {
      const op = String(t.operationType || '') + ' ' + desc;
      if (/pagamento|pagto|pgto/i.test(op) && !/estorno/i.test(op)) return null;
      tipo = 'entrada';
    }
  } else {
    tipo = t.type === 'DEBIT' ? 'saida' : t.type === 'CREDIT' ? 'entrada' : (v < 0 ? 'saida' : 'entrada');
  }
  return {
    extId: 'plg:' + t.id, data: data, valor: Math.round(Math.abs(v) * 100) / 100, tipo: tipo, descricao: desc,
    meio: tipo === 'entrada' ? '' : (cartao ? 'cartao' : 'pix'),
    conta: acc.marketingName || acc.name || (cartao ? 'Cartão' : 'Conta'), status: 'pendente', resultado: ''
  };
}

function proximaPagina_(next, base) {
  if (!next) return null;
  next = String(next);
  if (/^https?:/i.test(next)) return next.replace(/^https?:\/\/[^/]+/i, '');
  if (next.charAt(0) === '/') return next;
  if (next.charAt(0) === '?') return '/v2/transactions' + next;
  return base + '&after=' + encodeURIComponent(next);
}

function plg_(path, retry) {
  const r = UrlFetchApp.fetch(PLUGGY + path, {
    method: 'get', muteHttpExceptions: true,
    headers: { 'X-API-KEY': plgKey_(), 'Accept': 'application/json' }
  });
  const code = r.getResponseCode();
  if (code === 401 && !retry) { CacheService.getScriptCache().remove('plgKey'); return plg_(path, true); }
  if (code >= 300) throw new Error('Pluggy ' + code + ': ' + r.getContentText().slice(0, 160));
  return JSON.parse(r.getContentText());
}

function plgKey_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('plgKey');
  if (hit) return hit;
  const P = PropertiesService.getScriptProperties();
  const r = UrlFetchApp.fetch(PLUGGY + '/auth', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ clientId: P.getProperty('PLUGGY_ID'), clientSecret: P.getProperty('PLUGGY_SECRET') })
  });
  if (r.getResponseCode() >= 300) {
    let msg = r.getContentText().slice(0, 200);
    try { const j = JSON.parse(r.getContentText()); msg = [j.codeDescription, j.message].filter(String).join(': '); } catch (e) {}
    throw new Error('Login no Pluggy falhou (' + r.getResponseCode() + ') ' + msg);
  }
  const key = JSON.parse(r.getContentText()).apiKey;
  cache.put('plgKey', key, 6000); // a chave vale 2h
  return key;
}

/* ---------- Lembrete diário por e-mail ---------- */

function lembreteDiario(forcar) {
  const d = getAll();
  const hoje = d.hoje, mes = hoje.slice(0, 7), diaH = +hoje.slice(8, 10);
  const ultimoDia = new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0).getDate();
  const pago = id => d.Pagamentos.some(p => String(p.contaId) === String(id) && p.mes === mes);
  const on = x => String(x.ativa).toLowerCase() !== 'nao';

  const itens = []
    .concat(d.Contas.filter(on).map(c => ({ id: c.id, nome: c.nome, valor: +c.valor, dia: +c.dia, avisar: +c.avisarDias || 3 })))
    .concat(d.Dividas.filter(x => on(x) && +x.parcela > 0 && +x.dia > 0)
      .map(x => ({ id: x.id, nome: 'Parcela ' + x.nome, valor: +x.parcela, dia: +x.dia, avisar: +x.avisarDias || 3 })))
    .filter(i => !pago(i.id))
    .map(i => Object.assign(i, { falta: Math.min(i.dia, ultimoDia) - diaH }))
    .filter(i => i.falta <= i.avisar)
    .sort((a, b) => a.falta - b.falta);

  if (!itens.length && !forcar) return 'nada a avisar';

  const brl = v => 'R$ ' + (v || 0).toFixed(2).replace('.', ',');
  const quando = f => f < 0 ? '<b style="color:#f87171">ATRASADA há ' + (-f) + ' dia(s)</b>'
    : f === 0 ? '<b style="color:#fbbf24">VENCE HOJE</b>' : 'vence em ' + f + ' dia(s)';
  const linhas = itens.map(i =>
    '<tr><td style="padding:8px 12px 8px 0">' + i.nome + '</td><td style="padding:8px 12px 8px 0">' +
    (i.valor ? brl(i.valor) : '<i>valor não definido</i>') + '</td><td>' + quando(i.falta) + '</td></tr>').join('');

  const cfgUrl = d.Config.filter(c => c.chave === 'appUrl')[0];
  const url = cfgUrl ? String(cfgUrl.valor) : '';
  const html = '<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#111">' +
    '<h2 style="margin:0 0 12px">Contas para pagar</h2>' +
    (itens.length ? '<table style="border-collapse:collapse;font-size:15px">' + linhas + '</table>'
      : '<p>Nada vencendo nos próximos dias. (Este é um e-mail de teste.)</p>') +
    (url ? '<p style="margin-top:20px"><a href="' + url + '">Abrir o Grana e marcar como pago →</a></p>' : '') +
    '</div>';

  const atrasadas = itens.filter(i => i.falta < 0).length;
  const assunto = itens.length
    ? (atrasadas ? '⚠️ ' + atrasadas + ' conta(s) atrasada(s) · ' : '💸 ') + itens.map(i => i.nome).join(', ')
    : 'Grana: teste de lembrete';

  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: assunto, htmlBody: html });
  return 'enviado: ' + itens.length + ' item(ns)';
}

/* ---------- Internos ---------- */

function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SS_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function sheet_(name) {
  if (!SHEETS[name]) throw new Error('Tabela inválida: ' + name);
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Aba "' + name + '" não existe. Rode setup().');
  return sh;
}

function readTable_(name) {
  const sh = sheet_(name), head = SHEETS[name];
  if (sh.getLastRow() < 2) return [];
  const values = sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues();
  return values.filter(r => r[0] !== '' && r[0] !== null).map(r => {
    const o = {};
    head.forEach((h, i) => {
      let v = r[i];
      if (v instanceof Date) v = Utilities.formatDate(v, TZ, h === 'mes' ? 'yyyy-MM' : 'yyyy-MM-dd');
      o[h] = v;
    });
    return o;
  });
}

function appendRows_(name, objs) {
  if (!objs.length) return;
  const sh = sheet_(name), head = SHEETS[name];
  const rows = objs.map(o => head.map(h => (o[h] === undefined || o[h] === null ? '' : o[h])));
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, head.length).setValues(rows);
}

function updateRow_(name, id, patch) {
  const sh = sheet_(name), head = SHEETS[name];
  const row = findRow_(sh, id);
  if (!row) throw new Error('Registro não encontrado: ' + id);
  const cur = sh.getRange(row, 1, 1, head.length).getValues()[0];
  const next = head.map((h, i) => (h in patch ? patch[h] : cur[i]));
  sh.getRange(row, 1, 1, head.length).setValues([next]);
}

function marcarBanco_(map) {
  const sh = sheet_('Banco'), head = SHEETS.Banco, last = sh.getLastRow();
  if (last < 2) return;
  const iSt = head.indexOf('status'), iRes = head.indexOf('resultado');
  const rng = sh.getRange(2, 1, last - 1, head.length), vals = rng.getValues();
  vals.forEach(r => { const k = String(r[0]); if (k in map) { r[iSt] = 'ok'; r[iRes] = map[k]; } });
  rng.setValues(vals);
}

function findRow_(sh, id) {
  const col = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues();
  for (let i = 1; i < col.length; i++) if (String(col[i][0]) === String(id)) return i + 1;
  return 0;
}

function resetTrigger_(fn) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === fn).forEach(t => ScriptApp.deleteTrigger(t));
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}
