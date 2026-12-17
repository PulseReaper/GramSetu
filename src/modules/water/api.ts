import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, withQuery } from '../../lib/api'
import { apiFetchWithOfflineQueue } from '../../lib/offline-queue'
import type { CreateWaterTestForm, WaterListResponse, WaterTestResult } from './types'

export function useWaterSources(villageCode?: string) {
  return useQuery({
    queryKey: ['water', 'sources', { villageCode }],
    queryFn: () => apiFetch<WaterListResponse>(withQuery('/api/water', { villageCode })),
  })
}

export function useCreateWaterTest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateWaterTestForm) => apiFetchWithOfflineQueue<WaterTestResult>(
      '/api/water/tests',
      'POST',
      { ...input },
    ),
    onSuccess: async (result) => {
      if ('queued' in result) return
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['water'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['households'] }),
      ])
    },
  })
}
