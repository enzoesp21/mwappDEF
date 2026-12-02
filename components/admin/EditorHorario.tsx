'use client'

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Loader2,
  Check,
  AlertCircle,
  Send,
  EyeOff,
  RefreshCw,
  MoreHorizontal,
  FileDown,
  Moon,
  Sun,
  CalendarClock,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  MAX_DIAS_EXTRA,
  agregarDiaExtra,
  cantidadDias,
  devolverDiaDelPrincipio,
  primerDia,
  quitarDiaDelPrincipio,
  nombreDia,
  nombreDiaCorto,
  normalizarNombre,
  numeroDeDia,
  quitarDiaExtra,
  sumarDias,
  ultimoDiaExtraTieneDatos,
  NOCHES_POR_DEFECTO,
  diasConNoche,
  pintaComoFinde,
  totalesDelSector,
  totalesGenerales,
  type DatosHorario,
  type PersonaHorario,
  type SectorHorario,
} from '@/lib/horarios'
import { claseCelda, claseColumna, claseEncabezadoDia, REFERENCIAS } from '@/components/horario/estilos'
import { guardarSemanaAction, publicarSemanaAction } from '@/app/actions/horarios'
import ClimaSemana from '@/components/admin/ClimaSemana'
import EventosSemana from '@/components/admin/EventosSemana'
import { eventosPorDia, marcaDelDia, type Evento } from '@/lib/eventos'
import ResumenSemana from '@/components/admin/ResumenSemana'
import PedidosAdmin from '@/components/admin/PedidosAdmin'
import type { ClimaDia } from '@/lib/clima'
import type { MarcaPedido, PedidoConNombre } from '@/lib/pedidos-horario'

interface Props {
  id: string
  lunes: string
  etiqueta: string
  publicada: boolean
  datosIniciales: DatosHorario
  /** Tal cual vino de la base: no pasar por Date, perdería los microsegundos. */
  versionInicial: string
  /** Pronóstico de Mar del Plata por fecha; null si no se pudo pedir. */
  clima: Record<string, ClimaDia> | null
  /** "2026-11-05", en Argentina. */
  hoy: string
  /** Los pedidos de cambio del personal para esta semana. */
  pedidos: PedidoConNombre[]
  /** Dónde va la marca de cada pedido: nombre de la fila (sin tildes) → día → marca. */
  marcas: Record<string, Record<number, MarcaPedido>>
  /** Pedidos de gente que no aparece en esta semana. */
  sinFila: string[]
  /** Si no se pudieron leer los pedidos (por ejemplo, falta el SQL). */
  errorPedidos: string | null
  /** Las mesas personalizadas y los eventos privados de estos días (se cargan en Eventos). */
  eventos: Evento[]
  errorEventos: string | null
  /**
   * Cuántos días extra tiene la semana anterior (0, 1 o 2): esos días (el lunes
   * y el martes de esta, por un finde largo) ya están armados allá y se pueden
   * sacar de acá.
   */
  extraAnterior: number
}

type EstadoGuardado =
  | { tipo: 'al_dia' }
  | { tipo: 'pendiente' }
  | { tipo: 'guardando' }
  | { tipo: 'guardado'; hora: string }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'conflicto'; mensaje: string }

const ESPERA_AUTOGUARDADO = 1200
const RELLENOS = ['X', 'VAC', 'LIC', 'M9']

export default function EditorHorario({
  id,
  lunes,
  etiqueta,
  publicada,
  datosIniciales,
  versionInicial,
  clima,
  hoy,
  pedidos,
  marcas,
  sinFila,
  errorPedidos,
  eventos,
  errorEventos,
  extraAnterior,
}: Props) {
  const router = useRouter()
  const pedidosSinResponder = pedidos.filter((p) => p.estado === 'pendiente').length
  const [datos, setDatos] = useState<DatosHorario>(datosIniciales)
  const [estado, setEstado] = useState<EstadoGuardado>({ tipo: 'al_dia' })
  const [publicando, setPublicando] = useState(false)
  const [errorPublicar, setErrorPublicar] = useState<string | null>(null)
  const [generandoPDF, setGenerandoPDF] = useState(false)

  const version = useRef(versionInicial)
  const datosRef = useRef(datos)
  datosRef.current = datos
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bloqueado = useRef(false)
  const cambioSinProgramar = useRef(false)

  const enCurso = useRef<Promise<boolean> | null>(null)

  /**
   * Devuelve si quedó guardado, para que publicar no avance sobre un error.
   *
   * Los guardados van de a uno: con internet lento, si arrancaba otro antes de
   * que volviera el anterior, salía con la versión vieja y la app lo tomaba
   * como "otra persona guardó cambios" (y se perdía lo último).
   */
  const guardar = useCallback(
    async (aGuardar: DatosHorario): Promise<boolean> => {
      while (enCurso.current) await enCurso.current
      if (bloqueado.current) return false

      const intento = (async () => {
        setEstado({ tipo: 'guardando' })
        const res = await guardarSemanaAction(id, aGuardar, version.current)
        if (res.ok && res.value) {
          version.current = res.value
          // Si mientras tanto se escribió algo más, sigue pendiente.
          if (!temporizador.current) {
            const hora = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
            setEstado({ tipo: 'guardado', hora })
          }
          return true
        }
        if (!res.ok && res.error.startsWith('Otra persona')) {
          // Se deja de autoguardar: seguir escribiendo encima sería perder algo.
          bloqueado.current = true
          setEstado({ tipo: 'conflicto', mensaje: res.error })
        } else if (!res.ok) {
          setEstado({ tipo: 'error', mensaje: res.error })
        }
        return false
      })()

      enCurso.current = intento
      try {
        return await intento
      } finally {
        if (enCurso.current === intento) enCurso.current = null
      }
    },
    [id]
  )

  /** Guarda ya lo que esté esperando el autoguardado (al salir de la pantalla). */
  const guardarYa = useCallback(() => {
    if (!temporizador.current) return
    clearTimeout(temporizador.current)
    temporizador.current = null
    void guardar(datosRef.current)
  }, [guardar])

  /**
   * Única vía para cambiar la planilla: recibe una transformación y la aplica
   * sobre el estado más reciente. Así dos cambios seguidos nunca se pisan, y
   * las funciones quedan estables para que las filas memorizadas no se
   * redibujen de más.
   */
  const aplicar = useCallback((fn: (d: DatosHorario) => DatosHorario) => {
    cambioSinProgramar.current = true
    setDatos((prev) => fn(prev))
  }, [])

  // El autoguardado se programa después de cada cambio, fuera del actualizador
  // de estado: ahí tiene que ser una función pura.
  useEffect(() => {
    if (!cambioSinProgramar.current) return
    cambioSinProgramar.current = false
    if (bloqueado.current) return
    setEstado({ tipo: 'pendiente' })
    if (temporizador.current) clearTimeout(temporizador.current)
    const aGuardar = datos
    temporizador.current = setTimeout(() => {
      temporizador.current = null
      guardar(aGuardar)
    }, ESPERA_AUTOGUARDADO)
  }, [datos, guardar])

  // Al pasar a otra app, bloquear el celular o irse de la pantalla, se guarda
  // en el momento: con la app en segundo plano el celular congela la espera
  // del autoguardado y lo último escrito podía quedar sin guardar.
  useEffect(() => {
    const alOcultar = () => {
      if (document.visibilityState === 'hidden') guardarYa()
    }
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('pagehide', guardarYa)
    return () => {
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('pagehide', guardarYa)
      guardarYa()
    }
  }, [guardarYa])

  // Aviso al cerrar la pestaña con cambios sin guardar.
  useEffect(() => {
    function antesDeSalir(e: BeforeUnloadEvent) {
      if (estado.tipo === 'pendiente' || estado.tipo === 'guardando') {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', antesDeSalir)
    return () => window.removeEventListener('beforeunload', antesDeSalir)
  }, [estado.tipo])

  // ---------- Operaciones sobre la planilla ----------

  const conSector = useCallback(
    (si: number, fn: (s: SectorHorario) => SectorHorario) =>
      aplicar((d) => ({ ...d, sectores: d.sectores.map((s, i) => (i === si ? fn(s) : s)) })),
    [aplicar]
  )

  const conPersona = useCallback(
    (si: number, pi: number, fn: (p: PersonaHorario) => PersonaHorario) =>
      conSector(si, (s) => ({ ...s, personas: s.personas.map((p, j) => (j === pi ? fn(p) : p)) })),
    [conSector]
  )

  const cambiarCelda = useCallback(
    (si: number, pi: number, dia: number, valor: string) =>
      conPersona(si, pi, (p) => ({ ...p, dias: p.dias.map((c, d) => (d === dia ? valor : c)) })),
    [conPersona]
  )

  const renombrarPersona = useCallback(
    (si: number, pi: number, nombre: string) => conPersona(si, pi, (p) => ({ ...p, nombre })),
    [conPersona]
  )

  // Toda la semana, sin tocar los días sacados del principio (siguen guardados como estaban).
  const rellenarFila = useCallback(
    (si: number, pi: number, valor: string) => {
      const desde = primerDia(datosRef.current)
      conPersona(si, pi, (p) => ({ ...p, dias: p.dias.map((c, d) => (d < desde ? c : valor)) }))
    },
    [conPersona]
  )

  const moverPersona = useCallback(
    (si: number, pi: number, delta: number) =>
      conSector(si, (s) => {
        const j = pi + delta
        if (j < 0 || j >= s.personas.length) return s
        const personas = [...s.personas]
        ;[personas[pi], personas[j]] = [personas[j], personas[pi]]
        return { ...s, personas }
      }),
    [conSector]
  )

  const quitarPersona = useCallback(
    (si: number, pi: number) => {
      const p = datosRef.current.sectores[si]?.personas[pi]
      if (p?.nombre.trim() && !confirm('¿Sacar a ' + p.nombre + ' de esta semana?')) return
      conSector(si, (s) => ({ ...s, personas: s.personas.filter((_, j) => j !== pi) }))
    },
    [conSector]
  )

  function agregarPersona(si: number) {
    aplicar((d) => ({
      ...d,
      sectores: d.sectores.map((s, i) =>
        i === si
          ? { ...s, personas: [...s.personas, { nombre: '', dias: Array(cantidadDias(d)).fill('') }] }
          : s
      ),
    }))
  }

  /**
   * Suma al final el día siguiente (por ejemplo, el lunes feriado de la semana
   * que viene) para pasar el horario completo hasta ahí. Se marca como
   * feriado porque es para lo que se usa; si no lo es, se desmarca arriba.
   */
  function agregarDia() {
    aplicar((d) => {
      const con = agregarDiaExtra(d)
      const nuevo = cantidadDias(con) - 1
      return { ...con, feriados: [...(con.feriados ?? []), nuevo] }
    })
  }

  function quitarDia() {
    const d = datosRef.current
    const ultimo = cantidadDias(d) - 1
    const fecha = nombreDia(ultimo).toLowerCase() + ' ' + numeroDeDia(lunes, ultimo)
    if (ultimoDiaExtraTieneDatos(d) && !confirm('¿Sacar el ' + fecha + '? Se borra lo que está cargado ese día.')) {
      return
    }
    aplicar(quitarDiaExtra)
  }

  /**
   * Saca el lunes (y después el martes) porque ya se armó en la semana
   * anterior como día extra (Facu, 02/12). Lo escrito acá queda guardado sin
   * mostrarse: si se lo vuelve a poner, aparece como estaba.
   */
  function sacarDelPrincipio() {
    aplicar(quitarDiaDelPrincipio)
  }

  function volverAPonerDelPrincipio() {
    aplicar(devolverDiaDelPrincipio)
  }

  function renombrarSector(si: number, nombre: string) {
    conSector(si, (s) => ({ ...s, nombre }))
  }

  function moverSector(si: number, delta: number) {
    aplicar((d) => {
      const j = si + delta
      if (j < 0 || j >= d.sectores.length) return d
      const sectores = [...d.sectores]
      ;[sectores[si], sectores[j]] = [sectores[j], sectores[si]]
      return { ...d, sectores }
    })
  }

  function quitarSector(si: number) {
    const s = datos.sectores[si]
    const aviso =
      s.personas.length > 0
        ? '¿Sacar el sector ' + s.nombre + ' con sus ' + s.personas.length + ' personas?'
        : '¿Sacar el sector ' + s.nombre + '?'
    if (!confirm(aviso)) return
    aplicar((d) => ({ ...d, sectores: d.sectores.filter((_, i) => i !== si) }))
  }

  function alternarFeriado(dia: number) {
    aplicar((d) => {
      const actuales = d.feriados ?? []
      const feriados = actuales.includes(dia)
        ? actuales.filter((x) => x !== dia)
        : [...actuales, dia].sort((a, b) => a - b)
      return { ...d, feriados }
    })
  }

  function alternarNoche(dia: number) {
    aplicar((d) => {
      const actuales = d.noches ?? NOCHES_POR_DEFECTO
      const noches = actuales.includes(dia)
        ? actuales.filter((x) => x !== dia)
        : [...actuales, dia].sort((a, b) => a - b)
      return { ...d, noches }
    })
  }

  function ponerNoches(noches: number[]) {
    aplicar((d) => ({ ...d, noches }))
  }

  // Qué días se pintan como fin de semana. Depende solo de los feriados, así que
  // se memoriza por ellos: si no, cada tecla redibujaría todas las filas.
  const totalDias = cantidadDias(datos)
  const diasExtra = totalDias - 7
  // Los primeros días que ya se armaron en la semana anterior (finde largo) no se muestran.
  const desde = primerDia(datos)
  const claveFeriados = (datos.feriados ?? []).join(',')
  const findes = useMemo(() => {
    const feriados = claveFeriados ? claveFeriados.split(',').map(Number) : []
    return Array.from({ length: totalDias }, (_, i) => pintaComoFinde({ sectores: [], feriados }, i))
  }, [claveFeriados, totalDias])

  // Qué días hay servicio de noche. Igual que arriba: memorizado por su valor.
  const claveNoches = (datos.noches ?? NOCHES_POR_DEFECTO).join(',')
  const noches = useMemo(
    () =>
      diasConNoche({
        sectores: [],
        diasExtra,
        noches: claveNoches ? claveNoches.split(',').map(Number) : [],
      }),
    [claveNoches, diasExtra]
  )
  const indicesDias = useMemo(
    () => Array.from({ length: totalDias - desde }, (_, j) => desde + j),
    [totalDias, desde]
  )
  // La marquita de cada día de la tabla: si ese día hay mesas personalizadas o un evento privado.
  const marcasEventos = useMemo(() => {
    const porDia = eventosPorDia(eventos)
    return Array.from({ length: totalDias }, (_, i) => marcaDelDia(porDia.get(sumarDias(lunes, i)) ?? []))
  }, [eventos, totalDias, lunes])
  const generales = useMemo(() => totalesGenerales(datos, noches), [datos, noches])

  function agregarSector() {
    aplicar((d) => ({ ...d, sectores: [...d.sectores, { nombre: 'NUEVO SECTOR', personas: [] }] }))
  }

  async function alternarPublicacion() {
    // Antes de publicar se guarda lo pendiente, para no publicar algo viejo.
    if (temporizador.current) {
      clearTimeout(temporizador.current)
      temporizador.current = null
    }
    if (estado.tipo === 'pendiente' || estado.tipo === 'error') {
      const ok = await guardar(datosRef.current)
      if (!ok) {
        setErrorPublicar('No se publicó: primero tiene que quedar guardado.')
        return
      }
    }
    if (bloqueado.current) return

    if (!publicada && !confirm('¿Publicar la semana del ' + etiqueta + '? La va a ver todo el personal.')) {
      return
    }
    setPublicando(true)
    setErrorPublicar(null)
    const res = await publicarSemanaAction(id, !publicada)
    setPublicando(false)
    if (res.ok) router.refresh()
    else setErrorPublicar(res.error)
  }

  /**
   * Baja el PDF de lo que está en pantalla, aunque no esté guardado ni
   * publicado todavía: es lo que se manda al grupo. La librería se carga recién
   * al tocar el botón, para no hacer más pesada la página.
   */
  async function descargarPDF() {
    setGenerandoPDF(true)
    try {
      const { generarPDFHorario, nombreDelArchivo, cargarLogo } = await import('@/lib/horario-pdf')
      const logo = await cargarLogo()
      generarPDFHorario(datosRef.current, lunes, logo).save(
        nombreDelArchivo(lunes, cantidadDias(datosRef.current), primerDia(datosRef.current))
      )
    } catch (e) {
      alert('No se pudo armar el PDF: ' + (e instanceof Error ? e.message : String(e)))
    } finally {
      setGenerandoPDF(false)
    }
  }

  // Enter baja a la misma columna de la persona siguiente, como en Excel.
  const alPresionar = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const fila = Number(e.currentTarget.dataset.fila)
    const col = e.currentTarget.dataset.col
    const siguiente = document.querySelector<HTMLInputElement>(
      'input[data-fila="' + (fila + 1) + '"][data-col="' + col + '"]'
    )
    siguiente?.focus()
    siguiente?.select()
  }, [])

  /** "lunes 7": el nombre del día y su número, para los botones. */
  const diaYNumero = (i: number) => nombreDia(i).toLowerCase() + ' ' + numeroDeDia(lunes, i)

  // Número de fila global, para poder navegar entre sectores con Enter.
  let filaGlobal = 0

  return (
    <div className="space-y-5">
      {/* Barra de estado y publicación */}
      <div className="sticky top-14 lg:top-0 z-20 -mx-4 px-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 py-3 bg-brand-dark/95 backdrop-blur-sm border-b border-brand-border flex items-center gap-3 flex-wrap">
        <IndicadorGuardado estado={estado} />
        <div className="flex-1" />
        {errorPublicar && <span className="text-xs text-brand-error">{errorPublicar}</span>}
        <button
          type="button"
          onClick={descargarPDF}
          disabled={generandoPDF || datos.sectores.length === 0}
          title="Baja la planilla en PDF para mandar al grupo"
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-brand-card border border-brand-border text-brand-text hover:border-brand-accent hover:text-brand-accent transition-colors min-h-[40px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {generandoPDF ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
          Descargar PDF
        </button>
        <button
          type="button"
          onClick={alternarPublicacion}
          disabled={publicando || estado.tipo === 'conflicto' || estado.tipo === 'guardando'}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors min-h-[40px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
            publicada
              ? 'bg-brand-card border border-brand-border text-brand-muted hover:text-brand-error'
              : 'bg-brand-accent text-white hover:bg-brand-accent-hover'
          )}
        >
          {publicando ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : publicada ? (
            <EyeOff className="w-4 h-4" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          {publicada ? 'Despublicar' : 'Publicar'}
        </button>
      </div>

      {estado.tipo === 'conflicto' && (
        <div className="flex items-start gap-3 bg-brand-error/10 border border-brand-error/30 rounded-xl p-4">
          <AlertCircle className="w-5 h-5 text-brand-error flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0 space-y-2">
            <p className="text-sm text-brand-text">{estado.mensaje}</p>
            <p className="text-xs text-brand-muted">
              Lo último que escribiste no se guardó. Anotalo antes de recargar.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex items-center gap-1.5 text-xs font-semibold text-brand-accent hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Recargar
            </button>
          </div>
        </div>
      )}

      {publicada && (
        <p className="text-xs text-brand-muted bg-brand-accent/10 border border-brand-accent/20 rounded-lg px-3 py-2">
          Esta semana está <strong className="text-brand-text">publicada</strong>: lo que cambies
          acá lo ve el personal al instante.
        </p>
      )}

      {(pedidos.length > 0 || errorPedidos) && (
        <details
          className="group/pedidos bg-brand-card border border-brand-border rounded-xl"
          open={pedidosSinResponder > 0}
        >
          <summary className="flex flex-wrap items-center gap-2 px-3 py-2.5 cursor-pointer text-sm font-semibold text-brand-text list-none">
            <CalendarClock className="w-4 h-4 text-brand-accent flex-shrink-0" />
            Pedidos de esta semana · {pedidos.length}
            {pedidosSinResponder > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                {pedidosSinResponder} sin responder
              </span>
            )}
            <ChevronDown className="w-4 h-4 text-brand-muted ml-auto transition-transform group-open/pedidos:rotate-180" />
          </summary>
          <div className="px-3 pb-3 space-y-2">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-brand-muted">
              <span>En la grilla, al lado de esa persona y ese día:</span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-600" /> aprobado
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> sin responder
              </span>
            </p>
            {errorPedidos ? (
              <p className="text-xs text-brand-error">{errorPedidos}</p>
            ) : (
              <PedidosAdmin pedidos={pedidos} hoy={hoy} enEditor sinFila={sinFila} />
            )}
          </div>
        </details>
      )}

      <ClimaSemana lunes={lunes} totalDias={totalDias} desde={desde} clima={clima} />

      <EventosSemana lunes={lunes} totalDias={totalDias} desde={desde} eventos={eventos} error={errorEventos} />

      <div className="bg-brand-card border border-brand-border rounded-xl p-3">
        <p className="text-xs font-semibold text-brand-text mb-2">
          ¿Hay algún feriado esta semana? Tocá el día y se pinta como sábado y domingo.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {indicesDias.map((i) => {
            const d = nombreDiaCorto(i)
            const esFinde = i % 7 >= 5
            const marcado = (datos.feriados ?? []).includes(i)
            return (
              <button
                key={i}
                type="button"
                onClick={() => alternarFeriado(i)}
                disabled={esFinde}
                aria-pressed={marcado}
                title={esFinde ? 'Ya se pinta como fin de semana' : marcado ? 'Sacar el feriado' : 'Marcar como feriado'}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors min-h-[36px]',
                  esFinde
                    ? 'bg-[#d6e7cf] border-transparent text-brand-muted cursor-not-allowed'
                    : marcado
                      ? 'bg-brand-accent border-brand-accent text-white cursor-pointer'
                      : 'bg-brand-card border-brand-border text-brand-text hover:border-brand-accent cursor-pointer'
                )}
              >
                {d} {numeroDeDia(lunes, i)}
                {marcado && ' · feriado'}
              </button>
            )
          })}
        </div>

        <div className="mt-3 pt-3 border-t border-brand-border/70">
          <p className="text-xs font-semibold text-brand-text">¿El lunes que viene es feriado?</p>
          <p className="text-[11px] text-brand-muted mb-2">
            Sumá uno o dos días de la semana siguiente y pasá el horario completo hasta ahí.
          </p>
          <div className="flex flex-wrap gap-2">
            {diasExtra < MAX_DIAS_EXTRA && (
              <button
                type="button"
                onClick={agregarDia}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-accent text-brand-accent hover:bg-brand-accent/10 cursor-pointer min-h-[36px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Sumar el {nombreDia(totalDias).toLowerCase()} {numeroDeDia(lunes, totalDias)}
              </button>
            )}
            {diasExtra > 0 && (
              <button
                type="button"
                onClick={quitarDia}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-border text-brand-muted hover:text-brand-error hover:border-brand-error/50 cursor-pointer min-h-[36px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Sacar el {nombreDia(totalDias - 1).toLowerCase()} {numeroDeDia(lunes, totalDias - 1)}
              </button>
            )}
          </div>
        </div>

        {(extraAnterior > 0 || desde > 0) && (
          <div className="mt-3 pt-3 border-t border-brand-border/70">
            {desde > extraAnterior ? (
              <p className="flex items-start gap-1.5 text-xs font-semibold text-brand-error mb-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                Ojo: la semana anterior ya no trae {desde === 1 ? 'ese día' : 'esos días'} y acá no
                {desde === 1 ? ' está' : ' están'}. Volvé a ponerlos para que no queden sin horario.
              </p>
            ) : null}
            <p className="text-xs font-semibold text-brand-text">
              {desde > 0
                ? (desde === 1 ? 'El ' + diaYNumero(0) + ' ya está' : 'El ' + diaYNumero(0) + ' y el ' + diaYNumero(1) + ' ya están') +
                  ' en la semana anterior'
                : 'La semana anterior ya trae ' +
                  (extraAnterior === 1 ? 'el ' + diaYNumero(0) : 'el ' + diaYNumero(0) + ' y el ' + diaYNumero(1))}
            </p>
            <p className="text-[11px] text-brand-muted mb-2">
              {desde > 0
                ? 'Se armó allá como día extra, así que acá no va: el personal lo ve en esa semana. Si hace falta, volvelo a poner.'
                : 'Se armó allá como día extra. Sacalo de acá para no armarlo dos veces.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {desde < extraAnterior && (
                <button
                  type="button"
                  onClick={sacarDelPrincipio}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-accent text-brand-accent hover:bg-brand-accent/10 cursor-pointer min-h-[36px]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Sacar el {diaYNumero(desde)} de esta semana
                </button>
              )}
              {desde > 0 && (
                <button
                  type="button"
                  onClick={volverAPonerDelPrincipio}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-brand-border text-brand-muted hover:text-brand-text hover:border-brand-accent cursor-pointer min-h-[36px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Volver a poner el {diaYNumero(desde - 1)}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="bg-brand-card border border-brand-border rounded-xl p-3">
        <p className="text-xs font-semibold text-brand-text">¿Qué días hay servicio de noche?</p>
        <p className="text-[11px] text-brand-muted mb-2">
          Quien cierra esos días (&quot;11C&quot;) hace noche. En temporada, marcá toda la semana.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {indicesDias.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => alternarNoche(i)}
              aria-pressed={noches[i]}
              title={noches[i] ? 'Sacar la noche de este día' : 'Este día hay servicio de noche'}
              className={cn(
                'flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors min-h-[36px] cursor-pointer',
                noches[i]
                  ? 'bg-brand-text border-brand-text text-white'
                  : 'bg-brand-card border-brand-border text-brand-text hover:border-brand-accent'
              )}
            >
              {noches[i] && <Moon className="w-3 h-3" />}
              {nombreDiaCorto(i)}
              {i >= 7 && ' ' + numeroDeDia(lunes, i)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 mt-2">
          <button
            type="button"
            onClick={() => ponerNoches(indicesDias)}
            className="text-[11px] font-semibold text-brand-accent hover:underline cursor-pointer"
          >
            Toda la semana
          </button>
          <button
            type="button"
            onClick={() => ponerNoches(NOCHES_POR_DEFECTO)}
            className="text-[11px] font-semibold text-brand-accent hover:underline cursor-pointer"
          >
            Solo viernes y sábado
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {REFERENCIAS.map((r) => (
          <span key={r.etiqueta} className="flex items-center gap-1.5 text-[11px] text-brand-muted">
            <span className={cn('w-3 h-3 rounded-sm border border-brand-border', r.clase)} />
            {r.etiqueta}
          </span>
        ))}
      </div>

      {datos.sectores.length > 0 && <ResumenSemana lunes={lunes} totales={generales} findes={findes} desde={desde} />}

      {datos.sectores.length === 0 && (
        <div className="border border-dashed border-brand-border rounded-xl p-8 text-center">
          <p className="text-sm text-brand-muted">
            La planilla está vacía. Agregá el primer sector para empezar.
          </p>
        </div>
      )}

      {datos.sectores.map((sector, si) => {
        const totales = totalesDelSector(sector, noches)
        return (
          <section key={si} className="bg-brand-card border border-brand-border rounded-xl overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 bg-brand-text text-white">
              <input
                type="text"
                value={sector.nombre}
                onChange={(e) => renombrarSector(si, e.target.value)}
                aria-label="Nombre del sector"
                className="flex-1 min-w-0 bg-transparent text-sm font-bold uppercase tracking-wide focus:outline-none focus:bg-white/10 rounded px-1.5 py-1"
              />
              <button type="button" onClick={() => moverSector(si, -1)} disabled={si === 0} aria-label="Subir sector" className="p-1 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed">
                <ChevronUp className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => moverSector(si, 1)} disabled={si === datos.sectores.length - 1} aria-label="Bajar sector" className="p-1 rounded hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed">
                <ChevronDown className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => quitarSector(si)} aria-label="Sacar sector" className="p-1 rounded hover:bg-white/10 text-white/70 hover:text-white cursor-pointer">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto">
              {/* Ancho fijo para el nombre (Enzo, 11/11: en el celular se comía la pantalla y se
                  veía un solo día): 140 px en el teléfono, 190 en la compu; los días se reparten el resto. */}
              <table
                className="w-full table-fixed text-xs border-collapse"
                style={{ minWidth: 140 + indicesDias.length * 82 }}
              >
                <thead>
                  <tr className="border-b border-brand-border">
                    <th className="sticky left-0 z-10 bg-brand-card text-left font-semibold text-brand-muted px-2 py-2 w-[140px] sm:w-[190px]">
                      Persona
                    </th>
                    {indicesDias.map((i) => (
                      <th key={i} className={cn('font-semibold px-1 py-2 text-center', claseEncabezadoDia(findes[i]))}>
                        {nombreDiaCorto(i)} {numeroDeDia(lunes, i)}
                        {(datos.feriados ?? []).includes(i) && (
                          <span className="block text-[9px] font-bold uppercase tracking-wider">Feriado</span>
                        )}
                        {marcasEventos[i] && (
                          <span
                            title={marcasEventos[i]!.detalle}
                            className={cn(
                              'mt-0.5 mx-auto block w-fit max-w-full truncate px-1.5 py-px rounded-full text-[9px] font-bold normal-case tracking-normal',
                              marcasEventos[i]!.ocupa ? 'bg-rose-700 text-white' : 'bg-brand-accent text-white'
                            )}
                          >
                            {marcasEventos[i]!.texto}
                          </span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sector.personas.map((persona, pi) => {
                    const fila = filaGlobal++
                    return (
                      <FilaPersona
                        key={si + '-' + pi}
                        si={si}
                        pi={pi}
                        fila={fila}
                        persona={persona}
                        esPrimera={pi === 0}
                        esUltima={pi === sector.personas.length - 1}
                        onCelda={cambiarCelda}
                        onNombre={renombrarPersona}
                        onMover={moverPersona}
                        onQuitar={quitarPersona}
                        onRellenar={rellenarFila}
                        onTecla={alPresionar}
                        dias={indicesDias}
                        findes={findes}
                        noches={noches}
                        marcas={marcas[normalizarNombre(persona.nombre)]}
                      />
                    )
                  })}
                  <tr className="border-t border-brand-border bg-brand-dark/30">
                    <td className="sticky left-0 z-10 bg-[#f3efe4] px-2 py-1.5 text-[11px] font-semibold text-brand-muted">
                      Trabajan
                    </td>
                    {indicesDias.map((i) => (
                      <td key={i} className={cn('px-1 py-1.5 text-center text-[11px] font-semibold text-brand-text', claseColumna(findes[i]))}>
                        {totales[i].total}
                        {totales[i].noche > 0 && <span className="text-brand-accent"> ({totales[i].noche}N)</span>}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-amber-50/70">
                    <td className="sticky left-0 z-10 bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-brand-text">
                      <span className="flex items-center gap-1">
                        <Sun className="w-3 h-3 text-amber-600" />
                        Almuerzo
                        <span className="font-normal text-brand-muted">12 a 15.30</span>
                      </span>
                    </td>
                    {indicesDias.map((i) => (
                      <td key={i} className="px-1 py-1.5 text-center text-[11px] font-bold text-brand-text">
                        {totales[i].almuerzo}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={() => agregarPersona(si)}
              className="flex items-center gap-1.5 w-full px-3 py-2 text-xs font-medium text-brand-accent hover:bg-brand-accent/5 border-t border-brand-border cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar persona a {sector.nombre || 'este sector'}
            </button>
          </section>
        )
      })}

      <button
        type="button"
        onClick={agregarSector}
        className="flex items-center justify-center gap-2 w-full py-3 rounded-xl border border-dashed border-brand-border text-sm font-medium text-brand-muted hover:text-brand-accent hover:border-brand-accent cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        Agregar sector
      </button>
    </div>
  )
}

// ---------- Fila de una persona ----------

interface FilaProps {
  si: number
  pi: number
  fila: number
  persona: PersonaHorario
  esPrimera: boolean
  esUltima: boolean
  onCelda: (si: number, pi: number, dia: number, valor: string) => void
  onNombre: (si: number, pi: number, nombre: string) => void
  onMover: (si: number, pi: number, delta: number) => void
  onQuitar: (si: number, pi: number) => void
  onRellenar: (si: number, pi: number, valor: string) => void
  onTecla: (e: React.KeyboardEvent<HTMLInputElement>) => void
  /** Los días que se muestran (sin los sacados del principio). */
  dias: number[]
  findes: boolean[]
  noches: boolean[]
  /** Los pedidos de cambio de esta persona, por día (aprobados o sin responder). */
  marcas?: Record<number, MarcaPedido>
}

// Memorizada: con 400 celdas, redibujar todo en cada tecla se nota en el celular.
const FilaPersona = memo(function FilaPersona({
  si,
  pi,
  fila,
  persona,
  esPrimera,
  esUltima,
  onCelda,
  onNombre,
  onMover,
  onQuitar,
  onRellenar,
  onTecla,
  dias,
  findes,
  noches,
  marcas,
}: FilaProps) {
  const [menu, setMenu] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const cerrarMenu = useCallback(() => setMenu(false), [])

  return (
    <tr className="border-b border-brand-border/60 group">
      <td className="sticky left-0 z-10 bg-brand-card pl-1 pr-0 sm:px-1 py-0.5">
        <div className="flex items-center gap-0">
          <input
            type="text"
            value={persona.nombre}
            onChange={(e) => onNombre(si, pi, e.target.value)}
            placeholder="Nombre"
            aria-label="Nombre de la persona"
            title={persona.nombre}
            className="flex-1 min-w-0 px-1 py-1 rounded text-[11px] sm:text-xs font-medium text-brand-text bg-transparent focus:outline-none focus:bg-brand-dark/40"
          />
          <button
            ref={boton}
            type="button"
            onClick={() => setMenu((v) => !v)}
            aria-label="Opciones de la fila"
            aria-expanded={menu}
            className={cn(
              'p-1 sm:p-1.5 rounded text-brand-muted hover:bg-brand-dark/40 cursor-pointer flex-shrink-0',
              menu && 'bg-brand-accent/15 text-brand-accent'
            )}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menu && (
            <MenuFila
              ancla={boton.current}
              nombre={persona.nombre}
              esPrimera={esPrimera}
              esUltima={esUltima}
              onCerrar={cerrarMenu}
              onRellenar={(v) => onRellenar(si, pi, v)}
              onMover={(delta) => onMover(si, pi, delta)}
              onQuitar={() => onQuitar(si, pi)}
            />
          )}
        </div>
      </td>
      {dias.map((dia) => {
        const valor = persona.dias[dia] ?? ''
        const marca = marcas?.[dia]
        return (
          <td key={dia} className={cn('p-0.5 relative', claseColumna(findes[dia]))}>
            <input
              type="text"
              value={valor}
              onChange={(e) => onCelda(si, pi, dia, e.target.value)}
              onKeyDown={onTecla}
              onFocus={(e) => e.currentTarget.select()}
              data-fila={fila}
              data-col={dia}
              maxLength={40}
              title={marca?.aviso}
              aria-label={
                (persona.nombre || 'Persona') +
                ', ' +
                nombreDiaCorto(dia) +
                (dia >= 7 ? ' (semana siguiente)' : '') +
                (marca ? '. Pedido: ' + marca.aviso : '')
              }
              className={cn(
                'w-full min-w-[78px] px-1.5 py-1.5 rounded text-center text-[11px] border border-transparent focus:border-brand-accent focus:outline-none',
                claseCelda(valor, findes[dia], noches[dia]),
                marca && (marca.estado === 'aprobado' ? 'ring-1 ring-inset ring-emerald-600/60' : 'ring-1 ring-inset ring-amber-500/60')
              )}
            />
            {/* El pedido de cambio de ese día: verde aprobado, ámbar sin responder. */}
            {marca && (
              <span
                aria-hidden
                className={cn(
                  'absolute top-1 right-1 w-2 h-2 rounded-full pointer-events-none',
                  marca.estado === 'aprobado' ? 'bg-emerald-600' : 'bg-amber-500'
                )}
              />
            )}
          </td>
        )
      })}
    </tr>
  )
})

// ---------- Menú de una fila ----------

/**
 * Se dibuja fuera de la tabla (en el body) y con posición fija. Adentro de
 * la tabla quedaba tapado por las filas de abajo (la columna de nombres es
 * sticky y cada celda arma su propia capa) y recortado por el scroll.
 */
function MenuFila({
  ancla,
  nombre,
  esPrimera,
  esUltima,
  onCerrar,
  onRellenar,
  onMover,
  onQuitar,
}: {
  ancla: HTMLElement | null
  nombre: string
  esPrimera: boolean
  esUltima: boolean
  onCerrar: () => void
  onRellenar: (valor: string) => void
  onMover: (delta: number) => void
  onQuitar: () => void
}) {
  const caja = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  // Debajo del botón; si no entra, arriba. Nunca fuera de la pantalla.
  useEffect(() => {
    if (!ancla) return
    const r = ancla.getBoundingClientRect()
    const ancho = 224
    const alto = caja.current?.offsetHeight ?? 150
    const left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8))
    const abajo = r.bottom + 4
    const top = abajo + alto > window.innerHeight - 8 ? Math.max(8, r.top - alto - 4) : abajo
    setPos({ top, left })
  }, [ancla])

  // Se cierra tocando afuera, con Escape o si se mueve la pantalla.
  useEffect(() => {
    const afuera = (e: PointerEvent) => {
      const t = e.target as Node
      if (caja.current?.contains(t) || ancla?.contains(t)) return
      onCerrar()
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    const mover = (e: Event) => {
      if (caja.current?.contains(e.target as Node)) return
      onCerrar()
    }
    document.addEventListener('pointerdown', afuera)
    document.addEventListener('keydown', tecla)
    window.addEventListener('scroll', mover, true)
    window.addEventListener('resize', onCerrar)
    return () => {
      document.removeEventListener('pointerdown', afuera)
      document.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', mover, true)
      window.removeEventListener('resize', onCerrar)
    }
  }, [ancla, onCerrar])

  const hacer = (accion: () => void) => () => {
    accion()
    onCerrar()
  }

  return createPortal(
    <div
      ref={caja}
      role="menu"
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      className="fixed z-[60] w-56 bg-brand-card border border-brand-border rounded-xl shadow-xl p-2.5 space-y-2"
    >
      {nombre && <p className="text-xs font-semibold text-brand-text truncate px-0.5">{nombre}</p>}
      <div>
        <p className="text-[10px] font-semibold text-brand-muted uppercase tracking-wider px-0.5 mb-1">
          Toda la semana
        </p>
        <div className="grid grid-cols-4 gap-1">
          {RELLENOS.map((v) => (
            <button
              key={v}
              type="button"
              onClick={hacer(() => onRellenar(v))}
              className="py-2 text-xs font-semibold rounded-lg bg-brand-dark/50 hover:bg-brand-accent/20 cursor-pointer"
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1 pt-2 border-t border-brand-border">
        <button
          type="button"
          onClick={hacer(() => onMover(-1))}
          disabled={esPrimera}
          className="flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[11px] text-brand-text hover:bg-brand-dark/40 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronUp className="w-4 h-4" />
          Subir
        </button>
        <button
          type="button"
          onClick={hacer(() => onMover(1))}
          disabled={esUltima}
          className="flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[11px] text-brand-text hover:bg-brand-dark/40 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronDown className="w-4 h-4" />
          Bajar
        </button>
        <button
          type="button"
          onClick={hacer(onQuitar)}
          className="flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[11px] text-brand-error hover:bg-brand-error/10 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          Sacar
        </button>
      </div>
    </div>,
    document.body
  )
}

// ---------- Indicador de guardado ----------

function IndicadorGuardado({ estado }: { estado: EstadoGuardado }) {
  switch (estado.tipo) {
    case 'al_dia':
      return <span className="text-xs text-brand-muted">Sin cambios</span>
    case 'pendiente':
      return <span className="text-xs text-amber-700">Cambios sin guardar…</span>
    case 'guardando':
      return (
        <span className="flex items-center gap-1.5 text-xs text-brand-muted">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Guardando…
        </span>
      )
    case 'guardado':
      return (
        <span className="flex items-center gap-1.5 text-xs text-brand-success">
          <Check className="w-3.5 h-3.5" />
          Guardado {estado.hora}
        </span>
      )
    case 'error':
      return (
        <span className="flex items-center gap-1.5 text-xs text-brand-error">
          <AlertCircle className="w-3.5 h-3.5" />
          {estado.mensaje}
        </span>
      )
    case 'conflicto':
      return (
        <span className="flex items-center gap-1.5 text-xs text-brand-error font-semibold">
          <AlertCircle className="w-3.5 h-3.5" />
          No se guardó
        </span>
      )
  }
}
