import { supabase } from '@/lib/supabase'
import type { VinculoMotoristaVeiculo } from '@/types'

const COLUNAS = 'id,empresa_id,motorista_id,veiculo_id,created_at'

function daLinha(linha: Record<string, unknown>): VinculoMotoristaVeiculo {
  return {
    id: String(linha.id),
    empresa_id: String(linha.empresa_id),
    motorista_id: String(linha.motorista_id),
    veiculo_id: String(linha.veiculo_id),
    created_at: String(linha.created_at),
  }
}

export async function listarVinculosMotoristaNuvem(
  empresaId?: string,
): Promise<VinculoMotoristaVeiculo[]> {
  const db = supabase
  if (!db) return []
  let consulta = db.from('driver_vehicles').select(COLUNAS).order('created_at', { ascending: false })
  if (empresaId) consulta = consulta.eq('empresa_id', empresaId)
  const { data, error } = await consulta.limit(2000)
  if (error || !data) {
    if (error && !/driver_vehicles|relation|does not exist/i.test(error.message)) {
      console.warn('Falha ao listar vínculos motorista-veículo', error.message)
    }
    return []
  }
  return data.map((linha) => daLinha(linha as Record<string, unknown>))
}

export async function gravarVinculoMotoristaNuvem(
  vinculo: VinculoMotoristaVeiculo,
): Promise<void> {
  const db = supabase
  if (!db) return
  const { error } = await db.from('driver_vehicles').upsert(
    {
      id: vinculo.id,
      empresa_id: vinculo.empresa_id,
      motorista_id: vinculo.motorista_id,
      veiculo_id: vinculo.veiculo_id,
      created_at: vinculo.created_at,
    },
    { onConflict: 'id' },
  )
  if (error && !/driver_vehicles|relation|does not exist/i.test(error.message)) {
    throw new Error(error.message)
  }
}

export async function apagarVinculoMotoristaNuvem(id: string): Promise<void> {
  const db = supabase
  if (!db || !id) return
  const { error } = await db.from('driver_vehicles').delete().eq('id', id)
  if (error && !/driver_vehicles|relation|does not exist/i.test(error.message)) {
    throw new Error(error.message)
  }
}
