import { ChangePasswordForm } from '@/features/account/change-password/ui/ChangePasswordForm.jsx'
import { Settings, Shield, Palette } from 'lucide-react'
import { useId } from 'react'
import { Navigate } from 'react-router-dom'
import { isManagerProfile } from '@/entities/access'
import { COLOR_PALETTES } from '@/entities/preferences'
import { ThemeSwitch } from '@/features/preferences'
import { useStore } from '@/entities/store'
import { AccessHistory } from './AccessHistory.jsx'
import { EstablishmentDetails } from './EstablishmentDetails.jsx'
import accessStyles from '@/entities/access/ui/access.module.css'
import styles from '@/pages/settings/ui/SettingsPage.module.css'

function Security({ userId }) {
  return (
    <>
      <div className={styles.secGrid}>
        <ChangePasswordForm />
      </div>
      <AccessHistory key={userId} />
    </>
  )
}

function General({ userId, canEdit }) {
  const { colorPalette, setColorPalette } = useStore()
  const paletteId = useId()
  return (
    <div className={styles.secGrid}>
      <EstablishmentDetails key={userId} canEdit={canEdit} />
      <article className="card form">
        <h3><Palette size={19} aria-hidden="true" />Aparência</h3>
        <div className={styles.appearance}>
          <div className={styles.themeCopy}>
            <strong>Tema</strong>
            <p>As preferências de aparência são salvas neste navegador.</p>
          </div>
          <ThemeSwitch label="Tema do painel" />
        </div>
        <div className={styles.palettePreferences}>
          <strong id={paletteId}>Paleta para daltonismo</strong>
          <div className={accessStyles.segFilter + ' ' + styles.paletteOptions} role="radiogroup" aria-labelledby={paletteId}>
            {COLOR_PALETTES.map(({ id, label }) => (
              <label key={id} className={colorPalette === id ? accessStyles.segFilterOn : undefined}>
                <input type="radio" name={paletteId} value={id} checked={colorPalette === id} onChange={() => setColorPalette(id)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <ul className={styles.palettePreview} aria-label="Prévia das cores da interface">
            <li data-tone="ok">✓ Aprovado</li>
            <li data-tone="warn">! Atenção</li>
            <li data-tone="bad">× Bloqueado</li>
          </ul>
        </div>
      </article>
    </div>
  )
}

export function ConfigPage({ navigate, pageParams }) {
  const { user } = useStore()
  if (pageParams?.aba === 'notificacoes') return <Navigate replace to="/geral" />
  const tabs = [
    { id: 'geral', title: 'Geral', Icon: Settings, Content: General },
    { id: 'seguranca', title: 'Segurança', Icon: Shield, Content: Security },
  ]
  const active = tabs.find(tab => tab.id === pageParams?.aba)?.id || tabs[0]?.id
  return <div className={styles.configWrap}>
    <nav className={styles.tabs} aria-label="Seções de configurações">{tabs.map(({ id, title, Icon }) => <a key={id} href={'#/geral?aba=' + id} aria-current={active === id ? 'page' : undefined} onClick={e => { e.preventDefault(); navigate('geral', { aba: id }) }}><Icon size={17} aria-hidden="true" />{title}</a>)}</nav>
    {tabs.filter(({ id }) => id === active).map(({ id, title, Content }) => (
      <section key={id} aria-label={title}>
        <Content userId={user?.id} canEdit={isManagerProfile(user?.profileName)} />
      </section>
    ))}
  </div>
}
