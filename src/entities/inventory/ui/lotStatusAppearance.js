import { AlertTriangle, CalendarCheck, CalendarClock, CalendarDays, CalendarX, CircleHelp } from 'lucide-react'

export const lotStatusAppearance = {
  VENCIDO: { Icon: CalendarX, color: 'var(--red)' },
  VENCE_EM_7_DIAS: { Icon: AlertTriangle, color: 'var(--gold2)' },
  VENCE_EM_30_DIAS: { Icon: CalendarClock, color: 'var(--color-info, #69a9df)' },
  VALIDO: { Icon: CalendarCheck, color: 'var(--green)' },
  SEM_VALIDADE: { Icon: CalendarDays, color: 'var(--dim)' },
}

export const unknownLotStatusAppearance = { Icon: CircleHelp, color: 'var(--dim)' }
