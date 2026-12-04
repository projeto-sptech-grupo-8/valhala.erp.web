import { moduloDoCodigo, rotuloDoCodigo } from '@/shared/config/funcionalidades.js'
import { createCsrfManager, isCsrfRejection, requiresCsrf } from './csrf.js'

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'
const DEFAULT_TIMEOUT_MS = 30_000
const AUTH_TIMEOUT_MS = 10_000
const seg = value => encodeURIComponent(String(value))

function withTimeoutSignal(signal, timeoutMs) {
  if (!(timeoutMs > 0) || typeof AbortSignal?.timeout !== 'function') return signal
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  if (!signal) return timeoutSignal
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([signal, timeoutSignal])
  return signal
}

/* ─── CSRF: o backend exige X-XSRF-TOKEN em POST/PUT/PATCH/DELETE autenticados ─── */
const csrfManager = createCsrfManager({ baseUrl: BASE, timeoutMs: AUTH_TIMEOUT_MS })

// um único refresh por vez: o backend rotaciona o refresh token, então chamadas paralelas derrubariam a sessão
let refreshing = null
function refreshSession() {
  refreshing ??= csrfManager.header({ allowFetch: false }) // /auth/csrf exige o access token, que é o que expirou
    .then(headers => fetch(BASE + '/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers,
      signal: withTimeoutSignal(undefined, AUTH_TIMEOUT_MS),
    }))
    .then(res => (res.ok ? 'ok' : 'unauthorized'), () => 'network')
    .finally(() => { csrfManager.clear(); refreshing = null })
  return refreshing
}

async function request(path, options = {}, retryState = {}) {
  const state = typeof retryState === 'boolean' ? { authRetry: retryState } : retryState
  const method = (options.method ?? 'GET').toUpperCase()
  const needsCsrf = requiresCsrf(method, path)
  const csrf = needsCsrf ? await csrfManager.header({ overrideToken: state.csrfOverride }) : {}
  let res
  try {
    res = await fetch(BASE + path, {
      ...options,
      signal: withTimeoutSignal(options.signal, DEFAULT_TIMEOUT_MS),
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...csrf, ...options.headers },
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw Object.assign(
        new Error('O servidor demorou para responder. Tente novamente.'),
        { status: 0 }
      )
    }
    throw Object.assign(
      new Error('Não foi possível conectar ao servidor. Verifique sua conexão.'),
      { status: 0 }
    )
  }
  if (path === '/auth/login' || path === '/auth/logout') csrfManager.clear()

  if (res.status === 401 && !state.authRetry && !path.startsWith('/auth')) {
    const refreshed = await refreshSession()
    if (refreshed === 'ok') return request(path, options, { ...state, authRetry: true, csrfOverride: null })
    if (refreshed === 'network') {
      throw Object.assign(new Error('Não foi possível confirmar sua sessão. Verifique sua conexão.'), { status: 0 })
    }
    throw Object.assign(new Error('Sessão expirada'), { status: 401 })
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    if (isCsrfRejection(res.status, body) && needsCsrf && !state.csrfRetry && path !== '/auth/refresh') {
      csrfManager.clear()
      const refreshed = await csrfManager.refresh()
      if (refreshed) {
        return request(path, options, { ...state, csrfRetry: true, csrfOverride: refreshed })
      }
    }
    const fallback = res.status === 403 ? 'Você não tem permissão para esta ação.' : 'Erro inesperado'
    throw Object.assign(new Error(body.message ?? fallback), {
      status: res.status,
      fieldErrors: body.fieldErrors ?? {},
    })
  }

  if (res.status === 204) return null
  if (options.responseType === 'blob') return { blob: await res.blob() }
  return res.json().catch(() => null)
}

const send = (method, body) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })

/* ─── Normalizadores: aceitam campos em PT ou EN e listas paginadas ─── */
const list = (r) => (Array.isArray(r) ? r : r?.itens ?? r?.content ?? r?.items ?? [])

// Share only pending catalog reads, not persisted data. Each consumer can cancel;
// the network request is aborted when its last consumer leaves.
const pendingReads = new Map()
function catalogRead(path, signal) {
  if (signal?.aborted) return Promise.reject(new DOMException('Consulta cancelada', 'AbortError'))
  let entry = pendingReads.get(path)
  if (!entry) {
    const controller = new AbortController()
    entry = { controller, consumers: 0, promise: null }
    entry.promise = request(path, { signal: controller.signal }).finally(() => {
      if (pendingReads.get(path) === entry) pendingReads.delete(path)
    })
    pendingReads.set(path, entry)
  }
  entry.consumers++
  return new Promise((resolve, reject) => {
    let done = false
    function finish(callback, value) {
      if (done) return
      done = true
      signal?.removeEventListener('abort', abort)
      entry.consumers--
      callback(value)
    }
    function abort() {
      finish(reject, new DOMException('Consulta cancelada', 'AbortError'))
      if (!entry.consumers) {
        if (pendingReads.get(path) === entry) pendingReads.delete(path)
        entry.controller.abort()
      }
    }
    signal?.addEventListener('abort', abort, { once: true })
    entry.promise.then(value => finish(resolve, value), error => finish(reject, error))
  })
}

// Consultas de tela preservam o envelope e nunca percorrem páginas implicitamente.
async function paginaDe(path, params = {}, signal, map = x => x) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null))
  query.sort()
  const result = await catalogRead(`${path}?${query}`, signal)
  return { ...result, itens: list(result).map(map) }
}

export const toFuncionalidade = (f) => {
  const codigo = typeof f === 'string' ? f : f.codigo ?? f.code ?? f.codigoFuncionalidade
  return {
    codigo,
    nome: f.nome ?? f.name ?? rotuloDoCodigo(codigo),
    descricao: f.descricao ?? f.description ?? '',
    modulo: f.modulo ?? f.module ?? moduloDoCodigo(codigo),
  }
}

export const toPerfil = (p) => ({
  id: String(p.id ?? p.profileId ?? p.perfilId),
  nome: p.nome ?? p.name ?? '',
  descricao: p.descricao ?? p.description ?? '',
  codigos: p.codigosFuncionalidades
    ?? p.funcionalidades?.map(f => (typeof f === 'string' ? f : f.codigo ?? f.code))
    ?? [],
})

export const toUsuario = (u) => ({
  id: u.id,
  name: u.name ?? u.nome ?? '',
  email: u.email ?? '',
  phone: u.phone ?? u.telefone ?? '',
  profileId: (u.profileId ?? u.idPerfil ?? u.perfilId)?.toString() ?? null,
  profileName: u.profileName ?? u.nomePerfil ?? u.perfilNome ?? null,
  active: u.active ?? u.ativo ?? true,
  createdAt: u.createdAt ?? u.criadoEm ?? null,
  updatedAt: u.updatedAt ?? u.atualizadoEm ?? null,
  permissoes: u.permissoes ?? u.permissions ?? undefined,
})

const ORIGENS = { PERFIL: 'PERFIL', PROFILE: 'PERFIL', GRANT: 'GRANT', SOBRESCRITA_GRANT: 'GRANT', REVOKE: 'REVOKE', SOBRESCRITA_REVOKE: 'REVOKE' }
export const toPermissao = (p) => {
  const origem = ORIGENS[String(p.origem ?? p.origin ?? p.origens?.[0] ?? 'PERFIL').toUpperCase()] || 'PERFIL'
  return {
    codigo: p.codigoFuncionalidade ?? p.codigo ?? p.code,
    concedida: p.concedida ?? p.efetiva ?? p.granted ?? origem !== 'REVOKE',
    origem,
  }
}

/*
 * GET /autorizacoes/usuarios/{id}/permissoes devolve
 *   { permissoesPerfil: [codigo], sobrescritas: [{ codigoFuncionalidade, efeito }], permissoesEfetivas: [codigo] }
 * A interface trabalha com uma linha por código: { codigo, concedida, origem }.
 */
export const toPermissoesUsuario = (r) => {
  if (Array.isArray(r)) return r.map(toPermissao)
  const efeitos = new Map((r?.sobrescritas ?? []).map(s => [s.codigoFuncionalidade, s.efeito]))
  const efetivas = new Set(r?.permissoesEfetivas ?? [])
  const codigos = new Set([...(r?.permissoesPerfil ?? []), ...efeitos.keys()])
  return [...codigos].map(codigo => ({
    codigo,
    concedida: efetivas.has(codigo),
    origem: ORIGENS[efeitos.get(codigo)] ?? 'PERFIL',
  }))
}

// erros de campo do back (nome, telefone, senha, nomePerfil) → campos do formulário
const CAMPOS_USUARIO = { nome: 'name', telefone: 'phone', senha: 'password', nomePerfil: 'profileId', ativo: 'active' }
const camposDoUsuario = (err) => {
  if (err?.fieldErrors) err.fieldErrors = Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [CAMPOS_USUARIO[k] ?? k, v]))
  throw err
}

// o back vincula o perfil pelo nome (nomePerfil); a interface trabalha com o id
async function comNomePerfil({ profileId, ...data }) {
  if (profileId == null || data.profileName || data.nomePerfil) return data
  const perfil = (await realApi.perfis.atribuiveis()).find(p => String(p.id) === String(profileId))
  if (!perfil) throw Object.assign(new Error('Perfil não encontrado.'), { status: 404, fieldErrors: {} })
  return { ...data, nomePerfil: perfil.nome }
}

export const toCategoria = (c) => ({
  id: c.id,
  nome: c.nome ?? c.name ?? '',
  descricao: c.descricao ?? c.description ?? '',
  ativo: c.ativo ?? c.active ?? true,
  criadoEm: c.criadoEm ?? null,
  atualizadoEm: c.atualizadoEm ?? null,
})

// percorre todas as páginas de um endpoint paginado (RespostaPaginadaDto)
async function todasAsPaginas(path, params = {}, { signal, maxPages = 50 } = {}) {
  const itens = []
  for (let pagina = 0; pagina < maxPages; pagina++) {
    const r = await request(`${path}?${new URLSearchParams({ ...params, pagina, tamanho: 100 })}`, { signal })
    itens.push(...list(r))
    if (!r || Array.isArray(r) || r.ultima !== false) return itens
  }
  throw new Error('A consulta excedeu o limite máximo de páginas permitido.')
}

/*
 * Produto: o back guarda o saldo de produto fracionado em ML; a interface trabalha em embalagens
 * (garrafas). A conversão acontece só aqui, nos dois sentidos.
 */
const n = (v) => (v == null || v === '' ? null : Number(v))
const round3 = (v) => Math.round(v * 1000) / 1000

export const toProduto = (r) => {
  const fracionado = !!r.fracionado
  const volume = n(r.volumeEmbalagemMl)
  const base = fracionado && volume ? volume : 1
  return {
    id: r.id,
    sku: r.sku ?? '',
    name: r.nome ?? '',
    tipo: r.tipo === 'DRINK' ? 'drink' : 'padrao',
    categoriaId: r.categoriaId ?? null,
    cat: r.categoriaNome ?? '',
    unit: r.unidadeMedida ?? 'un',
    lote: r.lote ?? null,
    validade: r.validade ?? null,
    cost: n(r.precoCusto) ?? 0,
    price: n(r.precoVenda) ?? 0,
    margem: n(r.margemPercentual),
    fracionado,
    volumeEmbalagem: volume,
    vendaFardo: !!r.fardo,
    unidadesFardo: r.unidadesPorFardo ?? null,
    atualizadoEm: r.atualizadoEm ?? null,
    ativo: r.ativo ?? true,
    quantidadeEstoqueBase: n(r.quantidadeEstoque),
    estoqueMinimoBase: n(r.estoqueMinimo),
    qty: round3((n(r.quantidadeEstoque) ?? 0) / base),
    min: round3((n(r.estoqueMinimo) ?? 0) / base),
  }
}

// campos do produto da interface → contrato do back (só os informados)
export function fromProduto(p, { criar = false } = {}) {
  const drink = p.tipo === 'drink'
  const base = p.fracionado && p.volumeEmbalagem ? p.volumeEmbalagem : 1
  const body = {
    nome: p.name,
    categoriaId: p.categoriaId,
    unidadeMedida: p.unit,
    precoVenda: p.price,
    precoCusto: drink ? undefined : p.cost,
  }
  if (!drink) {
    body.fardo = !!p.vendaFardo
    if (p.vendaFardo) body.unidadesPorFardo = Number(p.unidadesFardo)
    body.fracionado = !!p.fracionado
    body.volumeEmbalagemMl = p.volumeEmbalagem ?? undefined
    if (p.min != null) body.estoqueMinimo = round3(p.min * base)
    if (criar) {
      body.quantidadeInicial = round3((p.qty ?? 0) * base)
      if (p.validade) body.validade = p.validade
      if (p.lote) body.lote = p.lote
    }
  }
  if (criar) body.tipo = drink ? 'DRINK' : 'PADRAO'
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))
}

/*
 * Receita: a interface guarda a quantidade em ml (insumo × volume da embalagem). O back usa ML para
 * insumo fracionado e UN (unidades) para os demais — a conversão fica aqui.
 */
export const toReceita = (ingredientes, produtos) => list(ingredientes).map(i => {
  const ins = produtos.find(p => p.id === i.produtoId)
  const qtd = n(i.quantidade) ?? 0
  return {
    produtoId: i.produtoId,
    quantidade: i.unidadeConsumo === 'UN' ? round3(qtd * (ins?.volumeEmbalagem || 1)) : qtd,
    unidade: i.unidadeConsumo ?? 'ML',
    livre: false,
  }
})

export const fromReceita = (receita, produtos) => receita.filter(r => !r.livre && r.produtoId).map(r => {
  const ins = produtos.find(p => p.id === r.produtoId)
  const un = ins && !ins.fracionado
  return {
    produtoId: r.produtoId,
    quantidade: un ? round3(r.quantidade / (ins.volumeEmbalagem || 1)) : r.quantidade,
    unidadeConsumo: un ? 'UN' : 'ML',
  }
})

/*
 * Movimentação: o back registra na unidade-base (ml para fracionado). A interface usa embalagens e
 * poucos tipos: Entrada, Saída, Saída (dose) e Ajuste (com sinal).
 */
const TIPO_MOV = {
  ENTRADA_INICIAL: 'Entrada', ENTRADA: 'Entrada', SAIDA: 'Saída', SAIDA_DRINK: 'Saída (dose)',
  PERDA: 'Saída', AJUSTE_POSITIVO: 'Ajuste', AJUSTE_NEGATIVO: 'Ajuste',
}
const OBS_PADRAO = { ENTRADA_INICIAL: 'Saldo inicial do cadastro', PERDA: 'Perda', SAIDA_DRINK: 'Baixa de drink' }
const baseDe = (p) => (p?.fracionado && p.volumeEmbalagem ? p.volumeEmbalagem : 1)

export const toMovimento = (m, produtos = []) => {
  const base = baseDe(produtos.find(p => p.id === m.produtoId))
  const qty = round3((n(m.quantidade) ?? 0) / base)
  return {
    id: `API-${m.id}`,
    apiId: m.id,
    apiTipo: m.tipo,
    em: m.ocorridoEm,
    produtoId: m.produtoId,
    produto: m.produtoNome ?? '',
    tipo: TIPO_MOV[m.tipo] ?? m.tipo,
    qty: m.tipo === 'AJUSTE_NEGATIVO' ? -qty : qty,
    operador: m.usuarioNome ?? '',
    lote: m.lote ?? '',
    nf: m.numeroNotaFiscal ?? '',
    obs: m.motivo || OBS_PADRAO[m.tipo] || '',
    saldoPosterior: m.saldoPosterior != null ? round3(n(m.saldoPosterior) / base) : null,
  }
}

// movimentação da interface → POST /movimentacoes-estoque (null = não vai à API, ex.: insumo de drink)
export function fromMovimento(m, produtos, { semLote = 'SEM-LOTE' } = {}) {
  if (m.viaDrink) return null
  const quantidade = round3(Math.abs(m.qty) * baseDe(produtos.find(p => p.id === m.produtoId)))
  const tipo = m.tipo === 'Entrada' ? 'ENTRADA'
    : m.tipo === 'Ajuste' ? (m.qty > 0 ? 'AJUSTE_POSITIVO' : 'AJUSTE_NEGATIVO')
    : m.perda || /perda|quebra|vencimento/i.test(m.obs || '') ? 'PERDA' : 'SAIDA' // mesma regra do indicador de perdas
  return Object.fromEntries(Object.entries({
    produtoId: m.produtoId,
    tipo,
    quantidade,
    motivo: m.obs || undefined,
    lote: tipo === 'ENTRADA' && m.lote && m.lote !== semLote ? m.lote.slice(0, 100) : undefined,
    numeroNotaFiscal: m.nf ? String(m.nf).slice(0, 50) : undefined,
      validade: ['ENTRADA', 'AJUSTE_POSITIVO'].includes(tipo) ? m.validade || undefined : undefined,
  }).filter(([, v]) => v !== undefined))
}

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
export const toResumoDashboard = (r) => ({
  geradoEm: r?.referencia?.geradoEm ?? null,
  referencia: r?.referencia ?? null,
  serieMensal: (Array.isArray(r?.movimentacoes?.serieMensal) ? r.movimentacoes.serieMensal : []).map(x => ({
    m: (MESES[Number(String(x.mes).slice(5, 7)) - 1] ?? x.mes) + '/' + String(x.mes).slice(2, 4),
    mes: x.mes,
    entradas: x.entradas == null ? null : Number(x.entradas),
    saidas: x.saidas == null ? null : Number(x.saidas),
  })),
  estoque: r?.estoque ?? null,
  movimentacoes: r?.movimentacoes ?? null,
  ultimasMovimentacoes: Array.isArray(r?.movimentacoes?.ultimas) ? r.movimentacoes.ultimas : [],
  financeiro: r?.financeiro ?? null,
  caixa: r?.caixa ?? null,
})

// erros de campo do back → campos do formulário de produto
const CAMPOS_PRODUTO = {
  nome: 'name', categoriaId: 'cat', unidadeMedida: 'unit', precoVenda: 'price', precoCusto: 'cost',
    estoqueMinimo: 'min', quantidadeInicial: 'qty', volumeEmbalagemMl: 'volumeEmbalagem', ingredientes: 'receita', fardo: 'vendaFardo', unidadesPorFardo: 'unidadesFardo', validade: 'validade', lote: 'lote',
}
const camposDoProduto = (err) => {
  if (err?.fieldErrors) err.fieldErrors = Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [CAMPOS_PRODUTO[k.split(/[.[]/)[0]] ?? k, v]))
  throw err
}

/* ─── API real ─── */
const realApi = {
  login:  (email, password) => request('/auth/login', send('POST', { email, senha: password })),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me:     () => request('/usuario/me').then(toUsuario),

  estabelecimento: {
    obter: (signal) => request('/estabelecimento', { signal }),
    atualizar: (patch) => request('/estabelecimento', send('PATCH', patch)),
  },

  usuarios: {
    meusAcessos: (pagina, signal) => request(`/usuario/me/acessos/paginados?pagina=${pagina}`, { signal }),
    listar:    (signal) => catalogRead('/usuario', signal).then(r => list(r).map(toUsuario)),
    obter:     (id) => request(`/usuario/${seg(id)}`).then(toUsuario),
    criar:     async (data) => request('/usuario', send('POST', await comNomePerfil(data))).then(toUsuario).catch(camposDoUsuario),
    atualizar: async (id, patch) => request(`/usuario/${seg(id)}`, send('PATCH', await comNomePerfil(patch)))
      .then(r => (r ? toUsuario(r) : realApi.usuarios.obter(id))).catch(camposDoUsuario),
    excluir:   (id) => request(`/usuario/${seg(id)}`, { method: 'DELETE' }),
  },

  funcionalidades: {
    listar: () => request('/autorizacoes/funcionalidades').then(r => list(r).map(toFuncionalidade)),
  },

  perfis: {
    atribuiveis: () => request('/autorizacoes/perfis/atribuiveis').then(r => list(r).map(toPerfil)),
    listar:    () => request('/autorizacoes/perfis').then(r => list(r).map(toPerfil)),
    obter:     (id) => request(`/autorizacoes/perfis/${seg(id)}`).then(toPerfil),
    criar:     ({ nome, descricao, codigos }) =>
      request('/autorizacoes/perfis', send('POST', { nome, descricao, codigosFuncionalidades: codigos })).then(toPerfil),
    atualizar: (id, patch) =>
      request(`/autorizacoes/perfis/${seg(id)}`, send('PATCH', patch)).then(r => (r ? toPerfil(r) : realApi.perfis.obter(id))),
    excluir:   (id) => request(`/autorizacoes/perfis/${seg(id)}`, { method: 'DELETE' }),
    substituirFuncionalidades: (id, codigos) =>
      request(`/autorizacoes/perfis/${seg(id)}/funcionalidades/codigos`, send('PUT', codigos)),
  },

  categoriasVenda: {
    pagina: (params, signal) => paginaDe('/categorias/venda', params, signal, toCategoria),
    obter: (id, signal) => catalogRead(`/categorias/venda/${seg(id)}`, signal).then(toCategoria),
  },

  produtosVenda: {
    pagina: (params, signal) => paginaDe('/produtos/venda', params, signal, item => ({
      ...toProduto(item), estoqueEsgotado: item.estoqueEsgotado,
    })),
  },

  categorias: {
    pagina: (params, signal) => paginaDe('/categorias', params, signal, toCategoria),
    obter: (id, signal) => catalogRead(`/categorias/${seg(id)}`, signal).then(toCategoria),
    listar:    () => todasAsPaginas('/categorias').then(r => r.map(toCategoria)),
    criar:     ({ nome, descricao }) => request('/categorias', send('POST', { nome, descricao })).then(toCategoria),
    atualizar: (id, patch) => request(`/categorias/${seg(id)}`, send('PATCH', patch)).then(toCategoria),
    excluir:   (id) => request(`/categorias/${seg(id)}`, { method: 'DELETE' }),
  },

  produtos: {
    exportar: (params, ids) => {
      const { busca, categoriaId, tipo, ativo, ordenarPor, direcao } = params
      const query = new URLSearchParams(Object.entries({ busca, categoriaId, tipo, ativo, ordenarPor, direcao }).filter(([, value]) => value !== '' && value != null))
      for (const id of ids) query.append('ids', id)
      return request('/produtos/exportar?' + query, { responseType: 'blob' })
    },
    pagina: (params, signal) => paginaDe('/produtos', params, signal, toProduto),
    listar:    (params) => todasAsPaginas('/produtos', params).then(r => r.map(toProduto)),
    obter:     (id, signal) => catalogRead(`/produtos/${seg(id)}`, signal).then(toProduto),
    criar:     (p) => request('/produtos', send('POST', fromProduto(p, { criar: true }))).then(toProduto).catch(camposDoProduto),
    atualizar: (id, patch) => request(`/produtos/${seg(id)}`, send('PATCH', patch)).then(toProduto).catch(camposDoProduto),
    excluir:   (id) => request(`/produtos/${seg(id)}`, { method: 'DELETE' }),
  },

  // série mensal = quantidade de movimentações (entradas/saídas) por mês, já com os meses sem movimento
  dashboard: {
    resumo: (meses = 6, signal) => catalogRead(`/dashboard/resumo?meses=${meses}`, signal).then(toResumoDashboard),
    reposicao: (params, signal) => paginaDe('/dashboard/reposicao', params, signal),
  },

  lotes: {
    pagina: (params, signal) => paginaDe('/lotes', params, signal),
    resumo: signal => catalogRead('/lotes/resumo', signal),
  },

  // corpo/resposta no formato do back; a conversão para a interface é feita por toMovimento/fromMovimento
  movimentacoes: {
    exportar: (params, signal) => {
      const { produtoId, tipo, usuarioId, dataInicial, dataFinal, ordenarPor, direcao } = params
      const query = new URLSearchParams(Object.entries({ produtoId, tipo, usuarioId, dataInicial, dataFinal, ordenarPor, direcao }).filter(([, value]) => value !== '' && value != null))
      return request('/movimentacoes-estoque/exportar?' + query, { signal, responseType: 'blob' })
    },
    pagina: (params, signal) => paginaDe('/movimentacoes-estoque', params, signal),
    // mais recentes primeiro; limita a quantidade de páginas para não carregar o histórico inteiro
    listar: async (params = {}, maxPaginas = 3) => {
      const itens = []
      for (let pagina = 0; pagina < maxPaginas; pagina++) {
        const r = await request(`/movimentacoes-estoque?${new URLSearchParams({ ...params, pagina, tamanho: 100 })}`)
        itens.push(...list(r))
        if (!r || Array.isArray(r) || r.ultima !== false) break
      }
      return itens
    },
    registrar:  (body) => request('/movimentacoes-estoque', send('POST', body)),
    saidaDrink: (body) => request('/movimentacoes-estoque/saida-drink', send('POST', body)).then(list),
  },

  // ingredientes no formato do back; a conversão ml ↔ UN é feita por toReceita/fromReceita
  receitas: {
    obter:      (drinkId, signal) => catalogRead(`/drinks/${seg(drinkId)}/receita`, signal),
    substituir: (drinkId, ingredientes) =>
      request(`/drinks/${seg(drinkId)}/receita`, send('PUT', { ingredientes })).catch(camposDoProduto),
  },

  permissoes: {
    doUsuario: (userId) => request(`/autorizacoes/usuarios/${seg(userId)}/permissoes`).then(toPermissoesUsuario),
    substituirSobrescritas: (userId, sobrescritas) =>
      request(`/autorizacoes/usuarios/${seg(userId)}/sobrescritas-permissao`, send('PUT', { sobrescritas })),
  },
}

export const api = realApi

export { request as authenticatedRequest }
