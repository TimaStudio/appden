import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { PageHeader } from '@components/ui/PageHeader'
import { ROUTES } from '@lib/constants'

interface News {
    title: string
    text: string
    to?: string
    action?: string
}

/** Written by hand, for the group: what they will notice, newest first. */
const RELEASES: Array<{ date: string; title: string; news: News[] }> = [
    {
        date: 'Diciembre de 2026',
        title: 'La casa, de arriba abajo',
        news: [
            { title: 'Crónicas', text: 'Viajes, cenas y noches contados entre todos: textos, fotos, lo que sonaba y lo que costó. Con un botón se ven como una película.', to: ROUTES.CHRONICLES, action: 'Ver crónicas' },
            { title: '¿Cuál es?', text: 'Un juego al día: cinco trozos de canciones vuestras, los mismos para todos, y una clasificación.', to: ROUTES.GAME, action: 'Jugar' },
            { title: 'Cuentas más claras', text: 'Cada gasto aparece una sola vez, con la parte de cada uno dentro. Se puede saldar todo con una persona de golpe y descargar las cuentas en Excel.', to: ROUTES.DEBTS, action: 'Ir a cuentas' },
            { title: 'Reproductor y aspecto nuevos', text: 'Cada canción pinta el reproductor con el color de su portada y el título se mueve con la música. Los temas de antes siguen en tu perfil.', to: ROUTES.PROFILE, action: 'Elegir tema' },
            { title: 'Todo a mano', text: 'El botón + de arriba sirve para subir una canción, apuntar un gasto, empezar una crónica o escribir en el tablón.' },
            { title: 'Lo que se ha ido', text: 'Las insignias, los objetivos, los reportes y los recordatorios programados..' },
        ],
    },
]

const ChangelogPage: React.FC = () => (
    <div className="page-shell animate-fade-in">
        <PageHeader back={ROUTES.PROFILE} title="Novedades" />
        {RELEASES.map((release) => (
            <section key={release.title}>
                <h2 className="section-title">{release.title}</h2>
                <p className="mt-1 text-[15px] text-gray-400">{release.date}</p>
                <ul className="mt-4 border-t border-white/[0.14]">
                    {release.news.map((item) => (
                        <li key={item.title} className="border-b border-white/[0.1] py-4">
                            <h3 className="text-base font-bold text-white">{item.title}</h3>
                            <p className="mt-1 max-w-prose text-[15px] leading-relaxed text-gray-300">{item.text}</p>
                            {item.to ? (
                                <Link to={item.to} className="inline-flex min-h-[2.75rem] items-center gap-1 text-[15px] font-semibold text-white underline-offset-4 hover:underline">
                                    {item.action} <ArrowRight className="h-4 w-4" />
                                </Link>
                            ) : null}
                        </li>
                    ))}
                </ul>
            </section>
        ))}
    </div>
)

export default ChangelogPage
