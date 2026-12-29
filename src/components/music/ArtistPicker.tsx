import React, { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Avatar } from '@components/common/Avatar'
import { normalizeName } from '@features/music/utils/library'
import type { SongArtistCreditDraft } from '@features/music/utils/artistCredits'
import type { GroupMember } from '@/types'

const MAX_ARTISTS = 6

interface ArtistPickerProps {
    members: GroupMember[]
    value: SongArtistCreditDraft[]
    onChange: (credits: SongArtistCreditDraft[]) => void
    disabled?: boolean
}

/** Who plays on a song: one tap for the people of the group, a free name for anybody else. */
export const ArtistPicker: React.FC<ArtistPickerProps> = ({ members, value, onChange, disabled }) => {
    const [name, setName] = useState('')
    const guests = value.filter((credit) => credit.source === 'manual' && credit.artist_name?.trim())
    const isFull = value.length >= MAX_ARTISTS
    // Credits of people who already left the group stay visible, or they could never be removed.
    const gone = value.filter((credit) => credit.source === 'profile' && !members.some((member) => member.user_id === credit.profile_id))

    const toggle = (member: GroupMember) => {
        const on = value.some((credit) => credit.profile_id === member.user_id)
        if (on) onChange(value.filter((credit) => credit.profile_id !== member.user_id))
        else if (!isFull) onChange([...value, { source: 'profile', profile_id: member.user_id, artist_name: member.profile?.display_name ?? '' }])
    }

    const addGuest = () => {
        const clean = name.trim().slice(0, 100)
        if (!clean || isFull) return
        const same = guests.some((credit) => normalizeName(credit.artist_name ?? '') === normalizeName(clean))
        if (!same) onChange([...value, { source: 'manual', profile_id: '', artist_name: clean }])
        setName('')
    }

    return (
        <fieldset disabled={disabled}>
            <legend className="label">Artistas</legend>
            <div className="flex flex-wrap gap-2">
                {members.map((member) => (
                    <button key={member.user_id} type="button" onClick={() => toggle(member)} aria-pressed={value.some((credit) => credit.profile_id === member.user_id)} className="chip !min-h-[2.75rem] !pl-1.5">
                        <Avatar src={member.profile?.avatar_url} name={member.profile?.display_name} size="sm" />
                        {member.profile?.display_name ?? 'Sin nombre'}
                    </button>
                ))}
                {[...gone, ...guests].map((credit) => (
                    <button key={`${credit.profile_id}${credit.artist_name}`} type="button" onClick={() => onChange(value.filter((item) => item !== credit))} data-active="true" className="chip !min-h-[2.75rem]" aria-label={`Quitar a ${credit.artist_name}`}>
                        {credit.artist_name}
                        <X className="h-4 w-4" />
                    </button>
                ))}
            </div>
            {isFull ? (
                <p className="mt-2 text-sm text-gray-400">Seis artistas es el máximo.</p>
            ) : (
                <div className="mt-2 flex gap-2">
                    <input
                        type="text"
                        className="input min-w-0 flex-1"
                        value={name}
                        maxLength={100}
                        placeholder="Alguien de fuera del grupo"
                        aria-label="Nombre de un artista de fuera del grupo"
                        onChange={(event) => setName(event.target.value)}
                        onBlur={addGuest}
                        onKeyDown={(event) => {
                            if (event.key !== 'Enter') return
                            event.preventDefault()
                            addGuest()
                        }}
                    />
                    <button type="button" onClick={addGuest} disabled={!name.trim()} className="btn-icon !h-12 !w-12 shrink-0" aria-label="Añadir artista">
                        <Plus className="h-5 w-5" />
                    </button>
                </div>
            )}
        </fieldset>
    )
}
