import React from 'react'
import { FlaskConical } from 'lucide-react'
import { DEMO, exitDemo } from '@lib/demo/flag'

/** Always visible in demo mode, so invented debts are never taken for real ones. */
export const DemoBanner: React.FC = () =>
    DEMO ? (
        <div className="mx-auto w-full max-w-3xl px-4 pt-2 md:px-6" role="status">
            <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.08] py-1 pl-4 pr-1 text-sm text-gray-200">
                <FlaskConical className="h-4 w-4 shrink-0 text-gray-300" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">Demo con datos inventados</span>
                <button type="button" onClick={exitDemo} className="btn-ghost !min-h-[2.75rem] !py-0 font-semibold !text-white">
                    Salir
                </button>
            </div>
        </div>
    ) : null
