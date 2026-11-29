export type GiftStatus = 'available' | 'reserved' | 'purchased'
export type GiftCategory = 'Tecnologia' | 'Moda' | 'Beleza' | 'Livros' | 'Decoração' | 'Experiências' | 'Outros'

export interface Gift {
  id: string
  title: string
  description: string | null
  category: GiftCategory
  price: number | null
  image_url: string | null
  purchase_url: string | null
  status: GiftStatus
  created_at: string
}
export interface Reservation {
  id: string
  gift_id: string
  guest_name: string
  created_at: string
}