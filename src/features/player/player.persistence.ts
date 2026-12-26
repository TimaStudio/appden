import { deviceStorage, storageNamespace } from '@lib/demo/flag'
import type {
    ContinueListeningSnapshot,
    PlaybackHistoryItem,
    PlayerSong,
    QueueState,
} from '@features/player/player.types'

const STORAGE_KEYS = {
    queue: `${storageNamespace}:player:queue`,
    history: `${storageNamespace}:player:history`,
    snapshot: `${storageNamespace}:player:snapshot`,
} as const

const MAX_HISTORY = 200

export const playerPersistence = {
    saveQueue(queueState: QueueState): void {
        write(STORAGE_KEYS.queue, queueState)
    },

    loadQueue(): QueueState | null {
        return read<QueueState>(STORAGE_KEYS.queue)
    },

    saveHistory(history: PlaybackHistoryItem[]): void {
        const sliced = history.slice(0, MAX_HISTORY)
        write(STORAGE_KEYS.history, sliced)
    },

    loadHistory(): PlaybackHistoryItem[] {
        return read<PlaybackHistoryItem[]>(STORAGE_KEYS.history) ?? []
    },

    saveSnapshot(snapshot: ContinueListeningSnapshot): void {
        write(STORAGE_KEYS.snapshot, snapshot)
    },

    loadSnapshot(): ContinueListeningSnapshot | null {
        return read<ContinueListeningSnapshot>(STORAGE_KEYS.snapshot)
    },

    clearSnapshot(): void {
        remove(STORAGE_KEYS.snapshot)
    },

    async persistHistoryRemote(
        _userId: string,
        _song: PlayerSong,
        _playedAt: string
    ): Promise<void> {
        // Playback history stays local until a real backend endpoint is needed.
    },
}

function write<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return
    try {
        deviceStorage().setItem(key, JSON.stringify(value))
    } catch {
        // Ignore quota/storage restrictions.
    }
}

function read<T>(key: string): T | null {
    if (typeof window === 'undefined') return null
    try {
        const raw = deviceStorage().getItem(key)
        if (!raw) return null
        return JSON.parse(raw) as T
    } catch {
        return null
    }
}

function remove(key: string): void {
    if (typeof window === 'undefined') return
    try {
        deviceStorage().removeItem(key)
    } catch {
        // Ignore.
    }
}
