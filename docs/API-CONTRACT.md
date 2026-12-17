# Servessa — техническая концепция и API-контракт MVP

Редакция 1.3 от 17.12.2026. Соответствует прототипу **Servessa MVP v1.2**. Заменяет редакцию 1.2, которая соответствовала прототипу v0.4 под рабочим названием «Дело дня».

**Цель документа.** Зафиксировать контракт самостоятельного продукта. Продукт работает без подключённых внешних систем и допускает последующее подключение Гуляш Тех и партнёров.

**Статус.** Это проектируемая спецификация, а не описание существующего сервера. В прототипе контракт реализован интерфейсом `RestaurantApi`: `src/api/RestaurantApi.ts` — сигнатуры, `src/mock/mockApi.ts` — правила и ошибки, `src/domain/types.ts` — сущности. REST-пути ниже — проект для серверной реализации; клиент-заготовка лежит в `src/api/httpApi.ts`.

**Вне рамок ТЗ:** реальный сервер, интеграции, коммерческий пилот.

---

## 1. Границы и архитектура

**Слои:**
```
Web / PWA (React)
  → app/store — операции интерфейса, тосты, обработка ошибок
    → RestaurantApi — единый интерфейс, логирование каждого вызова
      → MockRestaurantApi — localStorage, синтетические данные (прототип)
      → HttpRestaurantApi — REST /v1 (рабочая версия)
        → ядро: сущности, события, аудит
          → адаптеры внешних систем (опционально, только чтение по умолчанию)
```

**Принципы:**
- **Интерфейс не читает данные напрямую.** Все операции идут через `RestaurantApi`. Реализация переключается одной конфигурацией.
- **Самостоятельное ядро.** Все обязательные сценарии работают без интеграций. Внешние данные только расширяют контекст и всегда помечены источником: касса, база гостей, бронь, чат, сервис чаевых, сотрудник.
- **ИИ предлагает, человек подтверждает.** Всё, что предложил ИИ, — черновик; в карточку гостя и в поток смены попадает только после подтверждения человеком. Никаких скрытых штрафов, автоматической регистрации заказа и пассивного прослушивания. Тексты гостей и сотрудников не используются для обучения сторонних моделей.
- **Режимы прототипа.** «Приложение» и «Демонстрация» используют одни и те же операции и данные. Состояние демонстрации (сценарий, шаг, пройденные шаги) хранится отдельно от бизнес-сущностей.

**Устройства.** Официант, хостес и менеджер смены работают с телефона; управляющая и собственник — с компьютера. Любую роль можно открыть и на телефоне, и в вебе.

---

## 2. Роли и права (RBAC)

| Роль | Код | Права |
|---|---|---|
| Собственник | `owner` | Только чтение: сводки, меню, база гостей, решения, журнал. **Любая запись → 403** `FORBIDDEN_ROLE` |
| Управляющая | `manager` | Всё, что может менеджер, плюс настройки зала: подсказки меню, шаблоны и новые чек-листы, потребность в людях на смену |
| Менеджер смены | `shiftManager` | Работа смены: закрытие и передача смены, сигналы, итог дня голосом, вывод на смену, заявки на смены, назначение и проверка задач |
| Официант | `waiter` | Визиты, заказ, итог визита, чаевые, свои пункты чек-листа, заявка на смену своей роли, задачи |
| Хостес | `host` | Визиты по брони, звонки, задачи. Предпочтения гостя в интерфейсе не показываются |
| Бармен | `bartender` | Как официант |

«Менеджер» в таблицах ниже означает `manager` или `shiftManager`.

---

## 3. Сущности

Общие поля `Base` у хранимых сущностей: `restaurantId`, `createdAt`, `createdBy`, `updatedAt`, `source`, `version`. Поле `version` используется для оптимистичной блокировки.

| Сущность | Ключевые поля |
|---|---|
| `User` | `id`, `name`, `role`, `roleLabel` |
| `Shift` | `id`, `label`, `status`: `open` \| `closed`, `managerId` |
| `Guest` | `id`, `displayName`, `status`: `known` \| `temporary`, `phone`, `contactConsent`, `regular`, `visitsCount`, `lastVisit`, `avgCheck`, `freqDays`, `usual[]`, `birthday`, `pastVisits[]`, `relations[]`, `history[]` |
| `PastVisit` | `date`, `table`, `with[]`, `items[]`, `check`, `waiter`, `liked`, `note` |
| `GuestRelation` | `guestId?`, `name`, `kind` (муж, подруга…), `visits` |
| `Preference` | `id`, `guestId`, `text`, `kind`: `allergy` \| `seating` \| `drink` \| `other`, `authorName`, `origin`. Менять можно только записи команды (`origin = staff`) |
| `Booking` | `id`, `shiftId`, `tableId`, `guestId`, `time`, `persons`, `occasion?`, `companions[]` |
| `Visit` | `id`, `shiftId`, `tableId`, `bookingId?`, `status`: `open` \| `closed`, `participants[]`, `transferStatus`, `closedAt` |
| `Participant` | `id`, `label`, `guestId?`, `order[]`, `visitNotes[]`, `summary?` |
| `OrderItem` | `id`, `name`, `qty`, `wish`. Цена, КБЖУ и пара берутся из `MenuItem` |
| `VisitSummary` | `drinks`, `liked`: `yes` \| `partly` \| `no` \| `unknown`, `note` |
| `MenuItem` | `name`, `group`, `price`, `cost`, `soldWeek`, `kcal`, `p`, `f`, `c`, `desc`, `allergens`, `pair`, `top` (частая позиция), `tag`: `starter` \| `hit` |
| `StopListItem` | `item`, `since`, `replacement` |
| `ChecklistTemplate` | `id`, `kind` (`open`, `close`, `sanitary` или свой), `title`, `role` |
| `ChecklistItem` | `id`, `shiftId`, `kind`, `title`, `role`, `answer`: `ok` \| `action` \| `na` \| `null`, `comment`, `answeredBy`, `answeredAt` |
| `ShiftEvent` | `id`, `shiftId`, `title`, `category`, `priority`, `state`: `draft` \| `confirmed` \| `dismissed`, `origin`, `originLabel`, `tableId?`, `guestId?` |
| `Signal` | `id`, `shiftId`, `tableId`, `guestId?`, `kind`: `wait` \| `unhappy` \| `help`, `state`: `open` \| `handled`, `action`, `raisedBy`, `handledBy`. **Сигнал — про гостя, а не оценка официанта** |
| `Pattern` (повтор) | `id`, `title`, `count`, `period`, `sources[]`, `proposal` |
| `Task` | `id`, `title`, `category`, `priority`, `assigneeId`, `dueAt`, `criterion`, `status`, `result`, `history[]`, связи `eventId?` / `patternId?` / `guestId?` / `feedbackId?` |
| `Tip` | `id`, `shiftId`, `userId`, `tableId`, `amount`, `source`: `tips` (сервис чаевых) \| `staff` (наличные вручную) |
| `Slot` (смена в графике) | `id`, `date`, `label`, `role`, `need`, `userIds[]`, `requests[]` |
| `RosterEntry` (вывод на смену) | `shiftId`, `userId`, `status`: `planned` \| `arrived` \| `late` \| `absent`, `at` |
| `PersonalPlan` | `userId`, `month`, `revenueTarget`, `revenueDone`, `items[] {name, target, done}` |
| `CallItem` | `id`, `guestId`, `reason`: `confirm` \| `invite` \| `birthday`, `bookingId?`, `status`: `todo` \| `done` \| `noanswer`, `note` |
| `DayStat` | `date`, `revenue`, `plan`, `guests`, `regularShare`, `avgCheck` |
| `Notification` | `id`, `userId`, `text`, `link`, `read`, `at`, `kind`: `summary` \| `event` \| `shift` \| `weekly` \| `task` |
| `AuditEntry` | `at`, `actorId`, `entity`, `entityId`, `action` |

**Статусы задачи и переходы:**

| Действие | Из статуса | В статус | Кто |
|---|---|---|---|
| `assign` | `draft`, `postponed` | `assigned` | менеджер |
| `take` | `assigned`, `returned` | `in_progress` | исполнитель |
| `complete` | `in_progress` | `done`, обязателен `result` | исполнитель |
| `verify` | `done` | `verified` | менеджер |
| `return` | `done` | `in_progress`, обязателен `comment` | менеджер |
| `postpone` | `assigned`, `in_progress` | `postponed`, обязательны причина и новый срок | исполнитель или менеджер |
| `resume` | `postponed` | `assigned` | исполнитель или менеджер |
| `reject` | любой, кроме `verified` | `rejected`, обязателен `comment` | менеджер (не исполнитель) или тот, кто поставил задачу («Отменить») |
| `delete` | любой | `deleted` (мягкое удаление) | менеджер |

---

## 4. Методы

Общие правила:
- Базовый путь `/v1`, JSON UTF-8.
- Даты — ISO 8601, часовой пояс точки (Asia/Yekaterinburg).
- В рабочей версии — Bearer-токен, проверка `restaurantId` и ролевых прав на сервере. В прототипе `actorId` передаётся явно: роль переключается в шапке, настоящего входа нет.

### 4.1 Чтение

| Метод прототипа | REST | Ответ |
|---|---|---|
| `getSnapshot()` | `GET /v1/me`, `GET /v1/shifts/{id}`, `GET /v1/visits?shiftId=`, `GET /v1/guests?q=&cursor=`, `GET /v1/guests/{id}`, `GET /v1/menu`, `GET /v1/tasks?assignee=&status=&cursor=`, `GET /v1/notifications`, `GET /v1/slots?from=&to=`, `GET /v1/shifts/{id}/roster`, `GET /v1/calls?date=`, `GET /v1/plans?month=`, `GET /v1/days?from=&to=`, `GET /v1/audit?cursor=` | `200`. Списки: `{items, nextCursor}`, `limit` 1–100. Прототип отдаёт снимок целиком, сервер — по ресурсам с учётом прав роли |

### 4.2 Визиты, гости, заказ

| Метод | REST | Кто | Вход | Ошибки и правила |
|---|---|---|---|---|
| `openVisit` | `POST /v1/visits` | все, кроме собственника | `shiftId`, `tableId`, `bookingId?`, `guestId`, `companions` (0–11), `companionNames[]?`, `companionGuestIds[]?` | `409 CONFLICT` — за столом уже открыт визит; `422` — не выбран гость или число спутников вне диапазона. `companionGuestIds` привязывает карточку спутника по имени (подсказка из связей гостя); подставляется только известный гость |
| `addParticipant` | `POST /v1/visits/{id}/participants` | все, кроме собственника | `label`, `guestId?` | `409 DUPLICATE` — гость уже за столом; `409` — визит закрыт |
| `addOrderItem` | `POST /v1/visits/{id}/participants/{pid}/order` | все, кроме собственника | `name`, `qty` > 0, `wish` | `422` — позиция в стоп-листе (в тексте ошибки предлагается замена); `409` — визит закрыт. Заказ — заметка для команды, а не кассовая продажа |
| `setTransferStatus` | `PATCH /v1/visits/{id}` | все, кроме собственника | `transferStatus`: `not_transferred` \| `transferred_manually` | Ручная отметка «перенесено в кассу». Не означает кассовую продажу |
| `saveParticipantSummary` | `PUT /v1/visits/{id}/participants/{pid}/summary` | все, кроме собственника | `summary {drinks, liked, note}`, `permanentText?`, `visitNote?` | `permanentText` становится `Preference` гостя — **только для известного гостя**, иначе `422`. `visitNote` остаётся в этом визите. Пишется в аудит |
| `closeVisit` | `POST /v1/visits/{id}/close` | все, кроме собственника | — | `409` — уже закрыт. Пример интеграции: после закрытия приходят чаевые из сервиса чаевых (`Tip`, `source = tips`) |
| `createGuest` | `POST /v1/guests` | все, кроме собственника | `name`, `phone` (10–11 цифр), `consent` | `422` — нет имени или неверный телефон; `409 DUPLICATE` — похожий гость уже есть. **Автосклейки нет** |
| `createTemporaryGuest` | `POST /v1/guests` (`status = temporary`) | все, кроме собственника | `displayName` | Гость, который не хочет называться. Постоянные предпочтения ему не пишутся |
| `updatePreference` | `PATCH /v1/preferences/{id}` | все, кроме собственника | `text` или `null` («больше не актуально») | `409 READ_ONLY` — данные внешней системы меняются там; `422` — пустой текст. Старая версия остаётся в истории гостя |
| `deletePreference` | `DELETE /v1/preferences/{id}` | зал и менеджеры | — | `404` |
| `ackGuestHint` | `POST /v1/guests/{id}/hint-ack` | все, кроме собственника | `shiftId` | Отметка «подсказку видел». Нужна для метрики «учтённые подсказки» |
| `addTip` | `POST /v1/tips` | все, кроме собственника | `shiftId`, `tableId`, `amount` > 0 | `422` — без стола или суммы. Стол обязателен: так чаевые можно сравнить с подсказками |

### 4.3 Смена, чек-листы, итог

| Метод | REST | Кто | Вход | Ошибки и правила |
|---|---|---|---|---|
| `answerChecklist` | `PUT /v1/checklist-items/{id}` | все, кроме собственника | `answer`, `comment` | `422` — для `action` нужен комментарий. Пишутся `answeredBy` и `answeredAt`: видно, кто и когда проверил |
| `addChecklistTemplate` | `POST /v1/checklist-templates` | управляющая | `kind`, `title`, `role` | `403`, `422`. Пункт сразу добавляется во все незакрытые смены |
| `addChecklist` | `POST /v1/checklists` | управляющая | `name` | `403`, `422`. Возвращает `kind` нового чек-листа |
| `createEvent` | `POST /v1/shifts/{id}/events` | все, кроме собственника | `title`, `category`, `priority`, `origin` | `422` — пустое название |
| `parseNoteDemo` | `POST /v1/shifts/{id}/notes/parse` | все, кроме собственника | `text` | Возвращает id **черновиков** событий |
| `parseShiftVoice` | `POST /v1/shifts/{id}/report/voice` | менеджер | `text` (расшифровка голоса) | `422` — пустой текст. Создаёт черновики событий (поломка, благодарность…) и заполняет ответы итога: договорённости, оборудование |
| `updateEvent`, `setEventState` | `PATCH /v1/events/{id}` | менеджер; автор — свой черновик | `title?`, `priority?`, `category?` / `state` | `404`, `403`, `422` |
| `saveReportAnswer` | `PUT /v1/shifts/{id}/report/answers/{key}` | менеджер | `value` | Ответы на вопросы «Проверьте перед итогом» |
| `closeShift` | `POST /v1/shifts/{id}/close` | менеджер | — | `409` — смена уже закрыта; `422` — есть неподтверждённые черновики. Отправляет управляющей уведомления `shift` и `summary` |
| `ackHandover` | `POST /v1/shifts/{id}/handover-ack` | все, кроме собственника | — | Следующая смена приняла передачу |

### 4.4 Сигналы из зала

| Метод | REST | Кто | Вход | Ошибки и правила |
|---|---|---|---|---|
| `raiseSignal` | `POST /v1/signals` | все, кроме собственника | `shiftId`, `tableId`, `kind`, `note` | `409` — по столу уже есть открытый сигнал. Уведомление менеджерам, тип `event` |
| `handleSignal` | `POST /v1/signals/{id}/handle` | менеджер | `action` (что сделали) | `409` — уже отработан; `422` — не указано действие. Случай записывается в историю гостя с отметкой «проблема» |

### 4.5 Задачи

| Метод | REST | Кто | Вход | Ошибки и правила |
|---|---|---|---|---|
| `createTask` | `POST /v1/tasks` | **все роли, кроме собственника** | `title`, `category`, `priority`, `assigneeId`, `dueAt`, `criterion`, `shiftId`, связи `eventId?`, `patternId?`, `guestId?`, `feedbackId?` | `403` — собственник; `422` — нет названия, ответственного или срока, либо срок в прошлом. Источники задачи: ИИ, рекомендация по гостю, ИИ-контроль, чек-лист, «Команда» |
| `transitionTask` | `POST /v1/tasks/{id}/transitions` | по таблице переходов (раздел 3) | `action`, `expectedVersion`, `assigneeId?`, `dueAt?`, `result?`, `comment?`, `attachment?` | `409 VERSION_CONFLICT` — задачу уже изменили; `409 INVALID_TRANSITION`; `403 FORBIDDEN_ROLE`; `422` — нет обязательного поля |

### 4.6 Смены и люди

| Метод | REST | Кто | Вход | Ошибки и правила |
|---|---|---|---|---|
| `setSlotNeed` | `PATCH /v1/slots/{id}` | управляющая | `need` | `403`. Значение не может быть меньше числа уже записанных. Сотрудники этой роли получают уведомление «Открыта смена» |
| `requestSlot` | `POST /v1/slots/{id}/requests` | сотрудник своей роли | — | `403` — смена для другой роли; `409 DUPLICATE` — уже записан или ждёт подтверждения |
| `approveSlot` | `POST /v1/slots/{id}/requests/{userId}` | менеджер | `ok: boolean` | `409 FULL` — люди уже набраны. Сотрудник получает уведомление |
| `setRoster` | `PUT /v1/shifts/{id}/roster/{userId}` | менеджер | `status`: `arrived` \| `late` \| `absent` | `404` — сотрудника нет в выводе. Время отметки сохраняется. Опоздание видит ИИ-контроль — для разговора, без штрафа |
| `setCall` | `PUT /v1/calls/{id}` | все, кроме собственника | `status`: `done` \| `noanswer`, `note` | `404`. Итог звонка пишется в историю гостя |

### 4.7 Меню и настройки зала

| Метод | REST | Кто | Вход | Ошибки и правила |
|---|---|---|---|---|
| `setMenuItem` | `PATCH /v1/menu/{name}` | управляющая | `top?`, `tag?`: `starter` \| `hit` \| `null` | `403`, `404`. Официант сразу видит метки, ИИ у стола их учитывает |
| — | `GET /v1/menu/analytics?from=&to=` | менеджеры, собственник | — | Проект. ABC: A — 80% выручки, B — следующие 15%, C — остальное. Меню-инжиниринг: популярность — от 70% средних продаж, маржа — от медианной маржи порции; классы «звезда», «рабочая лошадка», «загадка», «собака». В прототипе считается на клиенте (`src/ui/pagesOps.tsx`: `abc`, `menuClass`) |
| — | `GET /v1/menu/export?format=csv` | менеджеры, собственник | — | Проект. В прототипе — CSV на клиенте с BOM, разделитель `;` |

### 4.8 Уведомления и служебное

| Метод | REST | Назначение |
|---|---|---|
| `readNotification`, `markNotificationsRead` | `POST /v1/notifications/{id}/read`, `POST /v1/notifications/read-all` | Отметить уведомления прочитанными |
| `createFeedback`, `confirmFeedback`, `setFeedbackAssociation` | `POST /v1/feedback`, `PATCH /v1/feedback/{id}` | Обратная связь гостей. Только менеджеры; шкалы `stars5` (1–5) и `nps10` (0–10). **В интерфейсе v1.2 скрыто — направление развития** |
| `setFailWrites`, `simulateConflict`, `reset`, `ensureDemoPrerequisites` | только в прототипе | Имитация 503 и 409 для проверки, сброс данных, подготовка шага демонстрации. На сервере не существуют |

---

## 5. ИИ: прототип и рабочая версия

| Где | Что делает | В прототипе | В рабочей версии (проект) | Что подтверждает человек |
|---|---|---|---|---|
| «Спросить ИИ» у управляющей | Отвечает на вопросы по данным ресторана с источниками; ответ превращается в задачу | 8 вопросов с ответами по правилам; свободный текст сопоставляется с ближайшим вопросом по ключевым словам | `POST /v1/ai/ask {question}` → `{answer, sources[], suggestedTasks[]}`. Модель только читает данные ресторана | Управляющая решает и ставит задачу |
| ИИ-контроль | Ошибки и отклонения за сутки с рекомендацией | Правила: стоп-лист против частых позиций, план продаж ниже 50%, скидки, нет итога визита у постоянного гостя, опоздание | `GET /v1/ai/findings?date=` → `[{level, text, recommendation, suggestedTask}]` | Управляющая ставит задачу; без штрафов |
| ИИ у стола | Что предложить гостям, винные пары, стоп-лист и замены, с чего начать разговор | Правила по предпочтениям, меткам меню и полю `pair` | `GET /v1/visits/{id}/suggestions` | Официант решает; рекомендация → заказ или задача |
| Расчёт голосом | Разносит сказанное по гостям и полям итога | Правила на клиенте: предложения по имени гостя, слова-замечания → «Замечание» | `POST /v1/visits/{id}/summary-draft {text \| audio}` → черновики `VisitSummary` по участникам | Официант проверяет поля и сохраняет |
| Итог дня голосом | Черновики событий и ответы итога | `parseShiftVoice` на демонстрационном тексте | Распознавание речи и модель на сервере | Менеджер: «Всё верно» или «Не то» |
| Прогноз загрузки | Сколько гостей ждать и сколько нужно людей | Фиксированный прогноз, норма — 1 официант на 30 гостей вечером | `GET /v1/forecast?from=&to=` — прошлые недели, брони, погода, события | Управляющая открывает смены |
| Рекомендации по гостю и сотруднику | День рождения, давно не был, что подтянуть в продажах | Правила | `GET /v1/guests/{id}/recommendations`, `GET /v1/team/recommendations` | Управляющая ставит задачу |

Требования к рабочей версии ИИ:
- обработка данных на серверах в РФ;
- модель только читает данные ресторана;
- результат — черновик;
- журнал «предложено → принято / отклонено» — из него считается метрика качества подсказок.

---

## 6. Примеры запросов и ответов

**Открыть стол по брони и привязать спутника по имени**
```http
POST /v1/visits
{ "shiftId":"s-1612", "tableId":4, "bookingId":"bk-1", "guestId":"g-101",
  "companions":2, "companionNames":["Алина","Дима"], "companionGuestIds":[null,"g-108"] }
→ 201 { "id":"v-…", "participants":[{"label":"Марина","guestId":"g-101"},{"label":"Алина"},{"label":"Дима","guestId":"g-108"}] }
→ 409 { "code":"CONFLICT", "message":"За этим столом уже открыт визит", "retryable":false }
```

**Итог визита при расчёте**
```http
PUT /v1/visits/v-…/participants/pt-1/summary
{ "summary":{"drinks":"unknown","liked":"yes","note":""}, "permanentText":"любит десерт дня" }
→ 204
PUT /v1/visits/v-…/participants/pt-2/summary
{ "summary":{"drinks":"unknown","liked":"partly","note":"у двери было холодно"}, "visitNote":"предпочитает сухое белое" }
→ 204   (у гостя без карточки — только заметка визита)
POST /v1/visits/v-…/close → 204
```

**Итог дня голосом и закрытие смены**
```http
POST /v1/shifts/s-1612/report/voice { "text":"…кофемашина шумит… Оля отлично отработала седьмой стол…" }
→ 201 { "drafts":[{"title":"Кофемашина шумит — нужен мастер","category":"equipment"},{"title":"Благодарность…","category":"kudos"}] }
POST /v1/shifts/s-1612/close
→ 422 { "code":"VALIDATION", "message":"Сначала подтвердите или удалите черновики событий: 2" }
```

**Задача из ответа ИИ и проверка результата**
```http
POST /v1/tasks { "title":"Разобрать с шефом загрузку горячего в пт вечером", "category":"shift_team", "priority":"high",
  "assigneeId":"u-misha", "dueAt":"2026-12-18T18:00:00+05:00", "criterion":"Задержек горячего нет 2 недели", "patternId":"pt-delay", "shiftId":"s-1612" }
→ 201 { "id":"t-…", "status":"assigned", "version":1 }
POST /v1/tasks/t-…/transitions { "action":"complete", "expectedVersion":3, "result":"Заготовки к 18:00, второй повар в пт и сб" }
→ 200 { "status":"done" }
→ 409 { "code":"VERSION_CONFLICT", "message":"Задачу уже изменили. Обновите карточку и примените действие снова", "field":"version", "retryable":true }
```

**Открыть смену для выбора, заявка и подтверждение**
```http
PATCH /v1/slots/sl-5 { "need":4 }                 → 204 (официанты получили уведомление)
POST /v1/slots/sl-5/requests                      → 201   (официант)
POST /v1/slots/sl-5/requests/u-olya { "ok":true } → 204   (менеджер смены)
→ 409 { "code":"FULL", "message":"На эту смену уже набраны люди" }
```

**Звонок хостес**
```http
PUT /v1/calls/cl-1 { "status":"done", "note":"Подтвердила бронь: придут втроём" } → 204 (запись в истории гостя)
```

---

## 7. Ошибки, доступ, повторяемость

| Статус | Код | Смысл и поведение интерфейса |
|---|---|---|
| 401 | `UNAUTHORIZED` | Нет пользователя или истёк доступ |
| 403 | `FORBIDDEN_ROLE`, `FORBIDDEN` | Недостаточно прав. Чужие данные не показываются, понятный текст «кто это может сделать» |
| 404 | `NOT_FOUND` | Пустое состояние и путь назад |
| 409 | `VERSION_CONFLICT`, `INVALID_TRANSITION`, `CONFLICT`, `DUPLICATE`, `FULL`, `READ_ONLY` | Обновить данные, предложить повторить; ввод не теряется |
| 422 | `VALIDATION` + `field` | Причина показывается у поля, ввод сохраняется |
| 429 / 503 | `UNAVAILABLE` | Кнопка «Повторить», черновик сохраняется. В прототипе 503 имитируется в «Настройках» |

Формат ошибки:
```json
{ "code":"VERSION_CONFLICT", "message":"…", "field":"version", "requestId":"req-04", "retryable":true }
```

Правила:
- `POST` идемпотентен по ключу `Idempotency-Key`; `PATCH` и переходы проверяют `version`.
- Удаление мягкое, с аудитом.
- Успех показывается только после ответа сервера.
- Каждый вызов логируется: `logger.log(level, event, {code, status, …})`.

---

## 8. Интеграции (адаптеры)

Интеграции расширяют продукт, но не определяют его. По умолчанию — только чтение. Адаптер возвращает `ExternalRecord {source, externalId, internalRef?, receivedAt, occurredAt, payload, confidence, dataVersion}`. Ключ идемпотентности — `source + externalId + version`. Гость связывается только по согласованному ключу (например, телефону) и подтверждению, **не по имени**. При отказе адаптера ядро работает вручную и показывает время последней синхронизации.

| Источник | Данные | Статус |
|---|---|---|
| Гуляш Тех / iiko | Меню, заказы, выручка, себестоимость, стоп-лист | Проектный адаптер: `listLocations`, `listMenu`, `listOrders`, `listOperationalEvents`. Реальные пути и права согласовать |
| Restoplace и другие системы бронирования | Брони, гости | Публичный API; права и полнота истории — отдельно |
| Мозг | Аналитические сигналы | MCP для аналитического контекста, только чтение |
| CheckOffice / ServiceGuru | Аудиты, обучение | Проверить методы и лицензии |
| CloudTips и другие сервисы чаевых | Чаевые по столу | Партнёрское соглашение; суммы не используются как оценка личности |
| Telegram / MAX | Разрешённые рабочие сообщения | Без архива личной переписки; в демо — подготовленный текст |
| Телефония | Записи звонков хостес для речевой аналитики | **В разработке**, только с согласием и уведомлением |

Публичные источники:
- iiko API — https://api.iiko.help/docs/en/guides/create-table-order/
- Restoplace — https://restoplace.cc/help/api
- Мозг MCP — https://info.mozg.rest/mcp_mozg
- CheckOffice — https://help.checkoffice.ru/category/4441
- CloudTips — https://cloudpayments.atlassian.net/wiki/spaces/CA/pages/2601811972/API
- Telegram Bots — https://core.telegram.org/bots/api
- MAX mini apps — https://dev.max.ru/help/miniapps/

---

## 9. Безопасность и персональные данные

- В прототипе только синтетические данные. Ресторан, сотрудники и гости вымышлены, телефоны замаскированы.
- Рабочая версия:
  - RBAC и изоляция ресторанов;
  - минимум сведений о госте;
  - согласие на связь (`contactConsent` — без него хостес не звонит с приглашением);
  - исправление и удаление записей, аудит.
- Секреты не хранятся в браузере и репозитории. До запуска — юридическая и ИБ-проверка, 152-ФЗ, локализация данных.
- Нет скрытой записи, чтения личных чатов, массовых рассылок, штрафов и автоматической оценки сотрудников. Метрики сотрудника — для развития; видят управляющая и сам сотрудник.

---

## 10. Критерии приёмки и как проверено

| Критерий | Как проверено в v1.2 |
|---|---|
| Сквозной сценарий в чистом mock | Демо «Один день ресторана», 22 шага: гостевой сценарий, смена, управляющая, смены и люди. Автотест `tests/e2e_demo.py`: 1440 px — 68 проверок, телефон — 63, 1280 px — 68, 1780 px — 68; каждая из 46 кнопок подсвечена, видна и не перекрыта |
| Роли и права | 26 модульных тестов (`src/__tests__`): права собственника и менеджера, задачи, гость, чаевые, чек-листы, голосовой итог |
| Ошибки 403, 409, 503 | E2E: сообщение, «Повторить», конфликт версии задачи |
| Все экраны | `tests/screens_sweep.py`: 110 экранов, 6 ролей × телефон и веб — 0 проблем |
| Разделение интерфейса и данных | Интерфейс работает только через `RestaurantApi`; mock и HTTP переключаются конфигурацией |
| Передача | Исходники, README, TEST-LOG, этот контракт, CI GitHub Actions: типы, линтер, тесты, публикация |

**Не проверено:** реальный сервер, интеграции, нагрузка, тест с сотрудниками зала.

---

## 11. Изменения редакции 1.3 относительно 1.2

- **Название.** «Дело дня» → Servessa.
- **Новые методы:**
  - смены и люди — `requestSlot`, `approveSlot`, `setSlotNeed`, `setRoster`;
  - хостес — `setCall`;
  - чек-листы — `addChecklist`, `addChecklistTemplate`;
  - меню — `setMenuItem`;
  - гости — `createGuest`, `addParticipant`, `updatePreference`, `ackGuestHint`;
  - смена и визит — `parseShiftVoice`, `addTip`, `readNotification`;
  - `openVisit` получил `companionGuestIds`.
- **Новые сущности:** Slot, RosterEntry, PersonalPlan, CallItem, DayStat, Tip, ChecklistTemplate; расширенные MenuItem и Guest.
- **Права.** Задачи могут ставить все роли, кроме собственника. Собственник — только чтение.
- **Новый раздел** «ИИ: прототип и рабочая версия».
- **Обратная связь гостей** в интерфейсе скрыта — направление развития. Методы сохранены.
- **«Пилот»** заменён на «первые месяцы работы» везде, где речь о прототипе.
