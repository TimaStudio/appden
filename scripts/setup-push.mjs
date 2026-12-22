// Creates the Web Push (VAPID) keys and stores them as secrets of the appden-storage
// Worker. Run once: `npm run push:setup`. Changing the keys would force every device
// to turn notifications on again, so existing ones are kept. Nothing is written to disk.
import { execSync } from 'node:child_process'
import { createECDH } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('../r2-worker', import.meta.url))
const wrangler = (args, input) => execSync(`npx wrangler ${args}`, { cwd, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] })

if (wrangler('secret list').includes('VAPID_PRIVATE_KEY')) {
    console.log('Las claves de notificaciones ya existen: no se tocan.')
} else {
    const keys = createECDH('prime256v1')
    keys.generateKeys()
    wrangler('secret put VAPID_PUBLIC_KEY', keys.getPublicKey().toString('base64url'))
    wrangler('secret put VAPID_PRIVATE_KEY', keys.getPrivateKey().toString('base64url'))
    console.log('Claves de notificaciones creadas y guardadas en el Worker.')
}
