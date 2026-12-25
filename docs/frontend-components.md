# Frontend components strategy (Academical)

Academical uses Angular 19, PrimeNG 19 (Aura theme) and Lucide icons. The rule is to keep the code simple: use PrimeNG components directly in the pages and unify the look with the theme tokens, not with wrapper components.

## The catalog is the source of truth

The page **Catálogo de componentes** (`/interface/components`, `src/app/dashboard/staff/shared/components-catalog`) is the source of truth of the interface, the same idea as Core and Events. Its sections are Fundamentos (theme tokens, scales, states), Acciones, Formularios, Datos, Navegación, Superposiciones and Avisos (each a "need → PrimeNG component → what not to use" table, in `catalog-guides.ts`, plus live examples) and Patrones; Recetas (12 screen recipes in `catalog-recipes.ts`), Patrones and Auditoría (obsolete modules and native controls still in the front, read from the verifier baseline). The catalog itself uses only PrimeNG (`npm run check:primeng` and its spec enforce it). Rules:

1. Before building a screen, check the catalog and reuse its pieces.
2. Every new or changed reusable pattern (dialogs, tabs, lists, stacked tables, states, status colors) is added to the catalog **in the same change**, with its states: normal, loading, empty, error, light and dark theme, and phone width.
3. PrimeNG components only. What PrimeNG does not cover is documented in the catalog with the closest composition.
4. Tests and a script enforce it (see below).

## What enforces each rule

| Check | What it prevents |
|---|---|
| `components-catalog.component.spec.ts` | A catalog section disappearing; a theme token that is missing or does not change between light and dark |
| `npm run check:theme` (`scripts/check-theme-tokens.mjs`) | CSS or templates using the old PrimeNG names (`--surface-card`, `--surface-border`, `--text-color-secondary`...) with a hard light fallback, or fixed palettes (`--p-surface-N`, `--p-primary-N`) as backgrounds or text. Old files have a cap in `scripts/theme-tokens-baseline.json` that can only go down; new or touched files must be at zero |
| `npm run check:typography` (`scripts/check-typography.mjs`) | CSS or templates writing their own `font-weight` or `font-size` instead of the tokens. Old files have a cap in `scripts/typography-baseline.json` that can only go down; new or touched files must be at zero |
| `npm run check:primeng` (`scripts/check-primeng.mjs`, tested by `npm run test:check-primeng`) | Native controls or obsolete PrimeNG modules where PrimeNG has the component: `<button>`, `<select>`, `<table>`, `<ul>`, `<ol>`, `<progress>`, `<dialog>`, `<textarea>` without `pTextarea`, `<input>` without `pInputText`, `type="date\|datetime-local\|number\|checkbox\|radio\|file\|..."`, and `calendar`, `dropdown`, `tabview`, `overlaypanel`, `inputswitch`, `sidebar`, `chips`. Old files have a cap per rule in `src/app/dashboard/staff/shared/components-catalog/primeng-baseline.json` (the catalog audit tab reads it) that can only go down (`--fix-baseline` lowers it after a cleanup); new or touched files must be at zero. A line with `primeng-ok: reason` (or the one before it) exempts a justified use. Run it before every front PR and say the result in the PR |
| `npm run check:icons` (`scripts/check-icons.mjs`) | Any `pi pi-...`, `pi-...` or `class="pi"` (PrimeIcons) in a template or component. Icons are Lucide; the cap is zero |
| Component specs with `autoDetectChanges` + `whenStable` | A screen that never settles (for example a value that is a new object on every change detection) |

## Light and dark theme

The theme is decided only by the `app-dark` class on `<html>` (PrimeNG uses `darkModeSelector: '.app-dark'`). Never use `@media (prefers-color-scheme: dark)` in component CSS.

This project only loads the Aura theme from `@primeng/themes`. Its variables are `--p-*`. The PrimeNG 17 names (`--surface-card`, `--surface-border`, `--surface-ground`, `--text-color`, `--text-color-secondary`, `--primary-color`) **do not exist**: `var(--surface-card, #fff)` always falls to the light fallback, so in dark mode a card stays white. The palettes `--p-surface-0..950` and `--p-primary-50..950` are fixed and do not change with the theme either.

| Need | Token |
|---|---|
| Card, panel, dialog background | `--p-content-background` |
| Hover and soft blocks inside a card | `--p-content-hover-background` |
| Border and separators | `--p-content-border-color` |
| Text / muted text | `--p-text-color` / `--p-text-muted-color` |
| Highlighted cell, row or chip | `--p-highlight-background` + `--p-highlight-color` |
| Brand | `--p-primary-color` (text on it: `--p-primary-contrast-color`) |
| States | `p-tag` or `p-message` with a `severity`; if CSS is needed, `--p-green-500`, `--p-orange-500`, `--p-red-500` |

Old screens (bank, attendance) still use chains like `var(--surface-card, var(--p-content-background, #fff))`: they work because they fall into a `--p-*` token, but they are not copied. The failure is the hard fallback.

To check a screen: toggle the theme with `document.documentElement.classList.toggle('app-dark', true|false)` in the browser, read `getComputedStyle(el).backgroundColor` and `.color` of each block in both themes, and look at cards, rows, highlighted cells, tags, messages, dialogs and overlays (`appendTo="body"` panels live outside the card).

## Typography

One definition, in `src/styles.css`, shown live in the catalog (section Escalas) and listed in `src/app/shared/ui/ui-tokens.ts`. It is the scale of the sidebar menu.

| Token | Value | Use |
|---|---|---|
| `--text-title` | 1.75 rem | `h1` and the heading of each screen |
| `--text-card-title` | 1.125 rem | `h2`, `h3`, card and dialog titles |
| `--text-body` | 0.9375 rem | Text, fields, menu items, table rows |
| `--text-small` | 0.8125 rem | Help, errors, tags, table headers, field labels |
| `--text-label` | 0.75 rem | Brand subtitle, minimal notes |
| `--weight-regular` | 400 | All normal text |
| `--weight-strong` | 600 | Active item, button, table header, field label, tag, panel title |
| `--weight-title` | 700 | Page title and brand |

- Font: `--font-sans` = `Segoe UI`, then `Selawik`, `Roboto`, `Helvetica Neue`. Selawik is Microsoft's open version of Segoe UI (SIL OFL 1.1) with almost the same letter widths (measured: +0.2 % at 400 and 700, +1.6 % at 600); it is self-hosted in `public/fonts/selawik/` (weights 400, 600, 700 as woff2, about 14 KB each, license in `OFL.txt`) and declared with `@font-face` in `styles.css`. On Windows the real Segoe UI is used and Selawik is never downloaded; on Mac, Android and Linux Selawik keeps widths so nothing is cut. Do not add another font without approval.
- Sentence case; no all-caps headings.
- PrimeNG fixes 1rem on buttons and fields; `styles.css` brings every `.p-component` and `.p-inputtext` to `--text-body` (15 px) and table headers to `--text-small`, so what you see matches the catalog.
- A screen never writes `font-weight: 650` or `font-size: .82rem`. It uses the tokens (`font-weight: var(--weight-strong)`).
- PrimeNG components take the scale from `InstitutionalPreset` (`typography` in `app.config.ts`): button, tag, card, dialog, panel, tabs, data table and message. Aura's own defaults (button 500, tag 700, card 500 at 1.25 rem) are overridden there, once. Do not restyle them per screen. Every box with text inside (tag, badge, chip, card) keeps room around the text: the tag's padding is `0.375rem 0.75rem`, set once in the preset; never write a tighter padding on a screen.
- Changing a token means editing `styles.css` (and the expected value in `ui-tokens.ts` for weights); the catalog spec fails if they disagree.

## Sizes and spacing

- Spacing: `--space-1..6` (4, 8, 12, 16, 24, 32 px). Text and weights: see Typography below.
- Breakpoints: 640 px (phone), 900 px (tablet), 1200 px (desktop). Phone first.
- Check every screen at **375, 768 and 1440 px, in both themes**, with no horizontal page scroll (`scrollWidth === innerWidth`) and nothing outside its card. A screen with side-by-side columns is also checked **between 900 and 1100 px**, where the columns are narrowest (the side menu is open and the columns have not stacked yet).
- A grid that holds fields declares `grid-template-columns: minmax(0, 1fr)` (cards and field wrappers): with the implicit `auto` column, the one-line label of a `p-select` widens the column past its card and drags every text of the card with it.
- A container separates its children with one `gap`. A form row is `display: flex; flex-wrap: wrap`; never `flex-direction: column` together with a `flex-basis` in `rem` (the basis becomes a height and leaves a huge empty block on phones).
- Phone spacing: below 640 px the page, panels and rows use less padding; the loading skeleton must not be taller than what it replaces.
- Section menus: a vertical list on desktop; below 900 px a single row that slides, so the content is not pushed down.
- Text tables: below 640 px each row is a label/value card (`data-label` on every `td`, `styleClass="dbu-stack"` as the reference). Dense numeric tables keep a horizontal scroll inside their container.

## Sidebar menu

The staff menu is a `p-panelmenu` in a 17 rem column (`p-drawer` below 900 px) rendered by `staff-role-layout`. Two levels at most: group (module) and screen; one group open at a time, the group of the current screen expanded, the active screen highlighted with `--p-highlight-background`. The header (approved mockup `docs/design/menu-usuario-mock`, option B) runs across the whole width and stays in view: brand on the left; on the right `app-theme-menu` (light, dark or as the device; `ThemeService`, key `academical-theme`) and the person, whose `p-menu` has "Cambiar contraseña" and "Cerrar sesión" (only the session of Academical). On a phone the button has just the initials and the name goes inside the menu. Anything sticky at the top of a screen starts at `calc(var(--header-height) + …)`. Loading shows `p-skeleton`; a failure shows a `p-message` with a retry button.

The student uses the same container and sidebar (`staff-role-layout` with `audience="student"`): one group, "Mis trámites", with one item per module the API returns in `GET /students/modules` (`StudentMenuStore`). The card module only shows inside the upload window of the enabled semester (read-only afterwards for who already registered); a module without a screen yet is not listed; there is no "Cambiar contraseña".

The staff entries come from the API (`RoleMenus.php` in the backend, one block per module written once and shown with the `/admin/...` routes to the administrator and with its own routes to the module role). The front never adds entries by hand. `StaffMenuStore` loads the menu once per session and forgets it on sign out. New icons are registered in `lucide-icon.util.ts`.

## Fields

No native `date`, `datetime-local` or `number` inputs: dates and date-times use `p-datepicker` (model is a `Date`, converted with `core/utils/date-input.util.ts`; `[showTime]="true" hourFormat="24"` for the time) and numbers use `p-inputnumber` with `min`, `max` and `suffix`. Switches are `p-toggleswitch`, one size everywhere (40 x 24, handle 16; owner rule 2026-11-29): the preset sets it (`toggleswitch` in `app.config.ts`) and `styles.css` keeps it from shrinking next to long text in a flex row; never size one per screen. A clickable summary tile is a `p-card` with `role="button"`. A module with a general switch is a row in a `p-table` (label/value cards on phones); what belongs to the module is configured per semester in its own screen.

## File previews and pre-submit reviews

- An image the user picks is previewed with `p-image` (`[preview]="true"`: zoom and rotate come with it). A PDF is previewed in a `p-dialog` (`min(94vw, 64rem)`) holding an `<iframe>` with the browser's own viewer plus an "Abrir en otra pestaña" link: PrimeNG has no PDF viewer, and the built-in viewer does not work on iOS, hence the link. The `<iframe>` is the only native element allowed here.
- A review that runs before sending (photo of the student card) shows a `p-message` with the verdict, then one block per group with a `p-tag` ("Todo bien" success / "N por revisar" warn) and a row per criterion with its value; a criterion that is only an estimate says so in its label. Reviews warn, they never block: the only thing that disables the send button is an unmet mandatory confirmation (a `p-checkbox` with its label). Checks run on the device (`core/utils/photo-review.util.ts`, face with MediaPipe in `services/photo-face.service.ts`, model and engine hosted by the app under `/models` and `/mediapipe/wasm`); the server measures again and stores both as a receipt.
- Requirements go in their own `p-card` ("Requisitos de la foto", "Requisitos del DNI") as rows with an icon, in a `div` with `role="list"`, above the card that asks for the file.

## Routes grouped by module

Every module hangs from its own path, public pages included: Bienestar Universitario lives under `/dbu` (`/dbu/citas`, `/dbu/citas/estado`, `/dbu/config`) and the admin copy under `/admin/dbu/...`. Paths are declared once in `src/app/core/constants/app-paths.constants.ts` (`PATHS`) and used by the routes and by the links in templates (`readonly links = ...`), never typed by hand. When a link is renamed, the old one stays as a `redirectTo`.

## Directives with digital signature (`dashboard/staff/directives`)
One module for every staff role at `/directivas` (`PATHS.directives`, `StaffMenuBaseComponent`): who may enter is decided by Core, not by the role. The menu item comes from the API (group "Directivas", only when Core authorizes the person) and the screens ask `GET /api/directives/access`.
- **List** (`directives-list`): `p-selectbutton` filter by state, `p-table` (scrollable, skeleton, empty state that invites to upload the first directive, error with retry); a person Core does not let request sees an info message. The state tag follows the vocabulary (`directive-status.ts`): Borrador = secondary, En firma = info, Devuelta = warn, Firmada = success, Anulada = secondary.
- **Form** (`directive-form`, create and correct a draft): title, quality `p-toggleswitch`, and two required PDF (the directive unsigned, the resolution that approves it; it may come signed). The file picker is a secondary `p-button` that opens a hidden `input type=file` (the PrimeNG basic upload leaves native "No file chosen" text); client checks: PDF and 20 MB, the same limits as the server. Next to the form, the route of signatures asks Core again whenever the office or the quality option changes.
- **Configuración de documentos** (`directive-settings`, admin, `/documentos-de-gestion/configuracion`; `/visibilidad` redirects): `p-tabs` Visibilidad / Oficinas y roles / Sellado del PDF / Hoja de firmas, one save toolbar for all («Valores predeterminados» acts on the open tab; each changed seal scope is one request, saved in order, the first failure stops and keeps the rest pending). «Oficinas y roles» is `directive-route-offices`: each office is a card in three bands (top: drag handle, order, acronym and name cut with an ellipsis, remove; middle: who signs from Core on a hover-background box, red when Core has nobody, a pending note for an unsaved office; foot: role `p-selectbutton` and «Solo calidad» switch). Offices that depend on another one in Core hang under it with an L connector; reorder with `@angular/cdk` drag-drop or Alt + arrows (a principal moves with its children); add through a `p-dialog` with a filtered `p-listbox` of the Core catalog; remove with `p-confirmpopup`. Next to it, «Cómo queda en la hoja» is a `p-timeline` with an origin simulation. Never send the old `role_*` keys with `offices`.
- **Signature sheet and seal** (approved mockup: API repo `docs/design/documentos-config-base`): pieces in `directives/seal/`, shared by the settings and by each document: `app-seal-rules-editor` (rules in order, CDK drag or Alt + arrows, «Todas las demás» fixed at the end, add through a `p-dialog`; folds by the width of its container, 44rem), `app-seal-thumbnails` (drawing of every page with its seal) and `app-document-seal` + `DocumentSealState` («Como el tipo | Ajustar para este documento», summary tags, the confirmation of the page the sheet replaces). The state drives the form (step 4), «Corregir y reenviar» (required before sending) and sends `seal` / `confirm_sheet_page`; a page the browser counted as missing from the PDF is confirmed by itself because nothing is removed, a saved or uncounted PDF always asks. The detail of a draft shows the same confirmation and keeps «Enviar a firma» off until checked. Admin tabs in `directive-settings/seal/`: `SealSettingsStore` (edits per scope: general or a document type, own or inherited; inherited cards are `inert` and dimmed), `app-seal-scope`, rules tab, sheet tab with `app-seal-sheet-preview` (millimetres of the signer in `cqw`, artwork `public/directives/hoja-de-firmas.svg` copied from the signer). Side by side only above 1200 px. The legal text of the seal belongs to the signer and is not shown. Without the API tables the tabs say the database is missing and the document step is hidden.
- **Origin office comes from the profile, it is not a free field** (approved mockup `docs/design/directivas-origen-mock`): with ONE office Core authorizes it is a read-only card (lock + "Por tu perfil", `origin-card`) and the route is already there; with 2 to 4, a `p-selectbutton` of offices (`origin-cards`; the last one used is remembered in `localStorage` `directives.lastOrigin` and preselected); from 5, a searchable `p-select`; correcting a draft shows the card fixed with "No editable" and tells to delete the draft and create a new one to change the office. The route is a toggleable `p-panel` with a summary tag in the header ("4 listas" / "Falta 1"), collapsed from the start on phones (<= 640 px).
- **Route** (`directive-route-steps`): `p-timeline` with one step per office: the person Core has designated today with the written title and resolution, who comes next if a substitute is scheduled, `Omitida` for Quality when it does not apply, and `Falta` + a warning when an office has nobody (the directive cannot be sent). In a `p-tabpanel` or any container that also reads `#content`, declare timeline templates with `pTemplate`.
- **Detail** (`directive-detail`): state, both PDF (opened through the session as a blob in a new tab), SHA-256 of the directive, the route (draft only), the timeline, and the draft actions: correct, delete (confirm dialog) and "Enviar a firma" (enabled only when Core has a person in every office of the route, with a confirmation that says how many offices and that the draft can no longer be corrected; if the server cannot send, for example the signer is not connected, its message is shown above the panels and the draft stays). The timeline shows the notices of the signer with their office, person and reason (`directive-status.ts` has the labels).
- **Detail, after sending**: the route panel becomes the progress of the sent route (`p-timeline`: office, person, written title and a tag Firmó = success, Le toca = info, Espera su turno / Omitida = secondary); the person whose turn it is sees a "Firmar" button in the header (`can_sign` from the server).
- **List, signers** (`directives-list`): a person Core designates to sign sees a `p-selectbutton` "Mis directivas / Por firmar (n)" (only when they also request; a signer who cannot request goes straight to "Por firmar"). The inbox is a `p-table` with the office, the step ("Paso 2 de 4") and a "Firmar" button; empty state "No tienes firmas pendientes".
- **Sign** (`directive-sign`, `/directivas/:id/firmar`, from the approved mockup phase 3): left, the PDF preview in an `iframe` fed by a blob (`p-selectbutton` Directiva / Resolución); right, "Tu firma" (reason of the signature once the session opens, note about using the certificate in the person's own name, warning if the browser is not Edge on Windows, the "Firmar con Firma Perú" button) and "Antes de ti" (who already signed). The server opens the session at the signer; the page loads the Firma Perú script, calls `startSignature` through `FirmaPeruSignerService` and REPORTS how it ended (`started`, `ok_reported`, mandatory `cancelled`/`timeout`/`error` with an increasing `seq`; leaving the page mid-signature reports `cancelled`). Timers run outside the Angular zone. After `ok` it asks the detail every 3 s (up to 10 times) until the directive stops waiting for the person (the signer confirms the signature to the server by webhook); if it does not arrive it says it may take a while and sends to the follow-up.

## Statuses

`STATE_SEVERITY` and `DBU_STATUS_VIEW` (`src/app/shared/ui/ui-tokens.ts`) map each state to its `p-tag` severity: ok = success, info, pending = warn, failed = danger, neutral = secondary. The same state has the same color everywhere (a cancelled appointment is neutral, a no-show is failed).

## Checklist before finishing a screen

Labels tied to their field, `aria-label` on icon-only buttons, logical focus order, contrast in light and dark, 375 / 768 / 1440 px without overflow, actions reachable by keyboard, dialogs closing with Esc, the three states (loading, empty, error), a spec that renders the screen and settles, and the catalog updated.

## Icons

All icons are **Lucide**; PrimeIcons (`pi pi-...`) are not used.

| Where | How |
|---|---|
| Anywhere in a template | `<app-lucide-icon name="search" [size]="16" />`; inside text use `size="1em"` so it follows the font size |
| Inside a `p-button` or `p-tag` | `<ng-template #icon><app-lucide-icon name="plus" [size]="16" /></ng-template>` as a child (not `icon="pi ..."`) |
| Where PrimeNG only takes an icon class (`icon` of a message, `chooseIcon` of a file upload, a `MenuItem`...) | `[icon]="'check' | lucideClass"` in a template or `icon: lucideClass('pencil')` in TypeScript; it paints the Lucide icon with a mask in `currentColor` |
| A spinner | `<app-lucide-icon name="loader-circle" class="lucide-spin" />` |

A name that is not in the registry of `src/app/core/utils/lucide-icon.util.ts` falls back to a circle: add the icon there (import `LucideXxx` and one line in `LUCIDE_ICONS`) in the same change. Names follow Lucide's (`circle-check`, `triangle-alert`, `file-text`).

## Proyectos de investigación (inscripción y firma)

Módulo en `dashboard/staff/research-projects`, servicio `services/research-projects.service.ts`. Tres pantallas:

- **Libro** (`/degrees-titles/research-projects`, permiso `research_projects.manage`: hoy solo el administrador): `p-table size="small"` que pasa a tarjetas por el ancho de su panel (`container: book / inline-size` + `@container`, no por el ancho de la ventana), búsqueda local, `p-selectbutton` de jefatura y `p-select` de estado. Avisos fijos (`p-message`) con lo que espera a la oficina: devueltas y firmadas sin adjuntar.
- **Numeración** (`app-research-project-numbering`, ventana del libro, permiso `research_projects.numbering`): último numeral y folio de cada jefatura, que guarda el SGD. Dos pasos en el mismo `p-dialog` (editar y confirmar), la próxima inscripción se calcula mientras se escribe, los cambios anteriores van en un `p-panel` plegado. Un 409 vuelve a leer los números antes de seguir. El libro avisa si falta iniciar alguno.
- **Recepción** (`app-research-project-reception`, sección 1 del formulario): ruta vertical del expediente en el SGD; cada paso dice «Oficina» o «Persona asignada». Hasta 4 pasos se ven todos; desde 5 se pliegan los del medio. Debajo, un `p-message` dice dónde se anexará el PDF firmado o quién falta recibir, con «Comprobar de nuevo». Sin recepción no se abren las secciones siguientes, y el API responde 409 `expediente_not_received`. La bandeja de firma solo informa el destino. Maqueta: `docs/design/proyectos-investigacion-mock/destino-anexo.html` (rama `docs/propuesta-destino-anexo`).
- **Archivos del expediente:** «Archivos» muestra solo el último documento y se ve al costado (`app-research-project-file`); «Ver todos (n)» abre `app-research-project-documents` (lista por quién los agregó y visor). El visor es `app-pdf-viewer` (`core/components/pdf-viewer`, PDF.js, igual al del SGD): `tools="all"` para archivos subidos y `tools="basic"` para documentos que arma el sistema (solo tamaño, y páginas si hay más de una). Con el ratón, la mano mueve la página al arrastrarla (`appDragScroll`) y Ctrl + rueda cambia el tamaño sin mover el punto que está bajo el ratón (`appWheelZoom`). Si el archivo no se puede ver, se dice por qué. Úsalo en vez de un `<iframe>`. Maqueta: `docs/design/proyectos-investigacion-mock/visor-expediente.html` (rama `docs/propuesta-visor-expediente`).
- **Informe** (`app-research-project-report`, sección 4 del formulario): número y sigla. La sigla se escribe al elegir al docente con el año del expediente, la institución y las iniciales que Core le asignó para documentos (`POST report-acronym`). «Agregar la oficina a la sigla» ofrece su oficina, las que encabeza («Encargo vigente») y cualquier otra. Siempre se puede corregir, porque manda el informe: hay docentes que firman con menos iniciales que las de Core. La de un borrador guardado no se toca. Maqueta: `docs/design/proyectos-investigacion-mock/sigla-informe.html`.
- **En vivo** (`liveRefresh` y `app-live-status`): el libro escucha `research-projects`; una inscripción abierta, `research-projects.{id}`; la bandeja, `research-project-signing.{jefatura}`. El aviso `.changed` solo lleva el número interno: la pantalla vuelve a leer sin esqueleto. Reglas: nunca se pisa lo que la persona escribe (el formulario avisa y ofrece «Ver sus cambios»; la numeración solo reemplaza el libro cuyos números cambiaron) y nunca se toca una firma en curso (la bandeja se lee al terminar).
- **Inscripción** (`.../nueva` y `.../:id`): tarjetas numeradas (`p-card`), expediente consultado al SGD, estudiante propuesto por el API (uno: se elige solo; varios: `p-listbox`; ninguno: `p-autocomplete`), docentes con `p-autocomplete` y `[forceSelection]` (solo cuenta una persona elegida, nunca el texto escrito), vista previa con el PDF real que arma el servidor (`POST .../preview`, pedido cuando la oficina deja de escribir; el número dice «S/N» y una raya marca lo que falta y lo demás que se asigna al firmar). «Enviar a firma» pide confirmación (`p-confirmdialog`). Enviada, la pantalla solo muestra cómo va.
- **Inscripciones por firmar** (`/proyectos-de-investigacion/firmas`, cualquier rol; el API decide con el Core quién firma y el menú solo se lo muestra a esa persona): PDF en `<iframe>` con el archivo pedido como `blob`, tarjeta «Tu firma», devolución con observación en `p-dialog`. Reutiliza `FirmaPeruSignerService`. Al cancelar, agotarse el tiempo o fallar el firmador se avisa siempre al servidor (`cancel`), que devuelve los números al libro salvo que la firma sí se haya hecho. La confirmación tras firmar son pocas consultas acotadas, con temporizadores fuera de la zona de Angular; no es una consulta periódica.

Estados con el mismo color en las tres pantallas (`research-project-status.ts`): Borrador = secondary, En firma = info, Devuelta = danger, Por adjuntar = warn, Firmada = success.
