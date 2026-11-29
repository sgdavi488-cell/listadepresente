import { useCallback, useEffect, useMemo, useState } from 'react'
import confetti from 'canvas-confetti'
import {
  Gift as GiftIcon, Heart, Sparkles, CalendarDays, ArrowDown, Share2, Search,
  LockKeyhole, X, Plus, Pencil, Trash2, Check, ShoppingBag, PartyPopper,
  BookOpen, Shirt, Monitor, Flower2, Compass, Star, LogOut, RefreshCw
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { Gift, GiftCategory, GiftStatus, Reservation } from './types'

const categories: GiftCategory[] = ['Tecnologia', 'Moda', 'Beleza', 'Livros', 'Decoração', 'Experiências', 'Outros']
const categoryIcons: Record<GiftCategory, typeof GiftIcon> = {
  Tecnologia: Monitor, Moda: Shirt, Beleza: Flower2, Livros: BookOpen,
  Decoração: Flower2, Experiências: Compass, Outros: GiftIcon,
}
const statusText: Record<GiftStatus, string> = {
  available: 'Disponível', reserved: 'Reservado', purchased: 'Comprado',
}

function App() {
  const [gifts, setGifts] = useState<Gift[]>([])
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState('Todas')
  const [search, setSearch] = useState('')
  const [selectedGift, setSelectedGift] = useState<Gift | null>(null)
  const [guestName, setGuestName] = useState('')
  const [guestBusy, setGuestBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [adminOpen, setAdminOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [session, setSession] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminBusy, setAdminBusy] = useState(false)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [editing, setEditing] = useState<Gift | null | 'new'>(null)

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3600)
  }

  const loadGifts = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    const { data, error } = await supabase.from('gifts').select('*').order('created_at', { ascending: false })
    if (error) notify('Não foi possível carregar os presentes. Verifique a configuração do Supabase.')
    else setGifts((data ?? []) as Gift[])
    setLoading(false)
  }, [])

  const loadAdminData = useCallback(async () => {
    if (!supabase || !isAdmin) return
    const { data, error } = await supabase.from('gift_reservations').select('*').order('created_at', { ascending: false })
    if (error) notify('Não foi possível carregar as reservas administrativas.')
    else setReservations((data ?? []) as Reservation[])
  }, [isAdmin])

  useEffect(() => {
    void loadGifts()
    if (!supabase) return
    const channel = supabase.channel('public-gift-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gifts' }, () => { void loadGifts() })
      .subscribe()
    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, currentSession) => {
      setSession(Boolean(currentSession))
      if (!currentSession) { setIsAdmin(false); setReservations([]); return }
      const { data } = await supabase.rpc('is_admin')
      setIsAdmin(Boolean(data))
    })
    void supabase.auth.getSession().then(async ({ data }) => {
      setSession(Boolean(data.session))
      if (data.session) {
        const { data: admin } = await supabase.rpc('is_admin')
        setIsAdmin(Boolean(admin))
      }
    })
    return () => {
      void supabase.removeChannel(channel)
      listener.subscription.unsubscribe()
    }
  }, [loadGifts])

  useEffect(() => { void loadAdminData() }, [loadAdminData])
  useEffect(() => {
    const timer = window.setTimeout(() => confetti({ particleCount: 55, spread: 65, origin: { y: 0.72 }, colors: ['#e8a9b9', '#f5d7a1', '#b8cdbb', '#c8b8df'] }), 650)
    return () => window.clearTimeout(timer)
  }, [])

  const filteredGifts = useMemo(() => gifts.filter(gift => {
    const matchesCategory = category === 'Todas' || gift.category === category
    const query = search.trim().toLocaleLowerCase('pt-BR')
    return matchesCategory && (!query || gift.title.toLocaleLowerCase('pt-BR').includes(query) || (gift.description ?? '').toLocaleLowerCase('pt-BR').includes(query))
  }), [gifts, category, search])

  const availableCount = gifts.filter(g => g.status === 'available').length
  const reservedCount = gifts.filter(g => g.status === 'reserved').length

  async function reserveGift(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || !selectedGift) return
    setGuestBusy(true)
    const { error } = await supabase.rpc('reserve_gift', { p_gift_id: selectedGift.id, p_guest_name: guestName.trim() })
    setGuestBusy(false)
    if (error) { notify(error.message.includes('não está mais disponível') ? 'Esse presente acabou de ser escolhido por outra pessoa.' : error.message); setSelectedGift(null); void loadGifts(); return }
    setSelectedGift(null)
    setGuestName('')
    confetti({ particleCount: 100, spread: 80, origin: { y: 0.65 } })
    notify('Que carinho! Sua escolha foi registrada 💗')
    void loadGifts()
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setAdminBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setAdminBusy(false)
    if (error) { notify('Não foi possível entrar. Confira e-mail e senha.'); return }
    const { data } = await supabase.rpc('is_admin')
    if (!data) { await supabase.auth.signOut(); notify('Esta conta não possui permissão administrativa.'); return }
    setIsAdmin(true)
    notify('Bem-vindo ao painel administrativo!')
  }

  async function signOut() {
    await supabase?.auth.signOut()
    setIsAdmin(false)
    setSession(false)
  }

  async function releaseGift(giftId: string) {
    if (!supabase || !window.confirm('Deseja cancelar esta reserva e liberar o presente novamente?')) return
    const { error } = await supabase.rpc('admin_release_gift', { p_gift_id: giftId })
    if (error) notify(error.message)
    else { notify('Reserva cancelada. Presente disponível novamente.'); void loadGifts(); void loadAdminData() }
  }

  async function markPurchased(giftId: string) {
    if (!supabase || !window.confirm('Confirmar que este presente já foi comprado?')) return
    const { error } = await supabase.rpc('admin_mark_purchased', { p_gift_id: giftId })
    if (error) notify(error.message)
    else { notify('Presente marcado como comprado!'); void loadGifts() }
  }

  async function saveGift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !isAdmin) return
    const form = new FormData(event.currentTarget)
    const rawPrice = String(form.get('price') ?? '').trim()
    const payload = {
      title: String(form.get('title') ?? '').trim(),
      description: String(form.get('description') ?? '').trim() || null,
      category: String(form.get('category') ?? 'Outros'),
      price: rawPrice ? Number(rawPrice) : null,
      image_url: String(form.get('image_url') ?? '').trim() || null,
      purchase_url: String(form.get('purchase_url') ?? '').trim() || null,
    }
    const result = editing && editing !== 'new'
      ? await supabase.from('gifts').update(payload).eq('id', editing.id)
      : await supabase.from('gifts').insert(payload)
    if (result.error) notify(result.error.message)
    else { notify(editing === 'new' ? 'Presente adicionado!' : 'Presente atualizado!'); setEditing(null); void loadGifts() }
  }

  async function deleteGift(gift: Gift) {
    if (!supabase || !window.confirm('Excluir este presente da lista?')) return
    const { error } = await supabase.from('gifts').delete().eq('id', gift.id)
    if (error) notify(error.message)
    else { notify('Presente removido.'); void loadGifts(); void loadAdminData() }
  }

  async function shareList() {
    const url = window.location.href.split('#')[0]
    try {
      if (navigator.share) await navigator.share({ title: 'Minha Lista de Presentes 🎁', text: 'Escolha com carinho, presenteie com alegria!', url })
      else { await navigator.clipboard.writeText(url); notify('Link copiado! Compartilhe com seus convidados.') }
    } catch { /* compartilhamento cancelado pelo usuário */ }
  }

  const modal = (children: React.ReactNode, close: () => void) => (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
      <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl sm:p-8">
        <button onClick={close} aria-label="Fechar" className="absolute right-4 top-4 rounded-full bg-[#fff4f1] p-2 text-[#745b67] hover:bg-[#f8e5e5]"><X size={18} /></button>
        {children}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen overflow-hidden bg-[#fffaf8]">
      <header className="relative">
        <div className="absolute inset-x-0 top-0 h-[610px] bg-gradient-to-br from-[#fff0ed] via-[#fff7f0] to-[#f6eff8]" />
        <nav className="container relative z-10 flex items-center justify-between py-6">
          <a href="#" className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#5d4654]"><span className="rounded-2xl bg-white p-2 text-[#d58da3] shadow-sm"><GiftIcon size={20} /></span> lista<span className="font-normal text-[#d58da3]">de</span>presentes</a>
          <div className="flex items-center gap-2">
            <button onClick={shareList} className="hidden items-center gap-2 rounded-full border border-[#ead9dc] bg-white/70 px-4 py-2.5 text-sm font-semibold text-[#725c67] transition hover:bg-white sm:flex"><Share2 size={16} /> Compartilhar</button>
            <button onClick={() => setAdminOpen(true)} aria-label="Área do aniversariante" className="rounded-full bg-white/80 p-3 text-[#8a6a78] shadow-sm transition hover:bg-white hover:text-[#c87991]"><LockKeyhole size={17} /></button>
          </div>
        </nav>
        <section className="container relative z-10 grid min-h-[510px] items-center gap-8 pb-16 pt-8 md:grid-cols-[1.08fr_.92fr] md:pb-24">
          <div className="fade-up max-w-xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#efd9db] bg-white/75 px-4 py-2 text-xs font-bold uppercase tracking-[.16em] text-[#b47b8c]"><Sparkles size={14} /> Um dia para celebrar</div>
            <h1 className="display text-[clamp(3.2rem,7vw,5.6rem)] font-bold leading-[1.04] tracking-[-.045em] text-[#483541]">Minha Lista de <span className="relative inline-block text-[#d58da3]">Presentes<span className="absolute -bottom-1 left-1 h-2 w-[95%] rounded-full bg-[#f3d8d9]/80" /></span> <span className="inline-block text-[.65em]">🎁</span></h1>
            <p className="mt-6 max-w-md text-lg leading-8 text-[#846f79]">Escolha com carinho, presenteie com alegria! Preparei uma seleção de ideias especiais para deixar esse dia ainda mais inesquecível.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#presentes" className="inline-flex items-center gap-2 rounded-full bg-[#d58da3] px-7 py-4 text-sm font-bold text-white shadow-lg shadow-[#d58da3]/20 transition hover:-translate-y-1 hover:bg-[#c77e96]">Ver lista de presentes <ArrowDown size={17} /></a>
              <button onClick={shareList} className="inline-flex items-center gap-2 rounded-full border border-[#ead9dc] bg-white/80 px-6 py-4 text-sm font-bold text-[#765d69] transition hover:bg-white sm:hidden"><Share2 size={16} /> Compartilhar</button>
            </div>
            <div className="mt-10 flex flex-wrap gap-6 text-sm text-[#9a828d]">
              <span className="flex items-center gap-2"><CalendarDays size={17} className="text-[#d58da3]" /> Uma data especial está chegando</span>
              <span className="flex items-center gap-2"><Heart size={17} className="text-[#d58da3]" /> Feito com carinho</span>
            </div>
          </div>
          <div className="relative mx-auto flex h-[340px] w-full max-w-[440px] items-center justify-center md:h-[430px]">
            <div className="absolute h-[300px] w-[300px] rounded-full bg-[#f5dfe0]/70 blur-[1px] md:h-[370px] md:w-[370px]" />
            <div className="absolute left-[7%] top-[10%] h-14 w-14 rounded-full bg-[#d9e6dc] opacity-80" />
            <div className="absolute bottom-[10%] right-[7%] h-20 w-20 rounded-full bg-[#eadff2] opacity-80" />
            <div className="float relative z-10 flex h-56 w-56 items-center justify-center rounded-[42px] bg-gradient-to-br from-[#f4c6ce] to-[#d98fa7] shadow-[0_28px_70px_rgba(190,120,145,.25)] md:h-64 md:w-64">
              <div className="absolute inset-x-0 top-0 h-full w-10 translate-x-[108px] bg-[#fff0d8]/90 md:translate-x-[124px]" />
              <div className="absolute inset-y-0 left-1/2 w-full -translate-x-1/2 bg-[#fff0d8]/90" />
              <div className="absolute -top-8 left-1/2 z-10 h-16 w-16 -translate-x-1/2 rounded-t-full border-[12px] border-b-0 border-[#b7cdbb]" />
              <div className="absolute -top-8 left-[37%] z-10 h-16 w-16 -translate-x-1/2 rounded-t-full border-[12px] border-b-0 border-[#b7cdbb]" />
              <GiftIcon className="relative z-10 text-[#fffaf5]" size={70} strokeWidth={1.2} />
            </div>
            <div className="absolute right-[3%] top-[15%] rotate-12 rounded-2xl bg-white p-4 text-[#d58da3] shadow-lg"><Sparkles size={25} /></div>
            <div className="absolute bottom-[12%] left-[4%] -rotate-12 rounded-2xl bg-white p-4 text-[#b6c8b7] shadow-lg"><Heart size={24} fill="currentColor" /></div>
            <span className="absolute left-[17%] top-[23%] text-3xl">✦</span><span className="absolute bottom-[23%] right-[15%] text-2xl text-[#d7b6c7]">✧</span>
          </div>
        </section>
      </header>

      <main>
        <section className="container relative z-10 -mt-3 grid gap-3 sm:grid-cols-3">
          <div className="soft-shadow rounded-3xl border border-white bg-white/90 p-5"><div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f9e9eb] text-[#cc8da0]"><GiftIcon size={19} /></div><p className="text-2xl font-bold text-[#51404a]">{gifts.length}</p><p className="mt-1 text-sm text-[#9a828d]">ideias de presente</p></div>
          <div className="soft-shadow rounded-3xl border border-white bg-white/90 p-5"><div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#edf3ed] text-[#91ad98]"><Heart size={19} /></div><p className="text-2xl font-bold text-[#51404a]">{availableCount}</p><p className="mt-1 text-sm text-[#9a828d]">ainda disponíveis</p></div>
          <div className="soft-shadow rounded-3xl border border-white bg-white/90 p-5"><div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f2edf7] text-[#aa96c1]"><PartyPopper size={19} /></div><p className="text-2xl font-bold text-[#51404a]">{reservedCount}</p><p className="mt-1 text-sm text-[#9a828d]">já escolhidos</p></div>
        </section>

        <section id="presentes" className="container scroll-mt-8 py-24">
          <div className="mx-auto mb-10 max-w-xl text-center">
            <span className="text-xs font-bold uppercase tracking-[.2em] text-[#c68a9b]">Com carinho, para você</span>
            <h2 className="display mt-3 text-4xl font-bold text-[#493742] sm:text-5xl">Escolha seu presente</h2>
            <p className="mt-4 leading-7 text-[#8d7882]">Cada escolha faz parte dessa comemoração. Encontre algo que combine com você e participe desse momento especial.</p>
          </div>
          <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {['Todas', ...categories].map(item => <button key={item} onClick={() => setCategory(item)} className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold transition ${category === item ? 'bg-[#d58da3] text-white shadow-md shadow-[#d58da3]/20' : 'bg-white text-[#8c7480] ring-1 ring-[#f0e2e3] hover:bg-[#fff0f1]'}`}>{item}</button>)}
            </div>
            <label className="flex items-center gap-2 rounded-full border border-[#f0e2e3] bg-white px-4 py-3 text-[#b29aa4] lg:w-64"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar presente..." className="w-full bg-transparent text-sm text-[#574550] outline-none placeholder:text-[#b9a8af]" /></label>
          </div>

          {!isSupabaseConfigured && <div className="mb-7 rounded-2xl border border-[#f0d7b5] bg-[#fff8e9] p-4 text-sm leading-6 text-[#8a6c42]">O banco de dados ainda não foi conectado. Configure as variáveis do Supabase para carregar a lista real e habilitar reservas.</div>}
          {loading ? <div className="py-16 text-center text-[#9a828d]"><RefreshCw className="mx-auto mb-3 animate-spin" />Carregando presentes...</div> :
            filteredGifts.length === 0 ? <div className="rounded-[28px] border border-dashed border-[#e9d5dc] bg-white/70 px-6 py-16 text-center"><div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-[#f9e9eb] text-[#d58da3]"><GiftIcon size={28} /></div><h3 className="display text-2xl font-bold text-[#594551]">{gifts.length === 0 ? 'A lista está sendo preparada' : 'Nenhum presente encontrado'}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#9a828d]">{gifts.length === 0 ? 'Em breve, novas ideias de presentes aparecerão por aqui. Volte mais tarde!' : 'Tente mudar a categoria ou o termo da busca.'}</p></div> :
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredGifts.map(gift => {
                const Icon = categoryIcons[gift.category] ?? GiftIcon
                const available = gift.status === 'available'
                return <article key={gift.id} className="gift-card overflow-hidden rounded-[26px] border border-[#f0e4e5] bg-white">
                  <div className="relative flex h-52 items-center justify-center overflow-hidden bg-gradient-to-br from-[#f9e9e9] via-[#f9f1ec] to-[#eeeaf4]">
                    {gift.image_url ? <img src={gift.image_url} alt={gift.title} className="h-full w-full object-cover" /> : <div className="flex h-24 w-24 items-center justify-center rounded-[28px] bg-white/80 text-[#c58da0] shadow-sm"><Icon size={42} strokeWidth={1.3} /></div>}
                    <span className={`absolute left-4 top-4 rounded-full px-3 py-1.5 text-xs font-bold ${available ? 'bg-[#e7f1e8] text-[#688a70]' : gift.status === 'reserved' ? 'bg-[#f8e8ed] text-[#b36f86]' : 'bg-[#eeeaf4] text-[#8876a3]'}`}>{statusText[gift.status]}</span>
                  </div>
                  <div className="p-5">
                    <div className="mb-2 flex items-center justify-between gap-3"><span className="text-[11px] font-bold uppercase tracking-[.13em] text-[#bd8a9a]">{gift.category}</span>{gift.price != null && <span className="text-sm font-bold text-[#68525f]">{gift.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>}</div>
                    <h3 className="display text-xl font-bold text-[#51404a]">{gift.title}</h3>
                    {gift.description && <p className="mt-2 min-h-10 text-sm leading-6 text-[#95818a]">{gift.description}</p>}
                    <div className="mt-5 flex items-center gap-2">
                      <button disabled={!available || !isSupabaseConfigured} onClick={() => setSelectedGift(gift)} className={`flex-1 rounded-full px-4 py-3 text-sm font-bold transition ${available && isSupabaseConfigured ? 'bg-[#d58da3] text-white hover:bg-[#c47b93]' : 'cursor-not-allowed bg-[#f3edef] text-[#ae9ca4]'}`}>{available ? 'Quero presentear!' : gift.status === 'reserved' ? 'Já escolhido' : 'Já comprado'}</button>
                      {gift.purchase_url && <a href={gift.purchase_url} target="_blank" rel="noreferrer" aria-label="Ver onde comprar" className="rounded-full border border-[#eedfe2] p-3 text-[#a98291] hover:bg-[#fff4f4]"><ShoppingBag size={17} /></a>}
                    </div>
                  </div>
                </article>
              })}
            </div>
          }
        </section>

        <section className="container pb-24">
          <div className="relative overflow-hidden rounded-[34px] bg-gradient-to-br from-[#f5e3e5] via-[#f8eee8] to-[#e9e6f1] px-7 py-12 text-center sm:px-16 sm:py-16">
            <span className="absolute left-8 top-8 text-3xl text-white/80">✦</span><span className="absolute bottom-8 right-10 text-4xl text-white/80">✧</span>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/80 text-[#d18ca1]"><Heart size={26} fill="currentColor" /></div>
            <h2 className="display mt-5 text-3xl font-bold text-[#58434f] sm:text-4xl">O melhor presente é ter você por perto!</h2>
            <p className="mx-auto mt-4 max-w-xl leading-7 text-[#8c737f]">Sua presença, seu carinho e sua alegria tornam essa comemoração ainda mais especial. Obrigado por fazer parte desse momento!</p>
            <button onClick={shareList} className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-bold text-[#a66f83] shadow-sm transition hover:-translate-y-1"><Share2 size={17} /> Compartilhar lista</button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#f0e4e5] bg-white/70 py-8"><div className="container flex flex-col items-center justify-between gap-3 text-center text-sm text-[#a28e97] sm:flex-row sm:text-left"><span>Feito com <Heart className="inline text-[#d58da3]" size={14} fill="currentColor" /> e carinho</span><span>Um presente escolhido com amor faz toda a diferença ✨</span><button onClick={() => setAdminOpen(true)} className="text-xs text-[#b49aa5] underline underline-offset-4">Área do aniversariante</button></div></footer>

      {selectedGift && modal(<>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f9e9eb] text-[#d18ca1]"><GiftIcon size={24} /></div>
        <h3 className="display text-2xl font-bold text-[#51404a]">Que escolha especial!</h3>
        <p className="mt-2 text-sm leading-6 text-[#927d87]">Você está escolhendo <strong className="text-[#6a5360]">{selectedGift.title}</strong>. Conte seu nome para registrarmos a reserva.</p>
        <form onSubmit={reserveGift} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold text-[#705966]">Seu nome<input required minLength={2} maxLength={80} value={guestName} onChange={e => setGuestName(e.target.value)} placeholder="Como podemos te chamar?" className="mt-2 w-full rounded-2xl border border-[#eadde0] bg-[#fffaf9] px-4 py-3 text-sm" /></label>
          <p className="text-xs leading-5 text-[#a28e97]">Seu nome será guardado apenas para organização do aniversariante e não ficará visível para outros convidados.</p>
          <button disabled={guestBusy || !isSupabaseConfigured} className="w-full rounded-full bg-[#d58da3] py-3.5 text-sm font-bold text-white transition hover:bg-[#c47b93] disabled:opacity-60">{guestBusy ? 'Registrando...' : 'Confirmar minha escolha'}</button>
        </form>
      </>, () => setSelectedGift(null))}

      {adminOpen && modal(<>
        {!isAdmin ? <>
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f1edf7] text-[#9d8bb7]"><LockKeyhole size={23} /></div>
          <h3 className="display text-2xl font-bold text-[#51404a]">Área do aniversariante</h3>
          <p className="mt-2 text-sm leading-6 text-[#927d87]">Entre com sua conta administrativa para gerenciar a lista e as reservas.</p>
          {!isSupabaseConfigured && <p className="mt-4 rounded-xl bg-[#fff4e4] p-3 text-xs leading-5 text-[#987647]">Configure o Supabase para habilitar o acesso administrativo.</p>}
          <form onSubmit={signIn} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold text-[#705966]">E-mail<input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" className="mt-2 w-full rounded-2xl border border-[#eadde0] bg-[#fffaf9] px-4 py-3 text-sm" /></label>
            <label className="block text-sm font-semibold text-[#705966]">Senha<input required type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Sua senha" className="mt-2 w-full rounded-2xl border border-[#eadde0] bg-[#fffaf9] px-4 py-3 text-sm" /></label>
            <button disabled={adminBusy || !isSupabaseConfigured} className="w-full rounded-full bg-[#8e7da8] py-3.5 text-sm font-bold text-white hover:bg-[#7b6a96] disabled:opacity-60">{adminBusy ? 'Entrando...' : 'Entrar no painel'}</button>
          </form>
        </> : <>
          <div className="flex items-center justify-between pr-9"><div><span className="text-xs font-bold uppercase tracking-[.16em] text-[#b58ba0]">Painel privado</span><h3 className="display mt-1 text-2xl font-bold text-[#51404a]">Gerenciar lista</h3></div><button onClick={signOut} className="flex items-center gap-1 text-xs font-semibold text-[#a58c98]"><LogOut size={14} /> Sair</button></div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-center"><div className="rounded-2xl bg-[#f8eef0] p-3"><b className="text-xl text-[#b87990]">{gifts.length}</b><p className="text-[11px] text-[#967f89]">Presentes</p></div><div className="rounded-2xl bg-[#edf3ed] p-3"><b className="text-xl text-[#78977e]">{availableCount}</b><p className="text-[11px] text-[#967f89]">Disponíveis</p></div><div className="rounded-2xl bg-[#f0edf6] p-3"><b className="text-xl text-[#9380ae]">{reservedCount}</b><p className="text-[11px] text-[#967f89]">Reservados</p></div></div>
          <button onClick={() => setEditing('new')} className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#8e7da8] py-3 text-sm font-bold text-white hover:bg-[#7b6a96]"><Plus size={17} /> Adicionar presente</button>
          <div className="mt-6"><h4 className="mb-3 text-sm font-bold text-[#68525f]">Presentes e reservas</h4><div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {gifts.map(gift => <div key={gift.id} className="rounded-2xl border border-[#f0e4e5] p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-bold text-[#5d4854]">{gift.title}</p><p className="mt-1 text-xs text-[#a18b95]">{statusText[gift.status]}</p>{reservations.find(r => r.gift_id === gift.id) && <p className="mt-1 text-xs text-[#8e7180]">Convidado: {reservations.find(r => r.gift_id === gift.id)?.guest_name}</p>}</div><div className="flex shrink-0 gap-1"><button onClick={() => setEditing(gift)} title="Editar" className="rounded-lg bg-[#f8f1f3] p-2 text-[#a77d8e]"><Pencil size={14} /></button><button onClick={() => void deleteGift(gift)} title="Excluir" className="rounded-lg bg-[#f8f1f3] p-2 text-[#b47e87]"><Trash2 size={14} /></button></div></div>
              {gift.status === 'reserved' && <div className="mt-3 flex gap-2"><button onClick={() => void markPurchased(gift.id)} className="flex-1 rounded-full bg-[#eaf2e9] py-2 text-xs font-bold text-[#66876c]"><Check className="mr-1 inline" size={13} /> Marcar comprado</button><button onClick={() => void releaseGift(gift.id)} className="flex-1 rounded-full bg-[#f9ecef] py-2 text-xs font-bold text-[#b16e83]">Cancelar reserva</button></div>}
            </div>)}
            {gifts.length === 0 && <p className="py-5 text-center text-sm text-[#a18b95]">Nenhum presente cadastrado ainda.</p>}
          </div></div>
        </>}
      </>, () => setAdminOpen(false))}

      {editing && adminOpen && isAdmin && modal(<>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f1edf7] text-[#9d8bb7]"><GiftIcon size={23} /></div>
        <h3 className="display text-2xl font-bold text-[#51404a]">{editing === 'new' ? 'Novo presente' : 'Editar presente'}</h3>
        <form onSubmit={saveGift} className="mt-5 space-y-3">
          <label className="block text-sm font-semibold text-[#705966]">Nome *<input required name="title" minLength={2} maxLength={100} defaultValue={editing === 'new' ? '' : editing.title} className="mt-1.5 w-full rounded-xl border border-[#eadde0] bg-[#fffaf9] px-3 py-2.5 text-sm" /></label>
          <label className="block text-sm font-semibold text-[#705966]">Descrição<textarea name="description" rows={2} defaultValue={editing === 'new' ? '' : editing.description ?? ''} className="mt-1.5 w-full rounded-xl border border-[#eadde0] bg-[#fffaf9] px-3 py-2.5 text-sm" /></label>
          <label className="block text-sm font-semibold text-[#705966]">Categoria<select name="category" defaultValue={editing === 'new' ? 'Outros' : editing.category} className="mt-1.5 w-full rounded-xl border border-[#eadde0] bg-[#fffaf9] px-3 py-2.5 text-sm">{categories.map(c => <option key={c}>{c}</option>)}</select></label>
          <label className="block text-sm font-semibold text-[#705966]">Preço estimado (R$)<input name="price" type="number" min="0" step="0.01" defaultValue={editing === 'new' ? '' : editing.price ?? ''} className="mt-1.5 w-full rounded-xl border border-[#eadde0] bg-[#fffaf9] px-3 py-2.5 text-sm" /></label>
          <label className="block text-sm font-semibold text-[#705966]">URL da imagem<input name="image_url" type="url" defaultValue={editing === 'new' ? '' : editing.image_url ?? ''} placeholder="https://..." className="mt-1.5 w-full rounded-xl border border-[#eadde0] bg-[#fffaf9] px-3 py-2.5 text-sm" /></label>
          <label className="block text-sm font-semibold text-[#705966]">Link para comprar<input name="purchase_url" type="url" defaultValue={editing === 'new' ? '' : editing.purchase_url ?? ''} placeholder="https://..." className="mt-1.5 w-full rounded-xl border border-[#eadde0] bg-[#fffaf9] px-3 py-2.5 text-sm" /></label>
          <button className="w-full rounded-full bg-[#8e7da8] py-3.5 text-sm font-bold text-white hover:bg-[#7b6a96]">Salvar presente</button>
        </form>
      </>, () => setEditing(null))}

      {toast && <div role="status" className="fixed bottom-5 left-1/2 z-[70] w-[calc(100%-32px)] max-w-md -translate-x-1/2 rounded-2xl bg-[#574451] px-5 py-4 text-center text-sm font-semibold text-white shadow-xl fade-up">{toast}</div>}
    </div>
  )
}

export default App
