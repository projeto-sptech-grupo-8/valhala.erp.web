import { useId, useState } from 'react'
import { ChevronLeft, ChevronRight, History } from 'lucide-react'
import { api } from '@/shared/api/api.js'
import { fmtDateTime } from '@/shared/lib/format.js'
import { useQueryResource } from '@/shared/lib/hooks/usePagedQuery.js'
import { LoadingBlock, Notice } from '@/shared/ui/feedback/ManagementFeedback.jsx'
import tableStyles from '@/shared/ui/data-table/DataTable.module.css'
import styles from './SettingsPage.module.css'

const eventTypes = {
  LOGIN_SUCESSO: { label: 'Login realizado', tone: styles.ok },
  SENHA_INCORRETA: { label: 'Tentativa com senha incorreta', tone: styles.bad },
  SENHA_ALTERADA: { label: 'Senha alterada', tone: styles.warn },
}

export function AccessHistory() {
  const id = useId()
  const [page, setPage] = useState(0)
  const query = useQueryResource(signal => api.usuarios.meusAcessos(page, signal), [page])
  const result = !query.loading && !query.error ? query.data : null
  const events = result?.itens
  const totalPages = query.data?.totalPaginas ?? 0

  return (
    <article className={`card ${styles.loginLog}`} aria-labelledby={id}>
      <h3 id={id}><History size={19} aria-hidden="true" />Últimos acessos</h3>
      {query.loading && <LoadingBlock label="Carregando histórico de acessos…" lines={3} />}
      {query.error && <Notice title="Não foi possível carregar os últimos acessos" onRetry={query.reload}>{query.error.message}</Notice>}
      {events?.length === 0 && <p className={styles.hint}>
        {page === 0 ? 'Sua conta ainda não tem eventos de acesso registrados.' : 'Não há eventos nesta página.'}
      </p>}
      {events?.length > 0 && (
        <ul className={styles.accessList} aria-label="Eventos recentes da sua conta">
          {events.map(({ id, tipoEvento, dispositivo, ocorridoEm }) => {
            const type = eventTypes[tipoEvento] ?? { label: 'Evento da conta', tone: styles.off }
            return (
              <li key={id}>
                <div className={styles.accessEvent}>
                  <strong className={`${styles.chip} ${type.tone}`}>{type.label}</strong>
                  <span>{dispositivo || 'Dispositivo não identificado'}</span>
                </div>
                {ocorridoEm && <time dateTime={ocorridoEm}>{fmtDateTime(ocorridoEm)}</time>}
              </li>
            )
          })}
        </ul>
      )}
      {(totalPages > 1 || page > 0) && (
        <nav className={`${tableStyles.pager} ${tableStyles.pageNavigation} ${styles.accessPager}`} aria-label="Páginas de últimos acessos">
          <button type="button" aria-label="Página anterior" disabled={page === 0 || query.loading} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <span aria-live="polite">Página {page + 1} de {Math.max(totalPages, page + 1)}</span>
          <button type="button" aria-label="Próxima página" disabled={!result || result.ultima} onClick={() => setPage(page + 1)}>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </nav>
      )}
    </article>
  )
}
