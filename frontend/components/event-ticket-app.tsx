'use client'

import { useEffect, useState } from 'react'
import {
  ArrowDownUp, ArrowRight, CalendarDays, ChevronLeft,
  CircleUserRound, Eye, EyeOff, Filter, Heart, MapPin, Minus, Plus, Search, ShieldCheck,
  SlidersHorizontal, Sparkles, Ticket, X,
} from 'lucide-react'
import {
  addSeats, ApiBooking, ApiError, ApiEvent, bookEvent, cancelBooking, clearTokens,
  createEvent as createEventRequest, deleteEvent as deleteEventRequest, getCurrentUser,
  getEvents, getMyBookings, getTokens, login, register, saveTokens,
  updateEvent as updateEventRequest, EventPayload,
} from '@/lib/api'

type EventItem = {
  id: number
  code: string
  name: string
  venue: string
  category: string
  date: string
  time: string
  price: number
  seats: number
  image: string
  imagePosition?: string
  featured?: boolean
}
type Booking = { id: number; event: number; tickets: number; status: 'CONFIRMED' | 'CANCELLED'; totalPrice: number }
type EventDraft = Omit<EventItem, 'image' | 'featured' | 'imagePosition'>

const categoryNames: Record<string, string> = { concert: 'Concert', conference: 'Conference', sports: 'Sports', theatre: 'Theatre' }
const eventImages: Record<string, string> = {
  concert: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1000&q=85',
  conference: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1000&q=85',
  sports: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1000&q=85',
  theatre: 'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1000&q=85',
}
const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
const prettyDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const eventFromApi = (event: ApiEvent): EventItem => {
  const dateTime = new Date(event.date_time)
  const pad = (part: number) => String(part).padStart(2, '0')
  return {
    id: event.id,
    code: event.event_code,
    name: event.name,
    venue: event.venue,
    category: event.category.toLowerCase(),
    date: `${dateTime.getFullYear()}-${pad(dateTime.getMonth() + 1)}-${pad(dateTime.getDate())}`,
    time: `${pad(dateTime.getHours())}:${pad(dateTime.getMinutes())}`,
    price: Number(event.ticket_price),
    seats: event.seats_available,
    image: eventImages[event.category.toLowerCase()] || eventImages.concert,
  }
}
const bookingFromApi = (booking: ApiBooking): Booking => ({
  id: booking.id,
  event: booking.event,
  tickets: booking.tickets,
  status: booking.status === 'confirmed' ? 'CONFIRMED' : 'CANCELLED',
  totalPrice: Number(booking.total_price),
})
const errorMessage = (error: unknown) => error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'

function EventTicketApp() {
  const [events, setEvents] = useState<EventItem[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [view, setView] = useState<'explore' | 'bookings' | 'admin'>('explore')
  const [signedIn, setSignedIn] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [authError, setAuthError] = useState('')
  const [requestError, setRequestError] = useState('')
  const [eventsLoading, setEventsLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [venue, setVenue] = useState('')
  const [category, setCategory] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [selected, setSelected] = useState<EventItem | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [confirmCancel, setConfirmCancel] = useState<number | null>(null)
  const [eventForm, setEventForm] = useState<EventDraft | null>(null)
  const [addSeatsFor, setAddSeatsFor] = useState<number | null>(null)
  const [seatIncrement, setSeatIncrement] = useState('')
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [mobileFilters, setMobileFilters] = useState(false)

  const filteredEvents = events

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams()
      if (query.trim()) params.set('name', query.trim())
      if (venue.trim()) params.set('venue', venue.trim())
      if (category !== 'all') params.set('category', category)
      if (startDate) params.set('start_date', new Date(`${startDate}T00:00:00`).toISOString())
      if (endDate) params.set('end_date', new Date(`${endDate}T23:59:59`).toISOString())
      if (minPrice) params.set('min_price', minPrice)
      if (maxPrice) params.set('max_price', maxPrice)
      setEventsLoading(true)
      setRequestError('')
      getEvents(params).then((items) => {
        if (active) setEvents(items.map(eventFromApi))
      }).catch((error: unknown) => {
        if (active) setRequestError(errorMessage(error))
      }).finally(() => {
        if (active) setEventsLoading(false)
      })
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, venue, category, startDate, endDate, minPrice, maxPrice])

  useEffect(() => {
    let active = true
    if (!getTokens()) return
    getCurrentUser().then((user) => {
      if (!active) return
      setSignedIn(true)
      setIsAdmin(user.is_staff)
      setUsername(user.username)
      getMyBookings().then((items) => {
        if (active) setBookings(items.map(bookingFromApi))
      }).catch((error: unknown) => {
        if (active) setRequestError(errorMessage(error))
      })
    }).catch((error: unknown) => {
      if (!active) return
      clearTokens()
      setRequestError(errorMessage(error))
    })
    return () => { active = false }
  }, [])

  const resetFilters = () => { setQuery(''); setVenue(''); setCategory('all'); setStartDate(''); setEndDate(''); setMinPrice(''); setMaxPrice('') }
  const makeBooking = async () => {
    if (!selected) return
    if (!signedIn) {
      setAuthMode('login')
      setAuthOpen(true)
      return
    }
    setRequestError('')
    try {
      const booking = bookingFromApi(await bookEvent(selected.id, quantity))
      setBookings((items) => [booking, ...items])
      setEvents((items) => items.map((event) => event.id === selected.id ? { ...event, seats: Math.max(0, event.seats - quantity) } : event))
      setSelected(null)
      setView('bookings')
    } catch (error) {
      setRequestError(errorMessage(error))
    }
  }
  const confirmAuth = async () => {
    setAuthError('')
    try {
      if (authMode === 'register') await register(username.trim(), password)
      const tokens = await login(username.trim(), password)
      saveTokens(tokens)
      const user = await getCurrentUser()
      setSignedIn(true)
      setIsAdmin(user.is_staff)
      setUsername(user.username)
      setPassword('')
      setAuthOpen(false)
      setView('explore')
      try {
        setBookings((await getMyBookings()).map(bookingFromApi))
      } catch (error) {
        setRequestError(errorMessage(error))
      }
    } catch (error) {
      clearTokens()
      setAuthError(errorMessage(error))
    }
  }
  const saveEvent = async () => {
    if (!eventForm) return
    setRequestError('')
    const payload: EventPayload = {
      event_code: eventForm.code,
      name: eventForm.name,
      venue: eventForm.venue,
      category: eventForm.category,
      date_time: new Date(`${eventForm.date}T${eventForm.time}`).toISOString(),
      ticket_price: eventForm.price,
      seats_available: eventForm.seats,
    }
    try {
      const saved = eventForm.id
        ? await updateEventRequest(eventForm.id, payload)
        : await createEventRequest(payload)
      const savedEvent = eventFromApi(saved)
      setEvents((items) => eventForm.id
        ? items.map((item) => item.id === savedEvent.id ? savedEvent : item)
        : [savedEvent, ...items])
      setEventForm(null)
    } catch (error) {
      setRequestError(errorMessage(error))
    }
  }
  const createEvent = () => setEventForm({
    id: 0, code: '', name: '', venue: '', category: 'concert',
    date: (() => {
      const tomorrow = new Date(Date.now() + 86400000)
      const pad = (part: number) => String(part).padStart(2, '0')
      return `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`
    })(), time: '19:00', price: 50, seats: 100,
  })
  const editEvent = (event: EventItem) => setEventForm({
    id: event.id, code: event.code, name: event.name, venue: event.venue,
    category: event.category, date: event.date, time: event.time, price: event.price, seats: event.seats,
  })
  const confirmDelete = async () => {
    if (deleteId === null) return
    setRequestError('')
    try {
      await deleteEventRequest(deleteId)
      setEvents((items) => items.filter((event) => event.id !== deleteId))
      setDeleteId(null)
    } catch (error) {
      setRequestError(errorMessage(error))
    }
  }
  const confirmAddSeats = async () => {
    if (addSeatsFor === null || Number(seatIncrement) < 1) return
    setRequestError('')
    try {
      const updated = eventFromApi(await addSeats(addSeatsFor, Number(seatIncrement)))
      setEvents((items) => items.map((event) => event.id === updated.id ? updated : event))
      setAddSeatsFor(null)
    } catch (error) {
      setRequestError(errorMessage(error))
    }
  }
  const confirmCancelBooking = async (booking: Booking) => {
    setRequestError('')
    try {
      const updated = bookingFromApi(await cancelBooking(booking.id))
      setBookings((items) => items.map((item) => item.id === updated.id ? updated : item))
      setEvents((items) => items.map((event) => event.id === booking.event
        ? { ...event, seats: event.seats + booking.tickets }
        : event))
      setConfirmCancel(null)
    } catch (error) {
      setRequestError(errorMessage(error))
    }
  }
  const signOut = () => {
    clearTokens()
    setSignedIn(false)
    setIsAdmin(false)
    setUsername('')
    setBookings([])
    setView('explore')
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <button onClick={() => setView('explore')} className="flex items-center gap-2.5" aria-label="TicketFlow home">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Ticket size={19} strokeWidth={2.4} /></span>
            <span className="text-[19px] font-bold tracking-[-0.7px]">ticketflow<span className="text-emerald-600">.</span></span>
          </button>
          <nav className="hidden items-center gap-8 md:flex" aria-label="Main navigation">
            <button onClick={() => setView('explore')} className={`nav-link ${view === 'explore' ? 'nav-link-active' : ''}`}>Explore events</button>
            {signedIn && <button onClick={() => setView('bookings')} className={`nav-link ${view === 'bookings' ? 'nav-link-active' : ''}`}>My bookings</button>}
            {isAdmin && <button onClick={() => setView('admin')} className={`nav-link ${view === 'admin' ? 'nav-link-active' : ''}`}><ShieldCheck size={14} /> Admin dashboard</button>}
          </nav>
          <div className="flex items-center gap-2">
            {!signedIn ? <><button className="hidden rounded-lg px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground sm:block" onClick={() => { setAuthMode('login'); setAuthOpen(true) }}>Log in</button><button className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90" onClick={() => { setAuthMode('register'); setAuthOpen(true) }}>Get started</button></> : <>
              <span className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold"><span className="flex size-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-800"><CircleUserRound size={17} /></span><span>{username}</span></span>
              <button type="button" onClick={signOut} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground">Log out</button>
            </>}
          </div>
        </div>
        <div className="flex border-t border-border md:hidden">
          <button onClick={() => setView('explore')} className={`mobile-nav ${view === 'explore' ? 'mobile-nav-active' : ''}`}>Explore</button>
          {signedIn && <button onClick={() => setView('bookings')} className={`mobile-nav ${view === 'bookings' ? 'mobile-nav-active' : ''}`}>My bookings</button>}
          {isAdmin && <button onClick={() => setView('admin')} className={`mobile-nav ${view === 'admin' ? 'mobile-nav-active' : ''}`}>Admin</button>}
        </div>
      </header>

      {requestError && <div role="alert" className="mx-auto mt-4 flex max-w-[1440px] items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><span>{requestError}</span><button aria-label="Dismiss error" onClick={() => setRequestError('')}><X size={16} /></button></div>}

      {view === 'explore' && <section className="mx-auto max-w-[1440px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14 lg:px-12">
        <div className="relative overflow-hidden rounded-[26px] bg-primary px-7 py-9 text-primary-foreground sm:px-12 sm:py-12 lg:px-16">
          <div className="relative z-10 max-w-3xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-white/90"><Sparkles size={14} /> YOUR NEXT GREAT NIGHT STARTS HERE</div>
            <h1 className="max-w-2xl text-balance text-4xl font-semibold leading-[1.08] tracking-[-1.7px] sm:text-5xl lg:text-[58px]">Make room for<br className="hidden sm:block" /> something unforgettable.</h1>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/70 sm:text-base">Find the live moments, big ideas, and can&apos;t-miss nights worth showing up for.</p>
          </div>
          <div className="hero-orbit" aria-hidden="true"><div /><div /><div /></div>
          <div className="mt-9 grid gap-3 rounded-2xl bg-white p-3 text-foreground shadow-xl shadow-black/10 sm:grid-cols-[minmax(200px,1.3fr)_minmax(170px,1fr)_auto] sm:items-center">
            <label className="flex items-center gap-3 rounded-xl px-3 py-2.5"><Search className="shrink-0 text-muted-foreground" size={18} /><span className="flex min-w-0 flex-1 flex-col"><span className="text-[10px] font-bold uppercase tracking-[1.2px] text-muted-foreground">What are you looking for?</span><input aria-label="Search events" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Artist, event, keyword..." className="w-full bg-transparent pt-1 text-sm font-medium outline-none placeholder:text-muted-foreground/70" /></span></label>
            <label className="flex items-center gap-3 border-t border-border px-3 py-2.5 sm:border-l sm:border-t-0"><MapPin className="shrink-0 text-muted-foreground" size={18} /><span className="flex min-w-0 flex-1 flex-col"><span className="text-[10px] font-bold uppercase tracking-[1.2px] text-muted-foreground">Where</span><input aria-label="Filter by venue" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="City or venue" className="w-full bg-transparent pt-1 text-sm font-medium outline-none placeholder:text-muted-foreground/70" /></span></label>
            <button onClick={() => setMobileFilters(!mobileFilters)} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:opacity-90"><SlidersHorizontal size={16} /> Filters <span className="hidden sm:inline">& search</span></button>
          </div>
          {mobileFilters && <div className="mt-3 grid gap-3 rounded-2xl border border-white/15 bg-white p-4 text-foreground sm:grid-cols-2 lg:grid-cols-5">
            <label className="filter-field"><span>Category</span><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="all">All events</option><option value="concert">Concert</option><option value="conference">Conference</option><option value="sports">Sports</option><option value="theatre">Theatre</option></select></label>
            <label className="filter-field"><span>From</span><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
            <label className="filter-field"><span>To</span><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label>
            <label className="filter-field"><span>Min price</span><input type="number" min="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="$0" /></label>
            <label className="filter-field"><span>Max price</span><input type="number" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Any" /></label>
          </div>}
        </div>

        <div className="mt-11 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div><p className="eyebrow">THE GOOD STUFF</p><h2 className="mt-2 text-3xl font-semibold tracking-[-1px] sm:text-[34px]">Events worth your time<span className="text-emerald-600">.</span></h2><p className="mt-2 text-sm text-muted-foreground">Handpicked experiences, happening near you.</p></div>
          <div className="flex flex-wrap items-center gap-2">
            {['all', 'concert', 'conference', 'sports', 'theatre'].map((item) => <button key={item} onClick={() => setCategory(item)} className={`rounded-full border px-4 py-2 text-xs font-semibold capitalize transition ${category === item ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-white text-muted-foreground hover:border-slate-400 hover:text-foreground'}`}>{item === 'all' ? 'All events' : item}</button>)}
            <button aria-label="Toggle detailed filters" onClick={() => setMobileFilters(!mobileFilters)} className="ml-1 flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground hover:bg-muted"><Filter size={15} /></button>
          </div>
        </div>
        {eventsLoading ? <p className="mt-8 text-center text-sm text-muted-foreground">Loading events…</p> : filteredEvents.length ? <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredEvents.map((event) => <article key={event.id} className="group overflow-hidden rounded-2xl border border-border bg-card transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/[0.06]">
            <div className="event-photo relative h-[210px] overflow-hidden sm:h-[220px]">
              <img src={event.image} alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]" style={{ objectPosition: event.imagePosition || 'center' }} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/5" />
              <span className="absolute left-4 top-4 rounded-full border border-white/20 bg-black/25 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[1.15px] text-white backdrop-blur">{categoryNames[event.category] || event.category}</span>
              <button aria-label={`Save ${event.name}`} className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full bg-white/90 text-slate-700 backdrop-blur transition hover:bg-white hover:text-emerald-700"><Heart size={16} /></button>
              <span className="absolute bottom-4 left-4 flex items-center gap-1.5 text-xs font-semibold text-white"><CalendarDays size={14} /> {prettyDate(event.date)} <span className="text-white/60">·</span> {event.time}</span>
            </div>
            <div className="p-5">
              <div className="flex items-center justify-between"><span className="font-mono text-[10px] font-semibold tracking-wide text-muted-foreground">{event.code}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${event.seats === 0 ? 'bg-red-50 text-red-700' : event.seats <= 8 ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>{event.seats === 0 ? 'Sold out' : event.seats <= 8 ? `Only ${event.seats} left` : `${event.seats} available`}</span></div>
              <h3 className="mt-2 text-[19px] font-semibold tracking-[-0.45px]">{event.name}</h3>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin size={14} className="shrink-0" />{event.venue}</p>
              <div className="mt-5 flex items-center justify-between border-t border-border pt-4"><div><span className="text-[10px] font-semibold uppercase tracking-[1px] text-muted-foreground">Tickets from</span><p className="mt-0.5 text-xl font-bold tracking-[-0.6px]">{money(event.price)}<span className="text-xs font-medium text-muted-foreground"> / person</span></p></div><button disabled={!event.seats} onClick={() => { setSelected(event); setQuantity(1) }} className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500">{event.seats ? 'Book tickets' : 'Sold out'}{event.seats > 0 && <ArrowRight size={14} />}</button></div>
            </div>
          </article>)}
        </div> : <div className="mt-8 rounded-2xl border border-dashed border-border py-16 text-center"><Search className="mx-auto text-muted-foreground" size={26} /><h3 className="mt-4 font-semibold">No events found</h3><p className="mt-1 text-sm text-muted-foreground">Try changing or clearing your search filters.</p><button onClick={resetFilters} className="mt-4 text-sm font-semibold text-emerald-700 hover:underline">Clear filters</button></div>}
        <div className="mt-10 flex items-center justify-between border-t border-border pt-5 text-xs text-muted-foreground"><span>Showing {events.length} events</span><button className="flex items-center gap-2 font-semibold hover:text-foreground"><ArrowDownUp size={14} /> Sort: Recommended</button></div>
      </section>}

      {view === 'bookings' && <section className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16"><button onClick={() => setView('explore')} className="mb-8 flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ChevronLeft size={16} /> Back to exploring</button><p className="eyebrow">YOUR TICKETS, ALL IN ONE PLACE</p><div className="mt-2 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-4xl font-semibold tracking-[-1.4px]">My bookings<span className="text-emerald-600">.</span></h1><p className="mt-2 text-sm text-muted-foreground">Your plans are looking good.</p></div><button onClick={() => setView('explore')} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Find another event <ArrowRight size={14} className="ml-2 inline" /></button></div>
        <div className="mt-8 flex flex-col gap-4">{bookings.map((booking) => {
          const event = events.find((item) => item.id === booking.event)
          const unitPrice = booking.tickets ? booking.totalPrice / booking.tickets : 0
          return <article key={booking.id} className="flex flex-col gap-5 rounded-2xl border border-border bg-white p-5 sm:flex-row sm:items-center sm:p-6">
            <img className="h-32 w-full rounded-xl object-cover sm:h-28 sm:w-40" src={event?.image || eventImages.concert} alt="" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-semibold text-muted-foreground">{booking.id}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${booking.status === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{booking.status}</span></div>
              <h2 className="mt-2 text-lg font-semibold tracking-[-0.35px]">{event?.name || `Event #${booking.event}`}</h2>
              {event && <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span className="flex items-center gap-1"><MapPin size={13} />{event.venue}</span><span className="flex items-center gap-1"><CalendarDays size={13} />{prettyDate(event.date)} · {event.time}</span></p>}
              <p className="mt-3 text-xs text-muted-foreground">{booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} · {money(unitPrice)} each <span className="mx-1 text-slate-300">/</span><span className="font-semibold text-foreground">{money(booking.totalPrice)} total</span></p>
            </div>
            <div className="flex items-center gap-3 sm:flex-col sm:items-end"><span className="text-xl font-bold">{money(booking.totalPrice)}</span>{booking.status === 'CONFIRMED' && (confirmCancel === booking.id ? <span className="flex gap-2"><button onClick={() => confirmCancelBooking(booking)} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white">Confirm cancel</button><button onClick={() => setConfirmCancel(null)} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold">Keep</button></span> : <button onClick={() => setConfirmCancel(booking.id)} className="text-xs font-semibold text-red-600 hover:underline">Cancel booking</button>)}</div>
          </article>
        })}</div>
        {bookings.length === 0 && <div className="mt-8 rounded-2xl border border-dashed border-border py-14 text-center"><Ticket size={28} className="mx-auto text-muted-foreground" /><h2 className="mt-3 font-semibold">No bookings yet</h2><p className="mt-1 text-sm text-muted-foreground">Your next great experience is waiting.</p></div>}
        </section>}

      {view === 'admin' && <section className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="eyebrow">TICKETFLOW / OPERATIONS</p><h1 className="mt-2 text-4xl font-semibold tracking-[-1.4px]">Event management<span className="text-emerald-600">.</span></h1><p className="mt-2 text-sm text-muted-foreground">A clear view of your listings, inventory, and sales.</p></div><button onClick={createEvent} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"><Plus size={16} className="mr-1 inline" /> Create event</button></div>
        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          <article className="rounded-xl border border-border bg-white p-5"><p className="text-xs font-semibold text-muted-foreground">Active listings</p><p className="mt-2 text-3xl font-semibold tracking-tight">{events.length}</p><p className="mt-1 text-xs text-muted-foreground">Events in your catalogue</p></article>
          <article className="rounded-xl border border-border bg-white p-5"><p className="text-xs font-semibold text-muted-foreground">Available seats</p><p className="mt-2 text-3xl font-semibold tracking-tight">{events.reduce((total, event) => total + event.seats, 0).toLocaleString()}</p><p className="mt-1 text-xs text-muted-foreground">Across all listed events</p></article>
          <article className="rounded-xl border border-border bg-white p-5"><p className="text-xs font-semibold text-muted-foreground">Confirmed tickets</p><p className="mt-2 text-3xl font-semibold tracking-tight">{bookings.filter((booking) => booking.status === 'CONFIRMED').reduce((total, booking) => total + booking.tickets, 0)}</p><p className="mt-1 text-xs text-muted-foreground">From your bookings</p></article>
        </div>
        <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border px-5 py-4"><div><h2 className="font-semibold">All events</h2><p className="mt-0.5 text-xs text-muted-foreground">{events.length} listings</p></div></div>
          {eventsLoading && <p className="px-5 py-4 text-sm text-muted-foreground">Loading events…</p>}
          {!eventsLoading && events.length === 0 && <p className="px-5 py-8 text-center text-sm text-muted-foreground">No upcoming events found.</p>}
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[800px] text-left"><thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-[1px] text-muted-foreground"><tr><th className="px-5 py-3">Event</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Seats</th><th className="px-5 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-border">{events.map((event) => <tr key={event.id} className="hover:bg-slate-50/70"><td className="px-5 py-4"><div className="flex items-center gap-3"><img src={event.image} alt="" className="size-11 rounded-lg object-cover" /><span><span className="block text-sm font-semibold">{event.name}</span><span className="mt-0.5 block text-[11px] text-muted-foreground">{event.code} · {event.venue}</span></span></div></td><td className="px-4 py-4 text-xs capitalize">{categoryNames[event.category] || event.category}</td><td className="px-4 py-4 text-xs">{prettyDate(event.date)}</td><td className="px-4 py-4 text-xs font-semibold">{money(event.price)}</td><td className="px-4 py-4 text-xs">{event.seats}</td><td className="px-5 py-4"><div className="flex justify-end gap-3 text-xs font-semibold"><button onClick={() => editEvent(event)} className="text-slate-600 hover:text-emerald-700">Edit</button><button onClick={() => { setAddSeatsFor(event.id); setSeatIncrement('') }} className="text-emerald-700 hover:underline">+ Add seats</button><button onClick={() => setDeleteId(event.id)} className="text-red-600 hover:underline">Delete</button></div></td></tr>)}</tbody></table></div>
          <div className="divide-y divide-border md:hidden">{events.map((event) => <article key={event.id} className="flex gap-3 p-4"><img src={event.image} alt="" className="size-14 shrink-0 rounded-lg object-cover" /><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-sm font-semibold">{event.name}</h3><p className="mt-1 truncate text-xs text-muted-foreground">{event.venue}</p></div><span className="shrink-0 text-sm font-semibold">{money(event.price)}</span></div><p className="mt-2 text-xs text-muted-foreground">{categoryNames[event.category] || event.category} · {prettyDate(event.date)} · {event.seats} seats</p><div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold"><button onClick={() => editEvent(event)} className="text-slate-600 hover:text-emerald-700">Edit</button><button onClick={() => { setAddSeatsFor(event.id); setSeatIncrement('') }} className="text-emerald-700 hover:underline">+ Add seats</button><button onClick={() => setDeleteId(event.id)} className="text-red-600 hover:underline">Delete</button></div></div></article>)}</div>
        </div>
      </section>}

      <footer className="border-t border-border bg-white"><div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-5 py-7 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12"><button onClick={() => setView('explore')} className="flex items-center gap-2 font-bold text-foreground"><span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Ticket size={14} /></span>ticketflow.</button><span>Good nights out. Zero guesswork.</span><span>© 2026 TicketFlow</span></div></footer>

      {selected && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null) }}><section role="dialog" aria-modal="true" aria-labelledby="booking-title" className="modal-panel max-w-md"><button onClick={() => setSelected(null)} aria-label="Close booking" className="modal-close"><X size={18} /></button><img src={selected.image} alt="" className="h-44 w-full rounded-xl object-cover" /><p className="eyebrow mt-5">{categoryNames[selected.category] || selected.category} · {selected.code}</p><h2 id="booking-title" className="mt-1 text-2xl font-semibold tracking-[-0.7px]">{selected.name}</h2><p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><MapPin size={14} />{selected.venue}</p><p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays size={14} />{prettyDate(selected.date)} · {selected.time}</p><div className="mt-6 flex items-center justify-between rounded-xl bg-slate-50 p-4"><div><p className="text-sm font-semibold">Tickets</p><p className="mt-0.5 text-xs text-muted-foreground">{money(selected.price)} per ticket</p></div><div className="flex items-center gap-3"><button onClick={() => setQuantity(Math.max(1, quantity - 1))} disabled={quantity <= 1} aria-label="Decrease tickets" className="stepper-button"><Minus size={15} /></button><span className="w-5 text-center text-sm font-bold">{quantity}</span><button onClick={() => setQuantity(Math.min(selected.seats, quantity + 1))} disabled={quantity >= selected.seats} aria-label="Increase tickets" className="stepper-button"><Plus size={15} /></button></div></div><div className="mt-4 flex items-center justify-between border-t border-border pt-4"><span className="text-sm text-muted-foreground">Total</span><span className="text-2xl font-bold tracking-[-0.7px]">{money(selected.price * quantity)}</span></div><button onClick={makeBooking} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3.5 text-sm font-semibold text-white transition hover:bg-emerald-800">Confirm booking <ArrowRight size={16} /></button><p className="mt-3 text-center text-[10px] text-muted-foreground">Secure checkout · Booking is confirmed by the server</p></section></div>}

      {authOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setAuthOpen(false) }}><section role="dialog" aria-modal="true" aria-labelledby="auth-title" className="modal-panel max-w-sm"><button onClick={() => setAuthOpen(false)} aria-label="Close" className="modal-close"><X size={18} /></button><div className="flex size-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800"><Ticket size={20} /></div><p className="eyebrow mt-5">WELCOME TO TICKETFLOW</p><h2 id="auth-title" className="mt-1 text-2xl font-semibold tracking-[-0.7px]">{authMode === 'login' ? 'Good to see you.' : 'Let’s get you in.'}</h2><p className="mt-2 text-sm text-muted-foreground">{authMode === 'login' ? 'Log in to see your tickets and plans.' : 'Create an account for the moments ahead.'}</p><label className="mt-6 block text-xs font-semibold">Username<input className="form-input mt-2" value={username} onChange={(event) => { setUsername(event.target.value); setAuthError('') }} autoComplete="username" placeholder="Enter username" /></label><label htmlFor="auth-password" className="mt-4 block text-xs font-semibold">Password</label><div className="relative mt-2"><input id="auth-password" className="form-input pr-11" value={password} onChange={(event) => { setPassword(event.target.value); setAuthError('') }} type={showPassword ? 'text' : 'password'} autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} placeholder="Enter password" /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)} className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"><span className="sr-only">{showPassword ? 'Hide password' : 'Show password'}</span>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>{authError && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{authError}</p>}<button onClick={confirmAuth} className="mt-5 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground">{authMode === 'login' ? 'Log in' : 'Create account'}</button><p className="mt-5 text-center text-xs text-muted-foreground">{authMode === 'login' ? 'New to TicketFlow?' : 'Already have an account?'} <button className="font-semibold text-emerald-700 hover:underline" onClick={() => { setShowPassword(false); setAuthMode(authMode === 'login' ? 'register' : 'login') }}>{authMode === 'login' ? 'Create an account' : 'Log in'}</button></p></section></div>}

      {eventForm && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setEventForm(null) }}><section role="dialog" aria-modal="true" aria-labelledby="event-form-title" className="modal-panel max-w-lg"><button onClick={() => setEventForm(null)} aria-label="Close" className="modal-close"><X size={18} /></button><p className="eyebrow">EVENT DETAILS</p><h2 id="event-form-title" className="mt-1 text-2xl font-semibold">{eventForm.id ? 'Edit event' : 'Create an event'}</h2><div className="mt-5 grid gap-3 sm:grid-cols-2"><label className="form-label">Event code<input className="form-input" value={eventForm.code} onChange={(e) => setEventForm({ ...eventForm, code: e.target.value })} placeholder="e.g. TF-1001" /></label><label className="form-label">Name<input className="form-input" value={eventForm.name} onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })} placeholder="Event name" /></label><label className="form-label">Venue<input className="form-input" value={eventForm.venue} onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })} placeholder="Venue · City" /></label><label className="form-label">Category<select className="form-input" value={eventForm.category} onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}>{!['concert', 'conference', 'sports', 'theatre'].includes(eventForm.category) && <option value={eventForm.category}>{eventForm.category}</option>}<option value="concert">Concert</option><option value="conference">Conference</option><option value="sports">Sports</option><option value="theatre">Theatre</option></select></label><label className="form-label">Date<input type="date" className="form-input" value={eventForm.date} onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })} /></label><label className="form-label">Time<input type="time" className="form-input" value={eventForm.time} onChange={(e) => setEventForm({ ...eventForm, time: e.target.value })} /></label><label className="form-label">Ticket price<input type="number" min="0" step="0.01" className="form-input" value={eventForm.price} onChange={(e) => setEventForm({ ...eventForm, price: Number(e.target.value) })} /></label><label className="form-label">Available seats<input type="number" min="0" className="form-input" value={eventForm.seats} onChange={(e) => setEventForm({ ...eventForm, seats: Number(e.target.value) })} /></label></div><button disabled={!eventForm.code || !eventForm.name || !eventForm.venue || !eventForm.date || !eventForm.time} onClick={saveEvent} className="mt-5 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">Save event</button></section></div>}

      {addSeatsFor !== null && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setAddSeatsFor(null) }}><section role="dialog" aria-modal="true" aria-labelledby="seat-title" className="modal-panel max-w-sm"><button onClick={() => setAddSeatsFor(null)} aria-label="Close" className="modal-close"><X size={18} /></button><p className="eyebrow">INVENTORY UPDATE</p><h2 id="seat-title" className="mt-1 text-2xl font-semibold">Add seats</h2><p className="mt-2 text-sm text-muted-foreground">Increase the available ticket count for this event.</p><label className="mt-5 block text-xs font-semibold">Number of seats<input type="number" min="1" className="form-input mt-2" value={seatIncrement} onChange={(e) => setSeatIncrement(e.target.value)} placeholder="e.g. 25" /></label><button disabled={Number(seatIncrement) < 1} onClick={confirmAddSeats} className="mt-5 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">Add seats</button></section></div>}

      {deleteId !== null && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setDeleteId(null) }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-title" className="modal-panel max-w-sm"><button onClick={() => setDeleteId(null)} aria-label="Close" className="modal-close"><X size={18} /></button><div className="flex size-11 items-center justify-center rounded-xl bg-red-50 text-red-700"><X size={19} /></div><h2 id="delete-title" className="mt-4 text-xl font-semibold">Delete this event?</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">This removes the event from the catalogue.</p><div className="mt-5 flex gap-3"><button onClick={() => setDeleteId(null)} className="flex-1 rounded-xl border border-border py-3 text-sm font-semibold">Keep event</button><button onClick={confirmDelete} className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white">Delete event</button></div></section></div>}
    </main>
  )
}

export { EventTicketApp }
