# ShopIdentifyer frontend

React + TypeScript app for ShopIdentifyer, built with [Vite](https://vite.dev) and
[Cloudscape](https://cloudscape.design) components. It talks to the Flask JSON API in
`identity/__init__.py` (`/api/*`).

## Layout

- `src/pages/` - one component per page. URLs match the old Jinja pages (see `src/App.tsx`).
- `src/components/app-shell.tsx` - top bar, side navigation, breadcrumbs and flash messages.
  Add a breadcrumb entry to `pages` there for each new page.
- `src/components/` - shared pieces: `DataTable` (Cloudscape table with search, sorting and
  paging), form fields, and `RouterLink`/`RouterButton` for links inside the app.
- `src/lib/api.ts` - fetch wrapper. Writes are sent as form data with an
  `X-Requested-With: ShopIdentifyer` header, which Flask requires on every API write.
- `src/help/` - online help. `topics.tsx` holds every help topic, which page shows which topic
  (`pageTopics`) and the order of the User guide page (`chapters`). `InfoLink` is the "Info" link
  that opens the help panel.
- `src/lib/use-fields.ts` - form state. Cloudscape inputs are controlled, so forms keep their
  values here and send them with `toFormData()`.

## Commands

    npm ci           # install dependencies
    npm run dev      # dev server on http://localhost:5173, proxying API calls to ./localserver.py on :8001
    npm run build    # type-check and build into ../identity/spa, which Flask serves
    npm run lint

## Adding a page

1. Add the component under `src/pages/` and a `<Route>` in `src/App.tsx`.
2. Add a breadcrumb entry in `src/components/app-shell.tsx`, and a side-nav link if it needs one.
3. Add the URL to `SPA_ADMIN_PAGES` in `identity/__init__.py` so Flask serves the app there
   (and redirects logged-out visitors to `/`).
4. Add any `/api/...` endpoint it needs to `identity/__init__.py`, decorated with `@api_login_required`.
5. Give it help: add or reuse a topic in `src/help/topics.tsx`, map the URL to it in `pageTopics`,
   add it to a chapter if it's new, and put `info={<InfoLink />}` on the page's `<Header variant="h1">`.
   Keep help in step with the page when you change what the page does.

Links to other pages of the app must use `RouterLink`/`RouterButton` (or pass `useFollow()` as
`onFollow`), so they navigate without reloading the page.
