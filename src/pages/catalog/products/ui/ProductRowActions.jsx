import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal, Eye, Pencil, ArrowDownToLine, CircleCheck, CirclePause } from 'lucide-react'
import s from './ProductsPage.module.css'

export function ProductRowActions({ product, can, onDetail, onChangeStatus, navigate }) {
  const canManage = can('GERENCIAR_ESTOQUE')
  const canRegisterEntry = product.tipo === 'padrao' && product.ativo && can('MOVIMENTAR_ESTOQUE')
  const StatusIcon = product.ativo ? CirclePause : CircleCheck
  const trigger = useRef(null)
  const menu = useRef(null)
  const [position, setPosition] = useState(null)
  function close(restore = false) { setPosition(null); if (restore) trigger.current?.focus() }
  useEffect(() => {
    if (!position) return
    menu.current?.querySelector('button')?.focus({ preventScroll: true })
    const outside = e => { if (!menu.current?.contains(e.target) && !trigger.current?.contains(e.target)) close() }
    const dismiss = () => close()
    document.addEventListener('pointerdown', outside)
    window.addEventListener('resize', dismiss)
    // Close on deliberate scrolling, not on the browser scrolling the row into view.
    const dismissOnScroll = event => { if (!menu.current?.contains(event.target)) dismiss() }
    window.addEventListener('wheel', dismissOnScroll, { capture: true, passive: true })
    window.addEventListener('touchmove', dismissOnScroll, { capture: true, passive: true })
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('resize', dismiss); window.removeEventListener('wheel', dismissOnScroll, true); window.removeEventListener('touchmove', dismissOnScroll, true) }
  }, [position])
  function open() {
    if (position) { close(true); return }
    const rect = trigger.current.getBoundingClientRect()
    const height = 14 + (1 + (canManage ? 2 : 0) + (canRegisterEntry ? 1 : 0)) * 40
    const below = window.innerHeight - rect.bottom - 14
    const above = rect.top - 14
    const opensAbove = height > below && above > below
    setPosition({
      left: Math.max(8, Math.min(rect.right - 208, window.innerWidth - 216)),
      maxHeight: Math.max(0, opensAbove ? above : below),
      ...(opensAbove ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
    })
  }
  function action(callback) { close(true); callback() }
  function keys(event) {
    if (event.key === 'Escape') { event.preventDefault(); close(true) }
    if (event.key === 'Tab') close()
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      const items = [...menu.current.querySelectorAll('button')]
      const current = items.indexOf(document.activeElement)
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      items[index]?.focus()
    }
  }
  return <>
    <button ref={trigger} type="button" className={s.more} aria-label={`Ações de ${product.name}`} aria-haspopup="menu" aria-expanded={!!position} onClick={open}><MoreHorizontal size={16} aria-hidden="true" />Ações</button>
    {position && createPortal(<div ref={menu} role="menu" aria-label={`Opções de ${product.name}`} className={s.menu} style={position} onKeyDown={keys}>
      <button role="menuitem" onClick={() => action(onDetail)}><Eye size={15} aria-hidden="true" />{product.tipo === 'drink' ? 'Consultar receita' : 'Ver detalhes'}</button>
      {canManage && <button role="menuitem" onClick={() => action(() => navigate('editar', { id: product.id }))}><Pencil size={15} aria-hidden="true" />{product.tipo === 'drink' ? 'Editar receita' : 'Editar produto'}</button>}
      {canRegisterEntry && <button role="menuitem" onClick={() => action(() => navigate('movimentacoes', { produto: product.id, novo: 1 }))}><ArrowDownToLine size={15} aria-hidden="true" />Registrar entrada</button>}
      {canManage && <button type="button" role="menuitem" onClick={() => action(() => onChangeStatus(product))}>
        <StatusIcon size={15} aria-hidden="true" />{product.ativo ? 'Inativar' : 'Ativar'}
      </button>}
    </div>, document.body)}
  </>
}
