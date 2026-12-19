This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Project Architecture & Layering

Follow this strict separation of concerns when adding or modifying features:

- **`src/types/` (`@/types`)**: All API payloads, responses, and domain interfaces/types (`src/types/api.ts` for `ApiResponse<T>`, `ApiErrorObject`, `PaginationMeta`). Re-export from `src/types/index.ts`.
- **`src/services/`**: Pure async API call functions only (using `fetch` or `XMLHttpRequest`). Do **not** define or re-export domain `interface`/`type`s in `src/services/`; import them from `@/types`.
- **`src/lib/query-keys.ts` & `src/lib/query-client.ts`**: Centralized `queryKeys` factory and shared `queryClient` (handles `UnauthorizedError` globally via `QueryCache`/`MutationCache` and syncs React Native `AppState` focus).
- **`src/queries/` (`@/queries`)**: Domain TanStack Query hooks (`useQuery`, `useInfiniteQuery`) that read `accessToken` from `useAuth()` and reference `queryKeys`. Re-export from `src/queries/index.ts`.
- **`src/mutations/` (`@/mutations`)**: Domain TanStack Query mutation hooks (`useMutation`) that encapsulate `accessToken`, media uploads, and `queryClient.invalidateQueries` / `setQueryData`. Re-export from `src/mutations/index.ts`.
- **`src/stores/` (`@/stores`)**: **Zustand** stores for client-side UI/draft state only (`useOrderDraftStore`, `useAppUiStore`). Do **not** duplicate server state in Zustand.
- **`src/schemas/` (`@/schemas`)**: **Zod** validation schemas and inferred `*FormValues` types. Re-export from `src/schemas/index.ts`.
- **`src/contexts/auth-context.tsx`**: Auth session/user hydration (`expo-secure-store`) and `signOut` (clears `queryClient` and `useOrderDraftStore`).
- **`src/constants/theme.ts` (`AppColors`)**: Single source of truth for all system colors (`brandBlue`, `screenBg`, `cardBg`, `textDark`, `textMuted`, `danger`, `success`, `warning`, etc.). Never hardcode hex color constants (e.g., `const BRAND_BLUE = '#0068B7'`) in screens or components.
- **`src/constants/status.ts`**: Centralized status, badge, source, and type metadata (`SALE_ORDER_STATUS_MAP`, `RETURN_ORDER_STATUS_MAP`, `RETURN_REQUEST_STATUS_MAP`, `TASK_STATUS_MAP`, `getStopBadgeColors`, etc.) backed by `AppColors`. Do **not** scatter status/badge maps across individual screens or modals.
- **`src/utils/format.ts` & `src/utils/helpers.ts`**: Centralized display formatters (`formatVnd`, `formatDateTime`, `formatShortDateTime`, `formatDateVi`, `formatShortDate`, `formatYmd`, `formatHHMM`, `formatElapsed`, `formatDistance`, `formatFileSize`, `formatNotificationTime`) and pure data/conversion helpers (`toIsoDate`, `normalizeNote`, `resolvePersonName`, `getDistanceMeters`). Always reuse or add shared helpers here instead of defining local duplicates inside screens.
- **`src/app/` & `src/components/`**: Organize screens inside `src/app/` using **Expo Router Route Groups** by module (`(tabs)/`, `(account)/`, `(customers)/`, `(notifications)/`, `(orders)/`, `(return-orders)/`, `(return-requests)/`, `(routes)/`, `(tasks)/`) and register every screen in `src/app/_layout.tsx` with its `(group)/screen` name. Screens and UI modals should consume `@/queries`, `@/mutations`, `@/stores`, `@/schemas`, `@/types`, `@/constants/theme`, `@/constants/status`, and `@/utils/*` rather than calling `src/services/` or `useQuery`/`useMutation` directly.

## Forms, Validation & React Compiler Rules

- Use **React Hook Form** (`useForm`, `Controller`, `useWatch`) with **Zod** (`zodResolver`) for forms.
- `experiments.reactCompiler` is enabled in `app.json`:
  - Always use `useWatch({ control, name })` instead of `watch()` from `useForm`.
  - Wrap `handleSubmit` for React Native event handlers: `onPress={() => void handleSubmit(onSubmit)()}`.
  - Avoid synchronous `setState` inside `useEffect` bodies (`react-hooks/set-state-in-effect`).

## Checklist When Adding a New Feature

1. Define types in `src/types/<domain>.ts` and export from `src/types/index.ts`.
2. Add API functions in `src/services/<domain>.ts`.
3. Add query keys in `src/lib/query-keys.ts`.
4. Add query/mutation hooks in `src/queries/<domain>.ts` and `src/mutations/<domain>.ts` (export from `index.ts`).
5. Add Zod schemas in `src/schemas/<domain>.ts` if the feature includes forms.
6. Add any new shared colors to `AppColors` in `src/constants/theme.ts`, status/badge configs to `src/constants/status.ts`, and reusable formatters/converters to `src/utils/format.ts` or `src/utils/helpers.ts`.
7. Implement the screen inside the appropriate `src/app/(<module>)/` route group (and register it in `src/app/_layout.tsx`) or modal in `src/components/`, using the hooks, schemas, and shared constants/utils above.
8. Run `npx tsc --noEmit` and `npx expo lint` with zero errors/warnings before finishing.
