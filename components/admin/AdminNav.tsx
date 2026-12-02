'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  Users,
  BookOpen,
  BarChart2,
  MessageSquarePlus,
  Utensils,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ClipboardCheck,
  Trophy,
  CalendarDays,
  CalendarHeart,
  Banknote,
  TrendingUp,
  Fingerprint,
  Bot,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import LogoInicio from '@/components/navegacion/LogoInicio'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { label: 'Ahora', href: '/admin', icon: LayoutDashboard, exact: true },
  { label: 'Usuarios', href: '/admin/users', icon: Users, exact: false },
  { label: 'Guías', href: '/admin/guides', icon: BookOpen, exact: false },
  { label: 'Resultados', href: '/admin/results', icon: BarChart2, exact: false },
  { label: 'Correcciones', href: '/admin/correcciones', icon: ClipboardCheck, exact: false },
  { label: 'Sugerencias', href: '/admin/sugerencias', icon: MessageSquarePlus, exact: false },
  { label: 'Empleado del mes', href: '/admin/empleado-del-mes', icon: Trophy, exact: false },
  { label: 'Fichadas', href: '/admin/fichadas', icon: Fingerprint, exact: false },
  { label: 'Bot', href: '/admin/bot', icon: Bot, exact: false },
  { label: 'Horarios', href: '/admin/horarios', icon: CalendarDays, exact: false },
  { label: 'Eventos', href: '/admin/eventos', icon: CalendarHeart, exact: false },
  { label: 'Propinas', href: '/admin/propinas', icon: Banknote, exact: false },
  { label: 'Progresión', href: '/admin/progresion', icon: TrendingUp, exact: false },
  { label: 'Comida', href: '/admin/comida', icon: Utensils, exact: false },
]

interface AdminNavProps {
  adminName: string
  pendingCount?: number
  pendingCorrections?: number
  /** Pedidos de horario sin responder, de esta semana en adelante. */
  pedidosHorario?: number
  /** Mesas personalizadas en las que le falta tildar lo suyo. */
  mesasSinTildar?: number
}

function PendingBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-brand-error text-white text-[10px] font-bold flex items-center justify-center">
      {count}
    </span>
  )
}

export default function AdminNav({
  adminName,
  pendingCount = 0,
  pendingCorrections = 0,
  pedidosHorario = 0,
  mesasSinTildar = 0,
}: AdminNavProps) {
  // Los pedidos de horario sin responder van en Horarios.
  const badgeFor = (href: string) =>
    href === '/admin/users'
      ? pendingCount
      : href === '/admin/correcciones'
        ? pendingCorrections
        : href === '/admin/horarios'
          ? pedidosHorario
          : href === '/admin/eventos'
            ? mesasSinTildar
            : 0
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  // La sección tocada se marca en el acto, sin esperar a que cargue la página.
  const [tocado, setTocado] = useState<string | null>(null)

  useEffect(() => {
    setMobileOpen(false)
    setTocado(null)
  }, [pathname])

  function isActive(href: string, exact: boolean) {
    const ruta = tocado ?? pathname
    if (exact) return ruta === href
    return ruta.startsWith(href)
  }

  function alTocar(href: string) {
    if (href !== pathname) setTocado(href)
    setMobileOpen(false)
  }

  async function handleLogout() {
    setLoggingOut(true)
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  return (
    <>
      {/* Mobile top bar */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-brand-card border-b border-brand-border h-14 flex items-center px-4 gap-3">
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="p-2 rounded-lg hover:bg-brand-card-hover transition-colors duration-200 cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center"
          aria-label="Abrir menú"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
        <LogoInicio href="/admin" onClick={() => alTocar('/admin')} />
      </header>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/60"
          onClick={() => setMobileOpen(false)}
          data-sin-tirar
        />
      )}

      {/* Mobile drawer */}
      <aside
        data-sin-tirar
        className={cn(
          'lg:hidden fixed top-14 left-0 bottom-0 z-40 w-64 bg-brand-card border-r border-brand-border flex flex-col transition-transform duration-300',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <MobileNavContent
          adminName={adminName}
          isActive={isActive}
          alTocar={alTocar}
          loggingOut={loggingOut}
          onLogout={handleLogout}
          pendingCount={pendingCount}
          pendingCorrections={pendingCorrections}
          pedidosHorario={pedidosHorario}
        />
      </aside>

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col fixed top-0 left-0 bottom-0 w-60 bg-brand-card border-r border-brand-border z-30">
        <div className="p-5 border-b border-brand-border">
          <LogoInicio href="/admin" size="md" onClick={() => alTocar('/admin')} />
        </div>

        <div className="px-4 py-4 border-b border-brand-border">
          <div className="flex items-center gap-2 text-brand-muted mb-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-accent" />
            <span className="text-xs font-medium text-brand-accent">Panel Admin</span>
          </div>
          <p className="text-sm font-medium text-brand-text truncate">{adminName}</p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ label, href, icon: Icon, exact }) => (
            <Link
              key={href}
              href={href}
              onClick={() => alTocar(href)}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-200 cursor-pointer min-h-[44px]',
                isActive(href, exact)
                  ? 'bg-brand-accent/10 text-brand-accent border border-brand-accent/20'
                  : 'text-brand-muted hover:text-brand-text hover:bg-brand-card-hover'
              )}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {label}
              <PendingBadge count={badgeFor(href)} />
            </Link>
          ))}
        </nav>

        <div className="p-3 border-t border-brand-border">
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-brand-muted hover:text-brand-error hover:bg-brand-error/10 transition-colors duration-200 cursor-pointer min-h-[44px] disabled:opacity-50"
          >
            <LogOut className="w-4 h-4 flex-shrink-0" />
            {loggingOut ? 'Saliendo...' : 'Cerrar sesión'}
          </button>
        </div>
      </aside>
    </>
  )
}

function MobileNavContent({
  adminName,
  isActive,
  alTocar,
  loggingOut,
  onLogout,
  pendingCount,
  pendingCorrections,
  pedidosHorario,
}: {
  adminName: string
  isActive: (href: string, exact: boolean) => boolean
  alTocar: (href: string) => void
  loggingOut: boolean
  onLogout: () => void
  pendingCount: number
  pendingCorrections: number
  pedidosHorario: number
}) {
  // Los pedidos de horario sin responder van en Horarios.
  const badgeFor = (href: string) =>
    href === '/admin/users'
      ? pendingCount
      : href === '/admin/correcciones'
        ? pendingCorrections
        : href === '/admin/horarios'
          ? pedidosHorario
          : 0
  return (
    <>
      <div className="px-4 py-3 border-b border-brand-border">
        <div className="flex items-center gap-1.5 mb-0.5">
          <ShieldCheck className="w-3.5 h-3.5 text-brand-accent" />
          <span className="text-xs font-medium text-brand-accent">Panel Admin</span>
        </div>
        <p className="text-sm font-medium text-brand-text truncate">{adminName}</p>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ label, href, icon: Icon, exact }) => (
          <Link
            key={href}
            href={href}
            onClick={() => alTocar(href)}
            className={cn(
              'flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors duration-200 cursor-pointer min-h-[44px]',
              isActive(href, exact)
                ? 'bg-brand-accent/10 text-brand-accent border border-brand-accent/20'
                : 'text-brand-muted hover:text-brand-text hover:bg-brand-card-hover'
            )}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {label}
            <PendingBadge count={badgeFor(href)} />
          </Link>
        ))}
      </nav>

      <div className="p-3 border-t border-brand-border">
        <button
          onClick={onLogout}
          disabled={loggingOut}
          className="flex items-center gap-3 w-full px-3 py-3 rounded-lg text-sm font-medium text-brand-muted hover:text-brand-error hover:bg-brand-error/10 transition-colors duration-200 cursor-pointer min-h-[44px] disabled:opacity-50"
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          {loggingOut ? 'Saliendo...' : 'Cerrar sesión'}
        </button>
      </div>
    </>
  )
}
