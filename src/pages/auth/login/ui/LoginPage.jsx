import { Notice } from '@/shared/ui/feedback/ManagementFeedback.jsx'
import { AlertCircle, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import Brand from '@/shared/ui/brand/Brand.jsx'
import { api } from '@/shared/api/api.js'
import styles from '@/pages/auth/login/ui/LoginPage.module.css'

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

export default function Login({ go, onSuccess }) {
  const [email, setEmail]     = useState('')
  const [pass, setPass]       = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors]   = useState({})
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (loading) return
    const err = {}
    if (!email.trim())        err.email = 'Informe seu e-mail.'
    else if (!isEmail(email)) err.email = 'E-mail inválido.'
    if (!pass)                err.pass  = 'Informe sua senha.'
    setErrors(err)
    if (Object.keys(err).length > 0) return

    setLoading(true)
    try {
      await api.login(email, pass)
      const user = await api.me()
      onSuccess(user)
    } catch (err) {
      if (err.status === 401) {
        setErrors({ general: 'E-mail ou senha incorretos.' })
      } else if (err.status === 0) {
        setErrors({ general: 'Não foi possível conectar ao servidor.' })
      } else {
        const fe = err.fieldErrors ?? {}
        setErrors({
          email:   fe.email    ?? undefined,
          pass:    fe.senha ?? fe.password ?? undefined,
          general: !fe.email && !fe.senha && !fe.password ? err.message : undefined,
        })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className={styles.auth}>
      <section className={styles.panel}>
        <Brand />
        <div className={styles.headline}>
          <p className={styles.slogan}>{'Brinde com honra.\nSirva com fartura.'}</p>
          <p>Controle estoque, vendas e financeiro em um único lugar.</p>
        </div>
        <ul className={styles.feats}>
          <li>Estoque em tempo real</li>
          <li>Caixa e pedidos integrados</li>
          <li>Financeiro consolidado</li>
        </ul>
      </section>

      <div className={styles.formSide}>
        <button className={styles.back} onClick={() => go('landing')}>← Voltar</button>

        <form onSubmit={submit} noValidate className={styles.form} aria-busy={loading}>
          <h1 className={styles.title}>
            Bem-vindo de volta
          </h1>
          <p className={styles.sub}>Entre com sua conta para acessar o painel.</p>

          {errors.general && <Notice title="Não foi possível entrar" focus>{errors.general}</Notice>}

          <label className={styles.field}>
            E-mail
            <input
              type="email"
              placeholder="seu@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={errors.email ? styles.invalid : ''}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              disabled={loading}
            />
            {errors.email && <em id="login-email-error" className={styles.err}><AlertCircle size={15} aria-hidden="true" />{errors.email}</em>}
          </label>

          <label className={styles.field}>
            Senha
            <div className={styles.passwordField}>
            <input
              type={showPassword ? 'text' : 'password'}
              aria-label="Senha"
              autoComplete="current-password"
              placeholder="••••••••"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              className={errors.pass ? styles.invalid : ''}
              aria-invalid={errors.pass ? true : undefined}
              aria-describedby={errors.pass ? 'login-pass-error' : undefined}
              disabled={loading}
            />
            <button type="button" className={styles.passwordToggle} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} title={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword} disabled={loading} onClick={() => setShowPassword(value => !value)}>
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
            </div>
            {errors.pass && <em id="login-pass-error" className={styles.err}><AlertCircle size={15} aria-hidden="true" />{errors.pass}</em>}
          </label>

          <div className={styles.rememberRow}>
            <button type="button" className={styles.forgot} onClick={() => go('forgot')}>Pedir ajuda com o acesso</button>
          </div>

          <button type="submit" className={'gold ' + styles.submit} disabled={loading}>
            {loading ? <><LoaderCircle size={16} aria-hidden="true" />Entrando…</> : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  )
}
