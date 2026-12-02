import Link from 'next/link'
import { redirect } from 'next/navigation'
import { misNombresDeHorario } from '@/lib/horarios-datos'
import { CalendarDays, Clock } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import {
  buscarPersona,
  cantidadDias,
  primerDia,
  diasConNoche,
  etiquetaSemana,
  ahoraEnArgentina,
  hoyEnArgentina,
  lunesDe,
  sumarDias,
  validarDatos,
  type DatosHorario,
} from '@/lib/horarios'
import { leerPedido, type PedidoHorario } from '@/lib/pedidos-horario'
import MiSemana from '@/components/horario/MiSemana'
import TablaHorario from '@/components/horario/TablaHorario'
import PedidosHorario from '@/components/horario/PedidosHorario'
import EventosDeLaSemana from '@/components/eventos/EventosDeLaSemana'
import { traerEventosParaPersonal } from '@/lib/eventos-datos'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: { semana?: string }
}

export default async function HorarioPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) redirect('/login')

  const hoy = hoyEnArgentina()
  const lunesActual = lunesDe(hoy)

  // Solo lo publicado: la política de la base tampoco deja ver borradores.
  const [{ data: semanas }, { data: yo }, { data: usuarios }, pedidosRes, propios] = await Promise.all([
    supabase
      .from('schedule_weeks')
      .select('id, week_start, data')
      .eq('status', 'published')
      .order('week_start', { ascending: false })
      .limit(6),
    supabase.from('profiles').select('full_name').eq('id', session.user.id).single(),
    supabase.from('profiles').select('full_name'),
    // Sus pedidos de cambio, de la semana pasada en adelante.
    supabase
      .from('pedidos_horario')
      .select('*')
      .eq('user_id', session.user.id)
      .gte('semana', sumarDias(lunesActual, -7))
      .order('semana', { ascending: true }),
    // Sus nombres en Horarios según la planilla (si está vinculado).
    misNombresDeHorario(supabase),
  ])

  // Si todavía no se corrió el SQL de los pedidos, la tarjeta no aparece.
  const sinPedidos = pedidosRes.error && /pedidos_horario|schema cache|does not exist/i.test(pedidosRes.error.message)
  const misPedidos = (pedidosRes.data ?? [])
    .map((f) => leerPedido(f as Record<string, unknown>))
    .filter((p): p is PedidoHorario => p !== null)
  const pedidos = sinPedidos ? null : pedidosRes.error ? (
    <p className="text-xs text-brand-error bg-brand-error/10 border border-brand-error/30 rounded-xl px-3 py-2">
      No se pudieron leer tus pedidos de horario: {pedidosRes.error.message}
    </p>
  ) : (
    <PedidosHorario pedidos={misPedidos} hoy={ahoraEnArgentina()} />
  )

  const publicadas = (semanas ?? []).filter((s) => validarDatos(s.data))

  // La de esta semana y la que viene, si ya está publicada (se publica el domingo).
  // También la anterior si con sus días extra todavía llega a hoy (un lunes
  // feriado después de un finde largo).
  const vigentes = publicadas
    .filter((s) => sumarDias(s.week_start as string, cantidadDias(s.data as DatosHorario) - 1) >= hoy)
    .sort((a, b) => (a.week_start as string).localeCompare(b.week_start as string))
    .slice(0, 2)

  // Si todavía no se publicó la de esta semana, se muestra la última que haya,
  // avisando que es vieja, antes que dejar la pantalla vacía.
  const ultimaAnterior = publicadas.find((s) => (s.week_start as string) < lunesActual)
  const opciones = vigentes.length > 0 ? vigentes : ultimaAnterior ? [ultimaAnterior] : []

  if (opciones.length === 0) {
    return (
      <div className="space-y-4 animate-slide-up">
        <Encabezado />
        {pedidos}
        <div className="bg-brand-card border border-brand-border rounded-2xl p-8 text-center space-y-2">
          <CalendarDays className="w-9 h-9 text-brand-muted mx-auto" />
          <p className="text-brand-text font-medium">Todavía no se publicó ningún horario</p>
          <p className="text-brand-muted text-sm leading-relaxed">
            Los encargados lo publican los domingos. Cuando esté, aparece acá.
          </p>
        </div>
      </div>
    )
  }

  const pedida = searchParams.semana
  const elegida = opciones.find((s) => s.week_start === pedida) ?? opciones[0]
  const lunes = elegida.week_start as string
  const datos = elegida.data as DatosHorario
  // Puede caer en un día extra (el lunes siguiente, si se sumó por un feriado).
  const totalDias = cantidadDias(datos)
  const desdeElLunes = Math.round((Date.parse(hoy) - Date.parse(lunes)) / 86_400_000)
  // Si hoy es un día sacado de esta semana (ya está en la anterior), acá no hay "Hoy".
  const desde = primerDia(datos)
  const indiceHoy = desdeElLunes >= desde && desdeElLunes < totalDias ? desdeElLunes : null
  // Vieja de verdad solo si ya pasó entera: con días extra puede cubrir hoy.
  const esVieja = desdeElLunes >= totalDias

  const miNombre = (yo?.full_name as string) ?? ''
  const otros = (usuarios ?? []).map((u) => (u.full_name as string) ?? '')
  // Primero el vínculo de la planilla; si no hay, por nombre.
  const misFilas = buscarPersona(datos, miNombre, otros, propios)

  // Los eventos privados de la semana que se ve, sin detalles (Enzo, 23/11). Si
  // se muestra la semana anterior porque la de esta no se publicó, los de esta.
  const desdeEventos = esVieja ? lunesActual : sumarDias(lunes, desde)
  const eventos = await traerEventosParaPersonal(
    supabase,
    desdeEventos,
    sumarDias(esVieja ? lunesActual : lunes, (esVieja ? 7 : totalDias) - 1)
  )
  // Si entre las opciones está la semana anterior estirada (finde largo), "Esta
  // semana" y "La que viene" confunden: cada botón dice sus fechas.
  const conFechas = opciones.some((s) => (s.week_start as string) < lunesActual)

  return (
    <div className="space-y-4 animate-slide-up">
      <Encabezado />

      {pedidos}

      {opciones.length > 1 && (
        <div className="flex gap-1 p-1 bg-brand-card border border-brand-border rounded-xl">
          {opciones.map((s) => {
            const activa = s.week_start === lunes
            const esEsta = s.week_start === lunesActual
            return (
              <Link
                key={s.id as string}
                href={'/dashboard/horario?semana=' + s.week_start}
                className={cn(
                  'flex-1 text-center px-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                  activa ? 'bg-brand-accent text-white' : 'text-brand-muted hover:text-brand-text'
                )}
              >
                {conFechas
                  ? etiquetaSemana(
                      s.week_start as string,
                      cantidadDias(s.data as DatosHorario),
                      primerDia(s.data as DatosHorario)
                    )
                  : esEsta
                    ? 'Esta semana'
                    : 'La que viene'}
              </Link>
            )
          })}
        </div>
      )}

      <div className="flex items-center gap-2 text-sm text-brand-text">
        <Clock className="w-4 h-4 text-brand-accent flex-shrink-0" />
        <span>
          Semana del <strong>{etiquetaSemana(lunes, totalDias, desde)}</strong>
        </span>
      </div>

      {esVieja && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
          Todavía no se publicó el horario de esta semana. Esto es el de la semana anterior, como
          referencia.
        </p>
      )}

      {misFilas.length > 0 && (
        <MiSemana
          lunes={lunes}
          filas={misFilas}
          hoy={indiceHoy}
          feriados={datos.feriados ?? []}
          noches={diasConNoche(datos)}
          desde={desde}
        />
      )}

      <EventosDeLaSemana
        eventos={eventos}
        hoy={hoy}
        titulo={!esVieja && lunes > lunesActual ? 'Eventos de la semana que viene' : 'Eventos esta semana'}
      />

      <TablaHorario
        datos={datos}
        lunes={lunes}
        hoy={indiceHoy}
        resaltar={misFilas.map((f) => f.persona.nombre)}
      />
    </div>
  )
}

function Encabezado() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-brand-accent flex items-center gap-2">
        <CalendarDays className="w-6 h-6 text-brand-accent" />
        Horario
      </h1>
      <p className="text-brand-muted text-sm mt-0.5">El horario de todo el personal.</p>
    </div>
  )
}
