# BookSwap

## English overview

BookSwap helps people catalogue physical books, discover books in their friends' libraries, and manage borrowing and returns. It is an independent full-stack project in active development, not a production-ready public service.

**Stack:** Next.js, NestJS, TypeScript, PostgreSQL, Prisma, pnpm workspaces and Turborepo.

### Engineering highlights

- Relational catalogue separating works, translations, editions and individual copies.
- ISBN lookup, barcode scanning, duplicate detection, fuzzy search and CSV/XLSX imports.
- Friendship-based library visibility and centralized authorization ([AccessService](apps/api/src/access/access.service.ts)).
- Lending state machine, database transactions, row-level locking and constraints to prevent conflicting loans ([LoanService](apps/api/src/loans/loan.service.ts)).
- Transactional notification records and delivery retries for in-app, email and Telegram channels.
- Shared types, database migrations, automated tests and CI quality gates.

### Local setup

Requirements: Node.js 22 LTS, pnpm and Docker.

```bash
cp .env.example .env
pnpm install
pnpm db:up
pnpm db:deploy
pnpm db:seed
pnpm dev
```

Open <http://localhost:3000/register>. API health: <http://localhost:3001/api/v1/health>. Local verification emails are printed in the API logs.

Quality checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. The full test suite also requires PostgreSQL and Chromium.

**Status and limitations:** pre-beta; Android camera QA and production infrastructure remain open. The current in-memory rate limiting is not suitable for horizontally scaled deployments. See the [technical specification](docs/specification.md) and original roadmap below.

## Detailed documentation (Ukrainian)

The original technical documentation is preserved below.

Сервіс обміну **фізичними** книжками: користувач веде каталог книжок, що є в нього вдома, бачить бібліотеки друзів і може позичити в них книгу через запит із підтвердженням власника.

Джерело технічних вимог — [`docs/specification.md`](docs/specification.md). За розбіжності між кодом і документом правий документ.
Перелік складових, функцій і критеріїв завершення — [`docs/functional-specification.md`](docs/functional-specification.md).
Нетехнічний опис можливостей і користувацьких сценаріїв — [`docs/user-guide.md`](docs/user-guide.md).

## Поточний стан

Повна модель даних зі §4 **плюс акаунт, сесії, профіль, дружба, каталог, особиста бібліотека, позичання зі стейт-машиною §5, історія §6.6, сповіщення §7 з зовнішніми каналами, якість даних каталогу §6.3 та inventory activation етапу 8** — email, Telegram-бот, диспетчер доставки з ретраями й щоденний дайджест; ISBN-lookup, дедуплікація перед створенням, вішлист і мердж дублікатів; barcode scan, швидке послідовне додавання, виправлення метаданих з аудитом, import із CSV/XLSX і onboarding до перших 10 книг. **Етап 9 (network activation і aggregated discovery) реалізований** — invite link/email із явною згодою, «Доступні від друзів», «Хто має цю книжку?» і мережеві метрики; Етап 8 лишається відкритим через Android-QA (див. нижче). Далі — real-world loans (Етап 10), потім private beta та розгортання в проді. Відгуки й ранг перекладів відкладено після Public v1. Див. [Що далі](#що-далі).

**Нумерація етапів.** §14 специфікації рахує п'ять етапів (1 — кістяк, 2 — позичання, 3 — сповіщення назовні, 4 — якість даних, 5 — оцінки). Робочі гілки й `docs/plan/` рахують ширше й зі зсувом на три: `feat/stage-8-ratings` — це етап оцінок, тобто §14.5; `docs/plan/stage-7.md` — якість даних каталогу, §14.4. Тобто «Stage N» у назвах гілок і файлів плану відповідає «§14, етап (N − 3)». Розгортання в проді (§13) специфікація в нумеровані етапи не зводить — тут воно йде за етапом оцінок як «Stage 9».

Що працює зараз:

- монорепо на pnpm workspaces + Turborepo з наскрізними `lint` / `typecheck` / `test` / `build`;
- **PostgreSQL 17 + Prisma 7**: уся схема §4 (включно з `Loan` і сповіщеннями), міграції з `pg_trgm`/`unaccent` і GIN-індексами, `PrismaService`/`PrismaModule`, повторюваний seed і тести обмежень БД;
- **акаунт і автентифікація** (§6.1): реєстрація, вхід, вихід, серверні session cookies, підтвердження пошти й скидання пароля одноразовими токенами, rate limiting на чутливих ендпоінтах;
- **профіль**: перегляд і редагування пʼяти полів §6.1, пошук людей за імʼям і за точною адресою;
- **дружба** (§6.2): запит, згода, відмова, видалення, блокування — усі переходи крізь одну стейт-машину, зі сповіщеннями `FRIEND_REQUESTED` / `FRIEND_ACCEPTED` у тій самій транзакції;
- **централізована авторизація видимості** (§9): `AccessService` плюс чисті функції правил — єдине місце, де живе відповідь на питання «чи можна це бачити»;
- **каталог** (§6.3): fuzzy-пошук по `Work` і `Author` через `pg_trgm` + `unaccent`, ручне створення ланцюга `Work → Translation → Edition`, ISBN-13 із контрольною сумою, коди мов ISO 639-1;
- **ISBN-lookup** (§6.3 крок 1, `docs/plan/stage-7.md` 7b): `GET /catalog/lookup?isbn=` з каскадом точних провайдерів Open Library → Google Books → опційний ISBNdb, кешем відповідей у `ExternalBookLookup` (TTL 30 днів, короткий негативний TTL) і власним rate limit'ом на зовнішній виклик;
- **пошук дедуп-кандидатів** (§6.3 крок 2, підетап 7c): `GET /catalog/search/candidates?q=` — той самий ранжувальник, що й `/catalog/search`, але у формі «можливо, це один із цих?» з `Translation` у кожному кандидаті; точний ISBN дає прямий збіг `Edition`; змержені `Work` у видачу не потрапляють;
- **дедуп-флоу додавання книжки** у web (підетап 7d): пошук за назвою або ISBN → чотири гілки (наявне `Edition` → тільки `Copy`; наявний `Work` → нові `Translation`/`Edition`; нічого → повний ланцюг `Work → Translation → Edition → Copy`), дані з lookup підставляються у форму й лишаються редаговані;
- **вішлист** (§6.5, підетап 7e/7f): `WishlistItem` на `Work` з ідемпотентним додаванням, CRUD під `/api/v1/me/wishlist`, позначка `inWishlist` у групах чужої бібліотеки й окрема сторінка `/wishlist` з оптимістичним оновленням;
- **мердж дублікатів `Work`** (§6.3, підетап 7g): адмінська CLI-команда (`merge:works`, без HTTP-маршруту), одна транзакція, перенесення `Edition`/`Translation`/`Review`/`WishlistItem` на канонічний твір, конфлікти рецензій і вішлиста розв'язуються за `updatedAt`/`createdAt`, вихідний `Work` не видаляється;
- **канонічне розв'язання і редирект** (§6.3 R4, підетап 7h): читання `GET /works/:id` і `GET /works/:id/translations` зі старим id повертають 301 на канонічний `Work` з `Location` і `canonicalWorkId` у тілі; глибина розв'язання рівно 1;
- **особиста бібліотека** (§6.4) і **бібліотека іншої людини** (§6.5): примірники з групуванням за виданням, фільтри, в'ю «мої не вдома» / «чужі в мене», видимість за матрицею §9;
- **позичання** (§5): уся таблиця переходів §5.1 крізь один `LoanService`, конкурентний апрув через `SELECT … FOR UPDATE` на `Copy` плюс частковий унікальний індекс, інваріанти §5.3 і в коді, і CHECK'ами в БД;
- **історія** (§6.6): примірника, твору («хто з моїх це читав») і власна — виводиться з `Loan`, з окремою анонімною проєкцією для §9;
- **сповіщення** (§7): подія `Notification` і рядки `NotificationDelivery` пишуться в тій самій транзакції, що й перехід; диспетчер раз на 30 секунд забирає їх із черги-таблиці (без Redis і BullMQ), ретраїть з експоненційним backoff і після п'ятої спроби ставить `FAILED`;
- **канали доставки**: `IN_APP`, `EMAIL` (той самий порт `EmailSender`, що й у листів акаунта — dev-заглушка або Resend) і `TELEGRAM` з інлайн-кнопками «Погодити»/«Відмовити» під запитом;
- **Telegram-бот** (§7.4): прив'язка через одноразовий deep link із TTL 10 хвилин, вебхук із перевіркою `secret_token`, кнопки, що йдуть крізь **той самий** `LoanService`, і перевірка, що `chat_id` належить власнику саме цього примірника;
- **матриця «тип × канал»** (§7.6) із дефолтами, які рахує спільна функція зі `shared`, і щоденна задача для `LOAN_DUE_SOON` / `LOAN_OVERDUE` (§7.5), що **не змінює** `Loan.status`;
- **inventory activation** (Етап 8, `docs/plan/stage-8-inventory.md`): barcode/camera scan із ручним ISBN як постійним fallback, послідовне додавання без повернення на початок майстра, `PATCH` каталогу з `expectedRevision` і `CatalogRevision`-аудитом, import CSV/XLSX через batched preview і atomic commit, `GET /me/activation` із server-first чеклістом до 10 книг, розподіл `BOOK_ADDED` за `MANUAL`/`BARCODE`/`CSV` у `funnel:report`;
- **network activation** (Етап 9, [`docs/plan/stage-9-network-activation.md`](docs/plan/stage-9-network-activation.md)): запрошення посиланням (багаторазове до 10) і листом (одноразове) з токеном лише як SHA-256, строком 14 днів, revoke й явним прийняттям; `GET /catalog/discover` з перегляду без тексту, фільтрами доступності/мови/перекладу й `copies[]` з `canRequest`; `GET /works/:id/holders`; шість нових подій `ProductEvent` і мережевий блок у `funnel:report`;
- `apps/web` — сторінки реєстрації, входу, підтвердження пошти, скидання пароля, захищений профіль, `/friends`, `/catalog`, `/works/[id]` (з формами виправлення метаданих за правами), майстер додавання книжки зі сканером, `/library` із чеклістом активації, `/library/imports` і `/library/imports/[id]`, бібліотека друга з кнопкою «Попросити», `/loans`, `/history`, `/copies/[id]/history`, `/notifications` і `/notifications/settings` (матриця каналів + підключення Telegram);
- `packages/shared` — zod-контракти всіх цих запитів і відповідей, спільні для бекенду й фронтенду.

Схема БД заведена **вся одразу** — так вимагає §14: `NotificationDelivery`, `NotificationPreference`, `TelegramLinkToken` і `User.telegramChatId` лежали в схемі з першої міграції, і саме заради цього їх туди й клали. Етап зовнішніх каналів додав дві міграції:

- `20260817220000_notification_delivery_lease_and_digest_key` — DDL: оренда з fencing-токеном (`leaseToken`/`leaseUntil`) на `NotificationDelivery` і `digestKey` на `Notification` для щоденного дайджесту (§7.5);
- `20260818090000_backfill_legacy_in_app_deliveries` — не DDL, а data-міграція. Таблиця `NotificationDelivery` існувала від самого початку, але **код** етапу 5 (стейт-машина лоанів, дружба) писав лише `Notification`, без жодного рядка доставки — диспетчер, що читає доставки, з'явився тільки на цьому етапі. Такі старі `Notification` доповнюються по одній `IN_APP`-доставці (`status = SENT`, ідемпотентно — `WHERE NOT EXISTS`), інакше вони назавжди лишалися б невидимими в центрі сповіщень, який тепер фільтрує за наявністю доставки.

## Передумови

|         | Версія           | Чому саме так                                              |
| ------- | ---------------- | ---------------------------------------------------------- |
| Node.js | **22 LTS**       | §2 специфікації. Версія зафіксована в `.nvmrc` і `engines` |
| pnpm    | **11.21.0**      | §12.3: точна версія в `packageManager`, без діапазону      |
| Docker  | будь-який свіжий | лише для PostgreSQL                                        |

pnpm сам підтягне потрібну собі версію з поля `packageManager` — окремо встановлювати 11.21.0 не треба.

Якщо локальний Node не 22, pnpm виведе `[WARN] Unsupported engine`. Це попередження, не помилка: воно навмисно не глушиться, щоб розбіжність із цільовим рантаймом лишалася видимою. CI виконує всі перевірки саме на Node 22.

## Швидкий старт

```bash
cp .env.example .env      # .env — ОДИН, у корені (§12.2)
pnpm install
pnpm db:up                # PostgreSQL 17 у Docker
pnpm db:deploy            # застосувати міграції
pnpm db:seed              # демо-дані
pnpm dev                  # API :3001 + web :3000
```

Перевірити, що API живий:

```bash
curl http://localhost:3001/api/v1/health
```

Далі — <http://localhost:3000/register>. Пошта локально нікуди не йде: лист із посиланням на підтвердження друкується **в лог API** (див. [Пошта](#пошта)).

API **не стартує без бази**: `DATABASE_URL` і `DIRECT_DATABASE_URL` перевіряються на старті, а `PrismaService` підключається під час ініціалізації модулів.

## Команди

Усі команди запускаються з кореня і розкладаються Turborepo по пакетах.

| Команда                                    | Що робить                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| `pnpm dev`                                 | API у watch-режимі + Next.js dev-сервер                                         |
| `pnpm build`                               | збірка `shared` → `api` → `web`                                                 |
| `pnpm lint`                                | ESLint, нуль попереджень (`--max-warnings=0`)                                   |
| `pnpm typecheck`                           | `tsc --noEmit` по всіх пакетах                                                  |
| `pnpm test:fast`                           | лише unit-тести, яких торкаються зміни гілки (Fast)                             |
| `pnpm test`                                | Jest: усі unit у `shared`, `api` та `web` (Standard)                            |
| `pnpm test:full`                           | Standard + e2e, БД і браузерні тести (Full). **Потрібні PostgreSQL і Chromium** |
| `pnpm test:db`                             | e2e + тести обмежень БД. **Потрібна запущена PostgreSQL**                       |
| `./gate.sh [--level fast\|standard\|full]` | повна read-only перевірка; рівень тестів — за замовчуванням `standard`          |
| `pnpm format` / `pnpm format:check`        | Prettier                                                                        |

Для автоматичної перевірки Standard перед комітом виконайте `pnpm hooks:install` у кожному checkout.
Хук версіонується в `.githooks/pre-commit`, не потребує нової залежності й запускає тести без кешу Turbo.

Команди бази — в окремому розділі [нижче](#база-даних). Рівні тестування, вибір бази для Fast, ліміти
воркерів (`BOOKSWAP_JEST_WORKERS`, `BOOKSWAP_TEST_CONCURRENCY`, `BOOKSWAP_TURBO_CONCURRENCY`) і обов'язковий
Full перед merge — у [BS-152](docs/plan/bs-152-three-tier-testing.md).

`build`, `typecheck`, `lint`, `test` і `dev` залежать від `^build` і від таски `generate`, тож `packages/shared` збирається, а Prisma Client генерується автоматично. З чистого клону нічого попередньо збирати вручну не треба.

## Структура

```
apps/
  api/       NestJS — REST під /api/v1
    prisma/  schema.prisma, міграції, seed
    src/
      auth/          реєстрація, сесії, токени з листів (§6.1)
      users/         профіль /me та пошук людей
      friends/       дружба §6.2: стейт-машина переходів
      access/        §9: єдине місце авторизації видимості
      catalog/       §6.3: fuzzy-пошук і ланцюг Work → Translation → Edition
        lookup/      автозаповнення за ISBN: провайдер, кеш, rate limit
        search/      пошук дедуп-кандидатів перед створенням (7c)
        canonical/   розв'язання mergedIntoId і 301-редирект (7h)
        merge/       MergeService — сервіс операції мерджу (без HTTP)
      wishlist/      §6.5, 7e: CRUD вішлиста, позначка в чужій бібліотеці
      cli/           адмінські CLI-команди (merge:works, MergeCliModule)
      library/       §6.4–6.5: примірники, групування, чужі бібліотеки
      loans/         §5: стейт-машина позичань — єдина точка запису Loan.status
      history/       §6.6: історія з Loan, дві проєкції приватності
      notifications/ §7: запис у транзакції, диспетчер доставки, канали,
                     матриця §7.6, щоденний дайджест §7.5
      telegram/      §7.4: транспорт Bot API, прив'язка, вебхук, інлайн-кнопки
      email/         порт EmailSender + dev- і Resend-реалізації
      prisma/        PrismaModule + PrismaService
      generated/     Prisma Client (генерується, у git не тримається)
  web/       Next.js App Router
    app/
      lib/         клієнт API, useSession, useFriends, useCatalog, useLibrary,
                   useLoans, useHistory, useNotifications,
                   useNotificationPreferences, useWishlist, логіка матриці §7.6,
                   підписи, валідація
      components/  доступні поля форм, повідомлення, діалог підтвердження, картки книжок, запис історії, кнопка вішлиста
      login/ register/ profile/ friends/ verify-email/ forgot-password/ reset-password/
      catalog/ catalog/new/ works/[id]/ library/ users/[id]/library/ wishlist/
      loans/ history/ copies/[id]/history/ notifications/ notifications/settings/
packages/
  shared/    zod-контракти + коди помилок (§12.1)
docs/
  specification.md
```

`packages/shared` існує з першого дня навмисно (§12.1): щойно фронт почне імпортувати типи з `apps/api`, монорепо перетвориться на два застосунки з кільцевою залежністю.

## Домовленості

### Помилки API

Кожна помилка має машиночитний `code` (§8):

```json
{ "code": "NOT_FOUND", "message": "Cannot GET /api/v1/nope" }
```

HTTP-статус зберігається як є; `code` — додатковий машиночитний шар поверх нього. Відповіді `5xx` ніколи не розкривають оригінальне повідомлення чи stack — вони йдуть у лог, а назовні віддається стале `Internal server error`.

Коди живуть у `packages/shared` (`API_ERROR_CODES`). Вісім загальних, інфраструктурних, плюс доменні, що приїжджають разом зі своєю функціональністю, а не наперед:

- акаунти: `EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `INVALID_TOKEN`;
- дружба: `FRIENDSHIP_SELF`, `FRIENDSHIP_EXISTS`, `FRIENDSHIP_BLOCKED`, `FRIENDSHIP_INVALID_TRANSITION`;
- каталог і бібліотека: `EDITION_ISBN_TAKEN`, `COPY_HAS_ACTIVE_LOAN`, `COPY_STATUS_LOCKED`;
- позичання: `LOAN_SELF`, `LOAN_COPY_UNAVAILABLE`, `LOAN_DUPLICATE_REQUEST`, `LOAN_INVALID_TRANSITION`, `LOAN_COPY_STATE_MISMATCH`, `LOAN_ALREADY_APPROVED`.

Коди заводяться лише там, де клієнт справді має розрізняти випадки. Порушення ролі (прийняти власний запит, зняти чужий блок) лишається загальним `FORBIDDEN`, відсутній рядок — `NOT_FOUND`: окремий код нічого не додав би до дії, яку фронт усе одно виконує однаково.

`EDITION_ISBN_TAKEN` — єдиний код, що несе ще й `details`: там лежить `{ editionId }` наявного видання. Це не діагностика, а маршрут: §6.3 хоче, щоб людину довели до вже заведеного запису, де їй лишається створити тільки `Copy`. Раніше `ApiException` приймав `details`, але глобальний фільтр їх не віддавав — тепер віддає, і це закріплено тестом.

Доменний виняток задає власний код через `ApiException`, і глобальний фільтр віддає його без змін:

```ts
throw new ApiException(API_ERROR_CODES.CONFLICT, 'Копія вже позичена', HttpStatus.CONFLICT)
```

### Валідація

Два механізми, і вони не замінюють один одного (§11):

- **DTO ендпоінтів** валідуються в рантаймі через `class-validator` глобальним `ValidationPipe`;
- **схеми контрактів** живуть у `packages/shared` як zod і спільні для бекенду та фронтенду.

Розсинхрон між двома описами однієї структури — головний ризик цієї пари, тож він перевіряється тестом, а не домовленістю: `apps/api/src/auth/dto/auth.dto.spec.ts` жене однакові дані крізь обидва механізми й вимагає однакового вироку на кожному межовому значенні. Числові обмеження при цьому не дублюються — DTO беруть їх із `PROFILE_LIMITS` і `PASSWORD_LIMITS` у `shared`.

Правила про **пару полів** (`оновити хоч щось`, `рівно один параметр пошуку`) class-validator не виражає — вони живуть у zod для фронту й перевіряються контролером на бекенді. Ця розбіжність теж зафіксована тестом, щоб лишалася явною.

### Оточення

`.env` — **один, у корені** (§12.2). `apps/api` читає його явним шляхом; `apps/web` бере з нього **лише** змінні з префіксом `NEXT_PUBLIC_`, тож серверні секрети не потрапляють ані в клієнтський бандл, ані навіть у процес складання Next.

Prisma 7 більше не підвантажує `.env` сама, тож `apps/api/prisma.config.ts` робить це явно — тим самим шляхом, що й `AppModule`.

`DATABASE_URL` і `DIRECT_DATABASE_URL` **обов'язкові**: без них не стартує API і не працює `prisma generate`.

Терміни життя сесій і токенів у оточення **не винесені** — вони однакові в усіх середовищах і лежать константами в `apps/api/src/auth/auth.constants.ts`. Єдине, що залежить від середовища, — атрибут `Secure` на кукі, і він виводиться з `NODE_ENV`. З тієї ж причини поза оточенням лишаються числа §7.3 — тик диспетчера, ліміт спроб і backoff (`apps/api/src/notifications/notifications.constants.ts`).

Що додає етап зовнішніх каналів (усе — опційне, свіжий клон працює без жодної з цих змінних):

| Змінна                                                                   | Навіщо                                                                                                                                                                                 |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EMAIL_PROVIDER`                                                         | `dev` (за замовчуванням) або `resend`. Явний перемикач, а не «є ключ — значить Resend»: забутий у проді ключ інакше тихо відкотив би систему на відправник, який нічого не надсилає.   |
| `RESEND_API_KEY`, `EMAIL_FROM`                                           | Обов'язкові при `EMAIL_PROVIDER=resend`.                                                                                                                                               |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | Бот §7.4. Задаються **комплектом** — застосунок не стартує з частиною.                                                                                                                 |
| `INVITE_EMAIL_HMAC_SECRET`                                               | Ключ HMAC для лімітів email-запрошень (Етап 9). ≥ 32 символи, `openssl rand -hex 32`; **обов'язковий у production**, поза ним без ключа береться випадковий ключ процесу. Не комітити. |

Дві перевірки цілісності стоять у схемі оточення (`apps/api/src/config/env.validation.ts`), а не в коді, який ці значення читає:

- **`NODE_ENV=production` вимагає `EMAIL_PROVIDER=resend`.** `DevEmailSender` нічого не надсилає й друкує тіло листа з одноразовим токеном у лог.
- **Змінні Telegram — усі три або жодної.** Токен без імені бота не дає зібрати deep link; токен без секрету лишає `POST /webhooks/telegram` — єдиний маршрут без сесії — відкритим для будь-кого, хто знає адресу.

#### Запобіжник гостьових позик (Етап 10, крок 10f.1)

| Змінна                       | Навіщо                                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| `GUEST_LOANS_ENABLED`        | `false` за замовчуванням. Допустимі значення — рівно `true` або `false`; будь-що інше зупиняє старт. |
| `GUEST_LOANS_SYNTHETIC_ONLY` | `false` за замовчуванням. Обов'язково `true`, якщо `GUEST_LOANS_ENABLED=true` поза production.       |

- **`NODE_ENV=production` + `GUEST_LOANS_ENABLED=true` — API не стартує** (константа `GUEST_LOANS_PRODUCTION_ALLOWED = false` у `env.validation.ts`; змінюється лише кодом за письмовим рішенням PO).
- Поза production увімкнення без `GUEST_LOANS_SYNTHETIC_ONLY=true` теж зупиняє старт.
- Маршрути `POST/GET/PATCH/DELETE /me/external-borrowers` (10f.2/10f.3) і `POST/GET /loans/guest`, `GET/PATCH /loans/guest/:id` (10f.3: `return`/`mark_lost`/`recover`/«Закрити втрату») захищає `GuestLoansEnabledGuard`: при вимкненій функції — `403 FEATURE_DISABLED` ще до сесії, сервісів і БД. Стан функції для UI віддає `features.guestLoans` у `GET /auth/session`. `DELETE` контакту відмовляє (409), доки лишається активна гостьова позика чи незакрита втрата. Retention (`retainUntil`, крок 10h) ще не реалізовано.
- **Реальні персональні дані гостя заборонені в усіх середовищах.** `GUEST_LOANS_SYNTHETIC_ONLY=true` — організаційне підтвердження, а не перевірка: код не відрізняє реальну людину від синтетичної. Запобіжник **не знімає D2** (відкритий release blocker). Деталі — [runbook](docs/runbooks/guest-loans-safeguard.md).

## Акаунт і сесії

### Ендпоінти

```
POST   /api/v1/auth/register                    { email, password, displayName }
POST   /api/v1/auth/login                       { email, password }
POST   /api/v1/auth/logout
GET    /api/v1/auth/session
POST   /api/v1/auth/email-verification          повторно надіслати лист
POST   /api/v1/auth/email-verification/confirm  { token }
POST   /api/v1/auth/password-reset              { email }
POST   /api/v1/auth/password-reset/confirm      { token, password }
GET    /api/v1/me
PATCH  /api/v1/me                               displayName, avatarUrl, bio,
                                                libraryVisibility, showHolderNames
GET    /api/v1/users?q=…                        частковий збіг по імені
GET    /api/v1/users?email=…                    ТІЛЬКИ точний збіг
```

Ендпоінти дружби — в розділі [Дружба та видимість](#дружба-та-видимість), каталогу й бібліотеки — в розділі [Каталог і бібліотека](#каталог-і-бібліотека).

### Як влаштована автентифікація

**Session cookie, не JWT** (§6.1). Кукі `bookswap_session` несе випадковий 256-бітний токен; у базі лежить лише його SHA-256. Дамп таблиці `Session` тому не дає можливості видати себе за когось.

Атрибути кукі: `HttpOnly` (XSS не виносить сесію), `SameSite=Lax` (базовий захист від CSRF), `Path=/`, `Secure` — **тільки в production**, бо локально все по `http://localhost`. `SameSite=Lax` достатньо саме тому, що в проді фронт і бек за одним доменом через Caddy (§13.2); у dev `localhost:3000` → `localhost:3001` теж same-site, порт на це не впливає.

**Паролі** — scrypt із `node:crypto`, memory-hard KDF без нативних збірок. bcrypt і argon2 тягнуть за собою компіляцію, а прод за §13.1 це ARM, де кожен нативний модуль — окремий ризик на деплої. Параметри зберігаються поруч із гешем (`scrypt$N$r$p$salt$hash`), тож їх можна підняти, не ламаючи наявні паролі.

**Що навмисно не розкривається.** Логін відповідає однаково на невідому адресу й на невірний пароль — і кодом, і текстом, і часом (для невідомої адреси все одно рахується геш). Запит на скидання пароля завжди повертає `202 { accepted: true }`, незалежно від того, чи існує акаунт.

**Одноразовість токенів** тримається умовою `usedAt IS NULL` в самому `UPDATE`, а не перевіркою перед ним: дві паралельні спроби дають рівно одне погашення. Успішне скидання пароля відкликає **всі** сесії користувача й гасить решту невикористаних reset-токенів.

**Прострочене** прибирається `SessionCleanupService` раз на чверть години. Це гігієна таблиць, а не безпека: прострочена сесія не працює й до прибирання — `expiresAt` звіряється на кожному запиті.

**Rate limiting** (§11) висить точково на чутливих маршрутах, а не глобально: реєстрація — 5/год, логін — 10/15 хв, листи — 5/год, погашення токенів — 20/год, пошук — 60/хв. Лічильник у пам'яті процесу; Redis §2 виключає зі стека v1.

**`trust proxy = 1` — тільки в production.** За Caddy (§13.2) Express без цього бачить IP проксі, однаковий для всіх, і ліміт спроб входу стає глобальним: перший, хто його вичерпає, замикає вхід усім. Локально ж проксі немає, і `X-Forwarded-For` цілком контролюється клієнтом — довіряти йому в dev означало б роздати спосіб обійти будь-який ліміт зміною заголовка. Значення саме `1`, а не `true`: довіряється рівно один стрибок, найближчий проксі. Обидві поведінки перевіряє `proxy-rate-limit.e2e-spec.ts`.

**Підтвердження пошти запускає людина кнопкою**, а не сторінка при відкритті. Токен одноразовий, а за посиланням із листа ходять не лише люди: поштові сканери безпеки, антивіруси й префетчери переходять за ним самі й погасили б токен ще до того, як користувач побачить сторінку.

### Пошта

Локально листи **нікуди не надсилаються** — `DevEmailSender` друкує їх у лог API цілком, разом із посиланням:

```
[Nest] LOG [DevEmailSender] Лист (dev, нікуди не відправлено) → marta@example.com
Тема: BookSwap: підтвердіть адресу
…
http://localhost:3000/verify-email?token=IcFmlW77np_bCtqdrZC9LDVwFCKtGXg0a3Kwbo8rnMs
```

Це єдиний спосіб пройти підтвердження пошти на свіжому клоні, тому тіло друкується на рівні `log`, а не `debug`.

Реальний провайдер підключається змінною `EMAIL_PROVIDER=resend` (§2, §7.2): `ResendEmailSender` — друга реалізація того самого порту `EmailSender`, без жодної правки в сервісі акаунтів. Він же обслуговує канал `EMAIL` зі §7.3 — саме тому §7.2 і бере пошту базовим каналом: «інфраструктура відправки потрібна незалежно… відправка пишеться один раз і використовується для всього». Голий `fetch` замість SDK: пакет `resend` приніс би власну політику ретраїв — другу після тієї, що вже є в диспетчері, і `attempts` у таблиці перестав би означати кількість спроб.

Auth-листи лишаються короткими фоновими job у пам'яті, але graceful shutdown має явний lifecycle gate — і одиниця обліку в ньому не лист, а **весь workflow**. `register`, повторний лист підтвердження та скидання пароля синхронно беруть дозвіл (`reserveWorkflow`) ще до першої мутації, тож відмова фізично не може статися після незворотного запису. `onModuleDestroy()` працює у двох фазах: спершу закриває видачу нових дозволів і чекає фіксований snapshot уже виданих, потім закриває чергу листів і чекає її snapshot. Поставити лист уміє тільки живий workflow, а живих після першої фази не лишається — тому другий snapshot остаточний і після дренажу не стартує жодне невідстежуване завдання.

Бюджет на зупинку — `AUTH_SHUTDOWN_TIMEOUT_MS`, **один на всі фази разом**: із нього один раз рахується абсолютний дедлайн, і кожна наступна фаза отримує лише залишок (стеля «на фазу» перетворила б задокументовані тридцять секунд на шістдесят). Провайдер, що не відповідає, при цьому не має права перетворити `app.close()` на вічне очікування. Уся ця арифметика зведена в `ShutdownBudget` (`auth-shutdown-budget.ts`) — маленький об'єкт із підмінюваним годинником, який фіксує дедлайн у конструкторі й віддає фазам лише `remainingMs()`. Виділений він рівно для того, щоб твердження «друга фаза не отримує нову повну стелю» перевірялося unit-тестами з фейковим часом (`auth-shutdown-budget.spec.ts`), а не вимірюванням реальних затримок на CI.

Вичерпаний бюджет **не вважається успішною зупинкою**. Фаза, яка не дочекалася своєї роботи, кидає `AuthShutdownTimeoutError` назовні з `app.close()`. Для першої фази це принципово ще й з іншої причини: shutdown НЕ йде далі й не закриває чергу листів під живим workflow, а виданий дозвіл лишається чинним. Інакше workflow, який усе ще працює (і вже створив `User` та токен), упирався б у закритий gate на `enqueueEmail` — тобто отримував би відмову після незворотних записів, рівно той дефект, який усе це й прибирає.

**Межа гарантії — і вона проходить саме тут.** Workflow, прийнятий до закриття gate, гарантовано доводиться до кінця **лише якщо graceful drain укладається в бюджет**. Якщо бюджет вичерпано, зупинка завершується явною помилкою, і на реальному SIGTERM Nest 11 не просто логує її: він пише `ERROR_DURING_SHUTDOWN` і **одразу викликає `process.exit(1)`** — процес виходить із ненульовим кодом, нікого не дочекавшись. Наслідок треба називати прямо: workflow, який на той момент іще виконувався, обривається посеред ланцюга окремих транзакцій, тож — **як і при аварійному завершенні — у базі можливі часткові side effects**: `User` без токена підтвердження, `User` без сесії, ненадісланий лист. Fail-loud policy цього не лікує. Вона дає рівно одну річ, і вона теж важлива: **тайм-аут не маскується під успішний drain** — невдала зупинка видна і в логах, і в exit code.

Прибрати цей production-ризик повністю можна лише іншою конструкцією: transactional outbox або атомарніший auth-workflow (усі мутації однією транзакцією, лист — рядком outbox, що дописується в ній же і відправляється окремим воркером). В етапі 6 це свідомо **не** реалізовано — тут воно зафіксоване як відома межа, а не як зроблене.

Практичний наслідок описаний від зворотного. Раніше відстежувався лише лист: `register` устигав створити `User` і токен підтвердження, впирався в закритий gate і віддавав 503 **після** цих записів — сесії немає, листа підтвердження немає, а повтор тієї самої реєстрації повертає `EMAIL_TAKEN`. Формально такий акаунт лишався робочим (логін не вимагає `emailVerified`), але інтерфейс щойно сказав, що реєстрація не вдалася, — тож здогадатися просто увійти було нізвідки. Тепер 503 приходить або до всього (workflow не почався), або не приходить узагалі: прийнятий workflow shutdown зобов'язаний дочекатися й не має права відмовити йому на півдорозі. Слово «зобов'язаний» тут не означає «за будь-яку ціну» — див. межу вище: за вичерпаним бюджетом стоїть `process.exit(1)`, і недописаний ланцюг мутацій там усе ще можливий. Це не durable outbox і не retry між процесами: і аварійне завершення, і вичерпаний бюджет можуть загубити auth-лист.

> ⚠️ **З `NODE_ENV=production` застосунок із dev-відправником не стартує взагалі.** Причини дві, і обидві серйозні: він нічого не надсилає (підтвердження пошти й скидання пароля мовчки не працюють, і дізнаєшся про це з тікетів) і пише тіло листа з одноразовим токеном у лог та в пам'ять. Краще впертися в помилку деплою, ніж у мовчазно зламаний прод. Знімається це не прапорцем, а підключенням справжнього провайдера.
>
> Перевірка стоїть у схемі оточення (`NODE_ENV=production` ⇒ `EMAIL_PROVIDER=resend`), а не в конструкторі `DevEmailSender`, як було до появи другого провайдера: тепер цей об'єкт існує в контейнері поряд із `ResendEmailSender` і в проді, тож падати від самого свого існування не має. Значення має тільки те, чи його **обрали**. У самому `send()` відмова лишилася — як другий рубіж проти екземпляра, створеного повз контейнер.

## Дружба та видимість

### Ендпоінти

```
GET    /api/v1/friends                     список друзів
GET    /api/v1/friends/requests            вхідні + вихідні одним відгуком
POST   /api/v1/friends/requests            { userId }
PATCH  /api/v1/friends/requests/:id        { action: accept | decline }
DELETE /api/v1/friends/:userId             розірвати звʼязок; ним же знімається блок
POST   /api/v1/friends/:userId/block
```

`GET /users` тепер віддає не голий список людей, а `{ results: [{ user, relation }] }`. `relation` — стан пари **з погляду того, хто питає**: `NONE`, `REQUEST_SENT`, `REQUEST_RECEIVED`, `FRIENDS`, `BLOCKED_BY_ME`, `BLOCKED_ME`. Рахує його API, а не фронт: клієнт, який виводив би «чи ми друзі» перетином двох списків, продублював би авторизаційну логіку за мережею — і все одно не дізнався б про блокування, бо заблокованих пар немає в жодному зі списків.

Назовні `FriendshipStatus` не віддається взагалі. `PENDING` сам по собі не каже, яку кнопку малювати — «Прийняти» чи «Скасувати запит»; щоб відповісти, потрібен ще `requestedById`.

### Запрошення (Етап 9)

```
POST   /api/v1/invitations             { kind: LINK } | { kind: EMAIL, email } → 201; токен лише в відповіді на LINK
GET    /api/v1/invitations             мої запрошення (без токенів)
DELETE /api/v1/invitations/:id         відкликати (204, ідемпотентно; чужий id → 404)
POST   /api/v1/invitations/resolve     { token } → запрошувач, стан, relation (токен у тілі, не в query)
POST   /api/v1/invitations/accept      { token } → relation; явна згода запрошеного
```

Рішення продукту (D1–D6 затверджено 25.09.2026): строк дії 14 днів; revoke миттєвий і не чіпає вже створену дружбу; email-запрошення одноразове, посилання — до 10 прийнятих, повторне прийняття тією самою людиною ідемпотентне; листи лише з підтвердженою поштою, 10 на добу на користувача й 3 на тиждень на адресу (advisory-lock, не «порахувати й вставити»); відповідь однакова, чи є в адреси акаунт; синхронна відправка через `EmailSender` без черги, збій → `502 INVITE_EMAIL_FAILED` і запрошення одразу гаситься (`revokedAt`; провайдер міг доставити лист, а сирого токена для повтору немає), повторна спроба створює нове й рахується в ліміти. Email-запрошення — одноразове **bearer**-посилання без прив'язки до адреси акаунта.

- **Токен.** 256 біт, у БД лише SHA-256 (`Invitation.tokenHash`), сирий — один раз у відповіді або в листі. Посилання — `/invite#<token>`: фрагмент не потрапляє у логи проксі й `Referer`, сторінка ставить `referrer: no-referrer`. Адреса отримувача не зберігається — лише `recipientEmailHash` = **HMAC-SHA-256** нормалізованої адреси з ключем `INVITE_EMAIL_HMAC_SECRET` (простий SHA-256 адреси підбирається словником). Ключ спільний для всіх інстансів, тому ліміти на адресу лишаються спільними; зміна ключа скидає лічильник «3 листи на адресу за 7 діб».
- **Дружба з токена ніколи не створюється сама.** `accept` — окрема дія; вона йде крізь `FriendsService` (нова дія `invite` у чистій стейт-машині: `NONE`/`PENDING`/`DECLINED` → `ACCEPTED`, `ACCEPTED` → ідемпотентно, `BLOCKED` → відмова) в **тій самій транзакції**, що й `InvitationAcceptance`. Рядок запрошення блокується `SELECT … FOR UPDATE`, тому 12 одночасних прийняттів на посилання з 10 місцями дають рівно 10 дружб. Якщо люди вже друзі, використання не витрачається.
- **Коди.** `INVITE_INVALID` (404 — невідомий токен _або блок у будь-який бік_: причина не розкривається), `INVITE_EXPIRED`/`INVITE_REVOKED`/`INVITE_EXHAUSTED` (410), `INVITE_SELF` (400), `INVITE_RATE_LIMITED` (429), `INVITE_EMAIL_UNVERIFIED` (403), `INVITE_EMAIL_FAILED` (502).
- **Dev-пошта.** `DevEmailSender` друкує тіло листа (разом із посиланням) у лог — це задокументована dev-поведінка, у проді її заборонено `env.validation.ts`; жодна production-гілка токен не логує.

### Стейт-машина

Усі переходи — крізь один метод `FriendsService.apply()`, як §5 вимагає для лоанів. Рішення «можна чи ні» ухвалює **чиста** `resolveTransition()` у `friends/friendship.transitions.ts`: вона не має доступу до бази, тож обійти її з контролера технічно неможливо. Стан `NONE` означає «рядка немає» і є повноцінним станом.

| Звідки                    | Дія            | Хто                    | Куди                       | Ефекти (одна транзакція)                               |
| ------------------------- | -------------- | ---------------------- | -------------------------- | ------------------------------------------------------ |
| `NONE`                    | request        | будь-хто, крім себе    | `PENDING`                  | `Notification(FRIEND_REQUESTED)` отримувачу            |
| `DECLINED`                | request        | будь-хто з пари        | `PENDING`                  | те саме; ініціатор перезаписується                     |
| `PENDING`                 | request        | **отримувач**          | `ACCEPTED`                 | зустрічний запит = згода; `FRIEND_ACCEPTED` ініціатору |
| `PENDING`                 | request        | ініціатор              | ✗ 409 `FRIENDSHIP_EXISTS`  | —                                                      |
| `PENDING`                 | accept         | **отримувач**          | `ACCEPTED`                 | `FRIEND_ACCEPTED` ініціатору                           |
| `PENDING`                 | accept/decline | ініціатор              | ✗ 403 `FORBIDDEN`          | не можна відповісти на власний запит                   |
| `PENDING`                 | decline        | отримувач              | `DECLINED`                 | сповіщення немає                                       |
| `PENDING`                 | remove         | будь-хто з пари        | видалення                  | скасувати свій запит або прибрати чужий                |
| `ACCEPTED`                | remove         | будь-хто з пари        | видалення                  | **активні `Loan` не чіпаються** (§5.2)                 |
| будь-який, крім `BLOCKED` | block          | будь-хто з пари        | `BLOCKED`                  | `blockedById` = актор                                  |
| `BLOCKED`                 | remove         | **лише `blockedById`** | видалення                  | розблокування                                          |
| `BLOCKED`                 | будь-що інше   | будь-хто               | ✗ 403 `FRIENDSHIP_BLOCKED` | —                                                      |

Чотири рішення, які варто назвати вголос:

- **`DECLINED` не вирок.** Повторний запит після відмови дозволений: інакше одне випадкове «Відхилити» закриває пару назавжди, а §6.2 не дає способу це скасувати. Від настирливості захищає rate limiting (§11, 30 запитів на годину) і блокування.
- **Зустрічний запит авто-приймається.** Обидві сторони висловили той самий намір; змушувати другого шукати вхідний запит — тертя без сенсу. Наслідок для фронту: `POST /friends/requests` може повернути `FRIENDS`, і читати треба `relation` з відповіді, а не припускати `REQUEST_SENT`.
- **Відкликати власний запит — це `remove`, а не `decline`.** Після скасування власного запиту сліду `DECLINED` лишатися не повинно.
- **Сповіщень рівно два.** §7.5 перелічує `FRIEND_REQUESTED` і `FRIEND_ACCEPTED` — і все. «Вас відхилили» нікому не допомагає, «вас заблокували» ще й підказує завести другий акаунт.

### Конкурентність

Сирий `SELECT … FOR UPDATE` тут не потрібен — §5.2 вимагає його для `Copy`, де конфліктують стан рядка й стан лоану; у дружби конфлікт лише за один рядок.

- **Два одночасні `INSERT`** (обидва натиснули «додати» разом) ловить `@@unique([userAId, userBId])`. Той, хто програв, отримує `P2002`, і вся транзакція повторюється — на другому проході рядок суперника вже видно, тож сценарій сходиться до `ACCEPTED`, а не до 409. Повтор ловиться **зовні** транзакції навмисно: порушення обмеження перериває транзакцію Postgres цілком, і продовження в ній упало б з `25P02`.
- **Одночасні зміни наявного рядка** (accept із двох вкладок) тримає умова на `status` у самому `UPDATE` плюс перевірка `count === 1` — той самий оптимістичний прийом, яким `AuthService` тримає одноразовість токенів із листів.
- **Застарілий id запиту.** `PATCH /friends/requests/:id` адресує конкретний рядок, тож рядок і читається за `id` — **усередині** тієї самої транзакції, що його змінює. Читати за id зовні, а змінювати за парою було б помилкою: `cuid` видаленого рядка ніколи не повертається, тож між двома читаннями запит можна скасувати й створити новий для тієї самої пари — і стара вкладка з давнім id прийняла б щойно створений чужий запит. Різницю між «адресуємо людину» і «адресуємо рядок» несе тип `FriendshipTarget`, а розвʼязує її `FriendsService.locate()`.

### `blockedById` — відхилення від §4.3

Схема §4.3 має `requestedById`, але не має поля «хто заблокував». Без нього статус `BLOCKED` симетричний: неможливо ні відрізнити «я заблокував» від «мене заблокували», ні вирішити, кому дозволено зняти блок. `requestedById` для цього не годиться — §4.3 прямо вимагає тримати ініціатора запиту окремо, і перевантажити його означало б втратити історію.

Тому в моделі зʼявилося `blockedById String?` — з повноцінним зовнішнім ключем на `User` (`ON DELETE CASCADE`). На відміну від `requestedById`, який лишається голим рядком, тут від поля залежить **право**: знімати блок може лише той, хто в ньому записаний. Право не можна тримати на значенні, якого база не перевіряє.

Решту гарантує CHECK `friendship_block_author_valid`:

```sql
CHECK (
  CASE
    WHEN "status" = 'BLOCKED'::"FriendshipStatus"
      THEN "blockedById" IS NOT NULL
           AND ("blockedById" = "userAId" OR "blockedById" = "userBId")
    ELSE "blockedById" IS NULL
  END
)
```

Три вимоги одним виразом: `BLOCKED` → автор є; автор — один з учасників пари; не-`BLOCKED` → автора немає.

**Чому `CASE`, а не кон'юнкція порівнянь.** CHECK у PostgreSQL пропускає рядок, коли вираз дає `TRUE` **або `NULL`** — і на цьому такі перевірки тихо перестають працювати. Наївне `blockedById IN ("userAId", "userBId")` для `NULL` дає `NULL`, тобто рядок без автора проходить. Тут кожна гілка повертає строго `TRUE` або `FALSE`: у гілці `BLOCKED` `NULL IS NOT NULL` → `FALSE`, а `FALSE AND NULL` → `FALSE`; гілка `ELSE` — це `IS NULL`, яке NULL не буває; сам предикат `WHEN` теж не буває NULL, бо `status` — `NOT NULL`. Перевірка fail-closed: щоб пройти, рядок мусить бути явно правильним.

Порядок спрацювання варто знати: CHECK'и PostgreSQL перевіряє під час вставки кортежу, а FK — тригером після неї. Тому неіснуючий `blockedById` відсікає саме CHECK (він завідомо не дорівнює ні `userAId`, ні `userBId`), і FK як окрема причина відмови недосяжний. Його цінність — у каскаді при видаленні користувача та в тому, що право не висить на неперевіреному рядку.

Розблокування — це `DELETE /friends/:userId` від того, хто в `blockedById`. Окремого маршруту §8 не має, і заводити його понад специфікацію підстав немає: «прибрати звʼязок» — одна дія. Дістатися до кнопки можна пошуком: заблокована пара не потрапляє ні в друзі, ні в запити, але в результатах пошуку має `relation = BLOCKED_BY_ME`.

**Відоме обмеження:** один рядок несе одного блокувальника, тож поки пара заблокована, друга сторона не може заблокувати у відповідь — вона отримає 403. Захист від цього не страждає (блокування вже симетричне в частині доступу), але якщо колись знадобиться напрямок, це буде окрема таблиця `Block`, а не друге поле тут.

### Матриця §9

Правила видимості живуть у `apps/api/src/access/` і поділені надвоє навмисно:

- **`visibility.ts` — чисті функції.** `strictestVisibility`, `isVisibleTo`, `copyVisibleTo`, `holderNamesVisibleTo`. Ні Prisma, ні Nest: рішення «чи видно» — це порівняння двох enum'ів і однієї ролі, а не запит. Тому матриця §9 покривається unit-тестом повністю й без PostgreSQL.
- **`AccessService` — те, що ходить у базу.** `findPair`, `roleOf`, `isBlocked`, `assertNotBlocked`, `relationsWith`. Це єдине місце, звідки читається `Friendship` заради авторизації.

Ключове правило §9: **видимість примірника = найсуворіше з видимості бібліотеки та самого примірника** (`PRIVATE` > `FRIENDS` > `PUBLIC`). `PUBLIC`-примірник у `PRIVATE`-бібліотеці лишається схованим — інакше одне поле на примірнику мовчки скасовувало б налаштування профілю. Імена тримачів (§6.6) власник бачить завжди, друг — за `showHolderNames`, сторонній — ніколи, навіть з увімкненим прапорцем.

**Ролей чотири, а не три.** До `OWNER` / `FRIEND` / `OTHER` додається `BLOCKED`, і це не формальність. §6.2 каже «заблокований не бачить бібліотеку» — без застережень про `Visibility`. Якби блокування зводилося до «стороннього», `PUBLIC`-бібліотека лишалася б видимою заблокованому, тобто блокування мовчки не працювало б саме для тих, хто відкрився світу. Перевірка ролі `BLOCKED` стоїть **першою** в кожній функції: блокування сильніше за будь-яку видимість, і порядок тут — це саме правило, а не оптимізація. Заблокованому недоступні бібліотека, примірники, історія й імена тримачів — за будь-якого значення `Visibility` та `showHolderNames`.

**Про споживачів.** `findPair`, `assertNotBlocked` і `relationsWith` викликають модуль дружби та пошук людей. `roleOf` разом із `isVisibleTo`, `copyVisibleTo` і `holderNamesVisibleTo` довгий час викликалися **лише з тестів** — і саме заради цього моменту трималися: перший реальний споживач — `GET /users/:id/library`. Ставка виправдалася буквально: модуль бібліотеки не написав жодного власного `findFirst` по `Friendship`, і §9 лишилася таблицею, а не набором умов, що розповзаються по контролерах.

### Сповіщення

`FRIEND_REQUESTED` / `FRIEND_ACCEPTED` ідуть через ту саму `NotificationsService.create()`, що й переходи §5.1: у тій самій транзакції, що й зміна дружби (§7.3, правило 1), лягає рядок `Notification` (`payload` — `{ actorId, friendshipId }`) і по рядку `NotificationDelivery` на кожен канал, увімкнений матрицею §7.6 для цього користувача й типу. Порожній список каналів можливий (усі три вимкнені) — `Notification` при цьому все одно створюється, він і є історія.

Фактична відправка — після коміту й лише з диспетчера (§7.3, правило 2; §7 нижче). Тут не виконується жодного мережевого виклику.

Читання сповіщень описане в розділі [Сповіщення](#сповіщення-1).

## Каталог і бібліотека

### Ендпоінти

```
GET    /api/v1/catalog/discover?q=…&scope=CIRCLE|ALL&availability=AVAILABLE|ANY&language=…&translation=ANY|ORIGINAL|TRANSLATED&page=…&pageSize=…  примірники «Доступні від друзів»; CIRCLE за замовчуванням, q необов’язковий лише в CIRCLE
GET    /api/v1/works/:id/holders?translationId=…|original&availability=ANY|AVAILABLE  «Хто має цю книжку?» — друзі глядача, згруповано за перекладом (301 на канонічний твір)
GET    /api/v1/catalog/search?q=…&page=…&pageSize=…  пошук метаданих Work + Author для майстра додавання
GET    /api/v1/catalog/search/candidates?q=…&page=…&pageSize=…  кандидати майстра (§6.3 крок 2, 7c); без page/pageSize — перший екран для перевірки дублікатів
GET    /api/v1/catalog/search/external?q=…&page=…&pageSize=…  пошук за назвою в Open Library і Google Books (Етап 9)
GET    /api/v1/catalog/lookup?isbn=…         автозаповнення форми з зовнішнього провайдера (7b)
GET    /api/v1/works/:id
POST   /api/v1/works                         { title, origLang, firstPubYear?, description?, authors[] }
POST   /api/v1/works/:id/translations        { translator, lang, sourceLang, year?, isAbridged?, hasNotes?, notes? }
POST   /api/v1/works/:id/editions            { translationId?, publisher?, year?, isbn13?, pageCount?, coverUrl?, format? }
GET    /api/v1/works/:id/translations        упорядковані за score, з ознаками §10.3
GET    /api/v1/editions/:id
PATCH  /api/v1/works/:id                     виправлення metadata + expectedRevision (8e)
PATCH  /api/v1/translations/:id              те саме для перекладу (8e)
PATCH  /api/v1/editions/:id                  те саме для видання (8e)

GET    /api/v1/me/library                ?status=&lang=&q=
POST   /api/v1/me/library                { editionId, condition?, note?, visibility?, acquiredAt?, entryMethod? }
PATCH  /api/v1/me/library/:copyId
DELETE /api/v1/me/library/:copyId
GET    /api/v1/me/library/out            currentHolderId ≠ ownerId
GET    /api/v1/me/library/borrowed       currentHolderId = me AND ownerId ≠ me
GET    /api/v1/users/:id/library

GET    /api/v1/me/wishlist               список, кожен пункт — з проєкцією Work (7e)
POST   /api/v1/me/wishlist               { workId } — ідемпотентно, 200 і на повтор
DELETE /api/v1/me/wishlist/:workId

GET    /api/v1/me/activation             прогрес до 10 книг (8h-1): ownedCopyCount/target/hasReachedTarget/nextAction
POST   /api/v1/me/library/imports/preview                { format?, contentBase64 } — без доменних записів (8f-2)
GET    /api/v1/me/library/imports/:id                    власна чернетка; чужий id — 404 (8f-2)
PATCH  /api/v1/me/library/imports/:id/rows/:rowNumber    EDIT | CHOOSE | SKIP | RESTORE | RETRY + expectedRowVersion
POST   /api/v1/me/library/imports/:id/commit             atomic, ідемпотентний, 200 (8g)
```

`GET /works/:id` і `GET /works/:id/translations` зі старим (змерженим) `workId` не віддають 404 — вони резолвлять канонічний `Work` (§6.3, R4) і відповідають 301 з `Location` та `canonicalWorkId` у тілі; деталі — у розділі [Мерж дублікатів — адмінська команда](#мерж-дублікатів--адмінська-команда).

### Ланцюг §3 лишається ланцюгом

`Work → Translation → Edition → Copy` — чотири сутності, і жодна не має полів іншої. Відповіді `/works/:id` і `/catalog/search` містять метадані без власників. Окремий автентифікований `/catalog/discover` поєднує метадані з доступними фізичними примірниками й застосовує матрицю видимості §9 до кожного власника та примірника; він повертає лише видимих власників і кількість їхніх доступних примірників.

Кількість примірників — це `COUNT` рядків `Copy` (§3), тож у `POST /me/library` немає й не може бути поля «скільки»: два однакові томи — два запити.

### Нормалізація живе в БД, а не в TypeScript

`titleNorm` мусить збігатися з нормалізованим пошуковим запитом **символ у символ**, інакше fuzzy мовчки не знаходить нічого. Тому визначення одне — SQL-функція `bookswap_norm`, і нею користуються всі: запис `Work.titleNorm`, запис `Author.nameNorm`, нормалізація запиту в пошуку, фільтр `?q=` в бібліотеці й `prisma/seed.ts`.

TS-копії тут бути не може, і це перевірено на живій базі:

```
lower(unaccent('Café Zürich Їжак'))  →  cafe zurich їжак
```

Postgres знімає латинську діакритику, але українські літери лишає собою. Наївне зняття діакритики через NFD у JS (саме таке було в seed) перетворило б `Їжак` на `іжак` — і пошук розійшовся б на першому ж слові з `ї` чи `й`.

Ціна — один round trip на запис у каталог. Створення твору рідкісне й обмежене rate limiting'ом (§11); розсинхрон нормалізації ціни не має.

### Пошук: `%`, а не `similarity() > 0.3`

§6.3 описує поріг як `similarity(titleNorm, $1) > 0.3`, але **`similarity()` не використовує GIN-індекс** — індексований лише оператор `%`, який читає поріг із `pg_trgm.similarity_threshold`. Тому пошук іде в транзакції, яка спершу фіксує поріг через `set_config('pg_trgm.similarity_threshold', '0.3', true)`, і далі використовує `%`. Дефолт у Postgres і так 0.3, але покладатися на налаштування чужого сервера означало б мати різну поведінку пошуку локально й у проді.

До `%` додано ще `LIKE '%…%'`. Причина арифметична: триграмна схожість «шан» проти «шантарам» дорівнює рівно 0.3, тобто **не** проходить поріг, а «ґре» проти «ґреґорі девід робертс» — узагалі 0.13. Пошук замовкав би саме тоді, коли людина тільки почала друкувати. `LIKE` з обома боками теж лягає на триграмний GIN-індекс, тож ця гілка не робить запит послідовним скануванням. Символи `%` і `_` у запиті екрануються — інакше «100%» став би шаблоном «усе підряд».

`LIKE` стоїть на **обох** колонках — і `titleNorm`, і `nameNorm`, — в обох запитах. Асиметрія тут не помітна одразу й дає зіпсовану видачу: короткий фрагмент імені знаходив автора в списку `authorMatches`, але жодної його книжки в `results`. Це закріплено e2e-регресією «короткий фрагмент імені автора знаходить і його твір, і його самого».

Сирим лишається рівно ранжування: запит повертає **тільки id і оцінки**, а самі записи підтягує типізований `findMany`. Це перший і поки єдиний `$queryRaw` у продакшн-коді.

### `Author.nameNorm` — відхилення від §4.4

§4.4 дає `Author` лише сире `name` з GIN-індексом по ньому. Але `similarity()` регістрозалежна: «ґреґорі» проти «Ґреґорі Робертс» дає майже нуль спільних триграм, тобто пошук за автором через такий індекс просто не працює. Тому додано `nameNorm` — дзеркало наявного `Work.titleNorm`, заповнюване тією ж `bookswap_norm`. GIN-індекс `author_name_trgm_idx` переїхав на неї; звичайний `@@index([nameNorm])` лишається для точного пошуку.

Колонка **не унікальна**, і це продуктове рішення: тезки бувають. Автор ніколи не підбирається автоматично за збігом імені — `POST /works` приймає або `authorId` наявного, або `name` нового, рівно одне з двох. Кандидатів показує інтерфейс (їх віддає той самий `/catalog/search` окремим полем `authorMatches`), а вибір робить людина. Мовчки звести двох людей в одну гірше, ніж лишити дублікат: дублікат видно й можна змерджити (§6.3), а зрощені автори втрачають межу назавжди.

### Що можна робити з примірником

`PATCH /me/library/:copyId` міняє `condition`, `note`, `visibility`, `acquiredAt` — і `status`, але лише між `AVAILABLE` та `UNAVAILABLE` (§4.5: «власник тимчасово не дає»).

- `RESERVED` і `LENT_OUT` клієнт передати не може **в принципі**: у схемі запиту стоїть звужений enum із двох значень, тож вони відпадають на валідації з 400, а не на бізнес-перевірці. Цими станами керує виключно стейт-машина §5.
- `COPY_STATUS_LOCKED` (409) спрацьовує **тільки якщо тіло містить `status`**, а книжка не вдома або має лоан у `APPROVED`/`HANDED_OVER`.
- Решта полів не блокується ніколи. Нотатка про стан книжки потрібна власнику саме тоді, коли її хтось тримає, а `visibility` ортогональна до `status` за §4.5.

Умова стоїть у самому `updateMany`, а не перевіркою перед ним: між читанням і записом лоан може змінити стан, і гонку мусить розвʼязати база — той самий оптимістичний прийом, що у `FriendsService`.

**Видалення** заблоковане, поки є лоан у `APPROVED` або `HANDED_OVER` (§5.2). Це не формальність: `Copy → Loan` каскадний, тож без заборони видалення примірника стерло б **історію позичань**, яка в цій моделі живе виключно в `Loan` (§4.6). Перевірка теж усередині `deleteMany`.

### Три проєкції примірника

Не одна схема з опційними полями, а три різні — і це не дублювання:

| Проєкція             | Кому                     | Що видно                                                                                                                |
| -------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `ownCopySchema`      | власнику                 | усе, включно з `note`, `acquiredAt`, `visibility`; плюс `activeLoan` і `pendingRequestCount`                            |
| `visibleCopySchema`  | гостю бібліотеки         | статус, стан, `isHome`, тримач — за §6.6; плюс `myActiveLoan` (**тільки свій** лоан), `canRequest` і `expectedReturnAt` |
| `borrowedCopySchema` | тому, у кого чужа книжка | статус, стан і **власник** — інакше нема кому вертати; плюс лоан, яким книжка сюди потрапила                            |

Контекст позичання підпорядкований тому самому правилу: гість бачить лише власний лоан, а `pendingRequestCount` (скільки ще людей у черзі) існує **тільки** у власника. `canRequest` — capability, обчислена **сервером**, а не здогад інтерфейсу. Навіщо ці поля взагалі — у розділі [Стан кнопки «Попросити»](#стан-кнопки-попросити).

§9 вимагає, щоб приватне **не віддавалося з API**, а не ховалося в UI, і єдиний надійний спосіб це гарантувати — щоб приватного поля не існувало у відповідній функції взагалі. Одна проєкція з прапорцями рано чи пізно віддала б нотатку не тому, кому слід. Це перевіряється двічі: unit-тестом маперів і e2e-тестом, який шукає заборонені ключі в **сирому** тілі відповіді (розібране схемою тіло сховало б витік, бо zod зрізає зайве).

Лічильники в чужій бібліотеці рахують лише видимі примірники: «×1», а не «×2», — інакше саме число казало б, що є ще одна книжка, яку від вас сховали.

### Групування за виданням

`GET /me/library` віддає групи («Шантарам ×3 · 2 вдома, 1 у Марка»), але окремі `Copy` лишаються поштучно всередині: у них різні стани, різні нотатки й різні майбутні лоани (§3). Групування — чиста функція `groupByEdition()` із проєкцією елемента ззовні, тож та сама логіка обслуговує всі три ролі, не знаючи про жодну з них.

Фільтр `lang` — це мова **видання**: `Translation.lang`, а для видання мовою оригіналу (`translationId = null`) — `Work.origLang`. Різниця не косметична: том англійською в оригіналі й том англійського перекладу з японської — різні речі на полиці.

### Видимість чужої бібліотеки

`GET /users/:id/library` проходить три різні перевірки, і жодну не можна пропустити:

1. `AccessService.roleOf()` — роль (`OWNER` / `FRIEND` / `OTHER` / `BLOCKED`);
2. `isVisibleTo(role, owner.libraryVisibility)` — доступ до сторінки взагалі;
3. `copyVisibleTo(role, libraryVisibility, copy.visibility)` — на кожен примірник, **найсуворіше з двох** (§9).

Заблокований отримує 403 `FRIENDSHIP_BLOCKED` навіть до `PUBLIC`-бібліотеки, закрита бібліотека — 403 `FORBIDDEN`. Примірники фільтруються в застосунку, а не SQL-умовою: правило §9 живе однією чистою функцією, і переписати його запитом означало б завести другу реалізацію тієї самої матриці. Обсяг тут — домашня полиця, не стрічка.

Це перший реальний споживач `AccessService.roleOf()` і чотирьох чистих функцій `visibility.ts`: до цього етапу вони викликалися лише з тестів.

### Валідація каталогу

- **ISBN-13** — з контрольною сумою (§11), а не «тринадцять цифр»: `isbn13` унікальний, і одна помилкова цифра назавжди займає чужий номер, бо редагування метаданих у v1 немає. Перевіряється й префікс Bookland (978/979) — інакше будь-який штрихкод із пляшки мінералки пройшов би, бо алгоритм суми в EAN-13 той самий.
- **Мови** — повний список 184 кодів ISO 639-1, а не `/^[a-z]{2}$/`: «zz» має відхилятися.
- Обидва правила живуть у `packages/shared` **функціями**, а декоратори `@IsIsbn13()` / `@IsLanguageCode()` у `apps/api` лише підключають їх. §11 вимагає два механізми валідації, але саме правило дублювати не можна: переписана вдруге контрольна сума розійшлася б із першою правкою, і тест парності цього б не побачив — він порівнює вироки, а не джерела.

Відома розбіжність механізмів, зафіксована тестами: **невідомі поля** zod зрізає, а `forbidNonWhitelisted` відхиляє весь запит. Обидва результати безпечні — зайве поле не доїжджає до Prisma в жодному разі.

### Rate limiting на запис (§11, R2)

`POST /works`, `/works/:id/translations` і `/works/:id/editions` мають спільний ліміт — за замовчуванням 30 запитів на годину, конфігурується через `CATALOG_WRITE_RATE_LIMIT` і `CATALOG_WRITE_RATE_WINDOW_MS` (`.env.example`). Перевищення дає 429 з `code: TOO_MANY_REQUESTS`.

Лічильник, як і решта rate limiting'у в проєкті (§11), живе в пам'яті процесу: не переживає рестарт і не ділиться між кількома інстансами API. На одному процесі цього достатньо; Redis §2 явно виключає зі стека v1. Свідома межа саме цієї стадії, а не недогляд.

`@Throttle` фіксує значення в момент декорування контролера, тобто до того, як `ConfigModule` встигає завантажити `.env` (порядок `import` у `app.module.ts`). Тому `CATALOG_WRITE_RATE_LIMIT`/`CATALOG_WRITE_RATE_WINDOW_MS` у `catalog.controller.ts` — не числа, а функції: `@nestjs/throttler` викликає їх при кожному запиті, вже після того, як оточення точно завантажене (`apps/api/src/common/rate-limit.config.ts`).

### ISBN-lookup і дедуп-кандидати (§6.3, підетапи 7b–7d)

`GET /catalog/lookup?isbn=` — автозаповнення форми, не джерело правди (§6.3): за провайдером стоїть інтерфейс `BookLookupProvider`, а `FallbackBookLookupProvider` послідовно питає Open Library, Google Books і, якщо задано `ISBNDB_API_KEY`, ISBNdb. Помилка одного джерела не зупиняє наступне. Результат приймається лише тоді, коли джерело повернуло точний нормалізований ISBN; схожий результат не підставляється як видання. У тестах усі HTTP-виклики замокані. Відповідь нормалізована (`title`, `authors`, `publishedYear`, `language`, `publisher`, `description`, `pageCount`, `format`, `coverUrl`, `source`, `externalId`, `workExternalId`) — усі поля опційні, крім `title`. `externalId` і сильний Open Library-збіг `workExternalId` зберігаються лише як довідкова metadata кешу й ніколи не стають FK або залежністю для створення `Work`/`Edition`.

**Кожне поле описує конкретне ISBN-видання, не абстрактний твір** (cleanup Stage 7, `packages/shared/src/contracts/lookup.ts`): `publishedYear` — рік публікації саме цього видання, тобто `Edition.year`, і **ніколи** не потрапляє в `Work.firstPubYear` — окремого work-level поля «рік першої публікації» провайдер не повідомляє, тож це поле лишається порожнім і редагованим руками; `publisher`/`coverUrl` теж належать `Edition`; `language` — мова тексту цього видання, нормалізована до ISO 639-1 (`languageCodeSchema`, а не довільний рядок) і призначена лише для `Translation.lang` — у моделі немає окремого `Edition.lang`, а мову оригіналу твору (`Work.origLang`) і мову, з якої перекладено (`sourceLang`), провайдер не повідомляє й вгадувати заборонено. Open Library кодує мову трибуквеним MARC-кодом (`/languages/eng`) — `OpenLibraryLookupProvider` нормалізує його в ISO 639-1 сам (`normalizeOpenLibraryLanguage`), невідомий код лишає поле порожнім. Розкладання нормалізованого результату по чернетках кроків майстра — чиста функція `apps/web/app/lib/lookup-mapping.ts` (`mapLookupResultToDraft`), покрита unit-тестами окремо від React.

Кеш — таблиця `ExternalBookLookup` (`isbn` PK, нормалізований payload, `fetchedAt`), TTL успішного результату 30 днів (`CATALOG_LOOKUP_CACHE_TTL_MS`). Відповідь «жодне джерело не знає ISBN» теж кешується, але лише на `CATALOG_LOOKUP_NEGATIVE_CACHE_TTL_MS` (дефолт 24 години), щоб нове видання швидко стало видимим після індексації. Попадання в кеш не витрачає ліміт зовнішнього провайдера — обидва лічильники, кеш і ліміт, навмисно незалежні. Увесь каскад обмежений окремим таймаутом (`CATALOG_LOOKUP_TIMEOUT_MS`, дефолт 5с) → 504 `CATALOG_LOOKUP_TIMEOUT`; помилка всіх доступних джерел чи порожня відповідь → `CATALOG_LOOKUP_PROVIDER_ERROR` (502) або `CATALOG_LOOKUP_NOT_FOUND` (404), а не 500. Невалідний ISBN відхиляється DTO ще до будь-якого зовнішнього виклику. Ендпоінт має власний бакет rate limiting (`CATALOG_LOOKUP_RATE_LIMIT`/`_WINDOW_MS`) окремо від `CATALOG_WRITE_RATE_LIMIT` вище.

**Налаштування Google Books на деплої.** Увімкніть Books API у Google Cloud-проєкті, створіть серверний API-ключ і задайте `GOOGLE_BOOKS_API_KEY` в оточенні API-сервісу, після чого перезапустіть його. Ключ має дозволяти Books API, а проєкт — мати доступну квоту. [Документація Google](https://developers.google.com/books/docs/v1/using#APIKey) вимагає ідентифікувати запити ключем або OAuth-токеном; робота без ключа не гарантована й може завершитися `429 Quota exceeded`. Якщо Open Library не знайшла ISBN, Google Books повернула помилку, а ISBNdb вимкнено, результатом буде `502 CATALOG_LOOKUP_PROVIDER_ERROR`, а не «книгу не знайдено». Причина є в серверних логах `ISBN lookup … failed`; клієнтський текст `Internal server error` навмисно приховує деталі всіх 5xx. Такі помилки не кешуються — після виправлення конфігурації можна повторити запит без очищення кешу.

Читання кешу — `bookLookupResultSchema.safeParse`, не `.parse`: рядок `ExternalBookLookup.payload` може пережити зміну контракту (наприклад, звуження `language` до `languageCodeSchema`, cleanup Stage 7). Рядок, що не проходить актуальну схему, трактується як cache miss — сервіс іде до провайдера й перезаписує кеш свіжим валідним значенням, а не валить запит 500-ю і не підміняє поле мовчки (`lookup.service.spec.ts`). Оскільки `language` опційне, старі payload без цього поля лишаються валідними.

`GET /catalog/search/candidates?q=` — крок 2 флоу додавання книжки (§6.3): «можливо, це один із цих?» перед створенням нового `Work`/`Edition`. Точний ISBN дає прямий збіг `Edition`, інакше — той самий ранжувальник, що й `/catalog/search` (`rankWorks`, поріг `pg_trgm` зафіксований на транзакцію), але у формі кандидата з `Translation`, а не лише `Edition`. Гортається так само, як `/catalog/search` (`page`/`pageSize`, той самий `splitSearchPage`); без параметрів віддає перший екран — саме так його кличе перевірка дублікатів, яка від поточної сторінки майстра не залежить. Змержені `Work` (`mergedIntoId != null`) кандидатами не бувають.

`GET /catalog/search/external?q=` — пошук за **назвою** в зовнішніх каталогах ([Етап 9](docs/plan/stage-9-external-title-search.md)). Це **погоджене розширення §6.3**, а не реалізація наявної вимоги: специфікація описує зовнішні джерела вужче («лише автозаповнення форми: користувач вводить ISBN»), і `docs/specification.md` лишається незмінним — обсяг розширення зафіксовано в плані етапу.

Open Library і Google Books опитуються **паралельно**, кожен зі своїм дедлайном (`CATALOG_EXTERNAL_SEARCH_TIMEOUT_MS`), тож повільне джерело не тримає швидке. Відповідь **завжди 200**, навіть коли впали всі джерела: поле `sources[]` несе статус кожного (`OK` / `TIMEOUT` / `ERROR`), бо порожній `results` при `ERROR` означає «невідомо», а не «такої книжки немає». Локальні кандидати клієнт запитує окремо й малює одразу — секція «Знайдено в інших каталогах» доїжджає власним темпом і ніколи не блокує ні локальну видачу, ні ручне додавання.

**Aggregated discovery (Етап 9).** Один спільний `NetworkInventory` вирішує на сервері друзів/блок/`libraryVisibility ∧ Copy.visibility`/статус/поточного власника й `canRequest` (той самий предикат, що в `/users/:id/library`) — і для `/catalog/discover`, і для `/works/:id/holders`, тому екрани не можуть розійтися. `availability=AVAILABLE` (типово) віддає лише доступне вдома (гарантовано CHECK `copy_available_is_home`); `ANY` додає `RESERVED`/`LENT_OUT`/`UNAVAILABLE` зі статусом і **лише датою** повернення (`expectedReturnAt`) — без позичальника. Успадкований режим `scope=ALL` (PR #44) за узгодженням «варіант A» не розвивається: він вимагає `q` і відхиляє фільтри (`400 VALIDATION_ERROR`, правило `discoveryScopeViolation` у `shared`).

**Два режими пошуку.** `/catalog` — пошук доступних примірників ([рішення етапу](docs/plan/stage-9-owned-catalog-discovery.md)). За замовчуванням `scope=CIRCLE` показує власні та друзів; `scope=ALL` додає видимі публічні примірники інших користувачів. Відбір власників і примірників відбувається на сервері до ранжування й пагінації; зовнішні API тут не викликаються. Для точного ISBN потрібен доступний примірник саме цього видання. `total` і `hasMore` точні в межах локального ліміту матеріалізації 200 збігів.

**Пагінація майстра додавання** ([рішення етапу](docs/plan/stage-9-search-pagination.md)). `/catalog/new` показує наші збіги (у порядку рангу бази, до `CATALOG_SEARCH_MAX_MATCHES` = 200), за ними — зовнішній пул. `pageSize` ∈ {10, 20, 50} — кількість карток у **всьому** списку; сторінку розкладає чиста функція `splitSearchPage({ page, pageSize, localTotal })` з `packages/shared`. Обидва ендпоінти майстра самі рахують `localTotal` (`LocalMatches`), тож клієнт запитує обидві половини паралельно й незалежно. Локальна відповідь несе `total`/`hasMore` (точні, перелічені), зовнішня — `more: YES | NO | UNKNOWN` і `complete`. `UNKNOWN` — «доказу немає, але потоки не вичерпані» (не «ні»); `complete: false` — сторінка коротка лише через бюджет запиту (один блок), і клієнт повторює той самий запит, доки не `complete`. Зовнішній пул **лише дописується**: пул блоків `0..k` — префікс пулу `0..k+1`, тож показана сторінка не зсувається, а WORK, поглинутий єдиним виданням, лишається поглинутим. Зовнішні записи з ISBN нашого каталогу відкидаються сервером **до** нарізання сторінки. Загальної кількості результатів чи сторінок майстра немає. Неповні блоки (часткова відповідь Google Books) не позначаються `OK` і не кешуються.

**Кеш і ліміти.** Джерело читається **блоками** по `CATALOG_EXTERNAL_SEARCH_BLOCK_SIZE` сирих записів (дефолт 24), а сторінка ріжеться вже з того, що пройшло ворота релевантності й дедуплікацію: блок зазвичай покриває дві-три сторінки, і сторінки в його межах не коштують жодного звернення назовні. За один запит довантажується щонайбільше **один** блок, якого немає в кеші — другий гарантовано впирався б у дедлайн джерела й коштував би всіх результатів, а не останніх. Кеш — in-memory LRU з TTL (`CATALOG_EXTERNAL_SEARCH_CACHE_TTL_MS`, дефолт година) і склеюванням одночасних однакових запитів; ключ — джерело + нормалізований запит + індекс блоку + розмір блоку, помилки не кешуються. **Він окремий для кожного процесу й зникає з рестартом** — наявна `ExternalBookLookup` має `isbn` первинним ключем і запит за назвою вмістити не може. Ліміт провайдера тримає `ProviderRateLimiter` (`CATALOG_EXTERNAL_SEARCH_MIN_INTERVAL_MS`): [Open Library документує](https://openlibrary.org/developers/api) 1 запит/с без ідентифікації і 3 — з `User-Agent`, що несе контакт. `@Throttle` на ендпоінті рахує кожного клієнта окремо й сумарний потік назовні не обмежує взагалі — саме тому потрібні обидва механізми.

**Автопідказки під час введення** ([план, §11](docs/plan/fast-book-add.md#11-автопошук-під-час-введення)). `GET /me/library/add-search/suggest` (наш каталог, `q` ≥ 2, до 8 елементів) і `…/suggest/external` (`q` ≥ 3) — фіксований режим без `page`/`pageSize`. Зовнішня половина опитує **Open Library і Google Books паралельно — по одному HTTP-запиту до кожного** (список бере з `EXTERNAL_SEARCH_PROVIDERS`, тож нове джерело долучається без змін), нічого не дочитує й не стоїть у черзі за слотом `ProviderRateLimiter` (`tryAcquire` окремо на джерело, не частіше ніж раз на `CATALOG_EXTERNAL_SUGGEST_MIN_GAP_MS`). Кеш підказок — окремий режим у ключі й окремий LRU (`CATALOG_EXTERNAL_SUGGEST_CACHE_MAX_ENTRIES`); помилки, відмови й 429 не кешуються. Відповідь 429 від провайдера охолоджує джерело на `Retry-After` (1 с…5 хв; без заголовка — `CATALOG_EXTERNAL_RATE_LIMIT_COOLDOWN_MS`). **Межа бюджету:** limiter, кеш і `@Throttle` — per-process, тож реальна стеля до провайдера множиться на кількість інстансів API (≤ 60 стартів викликів/хв на джерело на інстанс для пошуку за назвою; підказки — ≤ 30/хв на джерело); ISBN lookup і `fetchVolume` у цей limiter не входять.

Перед створенням нового `Work` вибір зовнішнього запису проходить **перевірку дублікатів** через той самий `/catalog/search/candidates`: спершу за ISBN, якщо він є, далі за назвою й першим автором. Збіг за назвою подається як питання, а не як висновок — тезки трапляються й серед книжок. Запит, що сам є валідним ISBN, зовнішній пошук за назвою не запускає: на нього вже відповідає `/catalog/lookup`, і чинна ISBN-поведінка незмінна.

У web (`apps/web/app/catalog/new`) обидва ендпоінти складаються в один флоу: пошук за назвою або ISBN показує кандидатів, і залежно від того, що знайшлося, — одна з гілок §6.3 (наявне видання → тільки `Copy`; наявний твір → нові `Translation`/`Edition`; нічого → повний ланцюг `Work → Translation → Edition → Copy`). Дані з lookup підставляються у форму й лишаються редаговані до збереження; 429, 504 і помилка провайдера мають окремі зрозумілі повідомлення (`lib/catalog-errors.ts`).

Гілка «наявний `Work`» несе lookup-чернетку далі так само, як гілка «нічого не знайдено»: вибір твору зі списку кандидатів (`onFoundWork`) передає й `BookLookupResult`, і вже наявні `Translation` цього твору в крок перекладу. Якщо серед них є підхожий — кнопка «Використати цей переклад» веде одразу до нового `Edition` з тим `translationId`, без дублювання `Translation` (§6.3, п.12); якщо ні — форма нового перекладу лишається, з тим самим mapping, що й у гілці «нічого не знайдено». Сам `Work` при цьому ніколи не редагується повторно: наявний твір не отримує ні POST-запиту на оновлення метаданих, ні чужого `firstPubYear` з lookup.

### Вішлист (§6.5, підетапи 7e–7f)

`WishlistItem` адресує `Work`, не `Edition`/`Copy` (§6.5): «хочу прочитати» не залежить від того, яке видання зрештою трапиться в друга. Унікальність — `(userId, workId)`; повторне додавання ідемпотентне — `POST /me/wishlist` завжди відповідає 200 з тим самим пунктом, «створено» і «вже було» не різні результати з погляду клієнта. `DELETE /me/wishlist/:workId` знімає позначку.

`GET /users/:id/library` і `GET /me/library` несуть `inWishlist` на кожній групі за виданням (§6.5: «позначка, які з них у вішлисті користувача») — мітка одна на `Work`, а не на кожен `Copy`, бо вішлист про твір, а не про конкретний примірник. У web (`/wishlist`) список і кнопка додати/прибрати на сторінці твору (`wishlist-button.tsx`) оновлюються оптимістично й відкочуються при помилці.

### Мерж дублікатів — адмінська команда

§6.3 називає злиття двох `Work` адмінським скриптом v1, тож HTTP-маршруту в нього немає. Запуск із кореня репозиторію:

```
pnpm --filter @bookswap/api run merge:works --from <workId> --into <workId>
```

Скрипт спершу перезбирає `apps/api`, потім запускає `dist/cli/merge-works.js`: інакше одного дня операція пішла б зі старого `dist`. Він піднімає не `AppModule`, а мінімальний `MergeCliModule` (конфіг + Prisma + `MergeService`) — сповіщенням, дайджесту й Telegram-боту нема чого прокидатися заради однієї транзакції.

**Операція незворотна.** Відкату немає: після неї `Edition`, `Translation`, `Review` і `WishlistItem` вихідного твору лежать на цільовому, а дублікати вішлиста видалені назовсім. Вихідний `Work` при цьому **не видаляється** — він лишається живим рядком із `mergedIntoId`, бо на нього можуть указувати зовнішні посилання. Перед запуском варто переконатися, що напрямок правильний: `--from` зникає з видачі, `--into` лишається канонічним.

Уся операція — одна транзакція. Часткове злиття гірше за нездійснене: половина видань на новому творі, половина на старому й уже прорідженим вішлистом — стан, з якого немає автоматичного виходу.

Коди виходу: `0` — злито, `1` — операцію не виконано, `2` — неправильний виклик. Відмови мають машиночитний `code`, який іде в лог:

| Код                                | Коли                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `WORK_MERGE_WORK_NOT_FOUND`        | немає твору з таким id                                                    |
| `WORK_MERGE_SELF`                  | `--from` і `--into` збігаються                                            |
| `WORK_MERGE_SOURCE_ALREADY_MERGED` | вихідний твір уже злитий кудись — сюди ж потрапляє повтор тієї самої пари |
| `WORK_MERGE_TARGET_ALREADY_MERGED` | ціль сама неканонічна; мержити треба в її канонічний твір                 |

Ці коди живуть у `apps/api/src/catalog/merge/merge-errors.ts`, а не в `API_ERROR_CODES`: останній — контракт між API і `apps/web`, і кодів, яких жоден HTTP-клієнт не побачить, у ньому бути не має.

Дві останні відмови — це один інваріант (R4 в `docs/plan/stage-7.md`): `mergedIntoId` завжди вказує на канонічний твір, тож розв'язання канонічності — рівно один крок, без ходіння по ланцюгу. Тримається він не лише перевірками: коли зливають твір, у який уже щось злили, усі вхідні `mergedIntoId` у тій самій транзакції переїжджають на нову ціль. `merge(A→B)`, а потім `merge(B→C)` дає `A→C` і `B→C`, а не `A→B→C`.

**Конфлікти.** Одна людина цілком могла оцінити обидва дублікати або додати обидва у вішлист:

- **`Review`** — рецензії не видаляються. Активною лишається новіша за `updatedAt`, друга отримує `archivedAt` і `archivedByMergeSourceId` й випадає з-під часткового унікального індексу `one_active_review_per_work_user`. Обидві переїжджають на канонічний твір. При однакових `updatedAt` виграє рецензія цільового твору — вторинний критерій заданий явно, бо покладатися на порядок рядків у вибірці не можна.
- **`WishlistItem`** — лишається ранішій за `createdAt`, другий видаляється: корисного вмісту в рядку немає. Тай-брейк той самий.

Рецензії переносяться сирим SQL, а не `updateMany`, і це не мікрооптимізація: `Review.updatedAt` має `@updatedAt`, тож `updateMany` переставив би його всім перенесеним рядкам на «зараз». Наступний мерж обирав би активну рецензію за тим, кого останнім зачепила адмінська операція, а не за тим, коли людина її редагувала.

Чого мерж **не** робить: не переносить `WorkAuthor` (§6.3 перелічує рівно чотири сутності, а вихідний твір лишається живим при своїх авторах), не дедуплікує однакові `Translation` і не перераховує `Work.ratingAvg` / `ratingCount` — останнє закриє етап §6.7 разом із самими рецензіями.

### Канонічне розв'язання і редирект (§6.3 R4, підетап 7h)

Мерж робить `Work` неканонічним, але не видаляє його — зовнішні посилання (закладки, лінки в чатах) мусять і далі відкриватися. `CanonicalWorkService.resolve()` тому стоїть **перед** кожним читанням за `workId`: `GET /works/:id` і `GET /works/:id/translations` спершу перевіряють `mergedIntoId`, і якщо він є — повертають `301` із заголовком `Location` на канонічний шлях (`/api/v1/works/<canonicalId>` чи `/api/v1/works/<canonicalId>/translations`) і тілом `{ code: WORK_MERGED, details: { canonicalWorkId, requestedWorkId } }`, яке читає клієнт, що не йде за редиректом (supertest, curl). `Cache-Control: no-store` — навмисно: `mergedIntoId` може переїхати вдруге (`merge(A→B)`, потім `merge(B→C)`), і закешований назавжди 301 тримав би людину на вже неканонічному `B`.

Глибина розв'язання рівно 1 — інваріант R4 з `docs/plan/stage-7.md`: `mergedIntoId` завжди вказує на канонічний твір, тож ланцюжок ходити не треба, і CLI мерджу сам про це дбає (переприв'язка вхідних `mergedIntoId` при мерджі вже змерженого твору, вище). Пошук (`/catalog/search`, `/catalog/search/candidates`) змержені `Work` як окремі позиції не показує.

`apps/web` виконує редирект на канонічний URL на клієнті: сторінка твору перевіряє `canonicalWorkId` у відповіді й веде користувача на новий шлях, а не показує 301 як помилку.

## Позичання

### Ендпоінти

```
POST   /api/v1/loans                  { copyId, message?, proposedDueAt? }
GET    /api/v1/loans                  ?role=owner|borrower&status=…
GET    /api/v1/loans/:id
POST   /api/v1/loans/recorded         { copyId, borrowerId, handedAt, dueAt? }   (Етап 10, 10e)
PATCH  /api/v1/loans/:id              { action: approve | reject | cancel |
                                                hand_over | return | mark_lost | recover |
                                                confirm_record | decline_record |
                                                withdraw_record | amend_record,
                                        note?, dueAt?, effectiveAt?, handedAt? }
```

Один `PATCH` із полем `action` замість шести маршрутів (§8): усі переходи проходять крізь одну точку, де живе валідація стейт-машини. Прямих ендпоінтів «підтвердити» чи «повернути» немає й не буде — кожен із них був би другим місцем, де ухвалюється рішення про перехід.

`dueAt` приймається **лише** разом із `approve`: термін повернення встановлює власник, погоджуючи запит. Правило про пару полів `class-validator` не виражає, тож воно живе в zod для фронту й перевіряється контролером — та сама навмисна розбіжність механізмів, що вже зафіксована для «оновити хоч щось» у `PATCH /me`.

### Стейт-машина

Рішення «чи можна» ухвалює **чиста** `resolveTransition()` у `loans/loan.transitions.ts`: ні Prisma, ні Nest, ні винятків HTTP. Це не стилістика — саме так правило §5 стає незламним. «Усі переходи через один сервіс» легко порушити наступним контролером; «рішення ухвалює функція без доступу до бази» порушити не можна, не переписавши той файл. Побічний ефект, заради якого це й робиться: уся таблиця §5.1 покривається unit-тестом без PostgreSQL — 84 комбінації «статус × дія × актор», перебрані вичерпно.

| Звідки        | Дія       | Хто                 | Куди          | Треба від `Copy`           | `Copy` після  | Тримач                     | Позначка      | Сповіщення                               |
| ------------- | --------- | ------------------- | ------------- | -------------------------- | ------------- | -------------------------- | ------------- | ---------------------------------------- |
| `REQUESTED`   | approve   | власник             | `APPROVED`    | `AVAILABLE`, удома         | `RESERVED`    | **не змінюється**          | `respondedAt` | `LOAN_APPROVED` + відхилення конкурентів |
| `REQUESTED`   | reject    | власник             | `REJECTED`    | —                          | не чіпається  | —                          | `respondedAt` | `LOAN_REJECTED`                          |
| `REQUESTED`   | cancel    | позичальник         | `CANCELLED`   | —                          | не чіпається  | —                          | —             | —                                        |
| `APPROVED`    | cancel    | **будь-хто з двох** | `CANCELLED`   | `RESERVED`, удома          | `AVAILABLE`   | —                          | —             | `LOAN_CANCELLED` другій стороні          |
| `APPROVED`    | hand_over | позичальник         | `HANDED_OVER` | `RESERVED`, удома          | `LENT_OUT`    | позичальник                | `handedAt`    | `LOAN_HANDED_OVER`                       |
| `HANDED_OVER` | return    | власник             | `RETURNED`    | `LENT_OUT`, у позичальника | `AVAILABLE`   | власник                    | `returnedAt`  | `LOAN_RETURNED`                          |
| `HANDED_OVER` | mark_lost | власник             | `LOST`        | `LENT_OUT`, у позичальника | `UNAVAILABLE` | **лишається позичальнику** | —             | —                                        |

Чотири рішення, які варто назвати вголос:

- **Підтвердження ≠ передача.** `APPROVED` не змінює `currentHolderId` (§5.2): книжка формально вдома, поки позичальник не натиснув «отримав». Без цього кроку статуси розсинхронізуються з реальністю в перший же тиждень.
- **`respondedAt` — це «власник відповів на запит»**, а не «востаннє щось сталося». Тому його ставлять лише `approve`, `reject` і авто-відхилення конкурентів. `REQUESTED → CANCELLED` лишає поле порожнім (відповіді не було), а `APPROVED → CANCELLED` **не перезаписує** значення від апруву. Окремих колонок під `CANCELLED` і `LOST` §4.6 не має, і вигадувати їх без вимоги специфікації не треба.
- **`reject` і `cancel` із `REQUESTED` не мають передумов на `Copy` і не чіпають його.** Власник міг після появи запиту перемкнути книжку в `UNAVAILABLE` — саме тоді прибрати висячий запит потрібно найбільше, і цей перехід не має права мовчки скасувати його рішення.
- **Дружба перевіряється лише на створенні.** Після появи лоану переходи авторизуються за `ownerId`/`borrowerId`. Це прямий наслідок §5.2: «видалення з друзів не скасовує активні лоани» — фізична книжка все одно в когось, і `return` мусить лишитися можливим. Повторна перевірка зробила б блокування інструментом утримання чужої речі.

### Запис наявної позики між друзями (Етап 10, крок 10e)

Власник записує книжку, яку вже віддав зареєстрованому другові (D6), — без вигаданих `REQUESTED`/`APPROVED`. Усі рішення — у тій самій чистій `resolveTransition()`, яка тепер отримує `origin`; дії request-flow над записом і дії запису над request-flow відмовляють (`409 LOAN_INVALID_TRANSITION`).

| Звідки                     | Дія             | Хто         | Куди                   | `Copy` після               | Побічні ефекти                                                                                                               |
| -------------------------- | --------------- | ----------- | ---------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| — (`POST /loans/recorded`) | —               | власник     | `PENDING_CONFIRMATION` | `RESERVED`, удома          | `RECORD_PROPOSED`, `LOAN_RECORD_PROPOSED`; `requestedAt = NULL`; чужі `REQUESTED` не чіпаються                               |
| `PENDING_CONFIRMATION`     | confirm_record  | позичальник | `HANDED_OVER`          | `LENT_OUT`, у позичальника | `handedAt` не перезаписується; `RECORD_CONFIRMED`; **лише тут** справжні конкуруючі `REQUESTED` → `REJECTED` зі сповіщеннями |
| `PENDING_CONFIRMATION`     | decline_record  | позичальник | `DECLINED`             | `AVAILABLE`                | `RECORD_DECLINED`; чужі `REQUESTED` лишаються чинними                                                                        |
| `PENDING_CONFIRMATION`     | withdraw_record | власник     | `CANCELLED`            | `AVAILABLE`                | `RECORD_WITHDRAWN`; чужі `REQUESTED` лишаються чинними                                                                       |
| `PENDING_CONFIRMATION`     | amend_record    | власник     | `PENDING_CONFIRMATION` | не змінюється              | лише `handedAt`/`dueAt`; `RECORD_AMENDED` із попередніми/новими значеннями (Q12: після підтвердження — `409`)                |

- **Ексклюзивність (M5).** `PENDING_CONFIRMATION` входить до `EXCLUSIVE_LOAN_STATUS` і до індексу `one_active_loan_per_copy`; примірник `RESERVED`, тож ніде не «доступний». Запис і подія, і сповіщення — в одній транзакції під `FOR UPDATE` на `Copy`.
- **Q6 — без auto-expiry.** Непідтверджений запис ніхто не скасовує сам; нагадування власнику (10e-r) відкладено рішенням PO (лише заготовка в плані).
- **Межі `origin`.** `/loans` віддає лише валідні позики: `RECORDED_EXISTING` зі статусом `REQUESTED`/`APPROVED`/`REJECTED` або без `handedAt`, а також `RECORDED_GUEST`, не проходять `asServedLoan` (`404`). `requestedAt` у контракті nullable; підпис визначає `origin`.
- **Приватність.** `PENDING_CONFIRMATION`, `DECLINED` і відкликаний запис (`CANCELLED` з `origin ≠ REQUESTED`) бачать лише сторони; `expectedReturnAt` для непідтвердженого запису чужим не віддається.
- **Аналітика.** `LOAN_RECORDED`, `LOAN_RECORD_CONFIRMED`, `LOAN_RECORD_DECLINED`, `LOAN_RECORD_WITHDRAWN` (`subjectUserId` — власник); у 13 кроків funnel не входять (Q9). Кроки core loop (`LOAN_HANDED_OVER` тощо) для записаних позик не пишуться.
- Докладніше — [execution plan §6.2–§6.3, §6.16](docs/plan/stage-10-real-world-history.md) і [runbook](docs/runbooks/stage-10-migration-rollback.md).

### Конкурентність

Апрув — це транзакція, яка одночасно підтверджує один лоан і відхиляє решту, тож без блокування власник апрувне два запити з двох вкладок (§5.2).

**Блокування без небезпечного попереднього читання.** `PATCH /loans/:id` адресує лоан, а блокувати треба `Copy`. Читати `Loan` поза транзакцією, щоб дізнатися `copyId`, не можна: таке читання і неавторизоване, і застаріле до моменту запису. Тому перший запит транзакції одразу і знаходить рядок, і бере лок:

```sql
SELECT c."id" AS "copyId"
FROM "Loan" l JOIN "Copy" c ON c."id" = l."copyId"
WHERE l."id" = $1
FOR UPDATE OF c
```

**Після локу `Loan` і `Copy` перечитуються заново** — і це обовʼязково. `FOR UPDATE OF c` під EvalPlanQual освіжає лише **заблоковану** таблицю; рядок `Loan` лишився б зі снапшоту, взятого до очікування на локу, і той, хто програв гонку, побачив би свій запит ще `REQUESTED` замість уже відхиленого.

**Авто-відхилення конкурентів** не покладається на `count` від `updateMany`: він каже «скільки», а сповіщення адресні. Конкуренти спершу читаються (id + `borrowerId`), потім оновлюються з умовою `status = REQUESTED`, потім перечитуються — і `LOAN_REJECTED` іде рівно тим, чий рядок справді змінився. Розбіжність між прочитаним і зміненим означала б, що припущення про лок зламалося, і краще впасти, ніж мовчки недорахувати сповіщень.

**`P2002` мапиться тільки на своє обмеження.** `isUniqueViolationOn(error, 'one_active_loan_per_copy')` звіряє назву; будь-яке інше порушення унікальності летить далі незміненим — сховати його під `LOAN_ALREADY_APPROVED` означало б упевнено збрехати клієнту про причину. Prisma 7 працює через драйвер-адаптер і кладе назву **часткового** індексу не в `meta.target` (там поля), а в `meta.driverAdapterError.cause.originalMessage`. Форма версійно залежна, тож вона не припускається, а **пінується тестом на живій базі**: `test/db/loan-constraints.db-spec.ts` викликає реальне порушення й перевіряє, що функція його впізнає, а порушення `User_email_key` — ні.

**Логування — після коміту, не в callback'у транзакції.** Лог усередині стверджував би, що перехід відбувся, навіть коли транзакцію відкотили, і розслідування пішло б хибним слідом. Транзакція повертає metadata (`loanId`, `from`, `to`, `actorId`, відхилені конкуренти), а `logger.log()` викликається на її результаті.

Тестів на це три, і жоден не заміняє інші:

- `test/db/loan-concurrency.db-spec.ts` — сирі `pg`-сесії: чи справді `FOR UPDATE` ставить другу транзакцію в чергу і чи ловить індекс другий `APPROVED` без нього;
- `test/loans-concurrency.e2e-spec.ts` — та сама гонка **крізь `LoanService` і HTTP**;
- `test/loans-rollback.e2e-spec.ts` — атомарність §7.3.

Голого `Promise.all` для конкурентного тесту **замало**: він сподівається, що два запити перетнуться, а на швидкій машині вони спокійно виконаються один за одним — і тест зеленітиме, нічого не перевіривши. Тому гонка влаштовується примусово: окрема сесія тримає лок на `Copy`, обидва апруви гарантовано стають у чергу (це підтверджується опитуванням `pg_stat_activity`, а не `sleep`), і лише потім лок відпускається. Перевіряється рівно один `APPROVED`, усі інші `REQUESTED` → `REJECTED`, `Copy.status = RESERVED`, `currentHolderId = ownerId` і **рівно одне** сповіщення кожному позичальнику.

Програвший за коректного локу отримує `LOAN_INVALID_TRANSITION`: перечитавши лоан під локом, він бачить його вже відхиленим. `LOAN_ALREADY_APPROVED` лишається для випадку, коли спрацював індекс, — і саме тому він існує, хоч дійти до нього майже неможливо.

### Атомарність

§7.3, правило 1: запис `Notification` — у **тій самій** транзакції, що й перехід; відправка назовні — після коміту. Обіцянку «в одній транзакції» неможливо перевірити на успішному шляху, тож `loans-rollback.e2e-spec.ts` ламає запис сповіщення підміною `NotificationsService` і вимагає, щоб разом із ним відкотилося все: ані рядка `Loan`, ані зміненого `Copy`, ані частково відхилених конкурентів.

### `isOverdue` — прапорець, а не статус

§5.2: прострочення виводиться як `status = HANDED_OVER AND dueAt < now()`. Окремий статус довелося б проставляти по крону, і він завжди відставав би. Рахує це сервер, а не клієнт: інакше два пристрої з різними годинниками показували б різне про ту саму книжку.

`dueAt` — день без часу, як `Copy.acquiredAt`. У базі лежить **кінець доби** того дня: «до 12 червня» означає «12-те ще твоє». З опівніччю людина ставала б боржником зранку того самого дня, який сама ж і назвала.

### Стан кнопки «Попросити»

`Copy.status` на це питання не відповідає: за §5.1 створення запиту примірника **не змінює взагалі**, тож після надісланого прохання книжка лишається `AVAILABLE`. Інтерфейс, що вирішує за статусом, дозволив би натиснути вдруге й отримати 409 — помилку, яку клієнт мав знати наперед.

Тому проєкції примірника несуть контекст позичання, і джерела в них **різні**, бо різні й питання:

| Поле                  | Де              | Що означає                                                      |
| --------------------- | --------------- | --------------------------------------------------------------- |
| `canRequest`          | чужа бібліотека | **чи можна натиснути кнопку** — рахує сервер (див. нижче)       |
| `myActiveLoan`        | чужа бібліотека | незавершений лоан **того, хто дивиться**; чужої черги не видно  |
| `expectedReturnAt`    | чужа бібліотека | §6.5: орієнтовна дата повернення для `RESERVED` / `LENT_OUT`    |
| `activeLoan`          | своя бібліотека | єдина домовленість, що займає книжку (`APPROVED`/`HANDED_OVER`) |
| `pendingRequestCount` | своя бібліотека | скільки людей чекає у черзі — §5.2 дозволяє кілька              |
| `activeLoan`          | «чужі в мене»   | лоан, яким книжка сюди потрапила                                |

Один `activeLoanId` на всі випадки відповідав би не на те: на примірнику може висіти кілька `REQUESTED`, але ексклюзивний лоан завжди рівно один (§5.3.1).

**`canRequest` обчислює сервер, і це не зручність.** `/users/:id/library` віддає бібліотеку не лише другові: за §9 `PUBLIC`-полицю бачить будь-хто, а власник бачить свою завжди. Тому `status = AVAILABLE` не означає «кнопку можна малювати» — для стороннього вона дала б 403 `FORBIDDEN`, для власника 400 `LOAN_SELF`, а для того, хто вже попросив, 409 `LOAN_DUPLICATE_REQUEST`. Прапорець стає `true` лише коли виконано **все**: роль `FRIEND`, примірник видимий, `AVAILABLE`, книжка вдома, глядач не власник і не має власного незавершеного лоану на цей примірник.

Клієнт цього не перераховує: дружба й видимість — авторизаційні правила §9, і друга їх реалізація в браузері однаково не мала б потрібних даних, зате розійшлася б із першою. Кожен випадок (OWNER / FRIEND / OTHER / BLOCKED, повторний запит, зайнятий примірник) звірений e2e-тестом із реальним `POST /loans` — інакше передбачення розійшлося б із `LoanService` непомітно.

**`expectedReturnAt` — гола дата.** Ні `loanId`, ні позичальника, ні вкладених обʼєктів: поле відповідає на «коли книжка звільниться», а не «у кого вона». Тому `showHolderNames` до нього не застосовується — це факт про річ, а не про людину, — і тому це окреме поле, а не «лоан лише з потрібними полями».

### §5.3.2 — відхилення від еквівалентності

§5.3.2 записує інваріант як **еквівалентність**: `Copy.status = AVAILABLE ⟺ currentHolderId = ownerId`. Дослівно це суперечить власній таблиці §5.1 і §4.5 одразу двічі:

- `RESERVED` — «APPROVED не змінює `currentHolderId`» (§5.2), отже книжка вдома, а статус не `AVAILABLE`;
- `UNAVAILABLE` — «власник тимчасово не дає» (§4.5), книжка теж удома.

Обидва рядки — нормальні стани системи, тож еквівалентність не є її інваріантом. Реалізовано три імплікації, які §5.1 не суперечать:

```
status = AVAILABLE         ⟹ currentHolderId = ownerId
currentHolderId ≠ ownerId  ⟹ status ∈ {LENT_OUT, UNAVAILABLE}
status = LENT_OUT          ⟹ currentHolderId ≠ ownerId
```

Наслідок, який варто бачити: `RESERVED` не входить у множину другої імплікації, тож «домовлено» автоматично означає «ще вдома» — рівно те, чого вимагає §5.2.

**`UNAVAILABLE` навмисно двозначний** і саме тому не отримує третьої імплікації: він покриває і «книжка вдома, власник її не дає» (§4.5), і «книжка втрачена позичальником, тримач лишається ним» (§5.1, `HANDED_OVER → LOST`). Третій CHECK у стилі перших двох зробив би `LOST` неможливим.

Усі три вирази строго `TRUE` або `FALSE`: `status`, `currentHolderId` і `ownerId` — `NOT NULL`, тож NULL-пастка CHECK'а (через яку `friendship_block_author_valid` довелося писати через `CASE`) тут недосяжна.

### `NotificationType.LOAN_CANCELLED` — доповнення до §4.8

§5.1 для переходу `APPROVED → CANCELLED` вимагає «сповіщення другій стороні», але типу під нього в переліку §4.8 немає. Додано одне значення — адитивна зміна того ж класу, що вже задокументовані `Author.nameNorm` і `Friendship.blockedById`.

Переприсвоїти `LOAN_REJECTED` не можна: «вам відмовили» і «домовленість скасовано» — різні події, і на етапі 3 різниця поїде в текст листа та повідомлення в Telegram. Тип створюється **тільки** для `APPROVED → CANCELLED`; `REQUESTED → CANCELLED` і `HANDED_OVER → LOST` сповіщень не породжують — у §5.1 ці рядки мають порожню клітинку побічних ефектів, і це не пропуск.

## Історія та приватність

```
GET    /api/v1/copies/:id/history
GET    /api/v1/works/:id/history
GET    /api/v1/me/history
```

Історія виводиться з `Loan` — окремих таблиць немає (§4.6). Тому запис історії це не нова сутність, а **проєкція лоану для того, хто дивиться збоку**.

§9, рядок «Історія примірника з іменами»:

| Роль              | Доступ                       | Імена                |
| ----------------- | ---------------------------- | -------------------- |
| власник           | завжди                       | завжди               |
| друг (`ACCEPTED`) | за видимістю примірника (§9) | за `showHolderNames` |
| інший             | ✗                            | —                    |
| заблокований      | ✗                            | —                    |

Сторонній не бачить історії **навіть цілком публічного** примірника: видимість полиці й доступ до того, хто що в кого брав, — різні питання.

**Приватність — проєкцією, а не фільтром.** Проєкцій дві (`toNamedEntry` / `toAnonymousEntry`), як три проєкції `Copy`: §9 вимагає, щоб приватне не **віддавалося з API**, а не ховалося в UI, і єдиний надійний спосіб це гарантувати — щоб полів з іменами у відповідній функції не існувало взагалі. Одна схема з `.nullable()` рано чи пізно віддала б ім'я не тому: досить забути занулити одне вкладене поле.

Коли імена приховані, у відповіді немає **жодного** з: `owner`, `borrower`, `ownerId`, `borrowerId`, `currentHolderId`, `loanId`, `displayName`, `avatarUrl`. `loanId` прибрано навмисно — дій над чужим лоаном немає (`GET /loans/:id` віддасть 404), тож id був би рівно тим ідентифікатором, за яким два різні зрізи анонімної історії склеюються в одну людину. `historyCopySchema` теж не несе власника: чия це полиця, викликач знає зі сторінки, з якої прийшов.

Назовні це дискримінований union за полем `names`, тож клієнт звужує тип одним порівнянням і фізично не може прочитати ім'я там, де його немає. Перевіряється двічі: unit-тестом маперів і e2e-тестом, який шукає заборонені ключі в **сирому** тілі відповіді — розібране схемою тіло сховало б витік саме там, де його треба побачити.

`GET /me/history` завжди з іменами: viewer — сторона кожного з цих лоанів, а не стороння людина, і без імені йому немає кому вертати книжку.

**«Хто читав» (`GET /works/:id/history`) — лише фактична передача (Етап 10, крок 10b).** У відповідь потрапляють позики зі статусом `HANDED_OVER`, `RETURNED` або `LOST` **і** з `handedAt != null`. За рішенням Product Owner (Q8) `LOST` — «читав» лише тоді, коли передача справді відбулася; `LOST` без `handedAt` читанням не є. `REQUESTED`, `APPROVED`, `REJECTED`, `CANCELLED`, `PENDING_CONFIRMATION` і `DECLINED` — це запит, відмова або претензія, а не читання. Повна activity history не втрачається: `GET /copies/:id/history` і `GET /me/history` як і раніше показують усі статуси, зокрема `REJECTED` і `CANCELLED`. `PENDING_CONFIRMATION` і `DECLINED` бачать лише сторони відповідної позики — не друзі власника. Правила friendship, block, видимості примірника й `showHolderNames` не змінені; гостьові рядки для не-власника завжди анонімні. В інтерфейсі цей розділ сторінки твору з кроку 10j називається «Хто брав цю книжку» (Q16): змінено лише текст, фільтр і контракт `GET /works/:id/history` ті самі. Особистий статус читання (`/me/reading-statuses/:workId`, `/me/reading-list`) приватний і в історії не з’являється.

Кожен запис історії несе `origin` (`REQUESTED` / `RECORDED_EXISTING` / `RECORDED_GUEST`). Для записаної власником позики UI показує «Записано власником» замість «Попросили …», навіть якщо `requestedAt` ненульовий через дефолт БД: джерелом істини про «чи був запит» є `origin`, а не дата. Для звичайного request-flow текст «Попросили …» не змінився.

## Сповіщення

```
GET    /api/v1/me/notifications              ?unread=true
PATCH  /api/v1/me/notifications/:id/read
POST   /api/v1/me/notifications/read-all
GET    /api/v1/me/notification-preferences
PUT    /api/v1/me/notification-preferences   матриця тип × канал
POST   /api/v1/me/telegram/link              → { deepLink, expiresAt }
DELETE /api/v1/me/telegram
POST   /api/v1/webhooks/telegram             вебхук бота
```

### Як подія доходить до людини

```
LoanService.apply() / FriendsService / щоденна задача
   └─ транзакція: зміна стану + Notification + NotificationDelivery(PENDING)
                  на кожен увімкнений і доступний канал
   └─ після коміту: dispatchSoon()
        ↓
   NotificationDispatcher (раз на 30 с або від поштовху)
        ├─ InAppChannel      (нічого не робить — рядок Notification і є доставка)
        ├─ EmailChannel      → EmailSender (dev або Resend); відмовляє на непідтвердженій адресі
        └─ TelegramChannel   → Bot API, з інлайн-кнопками
```

**Запис — у тій самій транзакції, що й перехід** (§7.3, правило 1). Разом із подією лягають і рядки її доставки: щоб їх скласти, треба знати матрицю §7.6, чи прив'язаний Telegram і чи підтверджена пошта, а читання «на потім» дало б вікно, в якому людина вимкнула канал, а лист однаково пішов. Це тримається структурно, не лише на дисципліні виклику: `NotificationsService.create()` без переданого `tx` **сам** відкриває інтерактивну транзакцію, тож подія й доставки або створюються разом, або не створюються взагалі — навіть коли викликач (наприклад щоденна задача) не має власної. Що це справді так, доводить `loans-rollback.e2e-spec.ts` і `notification-delivery.e2e-spec.ts`: обидва ламають запис усередині транзакції й вимагають, щоб відкотилося все.

**Відправка — тільки після коміту.** У транзакції немає жодного мережевого виклику: падіння SMTP не має права відкотити апрув, а транзакція, яка чекає на чужий HTTP, тримає лок на `Copy` рівно стільки, скільки той HTTP триває.

### Диспетчер: оренда з fencing-токеном (§7.3, правило 2)

Черга — таблиця `NotificationDelivery`, а не Redis/BullMQ: §2 виключає Redis зі стека v1, і на десятках користувачів таблиця робить те саме, не додаючи інфраструктури, яку треба піднімати, моніторити й бекапити.

Рядки захоплюються **по одному**, а не пачкою, кожен своєю орендою безпосередньо перед власною спробою:

```sql
UPDATE "NotificationDelivery" AS d
SET "attempts" = d."attempts" + 1,
    "leaseToken" = <новий-uuid>, "leaseUntil" = <оренда>, "nextAttemptAt" = <оренда>
FROM (SELECT "id" FROM "NotificationDelivery"
      WHERE "status" = 'PENDING' AND "nextAttemptAt" <= now() AND "attempts" < 5
      ORDER BY "nextAttemptAt" LIMIT 1
      FOR UPDATE SKIP LOCKED) AS candidate
WHERE d."id" = candidate."id"
RETURNING …
```

Чотири властивості, заради яких усе саме так — і одна межа, яку важливо не переплутати з гарантією:

- **БАЗА ніколи не показує подвійний результат — навіть після протухлої оренди.** Захоплення й запис результату розділені в часі мережевим викликом, і між ними рядок може забрати інший процес. Тому кожне захоплення виписує **новий fencing-токен** (`leaseToken`), а фінальний `UPDATE` іде з умовою `WHERE "leaseToken" = <мій>`: воркер, що «прокинувся» вже після того, як оренда протухла й рядок забрав хтось інший, отримує `count = 0` і мовчки відступає — свій застарілий результат він не записує. Без цього свіжий `SENT` перетворився б на старий `PENDING`, і рядок пішов би на повторну відправку, поки перша, можливо, ще триває.
  Це саме межа БД, а не гарантія на межі з провайдером: `Promise.race`, яким диспетчер обмежує спробу таймаутом, перестає **чекати** на `send()`, коли той висить довше за таймаут, але не **скасовує** сам мережевий виклик — Node цього не вміє для довільного провайдерського коду. Рядок, чия оренда протухла через таймаут (а не крах процесу), може бути реально надісланий провайдеру двічі: раз тим викликом, що зрештою (пізно) завершується успішно, і раз тим, що забрав рядок після протухлої оренди. Fencing гарантує, що для **двох здорових воркерів із чинними орендами** провайдер побачить рівно один виклик; за таймауту чи краху процесу межа — at-least-once: БД зафіксує рівно один результат, а зовнішній виклик міг статися двічі. `deliveryId`, прокинутий у `NotificationChannelSender.send()`, дає каналам, чий провайдер підтримує ключ ідемпотентності (Resend, заголовок `Idempotency-Key`), шанс і на цій межі не подвоїти доставку — не гарантію саму собою, а найкраще, що можливо без скасовуваних мережевих викликів. `notification-delivery-lease.e2e-spec.ts` звіряє це прямо, рахуючи реальні виклики фейкового відправника, а не лише фінальний рядок у БД.
- **Протухла під час `load()` оренда не допускає старий воркер до провайдера.** Безпосередньо перед `send()` диспетчер робить атомарний conditional `UPDATE … RETURNING`: рядок має досі бути `PENDING`, мати fencing-токен і `attempts` саме цієї спроби та ще чинний `leaseUntil`; лише тоді lease і `nextAttemptAt` поновлюються. Якщо довге читання контексту вже дало іншому воркеру reclaim-нути рядок, старий не починає зовнішній виклик узагалі. Шестиразовий запас lease стосується bounded `send()` після цього renew, а не обіцянки, що початкові 60 секунд гарантовано покриють `load`/`send`/`finish` цілком.
- **Падіння процесу не губить рядок і не переганяє лічильник спроб.** `attempts` інкрементується при захопленні; захоплення бере лише рядки з `attempts < 5`. Рядок, покинутий на п'ятій спробі з протухлою орендою (`attempts = 5`, статус досі `PENDING`), захоплення більше не бачить — його добиває окремий крок `reap()` на початку кожного тику, інакше він висів би в черзі вічно, вдаючи роботу, якої ніхто не робить.
- **Канали незалежні.** Кожен рядок — окрема доставка з власним лічильником і власною помилкою. Саме заради цього §4.8 розділяє `Notification` і `NotificationDelivery`: у злитій таблиці невдалий Telegram позначив би сповіщення як провалене, хоча email дійшов.

Детермінований доказ — не `sleep`, а керовані ворота: `notification-delivery-lease.e2e-spec.ts` окремо зупиняє `load()` до provider call і вже розпочатий `send()`. Протухання оренди влаштовується явним записом у базу, а не очікуванням, тож перша гонка дає рівно один зовнішній виклик, тоді як неоднозначний timeout уже розпочатого provider call чесно лишається at-least-once. Той самий файл ставить два reaper-и за реальний row lock і через `pg_stat_activity` доводить, що лише один рядок потрапив у `RETURNING` та structured log.

Backoff — 30 с, 1 хв, 2 хв, 4 хв; після **п'ятої** невдалої спроби рядок стає `FAILED`. `sentAt` і `nextAttemptAt` рахуються від моменту завершення конкретної спроби, а не від початку тику. Кожна доставка логується з `deliveryId`, `channel`, `status`, `attempts` (§11).

Поштовх `dispatchSoon()` після коміту — не механізм доставки, а усунення затримки: без нього власник побачив би запит у Telegram у середньому через чверть хвилини, і §7.1 («сповіщення тут не зручність, а механізм, що робить продукт робочим») від цього помітно тьмяніє. Щоденний дайджест штовхає диспетчер **один раз на весь прохід**, а не на кожну створену подію — інакше двадцять прострочених книжок в одного читача означали б двадцять поштовхів.

`onModuleDestroy` дочікується не обіцянки, зафіксованої на вході, а справжнього активного тику разом із запланованими продовженнями. Захищає це єдина крапка входу — приватний `trigger()`, який і таймер, і `wake()` викликають однаково: `inFlight` присвоюється лише тоді, коли справді стартує новий `run()`; поштовх, що прийшов, поки тик уже триває, лише виставляє внутрішній `pending` (цикл усередині `run()` підхопить його сам), не займаючи `inFlight` новим — уже виконаним — посиланням. Без цього накладені тики таймера могли б затерти `inFlight` обіцянкою від раннього виходу («я вже working, повертаю 0»), і `onModuleDestroy` побачив би «завершено» за мілісекунди, поки справжній тик ще тримає відкрите з'єднання.

### Матриця «тип × канал» (§7.6)

`GET` віддає **всю** матрицю, а не лише збережені рядки; `PUT` записує тільки надіслані клітинки, решта лишається як була.

Клітинки, яких немає в базі, означають «як за замовчуванням», а не «вимкнено», і рахує їх `defaultPreferenceEnabled()` зі `shared` — одна функція на бек і фронт. Дві копії цієї політики розійшлися б на першому ж новому типі події, і помітили б це лише за скаргою «мені не прийшов лист». Матеріалізувати 30 рядків на кожного при реєстрації теж не варіант: після цього зміна дефолту не подіяла б на жодного наявного користувача.

**Матриця покриває всі три канали §4.8, `IN_APP` включно.** Він теж перемикається і теж увімкнений за замовчуванням — «завжди увімкнений» був би неправильним спрощенням: людина має право отримувати сповіщення лише в Telegram і не бачити лічильника непрочитаних на сайті. `channelsFor()` поважає це налаштування так само, як і два інші канали, а `GET /me/notifications` (список, лічильник, позначення прочитаним) показує **лише** події, для яких `IN_APP`-доставка справді створювалася — фільтр дивиться на сам рядок доставки, а не на поточне значення перемикача, тож зміна налаштування діє на майбутні події й не переписує вже показані.

**Канал ≠ доставка можлива.** Увімкнений перемикач — необхідна, але не достатня умова: `EMAIL` не створює рядка на непідтверджену адресу (§6.1), `TELEGRAM` — без прив'язаного чату або без налаштованого на сервері бота. Контракт розрізняє це явно трьома полями на кожен канал: `configured` (сервер уміє), `connected` (акаунт підключив) і `available` (обидва разом, тобто «дійде»). Увімкнути `TELEGRAM` у `PUT`, коли `available` хибне, — 409 `TELEGRAM_NOT_LINKED` з різним текстом залежно від причини; непідтверджену пошту, навпаки, увімкнути можна — вибір зберігається й починає діяти, щойно людина підтвердить адресу тим самим листом.

### Telegram (§7.4)

Прив'язка — deep link, а не введення `@username`: ім'я нічого не доводить, бо будь-хто може написати чуже. Токен — ті самі 32 випадкові байти, що й для сесій, TTL 10 хвилин, гаситься першим використанням. Нове посилання знецінює попереднє: три живі токени — це три способи прив'язати три різні чати.

**Прив'язка можлива лише в приватному чаті 1:1.** §7.2 прямо відкидає спільну групу як канал — у ній немає адресації конкретній людині, і жоден спосіб довести, що `@username` у групі належить власнику акаунта, не існує. `/start` із групи, супергрупи чи каналу **не гасить токен** (людина могла кинути посилання туди помилково — воно й далі спрацює в приватному чаті) і не записує `chat_id`. Перевіряється не лише `chat.type === 'private'`: у приватному чаті Telegram `chat.id` дорівнює `from.id` відправника, і розбіжність означає сценарій, якого обробник не розуміє, — прив'язувати до нього акаунт не можна.

**Прив'язка й відв'язка — кожна однією транзакцією.** Гасіння токена, зняття конфліктного `chat_id` у попереднього власника й запис нового `chat_id` — усе разом; розділені, вони давали б найгірший з можливих станів: токен `USED`, а чат не прив'язаний, без виходу для користувача. `chat_id` зберігається в `User.telegramChatId`, який `@unique`, тож прив'язка до нового чату забирає його в попереднього. Відв'язка так само однією транзакцією знімає `chat_id` і знецінює невикористані токени — інакше посилання, згенероване за хвилину до відв'язки, лишилося б робочим і мовчки повернуло б усе назад.

Усі три методи (`createLink`, `consume`, `unlink`) лочать `User` **раніше**, ніж `TelegramLinkToken` — той самий порядок скрізь. Раніше `consume()` починав із протилежного кінця (спершу клеймив токен), що давало класичний deadlock 40P01 проти паралельного `createLink()`/`unlink()` того самого користувача.

Єдиний порядок рятує лише від конфлікту НАВКОЛО ОДНОГО User. Два консюмери, які одночасно переставляють `chat_id` між собою (`A` забирає чат `B`, `B` — чат `A`), усе одно можуть зіткнутися циклом очікування — просто вже не через різний порядок локів, а тому що кожен лочить СВОГО власника першим, а тоді сягає по чужий рядок. Так само двоє незалежних токенів, що приземляються на той самий `chat_id` майже одночасно, можуть дати конфлікт унікального індексу `User_telegramChatId_key` у момент запису (P2002), а не в момент локу. `consume()` тому обгорнутий обмеженим ретраєм (до трьох спроб): і 40P01, і P2002 саме на цьому обмеженні — retryable-помилки за визначенням («почніть транзакцію заново» — стандартна відповідь Postgres на обидва), і повторна спроба з чистого читання коректно збігається з «останній записаний перемагає», а не є запасним варіантом. Коли всі спроби вичерпано, `consume()` не мовчить і не повертає вебхуку голий 200 без сліду — результат `CONFLICT` дає людині зрозумілий текст «спробуйте ще раз».

Час у цих трьох методах читається `clock_timestamp()`, а не `now()`/`CURRENT_TIMESTAMP`: PostgreSQL фіксує `now()` на момент початку транзакції, а не на момент виконання конкретного запиту. Після очікування на `SELECT … FOR UPDATE` (яке саме тут і може статися) `now()` показав би час ДО очікування — токен, що протух рівно за час цього очікування, пройшов би перевірку `expiresAt > now` за застарілим значенням, а `createLink()` видав би TTL, скорочений на тривалість очікування. `clock_timestamp()` завжди повертає справжній поточний час.

**Вебхук — єдиний маршрут API без `SessionGuard`,** і тому єдиний, який доводиться захищати окремо. Bot API не підписує тіло; увесь механізм автентифікації, який Telegram дає для вебхука бота, — це `secret_token` із `setWebhook`, повернутий заголовком `X-Telegram-Bot-Api-Secret-Token`. Звіряється порівнянням постійного часу.

Тіло розбирає **zod**, а не DTO з `class-validator`, і це не пропуск §11: глобальний `ValidationPipe` працює з `forbidNonWhitelisted: true`, а Telegram надсилає десятки полів, яких ми не описували (`entities`, `chat_instance`, усе нове з кожної версії Bot API). Сувора DTO означала б, що половина оновлень мовчки стає 400. Схема в `telegram-update.ts` вимагає потрібне й пропускає решту.

**Відповідь — завжди 200** (крім невірного секрету), і оброблюється в `try/catch`: несподівана помилка обробки не має доїжджати до Telegram як 5xx, інакше він читає це як «не дійшло» й повторює те саме оновлення — а кожен повтор надіслав би людині ще одне повідомлення чи спробував би ще раз перевести лоан у той самий стан.

**`callback_data` не є авторизацією.** Вона приходить від клієнта, і в ній може стояти будь-який `loanId`. Тому:

1. актор виводиться з `chat_id`, який приносить Telegram, — це єдине в колбеку, чому можна вірити;
2. розбір рядка (`loan:approve:<loanId>`) нічого не авторизує — це перевірка **форми**;
3. окремо звіряється, що цей користувач — власник **саме цього примірника** (`Copy.ownerId`, а не денормалізований `Loan.ownerId`);
4. і лише тоді викликається `LoanService.apply()` — **той самий** метод, що й у вебі. Паралельної реалізації переходів §5.1 не існує, тож і транзакція, і лок на `Copy`, і авто-відхилення конкурентів працюють однаково, звідки б не прийшов запит.

«Чуже» й «не існує» дають однакову відповідь: інакше кнопка стала б способом перевіряти, які `loanId` є в базі. Після рішення кнопки прибираються — вони запрошували б натиснути ще раз, а повторне натискання дало б `LOAN_INVALID_TRANSITION` і виглядало б як поломка.

**Три транспорти, не два.** Без `TELEGRAM_BOT_TOKEN` поза production піднімається `FakeTelegramApi` — повідомлення видно лише в `outbox` у пам'яті процесу, у лог не потрапляє ні `chat_id`, ні текст, ні `callback_data` (це чуже приватне листування й стабільний ідентифікатор людини, а не діагностика). У production той самий брак токена піднімає `UnavailableTelegramApi`, який на кожен виклик відмовляє з поясненням: фейк, що повертає успіх, дав би `SENT` там, де нікому нічого не надіслано, і черга §7.3 перестала б означати те, що означає. Обидва випадки — а не лише «немає токена» — `channelsFor()` бачить через `TelegramConfig.configured` і не створює `TELEGRAM`-доставки взагалі; контракт `GET /me/notification-preferences` віддає це окремим полем (`configured`) від «акаунт підключив» (`connected`), а кнопка «Підключити» — 503 `TELEGRAM_NOT_CONFIGURED`.

### Негайно vs дайджест (§7.5)

`IMMEDIATE_NOTIFICATION_TYPE` і `DIGEST_NOTIFICATION_TYPE` у `shared` розбивають усі типи §4.8 **без перетину**, і це перевіряється з обох боків: тип, що випав з обох списків, не надсилався б ніколи; тип в обох — приходив би двічі. Обидві поломки тихі.

`LOAN_DUE_SOON` (за 3 дні до `dueAt`) і `LOAN_OVERDUE` створює тільки щоденна задача. Вона **не змінює `Loan.status`** — §5.2: «`OVERDUE` — не статус», прострочення виводиться як `status = HANDED_OVER AND dueAt < now()`.

**Дайджест — одна подія на людину за тип за добу, не по одній на лоан.** §7.5 називає цю групу дайджестом не випадково: без агрегації людина з двадцятьма простроченими книжками отримала б двадцять листів і двадцять повідомлень у бота за один ранок — і вимкнула б канал разом із важливим. «За тип» тут не деталь: `LOAN_DUE_SOON` і `LOAN_OVERDUE` рахуються окремо, тож той самий день цілком може дати людині дві події — по одній на кожен тип, — а не одну на добу сумарно. Тому щоденна задача групує кандидатів по позичальнику й типу, а `payload` несе кількість і перелік лоанів (`count`, `loanIds`); рендерер відмінює число книжок українською («книжку» / «2 книжки» / «5 книжок») і, коли книжок кілька, веде посиланням на список позичань, а не на першу з них.

**Ідемпотентність — на рівні бази, не прапорцем у пам'яті процесу.** Процесів API в проді завжди щонайменше два на кілька секунд під час деплою, і прапорець `running` у пам'яті одного з них нічого не знає про сусідній: обидва одночасно прочитають «сьогодні ще не надсилали» й створять дублікати. Рішення ухвалює унікальний індекс на `Notification.digestKey` (`<userId>:<type>:<YYYY-MM-DD>`, UTC): подія створюється в транзакції, яка перечитує умови лоану ще раз (між збором кандидатів і записом його могли повернути RETURNED) — і робить це через `SELECT … FOR UPDATE`, а не звичайний `findMany`: без блокування рядка звичайний `SELECT` не побачив би чужий незакомічений `RETURNED` і не завадив би йому закомітитися між перечитуванням і вставкою `Notification`. Лок береться лише на `Loan`, ніколи на `Copy`, тож порядку із `LoanService` (лочить `Copy`, потім умовно оновлює `Loan`) дедлок не загрожує. Другий процес, що прийшов пізніше, отримує порушення унікальності `digestKey` і тихо відступає — той самий прийом, яким §5.3.1 захищає ексклюзивність лоану. Відкат нічого не блокує: ключ живе лише в закоміченому рядку. Гонку саме між перечитуванням і вставкою відтворює `notification-digest.e2e-spec.ts` бар'єром на `pg_stat_activity` (реальна блокована сесія, не `sleep`), а не покладається на випадковий програш у плануванні промісів.

Мовчки відступає лише порушення **саме** `Notification_digestKey_key` — перевіряється `isUniqueViolationOn(error, 'Notification_digestKey_key')`, а не будь-який P2002. Сторонній unique-конфлікт (гіпотетично — інше майбутнє обмеження, зачеплене тим самим записом) під цю гілку не підпадає: він прокидається далі як справжня помилка й лягає в лог рівня `error`, а не ховається під виглядом штатної ідемпотентності.

Вікна дедуплікації різні навмисно: `LOAN_DUE_SOON` — подія, що трапляється з лоаном **один раз**, тож і сповіщення одне за весь час; `LOAN_OVERDUE` — стан, що триває, тож нагадування не частіше ніж **раз на добу**. Тик раз на 24 години означав би, що будь-який перезапуск процесу зсуває розсилку на випадковий час, а перезапуск раз на день скасовує її зовсім — тому задача прокидається щогодини, а не раз на добу, і ідемпотентність саме тому не декоративна.

З тієї самої причини перший прохід стається одразу на `onModuleInit`, а не лише через годину, коли вперше спрацює `setInterval`. Рестарт процесу під кінець доби (звичайний деплой, скажімо о 23:30 UTC) без цього міг би пропустити чиєсь єдине `DUE_SOON`-вікно назавжди: до першого тика (00:30 наступного дня) застосунок жодного разу не перевірив би умови, а подія одноразова — наступного шансу нема. Ідемпотентність робить негайний прохід безпечним і на щойно піднятому процесі: зайвий виклик — щонайбільше порожній прохід, ніколи не дублікат.

**`unreadCount` рахується завжди**, незалежно від фільтра: лічильник у навігації не має залежати від того, яку вкладку зараз відкрито.

## База даних

PostgreSQL 17 у Docker, Prisma 7 як ORM. Схема — `apps/api/prisma/schema.prisma`, джерело правди — §4 специфікації.

### Команди

| Команда                       | Що робить                                                              |
| ----------------------------- | ---------------------------------------------------------------------- |
| `pnpm db:up` / `pnpm db:down` | підняти / зупинити PostgreSQL у Docker                                 |
| `pnpm db:generate`            | згенерувати Prisma Client                                              |
| `pnpm db:migrate`             | створити й застосувати міграцію за змінами схеми (dev)                 |
| `pnpm db:migrate:create`      | створити міграцію **без** застосування — для ручних правок SQL         |
| `pnpm db:deploy`              | застосувати наявні міграції (CI, прод, чиста локальна база)            |
| `pnpm db:seed`                | наповнити базу демо-даними; повторний запуск нічого не дублює          |
| `pnpm db:reset`               | дропнути базу, накатати міграції заново, виконати seed. **Незворотно** |
| `pnpm test:db`                | e2e + тести обмежень БД на окремій тестовій базі                       |

`db:generate` рідко потрібен окремо: від нього залежать `build`, `typecheck`, `lint` і `test` через turbo-таску `generate`.

### Тестова база

`pnpm test:db` працює не з dev-базою, а з окремою (`TEST_DATABASE_URL`), яку **дропає й створює заново на кожному прогоні**, після чого накатує міграції. Тобто кожен запуск заразом перевіряє, що чиста PostgreSQL приймає всю історію міграцій з нуля. Достатньо, щоб контейнер був піднятий — саму базу створить `test/db/global-setup.ts`.

> ⚠️ **`test:db` виконує `DROP DATABASE`.** Перед цим `test/db/guard.ts` робить **fail-closed** перевірку, і без неї жодного підключення не відбувається. Дропнути можна лише базу, яка:
>
> - має назву за шаблоном `^[A-Za-z0-9_]+_test$` — whitelist, тож лапки, пробіли, слеші й будь-які SQL-фрагменти не проходять за побудовою;
> - не є `postgres`, `template0` чи `template1`;
> - лежить на `localhost`, `127.0.0.1` або `::1` — віддалений хост заборонено завжди;
> - не збігається з `DATABASE_URL` або `DIRECT_DATABASE_URL` за нормалізованими host / port / назвою (петльові адреси зводяться до однієї, порт за замовчуванням добирається — щоб та сама база, записана іншим рядком, не проскочила).
>
> Будь-яке порушення — виняток, а не фолбек. Перевірка чиста й покрита unit-тестами в `test/db/guard.spec.ts`, які їдуть у `pnpm test` без PostgreSQL.

Jest тут запускається через `node --experimental-vm-modules`: Rust-free клієнт Prisma 7 підвантажує WASM-компілятор запитів динамічним `import()`, а той у пісочниці Jest без цього прапорця недоступний.

> ⚠️ **`--runInBand` замінено на `maxWorkers: 1` + `workerIdleMemoryLimit: 512MB`** (в обох конфігах, `test/jest-e2e.json` і `test/jest-db.json`). Виконання лишається послідовним — один воркер обробляє файли по черзі, — але воркер тепер окремий процес, який Jest перезапускає, коли той переростає ліміт.
>
> Причина не косметична. Кожен e2e-файл піднімає власний Nest-застосунок, а з ним `PrismaClient` і **окремий екземпляр WASM-компілятора запитів**. У `--runInBand` усе це накопичувалося в одному процесі, і починаючи приблизно з десятого файлу Node падав із `0xC0000409` — без повідомлення, без стеку, без жодного проваленого тесту. Відтворюваність рівно порогова: дев'ять файлів проходили завжди, десять не проходили жодного разу; кожен файл окремо теж проходив. Збільшення `--max-old-space-size` не допомагало, тобто це не звичайний OOM у купі JS. Перезапуск воркера звільняє накопичені WASM-екземпляри, і повний прогін стає стабільним.

### Детермінізм e2e-набору

Тридцять п'ять e2e-файлів ділять **одну базу й один процес**, і між тестами нічого не чиститься. Це навмисно (кожна перевірка звужена за id, а не рахує `count()` без `where`), але воно ставить умову, якої не видно з коду окремого файлу: **застосунок не має права робити фонову роботу, поки йде чужий файл**.

Причина — у тому, як влаштована черга доставки. `claim()` бере будь-який рядок `NotificationDelivery` зі `status = PENDING` і дозрілим `nextAttemptAt`, `reap()` — будь-який `PENDING`, що вичерпав спроби. Ні в тому, ні в тому фільтрі немає нічого, що казало б «цей рядок мій»: черга глобальна за побудовою, і в проді це правильно. А розбудити прохід уміє майже кожен файл, навіть не згадуючи про диспетчер: кожен перехід лоану й кожна дія з дружбою кличуть `dispatchSoon()` (`loan.service.ts`, `friends.service.ts`), тобто `wake()`. Плюс тик раз на 30 секунд, який не знає меж файлу взагалі. Разом це означало, що прохід, розпочатий усередині одного файлу, обробляв рядки, залишені будь-яким попереднім.

Тому в e2e фонове виконання **вимкнене за замовчуванням** — і розклад, і поштовх:

- перемикач — DI-токен `BACKGROUND_MODE` (`src/common/background.ts`), який `createTestApp()` підміняє на `'disabled'`. Прод завжди бачить `'enabled'`, і жодної зміни поведінки там немає. Токен, а не змінна оточення, з тієї самої причини, з якої константами лишаються числа §7.3 і TTL §6.1: кожен env-ключ — ще один спосіб зламати прод одруківкою. Прецедент — `AUTH_SHUTDOWN_TIMEOUT`;
- вимикач стоїть у **єдиній** крапці входу кожного сервіса (`trigger()`), тож закриває і таймер, і `wake()`/`dispatchSoon()`. Половинчастий вимикач нічого не дає: `wake()` іде повз розклад;
- `NotificationDispatcher`, `NotificationDigestService` і `SessionCleanupService` при цьому лишаються в графі — `createTestApp()` має піднімати той самий застосунок, що й `main.ts`, а не його урізану копію.

Тест, якому прохід потрібен по суті, запускає його **явно**: `dispatcher.run()`, `digest.run(now)`. Так уже написані `notification-delivery`, `notification-delivery-lease` і `notification-digest` — жоден із них ніколи не чекав таймера. `createTestApp({ background: true })` потрібне рівно там, де предметом перевірки є сам `wake()`: `graceful-shutdown.e2e-spec.ts` доводить, що `app.close()` дочікується активного проходу, і мусить запускати той прохід тим самим шляхом, що й прод.

Друга половина ізоляції — **інваріант на межі файлів: у `NotificationDelivery` не лишається нетермінальних рядків.** Тримає його `test/e2e-setup.ts` (підключений через `setupFilesAfterEnv`, тобто однаково для всіх файлів і без правок у них):

- кореневий `beforeAll` **валить файл**, якщо `PENDING`-рядки вже є — значить, попередній файл упав до свого прибирання, і цей ганяв би чужу чергу. Одне голосне падіння замість чергового флаку;
- кореневий `afterAll` переводить залишені `PENDING` у `FAILED` із явним текстом помилки.

Порядок тут важливий і дає головну властивість: Jest виконує `beforeAll` ззовні всередину, а `afterAll` — зсередини назовні, тож перевірка йде **до** підняття застосунку, а прибирання — **після** `app.close()` і після всіх тверджень файлу. Поки `notification-delivery-lease.e2e-spec.ts` міряє оренду, fencing і `attempts`, значення в базі лишаються справжніми: прибиральник не торкається жодного рядка, поки файл працює. Прибирання — `UPDATE`, а не `DELETE`, щоб міграція бекфілу (`notification-delivery-backfill.e2e-spec.ts` виконує справжній `migration.sql`) не почала бачити чужі `Notification` як «легасі без `IN_APP`-доставки».

#### Один слухач на файл

Друге джерело флаку виявилося не в базі, а в транспорті. Симптоми три: `socket hang up`, `401` там, де маршрут 401 віддати не вміє (`POST /auth/register` guard'а не має взагалі й може відповісти лише 201/400/409/503), і `Parse Error: Expected HTTP/, RTSP/ or ICE/` — тобто клієнт читає із сокета щось, що не є початком HTTP-відповіді. Спільне в усіх трьох одне: **клієнт не отримав коректної відповіді від нашого сервера**.

Що з цим зроблено: `createTestApp()` робить `await app.listen(0)` замість `app.init()`, тож слухач живе весь файл. Інакше слухача піднімає supertest — і закриває його після **кожного** запиту (`serverAddress()` робить `app.listen(0)`, `end()` робить `server.close()`), тобто за прогін набігають тисячі циклів listen/close на ефемерних портах. Із живим слухачем supertest бачить готову адресу, `this._server` не виставляється й `close()` не викликається жодного разу. До `main.ts` це ще й ближче, ніж було — там теж `listen()`. Те саме зроблено у `validation.e2e-spec.ts`, який будує застосунок сам; `catalog-merge.e2e-spec.ts` HTTP-шару не має взагалі й правки не потребує.

**Межа знання, яку варто тримати явною.** Підстава для цієї правки — вимірювання, а не доведений механізм: падіння транспортного класу траплялися в 3 із 14 прогонів до неї й у 0 із 12 після. Чому саме — не встановлено. Зокрема, keep-alive тут ні до чого, хоч він і напрошується першим: superagent за замовчуванням ходить із `agent: false`, тобто без пулу з'єднань, і прямий вимір це підтверджує — за повний прогін `http.globalAgent` не отримує жодного сокета в жодному з 35 файлів. Тому «додати агент без keep-alive» тут нічого не змінює, і робити цього не треба.

### Правка міграцій руками

Дещо з §4.9 і §5.3 Prisma Schema Language не виражає, тож ці рядки дописані в `migration.sql` вручну:

```sql
-- на самий початок першої міграції
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- у кінець першої міграції
CREATE UNIQUE INDEX one_active_loan_per_copy
  ON "Loan" ("copyId")
  WHERE status IN ('APPROVED', 'HANDED_OVER');

-- у кінець міграції friendship_block_author
ALTER TABLE "Friendship" ADD CONSTRAINT "friendship_ab_ordered"
  CHECK ("userAId" < "userBId");

-- у кінець міграції friendship_block_author_integrity
ALTER TABLE "Friendship" ADD CONSTRAINT "friendship_block_author_valid"
  CHECK (CASE WHEN "status" = 'BLOCKED'::"FriendshipStatus"
              THEN "blockedById" IS NOT NULL
                   AND ("blockedById" = "userAId" OR "blockedById" = "userBId")
              ELSE "blockedById" IS NULL END);

-- на початок міграції catalog_search_normalization
CREATE OR REPLACE FUNCTION bookswap_norm(text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS
$$
  SELECT lower(public.unaccent('public.unaccent'::regdictionary, $1))
$$;

-- у тій самій міграції: бекфіл МІЖ ADD COLUMN і SET NOT NULL
UPDATE "Author" SET "nameNorm" = bookswap_norm("name");

-- у кінець міграції loan_state_machine: інваріанти §5.3
ALTER TABLE "Loan" ADD CONSTRAINT "loan_borrower_not_owner"
  CHECK ("borrowerId" <> "ownerId");

ALTER TABLE "Copy" ADD CONSTRAINT "copy_available_is_home"
  CHECK ("status" <> 'AVAILABLE'::"CopyStatus" OR "currentHolderId" = "ownerId");

ALTER TABLE "Copy" ADD CONSTRAINT "copy_away_is_lent_or_unavailable"
  CHECK ("currentHolderId" = "ownerId"
         OR "status" IN ('LENT_OUT'::"CopyStatus", 'UNAVAILABLE'::"CopyStatus"));

ALTER TABLE "Copy" ADD CONSTRAINT "copy_lent_out_is_away"
  CHECK ("status" <> 'LENT_OUT'::"CopyStatus" OR "currentHolderId" <> "ownerId");
```

Три CHECK'и `Copy` — це §5.3.2 в **ослабленій** формі, і чому саме так, описано нижче: [§5.3.2 — відхилення від еквівалентності](#532--відхилення-від-еквівалентності). Інваріант §5.3.3 CHECK'ом не виражається взагалі — це твердження про дві таблиці одразу, а CHECK бачить лише один рядок; його тримає `LoanService`, а перевіряють integration-тести.

`bookswap_norm` — єдине визначення нормалізації (§4.4) на весь застосунок; чому воно в БД, а не в TypeScript, описано в розділі [Каталог і бібліотека](#нормалізація-живе-в-бд-а-не-в-typescript). `IMMUTABLE` тут чесний лише завдяки двоаргументному `unaccent` з явним `regdictionary`: одноаргументний залежить від `search_path`, тому має volatility `STABLE`, а `STABLE`-функцію не можна класти в індексний вираз.

Згенерований Prisma `ALTER TABLE "Author" ADD COLUMN "nameNorm" TEXT NOT NULL` розбито на три кроки руками: без бекфілу між `ADD COLUMN` і `SET NOT NULL` міграція падає на будь-якій непорожній таблиці — тобто всюди, де вже є каталог.

Чому `friendship_block_author_valid` виглядає саме так — у розділі [Дружба та видимість](#blockedbyid--відхилення-від-43).

Порядок критичний: GIN-індекси нижче в тому ж файлі використовують `gin_trgm_ops`, і на **чистій** базі вони впадуть, якщо розширення ще немає. Локально цього не видно — розширення в старій базі вже є, помилка проявиться при першому розгортанні на сервері. Саме тому job `database` у CI щоразу піднімає порожній контейнер.

Самі GIN-індекси у Prisma Schema **є** (`type: Gin, ops: raw("gin_trgm_ops")`), тож генеруються автоматично й не розходяться зі схемою. Поза її знанням лишаються `one_active_loan_per_copy`, два CHECK'и `Friendship`, чотири CHECK'и позичання (`loan_borrower_not_owner` і три `copy_*`) і функція `bookswap_norm`. Зовнішні ключі (включно з `Friendship_blockedById_fkey`) Prisma породжує сама — їх правити руками не треба. Перевірено `prisma migrate dev --create-only` після їхнього застосування: згенерована міграція порожня, тобто Prisma їх не бачить і дропнути не пропонує. Якщо колись увімкнути preview-фічу `partialIndexes`, для індексу це зміниться — тоді його треба буде або перенести в схему, або вичитувати кожну нову міграцію.

CHECK'и дублюють те, що вже тримає код (`normalizePair`, стейт-машина переходів), і це навмисно: код захищає від помилки в запиті, база — від запиту в обхід коду, тобто від міграції, скрипта чи seed'а, який колись напишуть похапцем. Що вони **існують**, стежить `test/db/schema-objects.db-spec.ts`; що вони **працюють** — два файли поруч:

| Файл                                        | Що перевіряє                                                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `test/db/friendship-constraints.db-spec.ts` | `friendship_ab_ordered`, `friendship_block_author_valid` (§4.3, §5.3.5)                                      |
| `test/db/loan-constraints.db-spec.ts`       | `loan_borrower_not_owner` і три `copy_*` (§5.3.2, §5.3.4), плюс форма `P2002` для `one_active_loan_per_copy` |
| `test/db/loan-invariant.db-spec.ts`         | сам частковий унікальний індекс `one_active_loan_per_copy` (§5.3.1)                                          |

> ⚠️ `friendship_block_author_valid` — пастка для наступного етапу. Поки єдиний вихід зі стану `BLOCKED` — видалення рядка, і інваріант тримається сам. Якщо колись зʼявиться перехід `BLOCKED` → інший статус, він **зобовʼязаний** занулити `blockedById`, інакше впаде саме тут.

Робочий цикл для будь-якої зміни, яку Prisma не вміє висловити:

```bash
pnpm db:migrate:create --name <назва>   # згенерувати, але не застосовувати
# → дописати SQL руками в prisma/migrations/<ts>_<назва>/migration.sql
pnpm db:deploy                          # застосувати
```

### Чим Prisma 7 відрізняється від блоку в §4.1

§4.1 писався під Prisma 6 і прямо просить звірити його з фактичною версією. Розбіжності:

| §4.1                               | Prisma 7.9                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `provider = "prisma-client-js"`    | deprecated → `prisma-client`, і `output` тепер обов'язковий                      |
| `binaryTargets` із `linux-arm64`   | поля немає: Rust-движок прибрано, нативних бінарників більше не існує            |
| `url` / `directUrl` у `datasource` | перенесені в `prisma.config.ts`; `directUrl` як поле видалено                    |
| `extensions = [pg_trgm, unaccent]` | preview `postgresqlExtensions` згорнуто → `CREATE EXTENSION` сирим SQL (як §4.9) |
| `.env` підвантажується сам         | більше ні — `prisma.config.ts` вантажить кореневий `.env` явно                   |
| вбудовані драйвери                 | обов'язковий драйвер-адаптер `@prisma/adapter-pg` поверх `pg`                    |

**ARM (§13.1) від цього не постраждав, а спростився.** Вимога `binaryTargets` існувала тільки тому, що query engine був нативним бінарником під конкретну платформу. У сімці його немає — клієнт це TypeScript плюс WASM, однаковий на x86 і ARM. Пропуск `binaryTargets`, який у шістці проявився б помилкою про відсутній engine вже на сервері, тут неможливий.

**Намір `directUrl` збережено, механізм інший.** Міграції беруть advisory lock, який не переживає transaction pooling PgBouncer'а, тож ходити вони мусять напряму. Розподіл такий:

- `DIRECT_DATABASE_URL` → `prisma.config.ts` → Prisma CLI: міграції, introspection, seed;
- `DATABASE_URL` → драйвер-адаптер у `PrismaService` → рантайм застосунку.

Локально це той самий рядок, у проді — різні.

## Що далі

Завершені технічні етапи та актуальний продуктовий порядок із
[Product Roadmap v2](docs/plan/roadmap-v2.md):

1. **Кістяк** ✅ — схема Prisma, auth і профіль, дружба, каталог із ручним створенням, особиста бібліотека й перегляд бібліотеки друга.
2. **Позичання** ✅ — стейт-машина §5 з транзакціями й тестом на конкурентний апрув, історія примірника й твору, in-app сповіщення, кнопка «Попросити» (§6.5). Позначка «у кого з друзів є цей примірник» на сторінці твору поки лишається історією твору («хто з друзів це читав»): вона відповідає на те саме питання «чи варто просити» і не потребує окремого запиту.
3. **Сповіщення назовні** ✅ — email через порт `EmailSender` (dev або Resend), диспетчер із `NotificationDelivery` (fencing-токен оренди, ретраї з backoff, ліміт 5 спроб), Telegram-бот із прив'язкою лише в приватному чаті (deep link, атомарна транзакція link/unlink) і інлайн-кнопками, повна матриця `NotificationPreference` (`IN_APP`/`EMAIL`/`TELEGRAM`), щоденний дайджест для `LOAN_DUE_SOON` / `LOAN_OVERDUE` — одна подія на людину за тип за добу, з міжпроцесною ідемпотентністю через унікальний `digestKey`.

   Свідомо відкладено, а не «поза скоупом за замовчуванням»: **«новини бібліотек друзів»** зі §7.5. Формулювання §7.5 перелічує їх поряд із `LOAN_DUE_SOON`/`LOAN_OVERDUE` як третій тип щоденного дайджесту, але §4.8 не заводить під них ні `NotificationType`, ні структуру `payload` — на відміну від двох інших, це не подія на конкретному лоані, а стрічка, і рішення «що вважати новиною» (нова книжка? новий друг? новий відгук?) специфікація не ухвалює. Розширювати `payload` й `NotificationType` під непрописану вимогу означало б вигадувати частину §4.8 за автора ТЗ. Web Push §7.2 виключає явно.

4. **Якість даних** ✅ — автозаповнення за ISBN (`GET /catalog/lookup`, кеш і рейт-ліміт), пошук дедуп-кандидатів (`/catalog/search/candidates`) з чотиригілковим флоу додавання книжки в web, вішлист (§6.5) з позначкою в чужій бібліотеці, мердж дублікатів адмінською CLI-командою й канонічне розв'язання з 301-редиректом на читанні (R4). Деталі — у розділі [Каталог і бібліотека](#каталог-і-бібліотека).

   **Основний функціонал зроблений, але етап лишає підтверджені борги** (перелік — `docs/plan/stage-7.md`, «Винесено з етапу 7»):
   - **редагування метаданих каталогу** (§6.3, «створює будь-хто; редагує автор запису та адмін») — борг **закрито на етапі 8e**: є `PATCH /works|translations|editions/:id` із правами «створювач або власник `Copy`», `expectedRevision` і аудитом. Глобальної admin-ролі при цьому не заведено;
   - **позначка «у кого з друзів є цей примірник» під конкретним перекладом** (§10.5) відсутня: `translationSchema` не несе інформації про примірники друзів. Аналог на рівні твору (історія твору, п. 2 вище) є, але саме прив'язка до перекладу — ні;
   - `createWork` **не дедуплікує авторів за іменем** — два твори з однаковим автором дають два рядки `Author`;
   - мерж **не переносить `WorkAuthor`** на канонічний твір і **не дедуплікує однакові `Translation`** — рядки лишаються окремо від канонічного;
   - **rate limiting лишається in-memory, per-process** (R2 з `docs/plan/stage-7.md`): не переживає рестарт і не працює на кількох інстансах API — свідома межа стадії, не станеться сама по собі з масштабуванням.

5. **Product analytics** ✅ — core-loop події записуються best-effort після
   доменних транзакцій, а `funnel:report` рахує когорти, conversion windows і
   тимчасові North Star метрики. Деталі — у завершеному
   [execution plan 8a](docs/plan/stage-8-activation.md).
6. **Inventory activation** — увесь функціональний scope реалізований:
   - **barcode/camera scan** у майстрі додавання: `@zxing/browser` вантажиться
     dynamic import лише після натискання, камера стартує тільки з user gesture
     і лише в secure context, декодується EAN-13, кадри нікуди не йдуть, треки
     зупиняються на успіху/cancel/error/unmount. Ручне поле ISBN видиме завжди;
   - **швидке послідовне додавання**: «ще один такий примірник» / «наступна
     книга» / «сканувати наступну»; між книжками переносяться лише `condition` і
     `visibility`, `note` та `acquiredAt` очищаються, нічого не лягає в
     localStorage;
   - **виправлення метаданих** — `PATCH /works|translations|editions/:id`
     (створювач запису або власник `Copy`), `expectedRevision` проти тихого
     перезапису й незмінний `CatalogRevision` із повним before/after у тій самій
     транзакції;
   - **import бібліотеки** з CSV v1 і локального `.xlsx`: шаблони в
     `apps/web/public`, batched preview без доменних записів, порядкові
     виправлення/skip, atomic commit і безпечний повтор (повторний commit і
     повторне завантаження того самого файла не створюють других примірників);
   - **onboarding** — `GET /me/activation` (`ownedCopyCount`/`target`/
     `hasReachedTarget`/`nextAction`), server-first чекліст у `/library` і після
     add/import, CTA до `/friends` з десятої книжки;
   - **funnel breakdown** `BOOK_ADDED` за `MANUAL` / `BARCODE` / `CSV`
     у `funnel:report`;
   - **activation timing** там само: `time to first book` і `time to first 10
books` як `sampleSize` + `medianSeconds`, рахуються від `SIGNUP_COMPLETED`
     до 1-ї та 10-ї `BOOK_ADDED` у власному вікні конверсії людини, без нової
     сутності, endpoint чи типу події.

   **8h у main** — змерджено через PR #41, коміт `1958655`. **Етап ще не
   закритий**: manual camera matrix — PARTIAL, iOS Safari PASS (iPhone 17 Pro,
   iOS 27.0, фізичний пристрій, 23.09.2026), Android Chrome NOT RUN
   (release blocker). Root gate зелений — повторний прогін 23.09.2026, exit 0.
   Фактичний стан —
   [`docs/runbooks/stage-8-manual-qa.md`](docs/runbooks/stage-8-manual-qa.md),
   план — [execution plan 8b–8h](docs/plan/stage-8-inventory.md).

7. **Network activation і aggregated discovery (Етап 9)** ✅ — invite link/email,
   явна згода на дружбу, «Доступні від друзів» із фільтрами, «Хто має цю
   книжку?», події й мережеві метрики. Деталі й DoD —
   [execution plan](docs/plan/stage-9-network-activation.md). **Відомі межі:**
   `friend_inventory_became_usable` перевіряється лише при прийнятті дружби й
   додаванні книжок; метрика found → request — на рівні користувача (без
   атрибуції джерела запиту); discovery читає доступні примірники в пам'ять
   перед ранжуванням (поки дані малі); режим «Усі користувачі» успадкований
   і не розвивається.
8. **Real-world loans і private beta** — наступні етапи. Точний scope і release
   gates визначає [активний roadmap](docs/plan/roadmap-v2.md).

Reviews, ratings і Bayesian ranking відкладено після Public v1. Колишній
технічний план збережено лише як
[архів](docs/plan/archive/stage-8-ratings.md) і не є активним backlog.

Реєстрація вебхука Telegram (`setWebhook`) — операція розгортання, а не коду: локально вона потребує публічної адреси (тунель), у проді робиться один раз після деплою. Команда — в `.env.example` поруч зі змінними бота.

**Застосунок не production-ready.** Етап 8 функціонально реалізований і
змерджений у main (#41, `1958655`), але не закритий: manual camera matrix —
PARTIAL (iOS Safari PASS, Android Chrome NOT RUN — свідомо відкладено, Етап 8 і
beta release gate **не** закриті); не розпочаті real-world loan flows і
production-інфраструктура з активного roadmap; auth має
задокументовану межу гарантії при вичерпаному shutdown-бюджеті
([Пошта](#пошта)), а rate limiting усюди в проєкті — in-memory й не переживає
рестарт чи горизонтальне масштабування.

Ключове з домену, що не можна спрощувати: `Work → Translation → Edition → Copy` — чотири різні сутності, і **позичається завжди `Copy`**. Кількість примірників — це `COUNT` рядків `Copy`, а не поле `quantity`.
