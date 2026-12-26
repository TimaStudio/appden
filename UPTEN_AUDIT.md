# Auditoría previa a la v2.0

Fecha: 2026-12-24. El encargo habla de "Upten"; en el repositorio la app se llama **The Appden** y ese es el nombre que se usa en la interfaz.

## Stack

React 18, TypeScript estricto, Vite 5, Tailwind 3, Framer Motion, Zustand y React Query. Firebase Auth y Cloud Firestore (plan gratuito), y Cloudflare R2 detrás del Worker `appden-storage` para audio y portadas. Se publica con App Hosting al hacer push a `main`.

## Cómo funcionan hoy las lecturas y escrituras

| Zona | Lecturas | Escrituras |
|---|---|---|
| Lecturas en general | `queryDocs` (siempre al servidor) y `getById`, en `src/lib/firebase/db.ts`. React Query las conserva 5 minutos | |
| Deudas | `debtsService.getDebts` lee todas las deudas del grupo (1 lectura por deuda). Clave de caché `['debts', groupId]`, compartida por Inicio, Cuentas y perfiles | `createDebt` = 1 deuda + avisos. `registerPayment` = 1 lote (pago + deuda) + avisos |
| Canciones | `['songs', groupId, userId]`, 1 lectura por canción | Subida a R2 + 1 documento |
| Actividad del grupo | `group_activity`, la escriben los "me gusta", comentarios y subidas | 1 por acción |
| Perfiles | Caché en memoria de 5 minutos | |
| Notificaciones | Consulta cada 180 s; solicitudes de amistad cada 120 s | 1 por destinatario |

No hay `onSnapshot` en ningún sitio ni sondeos por debajo de 120 s.

## Reproductor

Un único `HTMLAudioElement` en `player.engine.ts`, fuera de React, así que navegar no corta la música. Tres cosas que no se pueden romper:

1. **Pantalla de bloqueo en iOS.** El audio no puede pasar por un `AudioContext`: iOS lo suspende en segundo plano y la música se pararía. Queda descartado `createMediaElementSource`.
2. **Desbloqueo de audio** en el primer toque (`unlockAudio`).
3. **CORS.** El Worker solo acepta los orígenes de `ALLOWED_ORIGINS`. Pedir el audio con `crossOrigin` desde otro origen lo dejaría sin sonar, así que hace falta reintentar sin él.

## Cambio de esquema

Una sola colección nueva y opcional, `group_days`, con un documento por grupo y día (`{groupId}_{AAAA-MM-DD}`):

```
group_id, day, updated_at
drops:     { uid: { title, artist, link, note, song_id, at } }
reactions: { uid: { uidDelDrop: 'crown' | 'fire' | 'skull' } }
spins:     { uid: [ { id, at, mode, players, loser, winner, cents, currency } ] }
```

- **No hay que migrar datos** ni crear índices compuestos.
- Hay que publicar las reglas de `firestore.rules`: `npm run firebase:rules`.
- Las colecciones que ya existen no cambian.

### Coste

| Acción | Coste |
|---|---|
| Inicio, día de hoy | 2 lecturas, sea cual sea el tamaño del grupo |
| Inicio, historial | La primera vez en cada dispositivo, 1 por día cerrado (máximo 32). Después, 2 al día |
| Inicio, nombres y fotos | 1 lectura por persona que no esté ya en la caché de perfiles |
| Volver a Inicio | 0 durante un minuto; después, 2 lecturas |
| Soltar tema, reaccionar, ruleta "quién paga" | 1 escritura (y 1 lectura de las reglas) |
| Ruleta con dinero | 3 o 4 escrituras (deuda, pago si queda saldada, aviso y día) y vuelve a leer las deudas del grupo |
| Corona, moroso, Momentos, ticket | 0: se calculan con lo que ya está cargado |

Las cifras incluyen la lectura que cobran las reglas al comprobar que eres del grupo.

Las deudas que se juegan a doble o nada guardan además `last_spin_id`, para que reintentar una tirada no la aplique dos veces.

### Si las reglas aún no están publicadas

Firestore responde `permission-denied`. `src/services/group-days.service.ts` lo detecta, guarda los datos en `localStorage` y la interfaz avisa de que por ahora solo se ven en ese móvil. Cuando el servidor las acepta, sube el tema de hoy (los votos y tiradas hechos mientras tanto se quedan en el móvil). Para evitarlo, publica las reglas antes que la web.

## Límites conocidos

- El candado del Daily Drop es visual. Los temas de los demás llegan en el mismo documento, y alguien con las herramientas del navegador podría leerlos. Ocultarlos de verdad costaría una lectura por persona.
- La ruleta la resuelve el móvil de quien la gira. Es la misma confianza que ya existe hoy: cualquier miembro puede apuntar una deuda.
