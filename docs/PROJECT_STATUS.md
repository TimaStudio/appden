# The Appden — Estado del proyecto

Actualizado: 2026-12-29

## Estado

Migrado de Supabase a un stack gratuito (detalles en `docs/MIGRACION_FIREBASE.md`):
Firebase Authentication (correo y Google) + Cloud Firestore + Cloudflare R2 (Worker
`appden-storage`). El frontend se despliega en Firebase App Hosting (https://appdenski.tmst.es) al hacer push a `main`.
`npx tsc --noEmit`, `npm run lint` y `npm run build` pasan.

## Migración (2026-11-25)

- Importados del backup del 17-11-2026: 12 usuarios (con sus contraseñas), perfiles,
  grupos, miembros, invitaciones, amistades, publicaciones, deudas, pagos, insignias,
  objetivos, reportes y notificaciones de deudas/amistad.
- Descartados (los archivos de Supabase Storage se perdieron): canciones, letras,
  álbumes, playlists, favoritos, comentarios, avatares, portadas y archivos. La música
  sigue funcionando para subidas nuevas a R2.
- Las notificaciones y la actividad que antes creaban triggers SQL ahora las crea la app.
- Admin de la app: documento `admins/{uid}` en Firestore (se gestiona desde la consola).

## Hecho en esta revisión

- Auth: sin doble login, recuperación de contraseña
  completa, aviso de cuenta pendiente, invitaciones que sobreviven al login, limpieza
  del reproductor al cerrar sesión.
- Grupos: "mis grupos" solo incluye grupos donde eres miembro, selector de grupo en la
  cabecera, invitación por enlace, salir/eliminar, feedback visible.
- Amigos: página unificada (amigos, solicitudes, buscar) e invitar amigos a grupos.
- Música: filas compactas con menú de acciones, álbumes, artistas (miembros),
  reproductor con gestos, color de portada, controles en pantalla de bloqueo,
  arreglo de reproducción en iOS.
- Cuentas: calculadora de reparto (varios pagadores, iguales/partes/exacto/
  consumiciones, propina, redondeo, transferencias mínimas) en
  `src/features/debts/split.ts`; formulario "Me deben / Debo yo".
- Interfaz: rediseño móvil (bottom sheets, tabs, tipografía, inputs de 16 px) y
  escritorio con menú lateral plegable y barra de reproductor.

## 2026-10-29

- Cuentas: el balance se calcula desde la misma lista de deudas (céntimos, por moneda)
  y muestra el neto con cada persona; ficha de deuda desde tu punto de vista.
- Notificaciones rehechas para móvil (por día, deslizar para borrar, abrir recurso).
- Mantener pulsada una canción abre sus detalles; artistas, álbum y "subida por"
  enlazan a sus páginas (ficha de canción, reproductor y menú). Página de artista nueva.
- Animaciones: elevación al pasar el ratón, zoom de portadas, entrada escalonada,
  respuesta táctil y vibración.

## 2026-12-24 · v2.0 (sin publicar)

- Daily Drop, Momentos, corona de El Banco, Moroso Oficial, recordatorios y ruleta. Datos en `group_days`
  (un documento por grupo y día): ver `UPTEN_AUDIT.md`. **Hay que publicar las reglas**: `npm run firebase:rules`.
- Fondo de malla con los colores de la portada, visualizador, ticket del mes en PNG y modo fiesta (`src/features/visuals`).
- Demo sin cuenta en `/demo`, con datos inventados y Firebase cerrado (`src/lib/demo`).

## 2026-12-29 · v3 «Cara A / Cara B»

- Diseño nuevo (`DESIGN.md`), navegación de cinco secciones y un «+» para crear cualquier cosa.
- **Crónicas** (`src/features/chronicles`): colecciones `chronicles` y `chronicle_entries`; fotos en el bucket `covers`,
  bajo `{groupId}/cronicas/`. Se ven como película (`Film.tsx`) y pueden llevar canciones y gastos.
- **¿Cuál es?** (`src/features/game`): cinco rondas al día, iguales para todo el grupo. Resultado en `group_days.games`, una sola vez por persona.
- **Cuentas**: las partes de un mismo gasto se agrupan (`debts.expense`), saldo por persona, saldar de una vez y CSV.
- Subida de hasta 20 canciones a la vez y descarga del archivo original.
- **Retirado** (el código está en el historial y los datos siguen en Firestore): insignias, objetivos, reportes, salud financiera,
  resumen mensual, novedades automáticas, y los recordatorios programados y pagos a plazos, que nunca llegaron a enviarse solos.
- Orden de publicación: `npm run firebase:rules`, `npm run storage:deploy` y después `main`.

## Pendiente

- Probar los avisos en un iPhone real.
- Decidir si la demo pública incluye fragmentos de canciones reales, y cuáles.
- Borrar el proyecto antiguo de Supabase cuando ya no haga falta la copia.
