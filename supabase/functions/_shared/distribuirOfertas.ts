import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

export async function distribuirOfertasAposPagamento(admin: SupabaseClient, viagemId: string, motivo: 'pagamento_simulado') {
  const { data, error } = await admin.rpc('confirmar_pagamento_reserva', { p_viagem_id: viagemId, p_motivo: motivo })
  if (error) throw new Error(error.message)
  return data as { ofertas: number; status: string }
}
