import React from 'react'

interface AuthShellProps {
    title: string
    subtitle?: string
    children: React.ReactNode
    footer?: React.ReactNode
}

/** Shared full-height layout for login, register and password recovery: the door of the house and the form. */
export const AuthShell: React.FC<AuthShellProps> = ({ title, subtitle, children, footer }) => (
    <div className="flex min-h-dvh flex-col bg-background md:grid md:grid-cols-2">
        <div className="relative h-[34dvh] shrink-0 overflow-hidden bg-[#a9a79d] md:h-dvh">
            <img src="/brand/puerta.webp" alt="" className="h-full w-full object-cover object-[50%_88%] md:object-bottom" />
            <p className="absolute left-5 top-[calc(env(safe-area-inset-top)+1.25rem)] font-headline text-[clamp(2.25rem,11vw,3rem)] font-extrabold leading-[0.9] text-[#0e0e0e] md:left-10 md:top-10 md:text-7xl">
                The
                <br />
                Appden
            </p>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-7 md:px-8">
            <h1 className="page-title text-balance">{title}</h1>
            {subtitle ? <p className="mt-2 text-[15px] text-gray-400">{subtitle}</p> : null}
            <div className="mt-6">{children}</div>
            {footer ? <div className="mt-7 text-sm text-gray-400">{footer}</div> : null}
        </div>
    </div>
)

/** Password input with a show/hide toggle sized for touch. */
export const PasswordInput = React.forwardRef<
    HTMLInputElement,
    React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }
>(({ invalid, className, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false)
    return (
        <div className="relative">
            <input
                ref={ref}
                type={visible ? 'text' : 'password'}
                className={`input pr-12 ${invalid ? '!border-red-400/60' : ''} ${className ?? ''}`}
                {...props}
            />
            <button
                type="button"
                onClick={() => setVisible((value) => !value)}
                className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-sm text-gray-400"
                aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
                {visible ? (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                        <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                        <line x1="2" x2="22" y1="2" y2="22" />
                    </svg>
                ) : (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                    </svg>
                )}
            </button>
        </div>
    )
})

PasswordInput.displayName = 'PasswordInput'
